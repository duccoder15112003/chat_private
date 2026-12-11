// SPDX-License-Identifier: MIT
"use client";

import * as React from "react";
import Link from "next/link";
import { VolumeX } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  formatMessagePreview,
  getOtherDirectMember,
  getThreadAvatarUrl,
  getThreadDisplayName,
  isThreadMutedNow,
  isUserRecentlyActive,
} from "@/features/chat/utils/format";
import { cn, formatRelativeTimeVi, getInitials } from "@/lib/utils";
import type { PublicProfile, ThreadSummary } from "@/types/domain";
import { ThreadContextMenu } from "./thread-context-menu";

interface ThreadListItemProps {
  thread: ThreadSummary;
  currentUserId: string;
  isActive: boolean;
  onlineUserIds: Set<string>;
  viewerActiveStatusEnabled: boolean;
  onRefreshThreads: () => Promise<void>;
  onOpenMute: (threadId: string) => void;
  onOpenReport: (thread: ThreadSummary) => void;
  onOpenProfile: (profile: PublicProfile) => void;
}

export function ThreadListItem({
  thread,
  currentUserId,
  isActive,
  onlineUserIds,
  viewerActiveStatusEnabled,
  onRefreshThreads,
  onOpenMute,
  onOpenReport,
  onOpenProfile,
}: ThreadListItemProps) {
  const title = getThreadDisplayName(thread, currentUserId);
  const avatarUrl = getThreadAvatarUrl(thread, currentUserId);
  const preview = formatMessagePreview(thread.lastMessage, currentUserId, thread.members);
  const relativeTime = formatRelativeTimeVi(thread.lastMessageAt);
  const isMuted = isThreadMutedNow(thread.settings?.isMuted, thread.settings?.muteUntil);
  const isUnread = thread.unreadCount > 0;

  const otherDirect = getOtherDirectMember(thread, currentUserId);
  const isOnline =
    viewerActiveStatusEnabled &&
    (thread.type === "direct" && otherDirect
      ? isUserRecentlyActive(
          otherDirect.profile.lastActiveAt,
          onlineUserIds,
          otherDirect.userId,
        )
      : thread.members.some(
          (m) =>
            m.userId !== currentUserId &&
            m.leftAt === null &&
            isUserRecentlyActive(m.profile.lastActiveAt, onlineUserIds, m.userId),
        ));

  const readByOtherMember = React.useMemo(() => {
    if (!thread.lastMessage || thread.lastMessage.senderId !== currentUserId) {
      return null;
    }
    const lastCreatedMs = new Date(thread.lastMessage.createdAt).getTime();
    for (const rs of thread.readStates) {
      if (rs.userId === currentUserId || !rs.lastReadAt) {
        continue;
      }
      if (new Date(rs.lastReadAt).getTime() >= lastCreatedMs) {
        return thread.members.find((m) => m.userId === rs.userId)?.profile ?? null;
      }
    }
    return null;
  }, [thread.lastMessage, thread.readStates, thread.members, currentUserId]);

  return (
    <div
      className={cn(
        "group relative flex items-center gap-3 rounded-xl px-2.5 py-2.5 transition-colors",
        isActive ? "bg-primary/10" : "hover:bg-muted/80",
      )}
    >
      <Link
        href={`/chat/${thread.id}`}
        className="flex min-w-0 flex-1 items-center gap-3 focus-visible:outline-none"
      >
        <div className="relative shrink-0">
          <Avatar className="size-12">
            <AvatarImage src={avatarUrl ?? undefined} alt={title} />
            <AvatarFallback>{getInitials(title)}</AvatarFallback>
          </Avatar>
          {isOnline ? (
            <span
              aria-label="Đang hoạt động"
              className="absolute right-0 bottom-0 size-3.5 rounded-full border-2 border-background bg-online"
            />
          ) : null}
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <p
              className={cn(
                "truncate text-sm text-foreground",
                isUnread ? "font-bold" : "font-semibold",
              )}
            >
              {title}
            </p>
            <div className="flex shrink-0 items-center gap-1.5 text-xs text-muted-foreground">
              {isMuted ? (
                <VolumeX className="size-3.5" aria-label="Đã tắt thông báo" />
              ) : null}
              <span>{relativeTime}</span>
            </div>
          </div>

          <div className="mt-0.5 flex items-center justify-between gap-2">
            <p
              className={cn(
                "truncate text-xs",
                isUnread ? "font-semibold text-foreground" : "text-muted-foreground",
              )}
            >
              {preview}
            </p>

            <div className="flex shrink-0 items-center gap-1.5">
              {isUnread ? (
                <span
                  aria-label={`${thread.unreadCount} tin nhắn chưa đọc`}
                  className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1.5 text-[11px] font-semibold text-on-primary"
                >
                  {thread.unreadCount > 99 ? "99+" : thread.unreadCount}
                </span>
              ) : readByOtherMember ? (
                <Avatar className="size-4">
                  <AvatarImage
                    src={readByOtherMember.avatarUrl ?? undefined}
                    alt={`Đã xem bởi ${readByOtherMember.displayName}`}
                  />
                  <AvatarFallback className="text-[8px]">
                    {getInitials(readByOtherMember.displayName)}
                  </AvatarFallback>
                </Avatar>
              ) : null}
            </div>
          </div>
        </div>
      </Link>

      <div className="shrink-0">
        <ThreadContextMenu
          thread={thread}
          currentUserId={currentUserId}
          onRefreshThreads={onRefreshThreads}
          onOpenMute={onOpenMute}
          onOpenReport={onOpenReport}
          onOpenProfile={onOpenProfile}
        />
      </div>
    </div>
  );
}
