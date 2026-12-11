// SPDX-License-Identifier: MIT
"use client";

import * as React from "react";
import { Download, FileText, Pin, RotateCw } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  formatMessageTimestamp,
  getAttachmentSrc,
  parseSafeTextSegments,
} from "@/features/chat/utils/format";
import { cn, formatFileSize, getInitials } from "@/lib/utils";
import type { AttachmentDTO, MessageItem } from "@/types/domain";
import { MessageActions } from "./message-actions";
import { PollCard } from "./poll-card";

export type ClusterPosition = "single" | "first" | "middle" | "last";

interface MessageBubbleProps {
  message: MessageItem;
  currentUserId: string;
  isGroup: boolean;
  clusterPosition: ClusterPosition;
  isPinned: boolean;
  isHighlighted: boolean;
  senderDisplayName: string;
  senderAvatarUrl: string | null;
  readByAvatars?: { id: string; displayName: string; avatarUrl: string | null }[];
  onScrollToMessage: (messageId: string) => void;
  onOpenLightbox: (attachment: AttachmentDTO) => void;
  onOpenReactionsModal: (message: MessageItem) => void;
  onReact: (message: MessageItem, emoji: string) => void;
  onReply: (message: MessageItem) => void;
  onUnsend: (message: MessageItem) => void;
  onHideForSelf: (message: MessageItem) => void;
  onForward: (message: MessageItem) => void;
  onTogglePin: (message: MessageItem) => void;
  onReport: (message: MessageItem) => void;
  onRetrySend?: (message: MessageItem) => void;
  onPollVoted: () => void;
}

function getBubbleRadiusClass(isOwn: boolean, pos: ClusterPosition): string {
  if (pos === "single") {
    return "rounded-[18px]";
  }
  if (isOwn) {
    if (pos === "first") return "rounded-[18px] rounded-br-[6px]";
    if (pos === "middle") return "rounded-l-[18px] rounded-r-[6px]";
    return "rounded-[18px] rounded-tr-[6px]";
  }
  if (pos === "first") return "rounded-[18px] rounded-bl-[6px]";
  if (pos === "middle") return "rounded-r-[18px] rounded-l-[6px]";
  return "rounded-[18px] rounded-tl-[6px]";
}

function getDeliveryLabel(status: MessageItem["deliveryStatus"]): string | null {
  switch (status) {
    case "sending":
      return "Đang gửi";
    case "sent":
      return "Đã gửi";
    case "delivered":
      return "Đã nhận";
    case "read":
      return "Đã xem";
    case "failed":
      return "Gửi thất bại";
    default:
      return null;
  }
}

export function MessageBubble({
  message,
  currentUserId,
  isGroup,
  clusterPosition,
  isPinned,
  isHighlighted,
  senderDisplayName,
  senderAvatarUrl,
  readByAvatars = [],
  onScrollToMessage,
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
}: MessageBubbleProps) {
  const [longPressMenuOpen, setLongPressMenuOpen] = React.useState(false);
  const longPressTimerRef = React.useRef<number | null>(null);

  if (message.type === "system") {
    return (
      <div className="my-2 flex justify-center px-4">
        <span className="rounded-full bg-muted/80 px-3 py-1 text-center text-xs text-muted-foreground">
          {message.content}
        </span>
      </div>
    );
  }

  const isOwn = message.senderId === currentUserId;
  const showAvatar =
    !isOwn && (clusterPosition === "single" || clusterPosition === "last");
  const showSenderName =
    !isOwn && isGroup && (clusterPosition === "single" || clusterPosition === "first");

  const handleTouchStart = () => {
    longPressTimerRef.current = window.setTimeout(() => {
      setLongPressMenuOpen(true);
    }, 500);
  };

  const clearLongPress = () => {
    if (longPressTimerRef.current) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  const renderContent = () => {
    if (message.isUnsent) {
      return (
        <div
          className={cn(
            "border border-border bg-background/70 px-3.5 py-2 text-sm italic text-muted-foreground",
            getBubbleRadiusClass(isOwn, clusterPosition),
          )}
        >
          {isOwn ? "Bạn đã thu hồi một tin nhắn" : "Tin nhắn đã được thu hồi"}
        </div>
      );
    }

    if (message.type === "emoji") {
      return (
        <div
          className="px-1 py-0.5 text-4xl leading-none select-text"
          title={formatMessageTimestamp(message.createdAt)}
        >
          {message.content}
        </div>
      );
    }

    if (message.type === "sticker") {
      const stickerUrl =
        typeof message.metadata.url === "string" ? message.metadata.url : null;
      const stickerLabel =
        typeof message.metadata.label === "string" ? message.metadata.label : "Nhãn dán";
      return stickerUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={stickerUrl}
          alt={stickerLabel}
          className="size-28 object-contain"
          loading="lazy"
        />
      ) : null;
    }

    if (message.type === "gif") {
      const gifUrl =
        typeof message.metadata.gifUrl === "string" ? message.metadata.gifUrl : null;
      const title =
        typeof message.metadata.title === "string" ? message.metadata.title : "GIF";
      return gifUrl ? (
        <div className="overflow-hidden rounded-2xl border border-border bg-muted">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={gifUrl}
            alt={title}
            className="max-h-60 w-auto max-w-64 object-cover"
            loading="lazy"
          />
        </div>
      ) : null;
    }

    if (message.type === "poll" && message.poll) {
      return (
        <PollCard
          poll={message.poll}
          currentUserId={currentUserId}
          onVoted={onPollVoted}
        />
      );
    }

    const radiusClass = getBubbleRadiusClass(isOwn, clusterPosition);

    return (
      <div className="space-y-1.5">
        {message.attachments.length > 0 ? (
          <div className="flex flex-col gap-1.5">
            {message.attachments.map((att) => {
              const src = getAttachmentSrc(att);
              if (att.resourceType === "image") {
                return (
                  <button
                    key={att.id}
                    type="button"
                    onClick={() => onOpenLightbox(att)}
                    className="overflow-hidden rounded-2xl border border-border bg-muted text-left transition-opacity hover:opacity-95"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={src}
                      alt={att.fileName}
                      className="max-h-72 w-auto max-w-xs object-cover"
                      loading="lazy"
                    />
                  </button>
                );
              }
              if (att.resourceType === "video" && att.mimeType.startsWith("video/")) {
                return (
                  <div
                    key={att.id}
                    className="overflow-hidden rounded-2xl border border-border bg-black"
                  >
                    <video
                      src={src}
                      controls
                      preload="metadata"
                      className="max-h-72 max-w-xs"
                    />
                  </div>
                );
              }
              if (att.resourceType === "video" || att.mimeType.startsWith("audio/")) {
                return (
                  <div
                    key={att.id}
                    className="rounded-2xl border border-border bg-card px-3 py-2 shadow-xs"
                  >
                    <audio controls src={src} className="h-9 w-56 max-w-full" />
                  </div>
                );
              }
              return (
                <a
                  key={att.id}
                  href={`/api/cloudinary/asset?attachmentId=${encodeURIComponent(att.id)}&redirect=1`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={cn(
                    "flex items-center gap-3 border border-border bg-card px-3.5 py-2.5 text-card-foreground shadow-xs transition-colors hover:bg-muted",
                    radiusClass,
                  )}
                >
                  <FileText className="size-5 shrink-0 text-primary" aria-hidden="true" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{att.fileName}</p>
                    <p className="text-xs text-muted-foreground">
                      {formatFileSize(att.sizeBytes)}
                    </p>
                  </div>
                  <Download
                    className="size-4 shrink-0 text-muted-foreground"
                    aria-hidden="true"
                  />
                </a>
              );
            })}
          </div>
        ) : null}

        {message.content ? (
          <div
            title={formatMessageTimestamp(message.createdAt)}
            className={cn(
              "max-w-xs px-3.5 py-2 text-sm leading-relaxed break-words whitespace-pre-wrap sm:max-w-md",
              radiusClass,
              isOwn
                ? "bg-bubble-out text-bubble-out-fg"
                : "bg-bubble-in text-bubble-in-fg",
            )}
          >
            {parseSafeTextSegments(message.content).map((seg, idx) =>
              seg.type === "link" ? (
                <a
                  key={idx}
                  href={seg.value}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={cn(
                    "underline underline-offset-2",
                    isOwn ? "text-bubble-out-fg" : "text-primary",
                  )}
                >
                  {seg.value}
                </a>
              ) : (
                <React.Fragment key={idx}>{seg.value}</React.Fragment>
              ),
            )}
          </div>
        ) : null}
      </div>
    );
  };

  const deliveryLabel = isOwn ? getDeliveryLabel(message.deliveryStatus) : null;

  return (
    <div
      id={`msg-${message.id}`}
      onTouchStart={handleTouchStart}
      onTouchEnd={clearLongPress}
      onTouchMove={clearLongPress}
      className={cn(
        "group flex flex-col px-3 py-0.5 transition-colors sm:px-4",
        isHighlighted && "bg-primary/10",
      )}
    >
      {showSenderName ? (
        <span className="mb-1 ml-10 text-xs font-medium text-muted-foreground">
          {senderDisplayName}
        </span>
      ) : null}

      <div
        className={cn("flex items-end gap-2", isOwn ? "flex-row-reverse" : "flex-row")}
      >
        {!isOwn ? (
          <div className="w-8 shrink-0">
            {showAvatar ? (
              <Avatar className="size-8">
                <AvatarImage src={senderAvatarUrl ?? undefined} alt={senderDisplayName} />
                <AvatarFallback className="text-[11px]">
                  {getInitials(senderDisplayName)}
                </AvatarFallback>
              </Avatar>
            ) : null}
          </div>
        ) : null}

        <div
          className={cn("flex max-w-[80%] flex-col", isOwn ? "items-end" : "items-start")}
        >
          {message.replyTo ? (
            <button
              type="button"
              onClick={() => onScrollToMessage(message.replyTo!.id)}
              className="mb-1 max-w-xs rounded-xl border border-border bg-muted/70 px-3 py-1.5 text-left text-xs transition-colors hover:bg-muted"
            >
              <p className="font-semibold text-foreground">
                Trả lời {message.replyTo.senderName}
              </p>
              <p className="truncate text-muted-foreground">
                {message.replyTo.isUnsent
                  ? "Tin nhắn đã thu hồi"
                  : message.replyTo.content || "Tệp đính kèm"}
              </p>
            </button>
          ) : null}

          <div className="relative flex items-center gap-1.5">
            {isOwn ? (
              <MessageActions
                message={message}
                isOwn={isOwn}
                isPinned={isPinned}
                forceOpenMenu={longPressMenuOpen}
                onCloseForceMenu={() => setLongPressMenuOpen(false)}
                onReact={(emoji) => onReact(message, emoji)}
                onReply={() => onReply(message)}
                onUnsend={() => onUnsend(message)}
                onHideForSelf={() => onHideForSelf(message)}
                onForward={() => onForward(message)}
                onTogglePin={() => onTogglePin(message)}
                onReport={() => onReport(message)}
              />
            ) : null}

            <div className="relative">
              {isPinned && !message.isUnsent ? (
                <span
                  aria-label="Tin nhắn đã ghim"
                  className="mb-0.5 inline-flex items-center gap-1 text-[11px] font-medium text-muted-foreground"
                >
                  <Pin className="size-3" aria-hidden="true" />
                  <span>Đã ghim</span>
                </span>
              ) : null}
              {renderContent()}
            </div>

            {!isOwn ? (
              <MessageActions
                message={message}
                isOwn={isOwn}
                isPinned={isPinned}
                forceOpenMenu={longPressMenuOpen}
                onCloseForceMenu={() => setLongPressMenuOpen(false)}
                onReact={(emoji) => onReact(message, emoji)}
                onReply={() => onReply(message)}
                onUnsend={() => onUnsend(message)}
                onHideForSelf={() => onHideForSelf(message)}
                onForward={() => onForward(message)}
                onTogglePin={() => onTogglePin(message)}
                onReport={() => onReport(message)}
              />
            ) : null}
          </div>

          {message.reactions.length > 0 && !message.isUnsent ? (
            <button
              type="button"
              onClick={() => onOpenReactionsModal(message)}
              aria-label="Xem danh sách cảm xúc"
              className="mt-1 flex flex-wrap items-center gap-1 rounded-full border border-border bg-card px-2 py-0.5 text-xs shadow-xs hover:bg-muted"
            >
              {message.reactions.map((r) => (
                <span key={r.emoji} className="inline-flex items-center gap-0.5">
                  <span>{r.emoji}</span>
                  {r.count > 1 ? (
                    <span className="text-[11px] text-muted-foreground">{r.count}</span>
                  ) : null}
                </span>
              ))}
            </button>
          ) : null}

          {isOwn && message.deliveryStatus === "failed" && onRetrySend ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => onRetrySend(message)}
              className="mt-1 h-7 px-2 text-xs text-destructive hover:text-destructive"
            >
              <RotateCw className="size-3" aria-hidden="true" />
              <span>Gửi lại</span>
            </Button>
          ) : deliveryLabel ? (
            <div className="mt-0.5 flex items-center gap-1 text-[11px] text-muted-foreground">
              <span>{deliveryLabel}</span>
              {readByAvatars.length > 0 ? (
                <span className="inline-flex -space-x-1">
                  {readByAvatars.slice(0, 4).map((reader) => (
                    <Avatar key={reader.id} className="size-3.5 border border-background">
                      <AvatarImage
                        src={reader.avatarUrl ?? undefined}
                        alt={reader.displayName}
                      />
                      <AvatarFallback className="text-[7px]">
                        {getInitials(reader.displayName)}
                      </AvatarFallback>
                    </Avatar>
                  ))}
                </span>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
