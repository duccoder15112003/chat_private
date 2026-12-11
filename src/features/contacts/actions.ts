// SPDX-License-Identifier: MIT
"use server";

import { revalidatePath } from "next/cache";
import { dispatchFriendRequestPush } from "@/lib/push/dispatch";
import { enforceServerRateLimit, RateLimitError } from "@/lib/rate-limit";
import { UnauthorizedError } from "@/lib/security/errors";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { requireAuthenticatedUser } from "@/lib/supabase/server";
import type {
  FriendRequestDTO,
  FriendRequestStatus,
  PublicProfile,
} from "@/types/domain";
import {
  cancelFriendRequestSchema,
  EMAIL_SEARCH_REGEX,
  reportTargetSchema,
  respondFriendRequestSchema,
  searchUsersSchema,
  sendFriendRequestSchema,
  userTargetSchema,
} from "./schemas";

export interface ActionResult<T = undefined> {
  ok: boolean;
  data?: T;
  error?: string;
}

export interface ContactsOverviewData {
  contacts: PublicProfile[];
  incomingRequests: FriendRequestDTO[];
  outgoingRequests: FriendRequestDTO[];
  blockedUsers: PublicProfile[];
}

export async function searchUsersAction(
  rawQuery: string,
): Promise<ActionResult<PublicProfile[]>> {
  try {
    const { supabase, user } = await requireAuthenticatedUser();
    const parsed = searchUsersSchema.safeParse({ query: rawQuery });
    if (!parsed.success) {
      return {
        ok: false,
        error: parsed.error.issues[0]?.message ?? "Từ khóa tìm kiếm không hợp lệ.",
      };
    }

    const query = parsed.data.query;

    if (EMAIL_SEARCH_REGEX.test(query)) {
      await enforceServerRateLimit({
        rateKey: `user:${user.id}`,
        action: "user_email_search",
        maxCount: 15,
        windowSeconds: 60,
      });

      const normalizedEmail = query.toLowerCase();
      const supabaseAdmin = createAdminSupabaseClient();

      const { data: matchedUserId, error: rpcError } = await supabaseAdmin.rpc(
        "find_user_id_by_exact_email",
        { p_email: normalizedEmail },
      );

      if (rpcError) {
        return {
          ok: false,
          error: "Không thể tìm kiếm theo email lúc này.",
        };
      }

      if (!matchedUserId || matchedUserId === user.id) {
        return { ok: true, data: [] };
      }

      const { data: blockRow } = await supabaseAdmin
        .from("blocks")
        .select("blocker_id")
        .or(
          `and(blocker_id.eq.${user.id},blocked_id.eq.${matchedUserId}),and(blocker_id.eq.${matchedUserId},blocked_id.eq.${user.id})`,
        )
        .maybeSingle();

      if (blockRow) {
        return { ok: true, data: [] };
      }

      const [profileRes, prefRes, activityRes] = await Promise.all([
        supabaseAdmin
          .from("profiles")
          .select("id, username, display_name, avatar_url, bio")
          .eq("id", matchedUserId)
          .maybeSingle(),
        supabaseAdmin
          .from("user_preferences")
          .select("active_status_enabled")
          .eq("user_id", matchedUserId)
          .maybeSingle(),
        supabaseAdmin
          .from("user_activity")
          .select("last_active_at")
          .eq("user_id", matchedUserId)
          .maybeSingle(),
      ]);

      if (!profileRes.data) {
        return { ok: true, data: [] };
      }

      const activeVisible = prefRes.data?.active_status_enabled ?? true;
      const resultProfile: PublicProfile = {
        id: profileRes.data.id,
        username: profileRes.data.username,
        displayName: profileRes.data.display_name,
        avatarUrl: profileRes.data.avatar_url,
        bio: profileRes.data.bio,
        lastActiveAt: activeVisible ? (activityRes.data?.last_active_at ?? null) : null,
      };

      return { ok: true, data: [resultProfile] };
    }

    const { data, error } = await supabase.rpc("search_profiles_public", {
      p_query: query,
      p_limit: 20,
    });

    if (error) {
      if (error.message.toLowerCase().includes("rate limit")) {
        return {
          ok: false,
          error: "Bạn tìm kiếm quá nhanh, vui lòng thử lại sau ít phút.",
        };
      }
      return { ok: false, error: "Không thể tìm kiếm người dùng lúc này." };
    }

    const profiles: PublicProfile[] = (data ?? []).map((row) => ({
      id: row.id,
      username: row.username,
      displayName: row.display_name,
      avatarUrl: row.avatar_url ?? null,
      lastActiveAt: row.last_active_at ?? null,
    }));

    return { ok: true, data: profiles };
  } catch (error) {
    if (error instanceof RateLimitError) {
      return { ok: false, error: error.message };
    }
    if (error instanceof UnauthorizedError) {
      return { ok: false, error: error.message };
    }
    return { ok: false, error: "Đã xảy ra lỗi khi tìm kiếm người dùng." };
  }
}

export async function getContactsOverviewAction(): Promise<
  ActionResult<ContactsOverviewData>
> {
  try {
    const { supabase, user } = await requireAuthenticatedUser();

    const [contactsRes, incomingRes, outgoingRes, blocksRes] = await Promise.all([
      supabase
        .from("contacts")
        .select(
          "contact_user_id, created_at, profiles!contacts_contact_user_id_fkey(id, username, display_name, avatar_url, bio)",
        )
        .eq("user_id", user.id)
        .order("created_at", { ascending: false }),
      supabase
        .from("friend_requests")
        .select(
          "id, sender_id, receiver_id, status, message, created_at, responded_at, sender:profiles!friend_requests_sender_id_fkey(id, username, display_name, avatar_url, bio)",
        )
        .eq("receiver_id", user.id)
        .eq("status", "pending")
        .order("created_at", { ascending: false }),
      supabase
        .from("friend_requests")
        .select(
          "id, sender_id, receiver_id, status, message, created_at, responded_at, receiver:profiles!friend_requests_receiver_id_fkey(id, username, display_name, avatar_url, bio)",
        )
        .eq("sender_id", user.id)
        .eq("status", "pending")
        .order("created_at", { ascending: false }),
      supabase
        .from("blocks")
        .select(
          "blocked_id, created_at, profiles!blocks_blocked_id_fkey(id, username, display_name, avatar_url, bio)",
        )
        .eq("blocker_id", user.id)
        .order("created_at", { ascending: false }),
    ]);

    if (contactsRes.error || incomingRes.error || outgoingRes.error || blocksRes.error) {
      return { ok: false, error: "Không thể tải danh sách bạn bè lúc này." };
    }

    const contactIds = (contactsRes.data ?? []).map((item) => item.contact_user_id);
    const activityMap = new Map<string, string>();
    if (contactIds.length > 0) {
      const { data: activities } = await supabase
        .from("user_activity")
        .select("user_id, last_active_at")
        .in("user_id", contactIds);
      for (const row of activities ?? []) {
        activityMap.set(row.user_id, row.last_active_at);
      }
    }

    const contacts: PublicProfile[] = [];
    for (const row of contactsRes.data ?? []) {
      const profile = row.profiles;
      if (!profile) {
        continue;
      }
      contacts.push({
        id: profile.id,
        username: profile.username,
        displayName: profile.display_name,
        avatarUrl: profile.avatar_url,
        bio: profile.bio,
        lastActiveAt: activityMap.get(profile.id) ?? null,
      });
    }

    const incomingRequests: FriendRequestDTO[] = [];
    for (const row of incomingRes.data ?? []) {
      const profile = row.sender;
      if (!profile) {
        continue;
      }
      incomingRequests.push({
        id: row.id,
        senderId: row.sender_id,
        receiverId: row.receiver_id,
        status: row.status as FriendRequestStatus,
        message: row.message,
        createdAt: row.created_at,
        respondedAt: row.responded_at,
        profile: {
          id: profile.id,
          username: profile.username,
          displayName: profile.display_name,
          avatarUrl: profile.avatar_url,
          bio: profile.bio,
          lastActiveAt: null,
        },
      });
    }

    const outgoingRequests: FriendRequestDTO[] = [];
    for (const row of outgoingRes.data ?? []) {
      const profile = row.receiver;
      if (!profile) {
        continue;
      }
      outgoingRequests.push({
        id: row.id,
        senderId: row.sender_id,
        receiverId: row.receiver_id,
        status: row.status as FriendRequestStatus,
        message: row.message,
        createdAt: row.created_at,
        respondedAt: row.responded_at,
        profile: {
          id: profile.id,
          username: profile.username,
          displayName: profile.display_name,
          avatarUrl: profile.avatar_url,
          bio: profile.bio,
          lastActiveAt: null,
        },
      });
    }

    const blockedUsers: PublicProfile[] = [];
    for (const row of blocksRes.data ?? []) {
      const profile = row.profiles;
      if (!profile) {
        continue;
      }
      blockedUsers.push({
        id: profile.id,
        username: profile.username,
        displayName: profile.display_name,
        avatarUrl: profile.avatar_url,
        bio: profile.bio,
        lastActiveAt: null,
      });
    }

    return {
      ok: true,
      data: { contacts, incomingRequests, outgoingRequests, blockedUsers },
    };
  } catch (error) {
    if (error instanceof UnauthorizedError) {
      return { ok: false, error: error.message };
    }
    return { ok: false, error: "Không thể tải danh sách bạn bè." };
  }
}

export async function sendFriendRequestAction(
  targetUserId: string,
  message = "",
): Promise<ActionResult<{ status: string; requestId?: string }>> {
  try {
    const { supabase, user } = await requireAuthenticatedUser();
    const parsed = sendFriendRequestSchema.safeParse({ targetUserId, message });
    if (!parsed.success) {
      return {
        ok: false,
        error: parsed.error.issues[0]?.message ?? "Thông tin kết bạn không hợp lệ.",
      };
    }

    if (parsed.data.targetUserId === user.id) {
      return { ok: false, error: "Không thể tự gửi lời mời kết bạn cho chính mình." };
    }

    const { data, error } = await supabase.rpc("send_friend_request", {
      p_target_user_id: parsed.data.targetUserId,
      p_message: parsed.data.message,
    });

    if (error) {
      const msg = error.message.toLowerCase();
      if (msg.includes("rate limit")) {
        return {
          ok: false,
          error: "Bạn đã gửi quá nhiều lời mời kết bạn gần đây. Vui lòng thử lại sau.",
        };
      }
      if (msg.includes("block")) {
        return {
          ok: false,
          error: "Không thể gửi lời mời kết bạn do thiết lập chặn giữa hai người dùng.",
        };
      }
      return { ok: false, error: "Không thể gửi lời mời kết bạn lúc này." };
    }

    const payload = (data ?? {}) as { status?: string; request_id?: string };
    const status = payload.status ?? "pending";

    if (status === "pending") {
      void dispatchFriendRequestPush({
        recipientId: parsed.data.targetUserId,
        actorId: user.id,
        event: "received",
      });
    } else if (status === "accepted") {
      void dispatchFriendRequestPush({
        recipientId: parsed.data.targetUserId,
        actorId: user.id,
        event: "accepted",
      });
    }

    revalidatePath("/contacts");
    revalidatePath("/chat");
    return {
      ok: true,
      data: {
        status,
        requestId: payload.request_id,
      },
    };
  } catch (error) {
    if (error instanceof UnauthorizedError) {
      return { ok: false, error: error.message };
    }
    return { ok: false, error: "Không thể gửi lời mời kết bạn." };
  }
}

export async function respondFriendRequestAction(
  requestId: string,
  action: "accept" | "decline",
): Promise<ActionResult<{ status: string }>> {
  try {
    const { supabase, user } = await requireAuthenticatedUser();
    const parsed = respondFriendRequestSchema.safeParse({ requestId, action });
    if (!parsed.success) {
      return {
        ok: false,
        error: parsed.error.issues[0]?.message ?? "Yêu cầu phản hồi không hợp lệ.",
      };
    }

    const { data, error } = await supabase.rpc("respond_friend_request", {
      p_request_id: parsed.data.requestId,
      p_action: parsed.data.action,
    });

    if (error) {
      const msg = error.message.toLowerCase();
      if (msg.includes("block")) {
        return {
          ok: false,
          error: "Không thể chấp nhận lời mời do thiết lập chặn giữa hai người dùng.",
        };
      }
      return { ok: false, error: "Không thể xử lý lời mời kết bạn lúc này." };
    }

    const payload = (data ?? {}) as { status?: string; sender_id?: string };
    if (payload.status === "accepted" && typeof payload.sender_id === "string") {
      void dispatchFriendRequestPush({
        recipientId: payload.sender_id,
        actorId: user.id,
        event: "accepted",
      });
    }

    revalidatePath("/contacts");
    revalidatePath("/chat");
    return { ok: true, data: { status: payload.status ?? parsed.data.action } };
  } catch (error) {
    if (error instanceof UnauthorizedError) {
      return { ok: false, error: error.message };
    }
    return { ok: false, error: "Không thể phản hồi lời mời kết bạn." };
  }
}

export async function cancelFriendRequestAction(
  requestId: string,
): Promise<ActionResult> {
  try {
    const { supabase } = await requireAuthenticatedUser();
    const parsed = cancelFriendRequestSchema.safeParse({ requestId });
    if (!parsed.success) {
      return { ok: false, error: "Mã lời mời kết bạn không hợp lệ." };
    }

    const { error } = await supabase.rpc("cancel_friend_request", {
      p_request_id: parsed.data.requestId,
    });

    if (error) {
      return { ok: false, error: "Không thể hủy lời mời kết bạn lúc này." };
    }

    revalidatePath("/contacts");
    return { ok: true };
  } catch (error) {
    if (error instanceof UnauthorizedError) {
      return { ok: false, error: error.message };
    }
    return { ok: false, error: "Không thể hủy lời mời kết bạn." };
  }
}

export async function unfriendUserAction(targetUserId: string): Promise<ActionResult> {
  try {
    const { supabase, user } = await requireAuthenticatedUser();
    const parsed = userTargetSchema.safeParse({ targetUserId });
    if (!parsed.success) {
      return { ok: false, error: "Mã người dùng không hợp lệ." };
    }

    if (parsed.data.targetUserId === user.id) {
      return { ok: false, error: "Không thể tự hủy kết bạn với chính mình." };
    }

    const { error } = await supabase.rpc("unfriend_user", {
      p_target_user_id: parsed.data.targetUserId,
    });

    if (error) {
      return { ok: false, error: "Không thể hủy kết bạn lúc này." };
    }

    revalidatePath("/contacts");
    revalidatePath("/chat");
    return { ok: true };
  } catch (error) {
    if (error instanceof UnauthorizedError) {
      return { ok: false, error: error.message };
    }
    return { ok: false, error: "Không thể hủy kết bạn." };
  }
}

export async function addContactAction(targetUserId: string): Promise<ActionResult> {
  const res = await sendFriendRequestAction(targetUserId);
  return res.ok ? { ok: true } : { ok: false, error: res.error };
}

export async function removeContactAction(targetUserId: string): Promise<ActionResult> {
  return unfriendUserAction(targetUserId);
}

export async function blockUserAction(targetUserId: string): Promise<ActionResult> {
  try {
    const { supabase, user } = await requireAuthenticatedUser();
    const parsed = userTargetSchema.safeParse({ targetUserId });
    if (!parsed.success) {
      return { ok: false, error: "Mã người dùng không hợp lệ." };
    }

    if (parsed.data.targetUserId === user.id) {
      return { ok: false, error: "Không thể tự chặn chính mình." };
    }

    const { error } = await supabase.from("blocks").upsert(
      {
        blocker_id: user.id,
        blocked_id: parsed.data.targetUserId,
      },
      { onConflict: "blocker_id,blocked_id" },
    );

    if (error) {
      return { ok: false, error: "Không thể chặn người dùng này." };
    }

    revalidatePath("/contacts");
    revalidatePath("/chat");
    return { ok: true };
  } catch (error) {
    if (error instanceof UnauthorizedError) {
      return { ok: false, error: error.message };
    }
    return { ok: false, error: "Không thể chặn người dùng." };
  }
}

export async function unblockUserAction(targetUserId: string): Promise<ActionResult> {
  try {
    const { supabase, user } = await requireAuthenticatedUser();
    const parsed = userTargetSchema.safeParse({ targetUserId });
    if (!parsed.success) {
      return { ok: false, error: "Mã người dùng không hợp lệ." };
    }

    const { error } = await supabase
      .from("blocks")
      .delete()
      .eq("blocker_id", user.id)
      .eq("blocked_id", parsed.data.targetUserId);

    if (error) {
      return { ok: false, error: "Không thể bỏ chặn người dùng này." };
    }

    revalidatePath("/contacts");
    revalidatePath("/chat");
    return { ok: true };
  } catch (error) {
    if (error instanceof UnauthorizedError) {
      return { ok: false, error: error.message };
    }
    return { ok: false, error: "Không thể bỏ chặn người dùng." };
  }
}

export async function reportTargetAction(input: {
  targetType: "message" | "thread" | "user";
  targetId: string;
  reason: string;
}): Promise<ActionResult> {
  try {
    const { supabase, user } = await requireAuthenticatedUser();
    const parsed = reportTargetSchema.safeParse(input);
    if (!parsed.success) {
      return {
        ok: false,
        error: parsed.error.issues[0]?.message ?? "Thông tin báo cáo không hợp lệ.",
      };
    }

    const { error } = await supabase.from("reports").insert({
      reporter_id: user.id,
      target_type: parsed.data.targetType,
      target_id: parsed.data.targetId,
      reason: parsed.data.reason,
    });

    if (error) {
      if (error.message.toLowerCase().includes("rate limit")) {
        return {
          ok: false,
          error: "Bạn đã gửi quá nhiều báo cáo gần đây. Vui lòng thử lại sau.",
        };
      }
      return { ok: false, error: "Không thể gửi báo cáo lúc này." };
    }

    return { ok: true };
  } catch (error) {
    if (error instanceof UnauthorizedError) {
      return { ok: false, error: error.message };
    }
    return { ok: false, error: "Đã xảy ra lỗi khi gửi báo cáo." };
  }
}

export async function startDirectChatAction(
  targetUserId: string,
): Promise<ActionResult<{ threadId: string }>> {
  try {
    const { supabase } = await requireAuthenticatedUser();
    const parsed = userTargetSchema.safeParse({ targetUserId });
    if (!parsed.success) {
      return { ok: false, error: "Mã người dùng không hợp lệ." };
    }

    const { data, error } = await supabase.rpc("create_direct_thread", {
      p_target_user_id: parsed.data.targetUserId,
    });

    if (error || !data) {
      if (error?.message.toLowerCase().includes("block")) {
        return {
          ok: false,
          error: "Không thể nhắn tin do thiết lập chặn giữa hai người dùng.",
        };
      }
      return { ok: false, error: "Không thể mở cuộc trò chuyện 1-1." };
    }

    revalidatePath("/chat");
    return { ok: true, data: { threadId: data } };
  } catch (error) {
    if (error instanceof UnauthorizedError) {
      return { ok: false, error: error.message };
    }
    return { ok: false, error: "Không thể tạo cuộc trò chuyện." };
  }
}
