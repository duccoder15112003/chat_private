// SPDX-License-Identifier: MIT
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import type {
  AttachmentDeliveryType,
  AttachmentDTO,
  AttachmentResourceType,
  MessageItem,
  MessageReplyPreview,
  MessageType,
  PollDTO,
  PublicProfile,
  ReactionSummary,
  RequestStatus,
  ThemeId,
  ThreadMemberDTO,
  ThreadMemberRole,
  ThreadMemberSettingsDTO,
  ThreadReadStateDTO,
  ThreadSummary,
  ThreadType,
} from "@/types/domain";

type TypedSupabaseClient = SupabaseClient<Database>;

function parseThemeId(raw: string): ThemeId {
  switch (raw) {
    case "ocean":
    case "emerald":
    case "sunset":
    case "violet":
    case "graphite":
      return raw;
    default:
      return "classic";
  }
}

export async function fetchThreadSummaries(
  supabase: TypedSupabaseClient,
  currentUserId: string,
): Promise<ThreadSummary[]> {
  const { data: myMemberships, error: myMemError } = await supabase
    .from("thread_members")
    .select("thread_id")
    .eq("user_id", currentUserId)
    .is("left_at", null);

  if (myMemError || !myMemberships || myMemberships.length === 0) {
    return [];
  }

  const threadIds = myMemberships.map((m) => m.thread_id);

  const [threadsRes, membersRes, settingsRes, readStatesRes, recentMessagesRes] =
    await Promise.all([
      supabase
        .from("threads")
        .select("*")
        .in("id", threadIds)
        .order("last_message_at", { ascending: false }),
      supabase
        .from("thread_members")
        .select(
          "thread_id, user_id, nickname, role, added_by, joined_by_invite, joined_at, left_at, request_status, profiles!thread_members_user_id_fkey(id, username, display_name, avatar_url, bio)",
        )
        .in("thread_id", threadIds),
      supabase
        .from("thread_member_settings")
        .select("*")
        .eq("user_id", currentUserId)
        .in("thread_id", threadIds),
      supabase.from("thread_read_states").select("*").in("thread_id", threadIds),
      supabase
        .from("messages")
        .select("*")
        .in("thread_id", threadIds)
        .order("created_at", { ascending: false })
        .order("id", { ascending: false })
        .limit(Math.min(Math.max(threadIds.length * 15, 50), 500)),
    ]);

  if (threadsRes.error || !threadsRes.data) {
    return [];
  }

  const allUserIds = Array.from(
    new Set((membersRes.data ?? []).map((member) => member.user_id)),
  );
  const activityMap = new Map<string, string>();

  if (allUserIds.length > 0) {
    const { data: activities } = await supabase
      .from("user_activity")
      .select("user_id, last_active_at")
      .in("user_id", allUserIds);

    for (const row of activities ?? []) {
      activityMap.set(row.user_id, row.last_active_at);
    }
  }

  const membersByThread = new Map<string, ThreadMemberDTO[]>();
  for (const row of membersRes.data ?? []) {
    const profileRow = row.profiles;
    if (!profileRow) {
      continue;
    }
    const memberDto: ThreadMemberDTO = {
      threadId: row.thread_id,
      userId: row.user_id,
      nickname: row.nickname,
      role: (row.role === "admin" ? "admin" : "member") as ThreadMemberRole,
      addedBy: row.added_by,
      joinedByInvite: row.joined_by_invite,
      joinedAt: row.joined_at,
      leftAt: row.left_at,
      requestStatus: (row.request_status === "pending"
        ? "pending"
        : "accepted") as RequestStatus,
      profile: {
        id: profileRow.id,
        username: profileRow.username,
        displayName: profileRow.display_name,
        avatarUrl: profileRow.avatar_url,
        bio: profileRow.bio,
        lastActiveAt: activityMap.get(profileRow.id) ?? null,
      },
    };
    const existing = membersByThread.get(row.thread_id) ?? [];
    existing.push(memberDto);
    membersByThread.set(row.thread_id, existing);
  }

  const settingsByThread = new Map<string, ThreadMemberSettingsDTO>();
  for (const row of settingsRes.data ?? []) {
    settingsByThread.set(row.thread_id, {
      threadId: row.thread_id,
      userId: row.user_id,
      isMuted: row.is_muted,
      muteUntil: row.mute_until,
      isArchived: row.is_archived,
      markedUnread: row.marked_unread,
      clearedAt: row.cleared_at,
      readReceiptsEnabled: row.read_receipts_enabled,
    });
  }

  const readStatesByThread = new Map<string, ThreadReadStateDTO[]>();
  for (const row of readStatesRes.data ?? []) {
    const list = readStatesByThread.get(row.thread_id) ?? [];
    list.push({
      threadId: row.thread_id,
      userId: row.user_id,
      lastDeliveredMessageId: row.last_delivered_message_id,
      lastDeliveredAt: row.last_delivered_at,
      lastReadMessageId: row.last_read_message_id,
      lastReadAt: row.last_read_at,
    });
    readStatesByThread.set(row.thread_id, list);
  }

  const messagesByThread = new Map<
    string,
    Database["public"]["Tables"]["messages"]["Row"][]
  >();
  for (const row of recentMessagesRes.data ?? []) {
    const list = messagesByThread.get(row.thread_id) ?? [];
    list.push(row);
    messagesByThread.set(row.thread_id, list);
  }

  return threadsRes.data.map((threadRow) => {
    const members = membersByThread.get(threadRow.id) ?? [];
    const settings = settingsByThread.get(threadRow.id) ?? null;
    const readStates = readStatesByThread.get(threadRow.id) ?? [];
    const threadMessages = messagesByThread.get(threadRow.id) ?? [];
    const latestRaw = threadMessages[0] ?? null;

    const myReadState = readStates.find((rs) => rs.userId === currentUserId);
    const lastReadMs = myReadState?.lastReadAt
      ? new Date(myReadState.lastReadAt).getTime()
      : 0;

    let unreadCount = threadMessages.filter((msg) => {
      if (msg.sender_id === currentUserId) {
        return false;
      }
      return new Date(msg.created_at).getTime() > lastReadMs;
    }).length;

    if (settings?.markedUnread && unreadCount === 0) {
      unreadCount = 1;
    }

    const lastMessage: MessageItem | null = latestRaw
      ? {
          id: latestRaw.id,
          clientMessageId: latestRaw.client_message_id,
          threadId: latestRaw.thread_id,
          senderId: latestRaw.sender_id,
          type: latestRaw.type as MessageType,
          content: latestRaw.content,
          metadata: (latestRaw.metadata ?? {}) as Record<string, unknown>,
          replyToMessageId: latestRaw.reply_to_message_id,
          isUnsent: latestRaw.is_unsent,
          createdAt: latestRaw.created_at,
          updatedAt: latestRaw.updated_at,
          attachments: [],
          reactions: [],
          poll: null,
        }
      : null;

    return {
      id: threadRow.id,
      type: (threadRow.type === "group" ? "group" : "direct") as ThreadType,
      title: threadRow.title,
      avatarUrl: threadRow.avatar_url,
      themeId: parseThemeId(threadRow.theme_id),
      customEmoji: threadRow.custom_emoji,
      inviteCode: threadRow.invite_code,
      createdBy: threadRow.created_by,
      lastMessageAt: threadRow.last_message_at,
      createdAt: threadRow.created_at,
      updatedAt: threadRow.updated_at,
      members,
      settings,
      readStates,
      lastMessage,
      unreadCount,
    };
  });
}

export async function hydrateMessages(
  supabase: TypedSupabaseClient,
  rawMessages: Database["public"]["Tables"]["messages"]["Row"][],
  currentUserId: string,
  members: ThreadMemberDTO[],
): Promise<MessageItem[]> {
  if (rawMessages.length === 0) {
    return [];
  }

  const messageIds = rawMessages.map((m) => m.id);
  const replyIds = Array.from(
    new Set(
      rawMessages
        .map((m) => m.reply_to_message_id)
        .filter((id): id is string => Boolean(id)),
    ),
  );

  const memberNameMap = new Map<string, string>();
  const memberProfileMap = new Map<string, PublicProfile>();
  for (const m of members) {
    memberNameMap.set(m.userId, m.nickname?.trim() || m.profile.displayName);
    memberProfileMap.set(m.userId, m.profile);
  }

  const [attachmentsRes, reactionsRes, pollsRes, repliesRes] = await Promise.all([
    supabase.from("attachments").select("*").in("message_id", messageIds),
    supabase
      .from("reactions")
      .select(
        "message_id, user_id, emoji, profiles!reactions_user_id_fkey(id, username, display_name, avatar_url)",
      )
      .in("message_id", messageIds),
    supabase.from("polls").select("*").in("message_id", messageIds),
    replyIds.length > 0
      ? supabase
          .from("messages")
          .select("id, sender_id, type, content, is_unsent")
          .in("id", replyIds)
      : Promise.resolve({ data: [], error: null }),
  ]);

  const pollRows = pollsRes.data ?? [];
  const pollIds = pollRows.map((p) => p.id);

  let pollOptionsRows: Database["public"]["Tables"]["poll_options"]["Row"][] = [];
  let pollVotesRows: Database["public"]["Tables"]["poll_votes"]["Row"][] = [];

  if (pollIds.length > 0) {
    const [optionsRes, votesRes] = await Promise.all([
      supabase
        .from("poll_options")
        .select("*")
        .in("poll_id", pollIds)
        .order("position", { ascending: true }),
      supabase.from("poll_votes").select("*").in("poll_id", pollIds),
    ]);
    pollOptionsRows = optionsRes.data ?? [];
    pollVotesRows = votesRes.data ?? [];
  }

  const attachmentsByMsg = new Map<string, AttachmentDTO[]>();
  for (const row of attachmentsRes.data ?? []) {
    const list = attachmentsByMsg.get(row.message_id) ?? [];
    list.push({
      id: row.id,
      messageId: row.message_id,
      cloudinaryPublicId: row.cloudinary_public_id,
      resourceType: row.resource_type as AttachmentResourceType,
      deliveryType: row.delivery_type as AttachmentDeliveryType,
      format: row.format,
      fileName: row.file_name,
      mimeType: row.mime_type,
      sizeBytes: row.size_bytes,
      width: row.width,
      height: row.height,
      durationMs: row.duration_ms,
      createdAt: row.created_at,
    });
    attachmentsByMsg.set(row.message_id, list);
  }

  const reactionsByMsg = new Map<string, ReactionSummary[]>();
  const reactionGroups = new Map<string, Map<string, ReactionSummary>>();
  for (const row of reactionsRes.data ?? []) {
    let msgMap = reactionGroups.get(row.message_id);
    if (!msgMap) {
      msgMap = new Map<string, ReactionSummary>();
      reactionGroups.set(row.message_id, msgMap);
    }
    const existing = msgMap.get(row.emoji) ?? {
      emoji: row.emoji,
      count: 0,
      reactedByMe: false,
      users: [],
    };
    existing.count += 1;
    if (row.user_id === currentUserId) {
      existing.reactedByMe = true;
    }
    if (row.profiles) {
      existing.users.push({
        id: row.profiles.id,
        username: row.profiles.username,
        displayName: row.profiles.display_name,
        avatarUrl: row.profiles.avatar_url,
      });
    }
    msgMap.set(row.emoji, existing);
  }
  for (const [msgId, map] of reactionGroups.entries()) {
    reactionsByMsg.set(msgId, Array.from(map.values()));
  }

  const pollByMsg = new Map<string, PollDTO>();
  for (const poll of pollRows) {
    const options = pollOptionsRows.filter((opt) => opt.poll_id === poll.id);
    const votes = pollVotesRows.filter((vote) => vote.poll_id === poll.id);
    const optionDtos = options.map((opt) => {
      const optVotes = votes.filter((v) => v.option_id === opt.id);
      return {
        id: opt.id,
        pollId: opt.poll_id,
        text: opt.text,
        position: opt.position,
        voteCount: optVotes.length,
        votedByMe: optVotes.some((v) => v.user_id === currentUserId),
      };
    });
    pollByMsg.set(poll.message_id, {
      id: poll.id,
      messageId: poll.message_id,
      question: poll.question,
      allowsMultiple: poll.allows_multiple,
      totalVotes: votes.length,
      options: optionDtos,
      createdAt: poll.created_at,
    });
  }

  const replyPreviewMap = new Map<string, MessageReplyPreview>();
  for (const row of repliesRes.data ?? []) {
    replyPreviewMap.set(row.id, {
      id: row.id,
      senderId: row.sender_id,
      senderName: memberNameMap.get(row.sender_id) ?? "Người dùng",
      type: row.type as MessageType,
      content: row.content,
      isUnsent: row.is_unsent,
    });
  }

  return rawMessages.map((row) => ({
    id: row.id,
    clientMessageId: row.client_message_id,
    threadId: row.thread_id,
    senderId: row.sender_id,
    sender: memberProfileMap.get(row.sender_id),
    type: row.type as MessageType,
    content: row.content,
    metadata: (row.metadata ?? {}) as Record<string, unknown>,
    replyToMessageId: row.reply_to_message_id,
    replyTo: row.reply_to_message_id
      ? (replyPreviewMap.get(row.reply_to_message_id) ?? null)
      : null,
    isUnsent: row.is_unsent,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    deliveryStatus: row.sender_id === currentUserId ? "sent" : undefined,
    attachments: attachmentsByMsg.get(row.id) ?? [],
    reactions: reactionsByMsg.get(row.id) ?? [],
    poll: pollByMsg.get(row.id) ?? null,
  }));
}

export interface MessagesPageResult {
  messages: MessageItem[];
  hasMore: boolean;
  nextCursor: string | null;
}

export async function fetchMessagesPage(params: {
  supabase: TypedSupabaseClient;
  threadId: string;
  currentUserId: string;
  members: ThreadMemberDTO[];
  cursorCreatedAt?: string | null;
  limit?: number;
}): Promise<MessagesPageResult> {
  const limit = params.limit ?? 30;
  let query = params.supabase
    .from("messages")
    .select("*")
    .eq("thread_id", params.threadId)
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(limit + 1);

  if (params.cursorCreatedAt) {
    query = query.lt("created_at", params.cursorCreatedAt);
  }

  const { data, error } = await query;
  if (error || !data) {
    return { messages: [], hasMore: false, nextCursor: null };
  }

  const hasMore = data.length > limit;
  const pageRows = hasMore ? data.slice(0, limit) : data;
  const chronologicalRows = [...pageRows].reverse();
  const hydrated = await hydrateMessages(
    params.supabase,
    chronologicalRows,
    params.currentUserId,
    params.members,
  );

  return {
    messages: hydrated,
    hasMore,
    nextCursor: chronologicalRows[0]?.created_at ?? null,
  };
}

export async function fetchPinnedMessages(
  supabase: TypedSupabaseClient,
  threadId: string,
  currentUserId: string,
  members: ThreadMemberDTO[],
): Promise<MessageItem[]> {
  const { data: pins, error } = await supabase
    .from("pinned_messages")
    .select("message_id, pinned_at")
    .eq("thread_id", threadId)
    .order("pinned_at", { ascending: false });

  if (error || !pins || pins.length === 0) {
    return [];
  }

  const messageIds = pins.map((p) => p.message_id);
  const { data: messages } = await supabase
    .from("messages")
    .select("*")
    .in("id", messageIds)
    .eq("is_unsent", false);

  if (!messages || messages.length === 0) {
    return [];
  }

  return hydrateMessages(supabase, messages, currentUserId, members);
}

export async function fetchThreadMediaAndLinks(
  supabase: TypedSupabaseClient,
  threadId: string,
): Promise<{
  media: AttachmentDTO[];
  files: AttachmentDTO[];
  links: { messageId: string; url: string; createdAt: string }[];
}> {
  const { data: messages } = await supabase
    .from("messages")
    .select("id, type, content, created_at")
    .eq("thread_id", threadId)
    .eq("is_unsent", false)
    .order("created_at", { ascending: false })
    .limit(200);

  if (!messages || messages.length === 0) {
    return { media: [], files: [], links: [] };
  }

  const messageIds = messages.map((m) => m.id);
  const { data: attachments } = await supabase
    .from("attachments")
    .select("*")
    .in("message_id", messageIds)
    .order("created_at", { ascending: false });

  const media: AttachmentDTO[] = [];
  const files: AttachmentDTO[] = [];

  for (const row of attachments ?? []) {
    const dto: AttachmentDTO = {
      id: row.id,
      messageId: row.message_id,
      cloudinaryPublicId: row.cloudinary_public_id,
      resourceType: row.resource_type as AttachmentResourceType,
      deliveryType: row.delivery_type as AttachmentDeliveryType,
      format: row.format,
      fileName: row.file_name,
      mimeType: row.mime_type,
      sizeBytes: row.size_bytes,
      width: row.width,
      height: row.height,
      durationMs: row.duration_ms,
      createdAt: row.created_at,
    };

    if (
      dto.resourceType === "image" ||
      (dto.resourceType === "video" && dto.mimeType.startsWith("video/"))
    ) {
      media.push(dto);
    } else {
      files.push(dto);
    }
  }

  const links: { messageId: string; url: string; createdAt: string }[] = [];
  const urlRegex = /(https:\/\/[^\s<>"'`]+)/g;
  for (const msg of messages) {
    if (!msg.content) {
      continue;
    }
    for (const match of msg.content.matchAll(urlRegex)) {
      const cleaned = match[0].replace(/[),.;!?]+$/, "");
      try {
        const parsed = new URL(cleaned);
        if (parsed.protocol === "https:") {
          links.push({
            messageId: msg.id,
            url: cleaned,
            createdAt: msg.created_at,
          });
        }
      } catch {
        // Ignore malformed URLs
      }
    }
  }

  return { media, files, links };
}

export async function searchMessagesAcrossThreads(
  supabase: TypedSupabaseClient,
  threadIds: string[],
  query: string,
): Promise<
  {
    id: string;
    threadId: string;
    content: string;
    createdAt: string;
  }[]
> {
  const trimmed = query.trim();
  if (trimmed.length < 2 || threadIds.length === 0) {
    return [];
  }

  const limitedThreads = threadIds.slice(0, 15);
  const results = await Promise.all(
    limitedThreads.map((threadId) =>
      supabase.rpc("search_messages_in_thread", {
        p_thread_id: threadId,
        p_query: trimmed,
        p_limit: 5,
      }),
    ),
  );

  const hits: {
    id: string;
    threadId: string;
    content: string;
    createdAt: string;
  }[] = [];

  for (const res of results) {
    if (res.error || !res.data) {
      continue;
    }
    for (const row of res.data) {
      if (row.content) {
        hits.push({
          id: row.id,
          threadId: row.thread_id,
          content: row.content,
          createdAt: row.created_at,
        });
      }
    }
  }

  hits.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  return hits.slice(0, 20);
}
