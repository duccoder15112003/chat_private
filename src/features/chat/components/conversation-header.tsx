// SPDX-License-Identifier: MIT
"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowLeft, Info, Phone, Video, VolumeX } from "lucide-react";
import { toast } from "sonner";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { useCallActions } from "@/features/calls/components/calls-provider";
import {
  getActiveStatusLabel,
  getOtherDirectMember,
  getThreadAvatarUrl,
  getThreadDisplayName,
  isThreadMutedNow,
  isUserRecentlyActive,
} from "@/features/chat/utils/format";
import { getInitials } from "@/lib/utils";
import type { ThreadSummary } from "@/types/domain";

interface ConversationHeaderProps {
  thread: ThreadSummary;
  currentUserId: string;
  onlineUserIds: Set<string>;
  viewerActiveStatusEnabled: boolean;
  rightSidebarOpen: boolean;
  onToggleRightSidebar: () => void;
  disableCalls: boolean;
}

export function ConversationHeader({
  thread,
  currentUserId,
  onlineUserIds,
  viewerActiveStatusEnabled,
  rightSidebarOpen,
  onToggleRightSidebar,
  disableCalls,
}: ConversationHeaderProps) {
  const { startCall } = useCallActions();
  const title = getThreadDisplayName(thread, currentUserId);
  const avatarUrl = getThreadAvatarUrl(thread, currentUserId);
  const isMuted = isThreadMutedNow(thread.settings?.isMuted, thread.settings?.muteUntil);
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

  const subtitle =
    thread.type === "direct"
      ? getActiveStatusLabel(
          otherDirect?.profile,
          onlineUserIds,
          viewerActiveStatusEnabled,
        )
      : `${thread.members.filter((m) => m.leftAt === null).length} thành viên`;

  const handleStartCall = async (callType: "audio" | "video") => {
    try {
      await startCall(thread.id, callType);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Không thể bắt đầu cuộc gọi.");
    }
  };

  return (
    <header className="flex items-center justify-between gap-2 border-b border-border bg-card px-3 py-2.5 sm:px-4">
      <div className="flex min-w-0 items-center gap-2.5">
        <Button
          variant="ghost"
          size="icon-sm"
          asChild
          aria-label="Quay lại danh sách đoạn chat"
          className="md:hidden"
        >
          <Link href="/chat">
            <ArrowLeft className="size-5" aria-hidden="true" />
          </Link>
        </Button>

        <div className="relative shrink-0">
          <Avatar className="size-10">
            <AvatarImage src={avatarUrl ?? undefined} alt={title} />
            <AvatarFallback>{getInitials(title)}</AvatarFallback>
          </Avatar>
          {isOnline ? (
            <span
              aria-label="Đang hoạt động"
              className="absolute right-0 bottom-0 size-3 rounded-full border-2 border-background bg-online"
            />
          ) : null}
        </div>

        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <h2 className="truncate text-sm font-bold text-foreground sm:text-base">
              {title}
            </h2>
            {isMuted ? (
              <VolumeX
                className="size-3.5 shrink-0 text-muted-foreground"
                aria-label="Đã tắt thông báo"
              />
            ) : null}
          </div>
          {subtitle ? (
            <p className="truncate text-xs text-muted-foreground">{subtitle}</p>
          ) : null}
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-1">
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          disabled={disableCalls}
          aria-label="Gọi thoại"
          onClick={() => void handleStartCall("audio")}
          className="text-primary"
        >
          <Phone className="size-5" aria-hidden="true" />
        </Button>

        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          disabled={disableCalls}
          aria-label="Gọi video"
          onClick={() => void handleStartCall("video")}
          className="text-primary"
        >
          <Video className="size-5" aria-hidden="true" />
        </Button>

        <Button
          type="button"
          variant={rightSidebarOpen ? "secondary" : "ghost"}
          size="icon-sm"
          aria-label="Thông tin cuộc trò chuyện"
          aria-pressed={rightSidebarOpen}
          onClick={onToggleRightSidebar}
          className="text-primary"
        >
          <Info className="size-5" aria-hidden="true" />
        </Button>
      </div>
    </header>
  );
}
