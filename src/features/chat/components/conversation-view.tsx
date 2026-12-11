// SPDX-License-Identifier: MIT
"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ShieldAlert } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  acceptMessageRequestViaRpc,
  declineMessageRequestViaRpc,
  hideMessageForSelf,
  markThreadAsRead,
  sendMessageViaApi,
  toggleMessageReaction,
  togglePinMessage,
  unsendMessageViaApi,
} from "@/features/chat/api/mutations";
import { fetchMessagesPage, fetchPinnedMessages } from "@/features/chat/api/queries";
import { useThreadRealtime } from "@/features/chat/hooks/use-chat-realtime";
import { useChatShell } from "@/features/chat/hooks/use-chat-shell";
import { getOtherDirectMember } from "@/features/chat/utils/format";
import { blockUserAction, unblockUserAction } from "@/features/contacts/actions";
import { FriendActionButton } from "@/features/contacts/components/friend-action-button";
import { useFriendsOverview } from "@/features/contacts/hooks/use-friends-overview";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import type {
  AttachmentDTO,
  MessageItem,
  MessageType,
  ThreadSummary,
} from "@/types/domain";
import { Composer } from "./composer";
import { ConversationHeader } from "./conversation-header";
import { ForwardDialog } from "./forward-dialog";
import { MediaLightbox } from "./media-lightbox";
import { MessageList } from "./message-list";
import { ReactionDetailsDialog } from "./reaction-details-dialog";
import { ReportDialog } from "./report-dialog";
import { RightSidebar } from "./right-sidebar";

interface ConversationViewProps {
  initialThread: ThreadSummary;
  initialMessages: MessageItem[];
  initialHasMore: boolean;
  initialNextCursor: string | null;
  initialPinnedMessages: MessageItem[];
  initialIsBlockedByMe: boolean;
  initialIsBlockedByOther: boolean;
  focusMessageId?: string | null;
}

export function ConversationView({
  initialThread,
  initialMessages,
  initialHasMore,
  initialNextCursor,
  initialPinnedMessages,
  initialIsBlockedByMe,
  initialIsBlockedByOther,
  focusMessageId,
}: ConversationViewProps) {
  const router = useRouter();
  const supabase = React.useMemo(() => createBrowserSupabaseClient(), []);
  const queryClient = useQueryClient();

  const {
    currentUser,
    preferences,
    threads,
    refetchThreads,
    setActiveThreadId,
    rightSidebarOpen,
    setRightSidebarOpen,
    onlineUserIds,
  } = useChatShell();
  const { getRelationship, refetchOverview } = useFriendsOverview(currentUser.id);

  const thread = React.useMemo(
    () => threads.find((t) => t.id === initialThread.id) ?? initialThread,
    [threads, initialThread],
  );

  const [olderMessages, setOlderMessages] = React.useState<MessageItem[]>([]);
  const [optimisticMessages, setOptimisticMessages] = React.useState<MessageItem[]>([]);
  const [unsentIds, setUnsentIds] = React.useState<Set<string>>(() => new Set());
  const [hiddenIds, setHiddenIds] = React.useState<Set<string>>(() => new Set());
  const [hasMore, setHasMore] = React.useState(initialHasMore);
  const [nextCursor, setNextCursor] = React.useState<string | null>(initialNextCursor);
  const [isLoadingOlder, setIsLoadingOlder] = React.useState(false);

  const [isBlockedByMe, setIsBlockedByMe] = React.useState(initialIsBlockedByMe);
  const [isBlockedByOther] = React.useState(initialIsBlockedByOther);
  const [replyTo, setReplyTo] = React.useState<MessageItem | null>(null);
  const [manualHighlightedMsgId, setManualHighlightedMsgId] = React.useState<
    string | null
  >(null);
  const highlightedMsgId = manualHighlightedMsgId ?? focusMessageId ?? null;

  const [lightboxAttachment, setLightboxAttachment] =
    React.useState<AttachmentDTO | null>(null);
  const [reactionModalMessage, setReactionModalMessage] =
    React.useState<MessageItem | null>(null);
  const [forwardMessageId, setForwardMessageId] = React.useState<string | null>(null);
  const [reportMessage, setReportMessage] = React.useState<MessageItem | null>(null);

  React.useEffect(() => {
    setActiveThreadId(thread.id);
    return () => setActiveThreadId(null);
  }, [thread.id, setActiveThreadId]);

  const messagesQuery = useQuery({
    queryKey: ["messages", thread.id],
    queryFn: () =>
      fetchMessagesPage({
        supabase,
        threadId: thread.id,
        currentUserId: currentUser.id,
        members: thread.members,
        limit: 30,
      }),
    initialData: {
      messages: initialMessages,
      hasMore: initialHasMore,
      nextCursor: initialNextCursor,
    },
    staleTime: 10_000,
  });

  const messages = React.useMemo(() => {
    const serverMessages = messagesQuery.data?.messages ?? initialMessages;
    const serverClientIds = new Set(serverMessages.map((m) => m.clientMessageId));
    const pending = optimisticMessages.filter(
      (m) => !serverClientIds.has(m.clientMessageId),
    );

    const deduped = new Map<string, MessageItem>();
    for (const item of [...olderMessages, ...serverMessages, ...pending]) {
      if (hiddenIds.has(item.id)) {
        continue;
      }
      const nextItem = unsentIds.has(item.id)
        ? { ...item, isUnsent: true, content: null, attachments: [] }
        : item;
      deduped.set(nextItem.clientMessageId || nextItem.id, nextItem);
    }

    return Array.from(deduped.values()).sort(
      (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
    );
  }, [
    messagesQuery.data,
    initialMessages,
    olderMessages,
    optimisticMessages,
    hiddenIds,
    unsentIds,
  ]);

  const pinnedQuery = useQuery({
    queryKey: ["pinned", thread.id],
    queryFn: () =>
      fetchPinnedMessages(supabase, thread.id, currentUser.id, thread.members),
    initialData: initialPinnedMessages,
    staleTime: 15_000,
  });

  const pinnedMessageIds = React.useMemo(
    () => new Set((pinnedQuery.data ?? []).map((m) => m.id)),
    [pinnedQuery.data],
  );

  const invalidateMessages = React.useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: ["messages", thread.id] });
  }, [queryClient, thread.id]);

  const invalidatePins = React.useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: ["pinned", thread.id] });
  }, [queryClient, thread.id]);

  const { typingUsers, sendTypingEvent } = useThreadRealtime({
    threadId: thread.id,
    onInvalidateMessages: invalidateMessages,
    onInvalidatePins: invalidatePins,
    onInvalidateThread: () => {
      void refetchThreads();
    },
  });

  const myMember = thread.members.find((m) => m.userId === currentUser.id);
  const isPendingRequest = myMember?.requestStatus === "pending";
  const otherDirect = getOtherDirectMember(thread, currentUser.id);
  const isBlocked = isBlockedByMe || isBlockedByOther;

  React.useEffect(() => {
    if (isPendingRequest || messages.length === 0) {
      return;
    }
    const lastServerMsg = [...messages]
      .reverse()
      .find((m) => m.deliveryStatus !== "sending" && m.deliveryStatus !== "failed");
    if (!lastServerMsg) {
      return;
    }
    const myRead = thread.readStates.find((rs) => rs.userId === currentUser.id);
    if (
      myRead?.lastReadMessageId === lastServerMsg.id &&
      !thread.settings?.markedUnread
    ) {
      return;
    }
    void markThreadAsRead({
      supabase,
      threadId: thread.id,
      userId: currentUser.id,
      lastMessageId: lastServerMsg.id,
    })
      .then(() => refetchThreads())
      .catch(() => undefined);
  }, [
    messages,
    isPendingRequest,
    supabase,
    thread.id,
    thread.readStates,
    thread.settings?.markedUnread,
    currentUser.id,
    refetchThreads,
  ]);

  const handleLoadOlder = async () => {
    if (!hasMore || isLoadingOlder || !nextCursor) {
      return;
    }
    setIsLoadingOlder(true);
    try {
      const page = await fetchMessagesPage({
        supabase,
        threadId: thread.id,
        currentUserId: currentUser.id,
        members: thread.members,
        cursorCreatedAt: nextCursor,
        limit: 30,
      });
      setHasMore(page.hasMore);
      setNextCursor(page.nextCursor);
      setOlderMessages((prev) => {
        const map = new Map<string, MessageItem>();
        for (const item of [...page.messages, ...prev]) {
          map.set(item.clientMessageId || item.id, item);
        }
        return Array.from(map.values()).sort(
          (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
        );
      });
    } finally {
      setIsLoadingOlder(false);
    }
  };

  const handleSendMessage = async (input: {
    type: Exclude<MessageType, "system">;
    content?: string | null;
    metadata?: Record<string, unknown>;
    replyToMessageId?: string | null;
    attachmentTokens?: string[];
    poll?: { question: string; allowsMultiple: boolean; options: string[] };
  }) => {
    const clientMessageId = crypto.randomUUID();
    const nowIso = new Date().toISOString();

    const optimistic: MessageItem = {
      id: clientMessageId,
      clientMessageId,
      threadId: thread.id,
      senderId: currentUser.id,
      sender: currentUser,
      type: input.type,
      content: input.content ?? null,
      metadata: { ...(input.metadata ?? {}), _retryPayload: input },
      replyToMessageId: input.replyToMessageId ?? null,
      replyTo: replyTo
        ? {
            id: replyTo.id,
            senderId: replyTo.senderId,
            senderName: replyTo.sender?.displayName ?? "Người dùng",
            type: replyTo.type,
            content: replyTo.content,
            isUnsent: replyTo.isUnsent,
          }
        : null,
      isUnsent: false,
      createdAt: nowIso,
      updatedAt: nowIso,
      deliveryStatus: "sending",
      attachments: [],
      reactions: [],
      poll: null,
    };

    setOptimisticMessages((prev) => [...prev, optimistic]);

    try {
      const created = await sendMessageViaApi({
        clientMessageId,
        threadId: thread.id,
        ...input,
      });
      setOptimisticMessages((prev) =>
        prev.map((m) =>
          m.clientMessageId === clientMessageId
            ? { ...created, sender: currentUser, deliveryStatus: "sent" }
            : m,
        ),
      );
      invalidateMessages();
      void refetchThreads();
    } catch (error) {
      setOptimisticMessages((prev) =>
        prev.map((m) =>
          m.clientMessageId === clientMessageId ? { ...m, deliveryStatus: "failed" } : m,
        ),
      );
      toast.error(error instanceof Error ? error.message : "Gửi tin nhắn thất bại.");
    }
  };

  const handleRetrySend = async (failedMsg: MessageItem) => {
    const retryPayload = failedMsg.metadata._retryPayload as
      | {
          type: Exclude<MessageType, "system">;
          content?: string | null;
          metadata?: Record<string, unknown>;
          replyToMessageId?: string | null;
          attachmentTokens?: string[];
          poll?: { question: string; allowsMultiple: boolean; options: string[] };
        }
      | undefined;

    if (!retryPayload) {
      return;
    }

    setOptimisticMessages((prev) =>
      prev.map((m) =>
        m.clientMessageId === failedMsg.clientMessageId
          ? { ...m, deliveryStatus: "sending" }
          : m,
      ),
    );

    try {
      const created = await sendMessageViaApi({
        clientMessageId: failedMsg.clientMessageId,
        threadId: thread.id,
        ...retryPayload,
      });
      setOptimisticMessages((prev) =>
        prev.map((m) =>
          m.clientMessageId === failedMsg.clientMessageId
            ? { ...created, sender: currentUser, deliveryStatus: "sent" }
            : m,
        ),
      );
      invalidateMessages();
    } catch (error) {
      setOptimisticMessages((prev) =>
        prev.map((m) =>
          m.clientMessageId === failedMsg.clientMessageId
            ? { ...m, deliveryStatus: "failed" }
            : m,
        ),
      );
      toast.error(error instanceof Error ? error.message : "Gửi lại thất bại.");
    }
  };

  const handleReact = async (message: MessageItem, emoji: string) => {
    const existingSame = message.reactions.some(
      (r) => r.emoji === emoji && r.reactedByMe,
    );
    try {
      await toggleMessageReaction({
        supabase,
        messageId: message.id,
        userId: currentUser.id,
        emoji,
        currentlyReactedWithSameEmoji: existingSame,
      });
      invalidateMessages();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Không thể thả cảm xúc.");
    }
  };

  const handleUnsend = async (message: MessageItem) => {
    try {
      await unsendMessageViaApi(message.id);
      setUnsentIds((prev) => new Set(prev).add(message.id));
      invalidateMessages();
      void refetchThreads();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Không thể thu hồi.");
    }
  };

  const handleHideForSelf = async (message: MessageItem) => {
    try {
      await hideMessageForSelf(supabase, message.id, currentUser.id);
      setHiddenIds((prev) => new Set(prev).add(message.id));
      void refetchThreads();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Không thể xóa tin nhắn.");
    }
  };

  const handleTogglePin = async (message: MessageItem) => {
    try {
      await togglePinMessage({
        supabase,
        threadId: thread.id,
        messageId: message.id,
        userId: currentUser.id,
        isPinned: pinnedMessageIds.has(message.id),
      });
      invalidatePins();
      toast.success(
        pinnedMessageIds.has(message.id) ? "Đã bỏ ghim tin nhắn." : "Đã ghim tin nhắn.",
      );
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Không thể ghim tin nhắn.");
    }
  };

  const handleAcceptRequest = async () => {
    try {
      await acceptMessageRequestViaRpc(supabase, thread.id);
      await refetchThreads();
      toast.success("Đã chấp nhận tin nhắn.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Không thể chấp nhận.");
    }
  };

  const handleDeclineRequest = async () => {
    try {
      await declineMessageRequestViaRpc(supabase, thread.id);
      await refetchThreads();
      router.push("/chat");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Không thể xóa yêu cầu.");
    }
  };

  const handleBlockRequestSender = async () => {
    if (!otherDirect) return;
    const res = await blockUserAction(otherDirect.userId);
    if (!res.ok) {
      toast.error(res.error ?? "Không thể chặn người dùng.");
      return;
    }
    setIsBlockedByMe(true);
    await refetchThreads();
    toast.success(`Đã chặn ${otherDirect.profile.displayName}.`);
  };

  const handleUnblock = async () => {
    if (!otherDirect) return;
    const res = await unblockUserAction(otherDirect.userId);
    if (!res.ok) {
      toast.error(res.error ?? "Không thể bỏ chặn.");
      return;
    }
    setIsBlockedByMe(false);
    await refetchThreads();
    toast.success(`Đã bỏ chặn ${otherDirect.profile.displayName}.`);
  };

  const handleHighlight = (messageId: string) => {
    setManualHighlightedMsgId(messageId);
    window.setTimeout(() => {
      setManualHighlightedMsgId((curr) => (curr === messageId ? null : curr));
    }, 2000);
  };

  return (
    <div className="relative flex h-full min-w-0 flex-1 overflow-hidden">
      <div
        data-chat-theme={thread.themeId}
        className="flex min-w-0 flex-1 flex-col bg-thread-surface"
      >
        <ConversationHeader
          thread={thread}
          currentUserId={currentUser.id}
          onlineUserIds={onlineUserIds}
          viewerActiveStatusEnabled={preferences.activeStatusEnabled}
          rightSidebarOpen={rightSidebarOpen}
          onToggleRightSidebar={() => setRightSidebarOpen((v) => !v)}
          disableCalls={isBlocked}
        />

        {isPendingRequest ? (
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-muted/70 px-4 py-3 text-sm">
            <p className="text-foreground">
              Người này không có trong danh bạ của bạn. Bạn muốn chấp nhận tin nhắn?
            </p>
            <div className="flex items-center gap-2">
              <Button size="sm" onClick={() => void handleAcceptRequest()}>
                Chấp nhận
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => void handleDeclineRequest()}
              >
                Xóa
              </Button>
              {otherDirect ? (
                <Button
                  variant="destructive"
                  size="sm"
                  onClick={() => void handleBlockRequestSender()}
                >
                  Chặn
                </Button>
              ) : null}
            </div>
          </div>
        ) : null}

        {!isBlocked &&
          !isPendingRequest &&
          thread.type === "direct" &&
          otherDirect &&
          (() => {
            const rel = getRelationship(otherDirect.userId);
            if (rel.relation === "friends" || rel.relation === "blocked") {
              return null;
            }
            const bannerText =
              rel.relation === "incoming_pending"
                ? `${otherDirect.profile.displayName} đã gửi lời mời kết bạn cho bạn.`
                : rel.relation === "outgoing_pending"
                  ? `Đã gửi lời mời kết bạn tới ${otherDirect.profile.displayName}.`
                  : `Bạn và ${otherDirect.profile.displayName} chưa là bạn bè.`;
            return (
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-muted/40 px-4 py-2 text-sm">
                <p className="text-xs text-muted-foreground sm:text-sm">{bannerText}</p>
                <FriendActionButton
                  targetUserId={otherDirect.userId}
                  targetDisplayName={otherDirect.profile.displayName}
                  status={rel}
                  compact
                  onChanged={async () => {
                    await Promise.all([refetchOverview(), refetchThreads()]);
                  }}
                />
              </div>
            );
          })()}

        {isBlocked ? (
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-destructive/10 px-4 py-2.5 text-sm text-destructive">
            <span className="flex items-center gap-2">
              <ShieldAlert className="size-4 shrink-0" aria-hidden="true" />
              <span>
                {isBlockedByMe
                  ? "Bạn đã chặn người dùng này. Hãy bỏ chặn để tiếp tục nhắn tin."
                  : "Bạn không thể gửi tin nhắn vào cuộc trò chuyện này."}
              </span>
            </span>
            {isBlockedByMe ? (
              <Button variant="outline" size="sm" onClick={() => void handleUnblock()}>
                Bỏ chặn
              </Button>
            ) : null}
          </div>
        ) : null}

        <MessageList
          messages={messages}
          currentUserId={currentUser.id}
          isGroup={thread.type === "group"}
          members={thread.members}
          readStates={thread.readStates}
          pinnedMessageIds={pinnedMessageIds}
          typingUsers={typingUsers}
          hasMore={hasMore}
          isLoadingOlder={isLoadingOlder}
          highlightedMessageId={highlightedMsgId}
          focusMessageId={focusMessageId}
          onLoadOlder={() => void handleLoadOlder()}
          onOpenLightbox={setLightboxAttachment}
          onOpenReactionsModal={setReactionModalMessage}
          onReact={(msg, emoji) => void handleReact(msg, emoji)}
          onReply={setReplyTo}
          onUnsend={(msg) => void handleUnsend(msg)}
          onHideForSelf={(msg) => void handleHideForSelf(msg)}
          onForward={(msg) => setForwardMessageId(msg.id)}
          onTogglePin={(msg) => void handleTogglePin(msg)}
          onReport={setReportMessage}
          onRetrySend={(msg) => void handleRetrySend(msg)}
          onPollVoted={invalidateMessages}
          onHighlightMessage={handleHighlight}
        />

        <Composer
          threadId={thread.id}
          isGroup={thread.type === "group"}
          customEmoji={thread.customEmoji}
          disabled={isBlocked}
          replyToMessage={replyTo}
          onCancelReply={() => setReplyTo(null)}
          onTypingChange={sendTypingEvent}
          onSendMessage={handleSendMessage}
        />
      </div>

      {rightSidebarOpen ? (
        <>
          <div
            aria-hidden="true"
            onClick={() => setRightSidebarOpen(false)}
            className="fixed inset-0 z-30 bg-foreground/30 backdrop-blur-[1px] min-[1200px]:hidden"
          />
          <div className="fixed inset-y-0 right-0 z-40 w-full max-w-full bg-card md:w-[320px] min-[1200px]:static min-[1200px]:z-auto min-[1200px]:w-[var(--info-sidebar-width)] min-[1200px]:shrink-0">
            <RightSidebar
              thread={thread}
              currentUserId={currentUser.id}
              pinnedMessages={pinnedQuery.data ?? []}
              onlineUserIds={onlineUserIds}
              viewerActiveStatusEnabled={preferences.activeStatusEnabled}
              onClose={() => setRightSidebarOpen(false)}
              onRefreshThread={refetchThreads}
              onSelectPinnedMessage={handleHighlight}
              onOpenLightbox={setLightboxAttachment}
            />
          </div>
        </>
      ) : null}

      <MediaLightbox
        attachment={lightboxAttachment}
        onClose={() => setLightboxAttachment(null)}
      />

      <ReactionDetailsDialog
        open={Boolean(reactionModalMessage)}
        onOpenChange={(open) => {
          if (!open) setReactionModalMessage(null);
        }}
        reactions={reactionModalMessage?.reactions ?? []}
      />

      <ForwardDialog
        open={Boolean(forwardMessageId)}
        onOpenChange={(open) => {
          if (!open) setForwardMessageId(null);
        }}
        sourceMessageId={forwardMessageId}
        threads={threads}
        currentUserId={currentUser.id}
      />

      {reportMessage ? (
        <ReportDialog
          open={Boolean(reportMessage)}
          onOpenChange={(open) => {
            if (!open) setReportMessage(null);
          }}
          targetType="message"
          targetId={reportMessage.id}
          targetLabel="tin nhắn này"
        />
      ) : null}
    </div>
  );
}
