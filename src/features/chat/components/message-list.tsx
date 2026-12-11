// SPDX-License-Identifier: MIT
"use client";

import * as React from "react";
import { useVirtualizer } from "@tanstack/react-virtual";
import { ArrowDown, Loader2, MessageSquareHeart } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import type { TypingUser } from "@/features/chat/hooks/use-chat-realtime";
import {
  formatMessageDateDivider,
  getMemberDisplayName,
} from "@/features/chat/utils/format";
import type {
  AttachmentDTO,
  MessageItem,
  ThreadMemberDTO,
  ThreadReadStateDTO,
} from "@/types/domain";
import { type ClusterPosition, MessageBubble } from "./message-bubble";

interface MessageListProps {
  messages: MessageItem[];
  currentUserId: string;
  isGroup: boolean;
  members: ThreadMemberDTO[];
  readStates: ThreadReadStateDTO[];
  pinnedMessageIds: Set<string>;
  typingUsers: TypingUser[];
  hasMore: boolean;
  isLoadingOlder: boolean;
  highlightedMessageId: string | null;
  focusMessageId?: string | null;
  onLoadOlder: () => void;
  onOpenLightbox: (attachment: AttachmentDTO) => void;
  onOpenReactionsModal: (message: MessageItem) => void;
  onReact: (message: MessageItem, emoji: string) => void;
  onReply: (message: MessageItem) => void;
  onUnsend: (message: MessageItem) => void;
  onHideForSelf: (message: MessageItem) => void;
  onForward: (message: MessageItem) => void;
  onTogglePin: (message: MessageItem) => void;
  onReport: (message: MessageItem) => void;
  onRetrySend: (message: MessageItem) => void;
  onPollVoted: () => void;
  onHighlightMessage: (messageId: string) => void;
}

const DIVIDER_GAP_MS = 15 * 60 * 1000;
const CLUSTER_GAP_MS = 5 * 60 * 1000;

export function MessageList({
  messages,
  currentUserId,
  isGroup,
  members,
  readStates,
  pinnedMessageIds,
  typingUsers,
  hasMore,
  isLoadingOlder,
  highlightedMessageId,
  focusMessageId,
  onLoadOlder,
  onOpenLightbox,
  onOpenReactionsModal,
  onReact,
  onReply,
  onUnsend,
  onHideForSelf,
  onForward,
  onTogglePin,
  onReport,
  onRetrySend,
  onPollVoted,
  onHighlightMessage,
}: MessageListProps) {
  const scrollParentRef = React.useRef<HTMLDivElement>(null);
  const [isAtBottom, setIsAtBottom] = React.useState(true);
  const [hasNewUnreadWhileScrolled, setHasNewUnreadWhileScrolled] = React.useState(false);
  const prevTailIdRef = React.useRef<string | null>(
    messages[messages.length - 1]?.id ?? null,
  );

  const memberMap = React.useMemo(() => {
    const map = new Map<string, ThreadMemberDTO>();
    for (const m of members) {
      map.set(m.userId, m);
    }
    return map;
  }, [members]);

  const rowVirtualizer = useVirtualizer({
    count: messages.length,
    getScrollElement: () => scrollParentRef.current,
    estimateSize: () => 76,
    overscan: 8,
  });

  const scrollToBottom = React.useCallback(
    (behavior: "auto" | "smooth" = "smooth") => {
      if (messages.length === 0) {
        return;
      }
      rowVirtualizer.scrollToIndex(messages.length - 1, { align: "end", behavior });
      setHasNewUnreadWhileScrolled(false);
    },
    [messages.length, rowVirtualizer],
  );

  React.useEffect(() => {
    const lastMsg = messages[messages.length - 1];
    const tailId = lastMsg?.id ?? null;

    if (tailId && tailId !== prevTailIdRef.current) {
      if (isAtBottom || lastMsg?.senderId === currentUserId) {
        window.requestAnimationFrame(() => scrollToBottom("auto"));
      } else {
        setHasNewUnreadWhileScrolled(true);
      }
    }
    prevTailIdRef.current = tailId;
  }, [messages, isAtBottom, currentUserId, scrollToBottom]);

  const scrollToMessageId = React.useCallback(
    (targetId: string) => {
      const idx = messages.findIndex((m) => m.id === targetId);
      if (idx >= 0) {
        rowVirtualizer.scrollToIndex(idx, { align: "center", behavior: "smooth" });
        onHighlightMessage(targetId);
      } else {
        toast.info("Tin nhắn gốc ở xa hơn, hãy cuộn lên để tải thêm lịch sử.");
      }
    },
    [messages, rowVirtualizer, onHighlightMessage],
  );

  React.useEffect(() => {
    if (focusMessageId) {
      scrollToMessageId(focusMessageId);
    }
  }, [focusMessageId, scrollToMessageId]);

  const handleScroll = () => {
    const el = scrollParentRef.current;
    if (!el) {
      return;
    }
    const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 120;
    setIsAtBottom(nearBottom);
    if (nearBottom) {
      setHasNewUnreadWhileScrolled(false);
    }
    if (el.scrollTop < 80 && hasMore && !isLoadingOlder) {
      onLoadOlder();
    }
  };

  const lastOwnMessageIndex = React.useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i -= 1) {
      if (messages[i]!.senderId === currentUserId) {
        return i;
      }
    }
    return -1;
  }, [messages, currentUserId]);

  if (messages.length === 0) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center px-6 text-center">
        <div className="mb-3 flex size-14 items-center justify-center rounded-full bg-primary/10 text-primary">
          <MessageSquareHeart className="size-7" aria-hidden="true" />
        </div>
        <p className="text-base font-semibold text-foreground">Bắt đầu cuộc trò chuyện</p>
        <p className="mt-1 max-w-xs text-sm text-muted-foreground">
          Hãy gửi lời chào hoặc một biểu tượng cảm xúc để mở đầu cuộc trò chuyện này.
        </p>
      </div>
    );
  }

  return (
    <div className="relative flex-1 overflow-hidden">
      <div
        ref={scrollParentRef}
        onScroll={handleScroll}
        className="h-full overflow-y-auto py-3"
      >
        {isLoadingOlder ? (
          <div className="flex items-center justify-center gap-2 py-2 text-xs text-muted-foreground">
            <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
            <span>Đang tải tin nhắn cũ hơn...</span>
          </div>
        ) : hasMore ? (
          <div className="flex justify-center py-2">
            <Button variant="ghost" size="sm" onClick={onLoadOlder} className="text-xs">
              Tải tin nhắn cũ hơn
            </Button>
          </div>
        ) : null}

        <div
          style={{
            height: `${rowVirtualizer.getTotalSize()}px`,
            width: "100%",
            position: "relative",
          }}
        >
          {rowVirtualizer.getVirtualItems().map((virtualRow) => {
            const index = virtualRow.index;
            const msg = messages[index]!;
            const prev = index > 0 ? messages[index - 1] : undefined;
            const next = index < messages.length - 1 ? messages[index + 1] : undefined;

            const currMs = new Date(msg.createdAt).getTime();
            const prevMs = prev ? new Date(prev.createdAt).getTime() : 0;
            const nextMs = next ? new Date(next.createdAt).getTime() : 0;

            const showDateDivider = !prev || currMs - prevMs > DIVIDER_GAP_MS;

            const sameAsPrev =
              Boolean(prev) &&
              prev!.type !== "system" &&
              msg.type !== "system" &&
              prev!.senderId === msg.senderId &&
              currMs - prevMs <= CLUSTER_GAP_MS &&
              !showDateDivider;

            const sameAsNext =
              Boolean(next) &&
              next!.type !== "system" &&
              msg.type !== "system" &&
              next!.senderId === msg.senderId &&
              nextMs - currMs <= CLUSTER_GAP_MS;

            let clusterPosition: ClusterPosition = "single";
            if (sameAsPrev && sameAsNext) clusterPosition = "middle";
            else if (sameAsPrev) clusterPosition = "last";
            else if (sameAsNext) clusterPosition = "first";

            const senderMember = memberMap.get(msg.senderId);
            const senderDisplayName = getMemberDisplayName(senderMember);
            const senderAvatarUrl = senderMember?.profile.avatarUrl ?? null;

            let computedDelivery = msg.deliveryStatus;
            const readByAvatars: {
              id: string;
              displayName: string;
              avatarUrl: string | null;
            }[] = [];

            if (
              msg.senderId === currentUserId &&
              msg.deliveryStatus !== "sending" &&
              msg.deliveryStatus !== "failed"
            ) {
              for (const rs of readStates) {
                if (rs.userId === currentUserId) continue;
                if (rs.lastReadAt && new Date(rs.lastReadAt).getTime() >= currMs) {
                  const reader = memberMap.get(rs.userId);
                  if (reader) {
                    readByAvatars.push({
                      id: reader.userId,
                      displayName: getMemberDisplayName(reader),
                      avatarUrl: reader.profile.avatarUrl,
                    });
                  }
                }
              }

              if (readByAvatars.length > 0) {
                computedDelivery = "read";
              } else if (
                readStates.some(
                  (rs) =>
                    rs.userId !== currentUserId &&
                    rs.lastDeliveredAt &&
                    new Date(rs.lastDeliveredAt).getTime() >= currMs,
                )
              ) {
                computedDelivery = "delivered";
              } else {
                computedDelivery = index === lastOwnMessageIndex ? "sent" : undefined;
              }

              if (index !== lastOwnMessageIndex && computedDelivery !== "read") {
                computedDelivery = undefined;
              }
            }

            const hydratedMsg: MessageItem = {
              ...msg,
              deliveryStatus: computedDelivery,
            };

            return (
              <div
                key={msg.clientMessageId || msg.id}
                data-index={index}
                ref={rowVirtualizer.measureElement}
                style={{
                  position: "absolute",
                  top: 0,
                  left: 0,
                  width: "100%",
                  transform: `translateY(${virtualRow.start}px)`,
                }}
              >
                {showDateDivider ? (
                  <div className="my-3 flex justify-center">
                    <span className="rounded-full bg-muted/70 px-3 py-0.5 text-[11px] font-medium text-muted-foreground">
                      {formatMessageDateDivider(msg.createdAt)}
                    </span>
                  </div>
                ) : null}

                <MessageBubble
                  message={hydratedMsg}
                  currentUserId={currentUserId}
                  isGroup={isGroup}
                  clusterPosition={clusterPosition}
                  isPinned={pinnedMessageIds.has(msg.id)}
                  isHighlighted={highlightedMessageId === msg.id}
                  senderDisplayName={senderDisplayName}
                  senderAvatarUrl={senderAvatarUrl}
                  readByAvatars={index === lastOwnMessageIndex ? readByAvatars : []}
                  onScrollToMessage={scrollToMessageId}
                  onOpenLightbox={onOpenLightbox}
                  onOpenReactionsModal={onOpenReactionsModal}
                  onReact={onReact}
                  onReply={onReply}
                  onUnsend={onUnsend}
                  onHideForSelf={onHideForSelf}
                  onForward={onForward}
                  onTogglePin={onTogglePin}
                  onReport={onReport}
                  onRetrySend={onRetrySend}
                  onPollVoted={onPollVoted}
                />
              </div>
            );
          })}
        </div>

        {typingUsers.length > 0 ? (
          <div className="flex items-center gap-2 px-4 py-2 text-xs text-muted-foreground">
            <span className="inline-flex gap-1 rounded-full bg-muted px-3 py-1.5">
              <span className="size-1.5 animate-bounce rounded-full bg-muted-foreground" />
              <span className="size-1.5 animate-bounce rounded-full bg-muted-foreground [animation-delay:120ms]" />
              <span className="size-1.5 animate-bounce rounded-full bg-muted-foreground [animation-delay:240ms]" />
            </span>
            <span>{typingUsers.map((u) => u.displayName).join(", ")} đang nhập...</span>
          </div>
        ) : null}
      </div>

      {!isAtBottom || hasNewUnreadWhileScrolled ? (
        <Button
          type="button"
          size="sm"
          onClick={() => scrollToBottom("smooth")}
          aria-label="Nhảy xuống cuối cuộc trò chuyện"
          className="absolute right-4 bottom-4 z-20 rounded-full shadow-lg"
        >
          <ArrowDown className="size-4" aria-hidden="true" />
          <span>{hasNewUnreadWhileScrolled ? "Tin nhắn mới" : "Nhảy xuống cuối"}</span>
        </Button>
      ) : null}
    </div>
  );
}
