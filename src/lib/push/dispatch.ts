// SPDX-License-Identifier: MIT
import "server-only";
import {
  buildPushPayload,
  type PushSubscription as WebCryptoPushSubscription,
} from "@block65/webcrypto-web-push";
import { env } from "@/lib/env";
import { serverEnv } from "@/lib/env.server";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import type { CallType, MessageType } from "@/types/domain";

export interface WebPushNotificationPayload {
  kind: "message" | "call" | "friend";
  threadId?: string;
  messageId?: string;
  callId?: string;
  callType?: CallType;
  title: string;
  body: string;
  tag: string;
  url: string;
}

export function isThreadMutedNow(
  isMuted: boolean | null | undefined,
  muteUntil: string | null | undefined,
  now: Date = new Date(),
): boolean {
  if (!isMuted) {
    return false;
  }
  if (!muteUntil) {
    return true;
  }
  const untilDate = new Date(muteUntil);
  return Number.isNaN(untilDate.getTime()) ? true : untilDate > now;
}

function buildMessagePreviewText(type: MessageType, content: string | null): string {
  const trimmed = content?.trim() ?? "";
  switch (type) {
    case "image":
      return "Đã gửi một hình ảnh";
    case "video":
      return "Đã gửi một video";
    case "audio":
      return "Đã gửi một tin nhắn thoại";
    case "file":
      return "Đã gửi một tệp đính kèm";
    case "sticker":
      return "Đã gửi một nhãn dán";
    case "gif":
      return "Đã gửi một ảnh GIF";
    case "emoji":
      return trimmed || "Đã gửi một biểu tượng cảm xúc";
    case "poll":
      return "Đã tạo một cuộc thăm dò ý kiến";
    case "text":
      if (trimmed.length <= 120) {
        return trimmed || "Bạn có tin nhắn mới";
      }
      return `${trimmed.slice(0, 117)}...`;
    default:
      return trimmed || "Bạn có tin nhắn mới";
  }
}

export async function dispatchPushToUsers(
  userIds: string[],
  payload: WebPushNotificationPayload,
  options?: { urgency?: "low" | "normal" | "high"; ttl?: number },
): Promise<void> {
  if (userIds.length === 0) {
    return;
  }

  const uniqueUserIds = Array.from(new Set(userIds));
  const supabaseAdmin = createAdminSupabaseClient();

  const { data: subscriptions, error } = await supabaseAdmin
    .from("push_subscriptions")
    .select("id, user_id, endpoint, p256dh, auth")
    .in("user_id", uniqueUserIds);

  if (error || !subscriptions || subscriptions.length === 0) {
    return;
  }

  const vapid = {
    subject: serverEnv.VAPID_SUBJECT,
    publicKey: env.NEXT_PUBLIC_VAPID_PUBLIC_KEY,
    privateKey: serverEnv.VAPID_PRIVATE_KEY,
  };

  const expiredIds: string[] = [];

  await Promise.allSettled(
    subscriptions.map(async (sub) => {
      const subscription: WebCryptoPushSubscription = {
        endpoint: sub.endpoint,
        expirationTime: null,
        keys: {
          p256dh: sub.p256dh,
          auth: sub.auth,
        },
      };

      const pushRequest = await buildPushPayload(
        {
          data: JSON.stringify(payload),
          options: {
            ttl: options?.ttl ?? 60,
            urgency: options?.urgency ?? "normal",
            topic: payload.tag.slice(0, 32),
          },
        },
        subscription,
        vapid,
      );

      const headers = Object.fromEntries(
        Object.entries(pushRequest.headers).filter(
          (entry): entry is [string, string] => typeof entry[1] === "string",
        ),
      );

      const response = await fetch(sub.endpoint, {
        method: pushRequest.method.toUpperCase(),
        headers,
        body: pushRequest.body,
        signal: AbortSignal.timeout(5000),
      });

      if (response.status === 404 || response.status === 410) {
        expiredIds.push(sub.id);
      }
    }),
  );

  if (expiredIds.length > 0) {
    await supabaseAdmin.from("push_subscriptions").delete().in("id", expiredIds);
  }
}

async function resolveEligibleThreadRecipients(
  threadId: string,
  senderId: string,
): Promise<{
  recipientIds: string[];
  senderName: string;
  threadTitle: string | null;
  threadType: string;
}> {
  const supabaseAdmin = createAdminSupabaseClient();
  const now = new Date();

  const [threadRes, senderRes, membersRes, blocksRes] = await Promise.all([
    supabaseAdmin
      .from("threads")
      .select("id, type, title")
      .eq("id", threadId)
      .maybeSingle(),
    supabaseAdmin
      .from("profiles")
      .select("id, display_name")
      .eq("id", senderId)
      .maybeSingle(),
    supabaseAdmin
      .from("thread_members")
      .select("user_id, request_status")
      .eq("thread_id", threadId)
      .is("left_at", null)
      .neq("user_id", senderId),
    supabaseAdmin
      .from("blocks")
      .select("blocker_id, blocked_id")
      .or(`blocker_id.eq.${senderId},blocked_id.eq.${senderId}`),
  ]);

  const blockedSet = new Set<string>();
  for (const row of blocksRes.data ?? []) {
    blockedSet.add(row.blocker_id === senderId ? row.blocked_id : row.blocker_id);
  }

  const candidateIds = (membersRes.data ?? [])
    .filter(
      (member) => member.request_status === "accepted" && !blockedSet.has(member.user_id),
    )
    .map((member) => member.user_id);

  if (candidateIds.length === 0) {
    return {
      recipientIds: [],
      senderName: senderRes.data?.display_name ?? "Người dùng",
      threadTitle: threadRes.data?.title ?? null,
      threadType: threadRes.data?.type ?? "direct",
    };
  }

  const [prefsRes, settingsRes] = await Promise.all([
    supabaseAdmin
      .from("user_preferences")
      .select("user_id, do_not_disturb")
      .in("user_id", candidateIds),
    supabaseAdmin
      .from("thread_member_settings")
      .select("user_id, is_muted, mute_until")
      .eq("thread_id", threadId)
      .in("user_id", candidateIds),
  ]);

  const dndSet = new Set<string>();
  for (const pref of prefsRes.data ?? []) {
    if (pref.do_not_disturb) {
      dndSet.add(pref.user_id);
    }
  }

  const mutedSet = new Set<string>();
  for (const setting of settingsRes.data ?? []) {
    if (isThreadMutedNow(setting.is_muted, setting.mute_until, now)) {
      mutedSet.add(setting.user_id);
    }
  }

  const recipientIds = candidateIds.filter((id) => !dndSet.has(id) && !mutedSet.has(id));

  return {
    recipientIds,
    senderName: senderRes.data?.display_name ?? "Người dùng",
    threadTitle: threadRes.data?.title ?? null,
    threadType: threadRes.data?.type ?? "direct",
  };
}

export async function dispatchMessagePush(params: {
  threadId: string;
  senderId: string;
  messageId: string;
  type: MessageType;
  content: string | null;
}): Promise<void> {
  try {
    const { recipientIds, senderName, threadTitle, threadType } =
      await resolveEligibleThreadRecipients(params.threadId, params.senderId);

    if (recipientIds.length === 0) {
      return;
    }

    const title =
      threadType === "group" && threadTitle
        ? `${senderName} (${threadTitle})`
        : senderName;

    await dispatchPushToUsers(
      recipientIds,
      {
        kind: "message",
        threadId: params.threadId,
        messageId: params.messageId,
        title,
        body: buildMessagePreviewText(params.type, params.content),
        tag: `thread-${params.threadId}`,
        url: `/chat/${params.threadId}`,
      },
      { urgency: "normal", ttl: 60 },
    );
  } catch {
    // Web Push is best-effort and must never fail message creation
  }
}

export async function dispatchCallPush(params: {
  threadId: string;
  initiatorId: string;
  callId: string;
  callType: CallType;
}): Promise<void> {
  try {
    const { recipientIds, senderName, threadTitle, threadType } =
      await resolveEligibleThreadRecipients(params.threadId, params.initiatorId);

    if (recipientIds.length === 0) {
      return;
    }

    const title =
      threadType === "group" && threadTitle
        ? `${senderName} (${threadTitle})`
        : senderName;

    const body =
      params.callType === "video" ? "Đang gọi video cho bạn" : "Đang gọi thoại cho bạn";

    await dispatchPushToUsers(
      recipientIds,
      {
        kind: "call",
        threadId: params.threadId,
        callId: params.callId,
        callType: params.callType,
        title,
        body,
        tag: `call-${params.callId}`,
        url: `/chat/${params.threadId}`,
      },
      { urgency: "high", ttl: 35 },
    );
  } catch {
    // Web Push is best-effort and must never fail call creation
  }
}

export async function dispatchFriendRequestPush(params: {
  recipientId: string;
  actorId: string;
  event: "received" | "accepted";
}): Promise<void> {
  try {
    const supabaseAdmin = createAdminSupabaseClient();

    const [actorRes, prefRes] = await Promise.all([
      supabaseAdmin
        .from("profiles")
        .select("display_name")
        .eq("id", params.actorId)
        .maybeSingle(),
      supabaseAdmin
        .from("user_preferences")
        .select("do_not_disturb")
        .eq("user_id", params.recipientId)
        .maybeSingle(),
    ]);

    if (prefRes.data?.do_not_disturb) {
      return;
    }

    const actorName = actorRes.data?.display_name ?? "Người dùng";
    const body =
      params.event === "accepted"
        ? `${actorName} đã chấp nhận lời mời kết bạn của bạn`
        : `${actorName} đã gửi cho bạn một lời mời kết bạn`;

    await dispatchPushToUsers(
      [params.recipientId],
      {
        kind: "friend",
        title: "Chat Private",
        body,
        tag: `friend-${params.actorId}`,
        url: "/contacts",
      },
      { urgency: "normal", ttl: 60 },
    );
  } catch {
    // Web Push is best-effort and must never fail friend actions
  }
}
