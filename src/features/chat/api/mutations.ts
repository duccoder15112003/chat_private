// SPDX-License-Identifier: MIT
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import type { MessageItem, MessageType, ThemeId } from "@/types/domain";

type TypedSupabaseClient = SupabaseClient<Database>;

export interface SendMessagePayload {
  clientMessageId: string;
  threadId: string;
  type: Exclude<MessageType, "system">;
  content?: string | null;
  metadata?: Record<string, unknown>;
  replyToMessageId?: string | null;
  attachmentTokens?: string[];
  poll?: {
    question: string;
    allowsMultiple: boolean;
    options: string[];
  };
}

export async function sendMessageViaApi(
  payload: SendMessagePayload,
): Promise<MessageItem> {
  const response = await fetch("/api/messages", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });

  const json = (await response.json().catch(() => null)) as {
    message?: MessageItem;
    error?: string;
  } | null;

  if (!response.ok || !json?.message) {
    throw new Error(json?.error ?? "Không thể gửi tin nhắn.");
  }

  return json.message;
}

export async function unsendMessageViaApi(messageId: string): Promise<void> {
  const response = await fetch(`/api/messages/${encodeURIComponent(messageId)}/unsend`, {
    method: "POST",
  });

  const json = (await response.json().catch(() => null)) as { error?: string } | null;
  if (!response.ok) {
    throw new Error(json?.error ?? "Không thể thu hồi tin nhắn.");
  }
}

export async function forwardMessageViaApi(params: {
  sourceMessageId: string;
  targetThreadIds: string[];
}): Promise<MessageItem[]> {
  const response = await fetch("/api/messages/forward", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(params),
  });

  const json = (await response.json().catch(() => null)) as {
    messages?: MessageItem[];
    error?: string;
  } | null;

  if (!response.ok || !json?.messages) {
    throw new Error(json?.error ?? "Không thể chuyển tiếp tin nhắn.");
  }

  return json.messages;
}

export async function hideMessageForSelf(
  supabase: TypedSupabaseClient,
  messageId: string,
  userId: string,
): Promise<void> {
  const { error } = await supabase.from("hidden_messages").upsert(
    {
      message_id: messageId,
      user_id: userId,
    },
    { onConflict: "message_id,user_id" },
  );

  if (error) {
    throw new Error("Không thể xóa tin nhắn ở phía bạn.");
  }
}

export async function toggleMessageReaction(params: {
  supabase: TypedSupabaseClient;
  messageId: string;
  userId: string;
  emoji: string;
  currentlyReactedWithSameEmoji: boolean;
}): Promise<void> {
  if (params.currentlyReactedWithSameEmoji) {
    const { error } = await params.supabase
      .from("reactions")
      .delete()
      .eq("message_id", params.messageId)
      .eq("user_id", params.userId);

    if (error) {
      throw new Error("Không thể gỡ cảm xúc.");
    }
    return;
  }

  const { error } = await params.supabase.from("reactions").upsert(
    {
      message_id: params.messageId,
      user_id: params.userId,
      emoji: params.emoji,
    },
    { onConflict: "message_id,user_id" },
  );

  if (error) {
    throw new Error("Không thể thả cảm xúc.");
  }
}

export async function togglePinMessage(params: {
  supabase: TypedSupabaseClient;
  threadId: string;
  messageId: string;
  userId: string;
  isPinned: boolean;
}): Promise<void> {
  if (params.isPinned) {
    const { error } = await params.supabase
      .from("pinned_messages")
      .delete()
      .eq("thread_id", params.threadId)
      .eq("message_id", params.messageId);

    if (error) {
      throw new Error("Không thể bỏ ghim tin nhắn.");
    }
    return;
  }

  const { error } = await params.supabase.from("pinned_messages").upsert(
    {
      thread_id: params.threadId,
      message_id: params.messageId,
      pinned_by: params.userId,
    },
    { onConflict: "thread_id,message_id" },
  );

  if (error) {
    throw new Error("Không thể ghim tin nhắn.");
  }
}

export async function togglePollVote(params: {
  supabase: TypedSupabaseClient;
  pollId: string;
  optionId: string;
  userId: string;
  votedByMe: boolean;
}): Promise<void> {
  if (params.votedByMe) {
    const { error } = await params.supabase
      .from("poll_votes")
      .delete()
      .eq("option_id", params.optionId)
      .eq("user_id", params.userId);

    if (error) {
      throw new Error("Không thể hủy bình chọn.");
    }
    return;
  }

  const { error } = await params.supabase.from("poll_votes").insert({
    poll_id: params.pollId,
    option_id: params.optionId,
    user_id: params.userId,
  });

  if (error) {
    throw new Error("Không thể bình chọn.");
  }
}

export async function markThreadAsRead(params: {
  supabase: TypedSupabaseClient;
  threadId: string;
  userId: string;
  lastMessageId: string;
}): Promise<void> {
  const nowIso = new Date().toISOString();

  const [readRes, settingsRes] = await Promise.all([
    params.supabase.from("thread_read_states").upsert(
      {
        thread_id: params.threadId,
        user_id: params.userId,
        last_delivered_message_id: params.lastMessageId,
        last_delivered_at: nowIso,
        last_read_message_id: params.lastMessageId,
        last_read_at: nowIso,
      },
      { onConflict: "thread_id,user_id" },
    ),
    params.supabase.from("thread_member_settings").upsert(
      {
        thread_id: params.threadId,
        user_id: params.userId,
        marked_unread: false,
      },
      { onConflict: "thread_id,user_id" },
    ),
  ]);

  if (readRes.error || settingsRes.error) {
    throw new Error("Không thể cập nhật trạng thái đã đọc.");
  }
}

export async function updateThreadMemberSettings(params: {
  supabase: TypedSupabaseClient;
  threadId: string;
  userId: string;
  patch: {
    is_muted?: boolean;
    mute_until?: string | null;
    is_archived?: boolean;
    marked_unread?: boolean;
    cleared_at?: string | null;
    read_receipts_enabled?: boolean;
  };
}): Promise<void> {
  const { error } = await params.supabase.from("thread_member_settings").upsert(
    {
      thread_id: params.threadId,
      user_id: params.userId,
      ...params.patch,
    },
    { onConflict: "thread_id,user_id" },
  );

  if (error) {
    throw new Error("Không thể cập nhật cài đặt cuộc trò chuyện.");
  }
}

export async function updateThreadCustomization(params: {
  supabase: TypedSupabaseClient;
  threadId: string;
  patch: {
    theme_id?: ThemeId;
    custom_emoji?: string;
    title?: string | null;
    avatar_url?: string | null;
  };
}): Promise<void> {
  const { error } = await params.supabase
    .from("threads")
    .update(params.patch)
    .eq("id", params.threadId);

  if (error) {
    throw new Error("Không thể cập nhật tùy chỉnh đoạn chat.");
  }
}

export async function updateMemberNickname(params: {
  supabase: TypedSupabaseClient;
  threadId: string;
  targetUserId: string;
  nickname: string | null;
}): Promise<void> {
  const normalized = params.nickname?.trim() ? params.nickname.trim() : null;
  const { error } = await params.supabase
    .from("thread_members")
    .update({ nickname: normalized })
    .eq("thread_id", params.threadId)
    .eq("user_id", params.targetUserId);

  if (error) {
    throw new Error("Không thể cập nhật biệt danh.");
  }
}

export async function leaveGroupThread(params: {
  supabase: TypedSupabaseClient;
  threadId: string;
  userId: string;
}): Promise<void> {
  const { error } = await params.supabase
    .from("thread_members")
    .update({ left_at: new Date().toISOString() })
    .eq("thread_id", params.threadId)
    .eq("user_id", params.userId)
    .is("left_at", null);

  if (error) {
    throw new Error("Không thể rời khỏi nhóm lúc này.");
  }
}

export async function updateGroupMemberRole(params: {
  supabase: TypedSupabaseClient;
  threadId: string;
  targetUserId: string;
  role: "admin" | "member";
}): Promise<void> {
  const { error } = await params.supabase
    .from("thread_members")
    .update({ role: params.role })
    .eq("thread_id", params.threadId)
    .eq("user_id", params.targetUserId);

  if (error) {
    throw new Error("Không thể thay đổi vai trò thành viên.");
  }
}

export async function removeGroupMember(params: {
  supabase: TypedSupabaseClient;
  threadId: string;
  targetUserId: string;
}): Promise<void> {
  const { error } = await params.supabase
    .from("thread_members")
    .update({ left_at: new Date().toISOString() })
    .eq("thread_id", params.threadId)
    .eq("user_id", params.targetUserId);

  if (error) {
    throw new Error("Không thể xóa thành viên khỏi nhóm.");
  }
}

export async function addGroupMemberViaRpc(params: {
  supabase: TypedSupabaseClient;
  threadId: string;
  targetUserId: string;
}): Promise<void> {
  const { error } = await params.supabase.rpc("add_group_member", {
    p_thread_id: params.threadId,
    p_user_id: params.targetUserId,
  });

  if (error) {
    if (error.message.toLowerCase().includes("block")) {
      throw new Error("Không thể thêm người dùng do thiết lập chặn.");
    }
    throw new Error("Không thể thêm thành viên vào nhóm.");
  }
}

export async function manageGroupInviteCode(params: {
  supabase: TypedSupabaseClient;
  threadId: string;
  action: "generate" | "revoke";
}): Promise<string | null> {
  const { data, error } = await params.supabase.rpc("generate_or_revoke_invite_code", {
    p_thread_id: params.threadId,
    p_action: params.action,
  });

  if (error) {
    throw new Error("Không thể cập nhật liên kết mời nhóm.");
  }

  return data ?? null;
}

export async function acceptMessageRequestViaRpc(
  supabase: TypedSupabaseClient,
  threadId: string,
): Promise<void> {
  const { error } = await supabase.rpc("accept_message_request", {
    p_thread_id: threadId,
  });

  if (error) {
    throw new Error("Không thể chấp nhận tin nhắn đang chờ.");
  }
}

export async function declineMessageRequestViaRpc(
  supabase: TypedSupabaseClient,
  threadId: string,
): Promise<void> {
  const { error } = await supabase.rpc("decline_message_request", {
    p_thread_id: threadId,
  });

  if (error) {
    throw new Error("Không thể xóa tin nhắn đang chờ.");
  }
}
