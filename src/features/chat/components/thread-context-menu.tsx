// SPDX-License-Identifier: MIT
"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  Archive,
  Bell,
  BellOff,
  Flag,
  LogOut,
  MailCheck,
  MailOpen,
  MoreHorizontal,
  Phone,
  ShieldAlert,
  Trash2,
  User,
  Video,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useCallActions } from "@/features/calls/components/calls-provider";
import {
  leaveGroupThread,
  updateThreadMemberSettings,
} from "@/features/chat/api/mutations";
import {
  getOtherDirectMember,
  getThreadDisplayName,
  isThreadMutedNow,
} from "@/features/chat/utils/format";
import { blockUserAction } from "@/features/contacts/actions";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import type { PublicProfile, ThreadSummary } from "@/types/domain";

interface ThreadContextMenuProps {
  thread: ThreadSummary;
  currentUserId: string;
  onRefreshThreads: () => Promise<void>;
  onOpenMute: (threadId: string) => void;
  onOpenReport: (thread: ThreadSummary) => void;
  onOpenProfile: (profile: PublicProfile) => void;
}

export function ThreadContextMenu({
  thread,
  currentUserId,
  onRefreshThreads,
  onOpenMute,
  onOpenReport,
  onOpenProfile,
}: ThreadContextMenuProps) {
  const router = useRouter();
  const supabase = React.useMemo(() => createBrowserSupabaseClient(), []);
  const { startCall } = useCallActions();

  const isGroup = thread.type === "group";
  const otherMember = getOtherDirectMember(thread, currentUserId);
  const isMuted = isThreadMutedNow(thread.settings?.isMuted, thread.settings?.muteUntil);
  const isArchived = Boolean(thread.settings?.isArchived);
  const isUnread = thread.unreadCount > 0 || Boolean(thread.settings?.markedUnread);

  const handleToggleUnread = async () => {
    try {
      await updateThreadMemberSettings({
        supabase,
        threadId: thread.id,
        userId: currentUserId,
        patch: { marked_unread: !isUnread },
      });
      await onRefreshThreads();
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Không thể cập nhật trạng thái đọc.",
      );
    }
  };

  const handleToggleMute = async () => {
    if (!isMuted) {
      onOpenMute(thread.id);
      return;
    }
    try {
      await updateThreadMemberSettings({
        supabase,
        threadId: thread.id,
        userId: currentUserId,
        patch: { is_muted: false, mute_until: null },
      });
      await onRefreshThreads();
      toast.success("Đã bật lại thông báo.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Không thể bật thông báo.");
    }
  };

  const handleToggleArchive = async () => {
    try {
      await updateThreadMemberSettings({
        supabase,
        threadId: thread.id,
        userId: currentUserId,
        patch: { is_archived: !isArchived },
      });
      await onRefreshThreads();
      toast.success(isArchived ? "Đã bỏ lưu trữ đoạn chat." : "Đã lưu trữ đoạn chat.");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Không thể lưu trữ đoạn chat.",
      );
    }
  };

  const handleClearChat = async () => {
    try {
      await updateThreadMemberSettings({
        supabase,
        threadId: thread.id,
        userId: currentUserId,
        patch: { cleared_at: new Date().toISOString() },
      });
      await onRefreshThreads();
      toast.success("Đã xóa lịch sử đoạn chat ở phía bạn.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Không thể xóa đoạn chat.");
    }
  };

  const handleLeaveGroup = async () => {
    try {
      await leaveGroupThread({
        supabase,
        threadId: thread.id,
        userId: currentUserId,
      });
      await onRefreshThreads();
      toast.success(`Đã rời khỏi nhóm ${getThreadDisplayName(thread, currentUserId)}.`);
      router.push("/chat");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Không thể rời nhóm.");
    }
  };

  const handleBlockDirectUser = async () => {
    if (!otherMember) {
      return;
    }
    const res = await blockUserAction(otherMember.userId);
    if (!res.ok) {
      toast.error(res.error ?? "Không thể chặn người dùng.");
      return;
    }
    toast.success(`Đã chặn ${otherMember.profile.displayName}.`);
    await onRefreshThreads();
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="secondary"
          size="icon-sm"
          aria-label={`Tùy chọn cho ${getThreadDisplayName(thread, currentUserId)}`}
          onClick={(e) => e.stopPropagation()}
          className="size-11 min-h-11 min-w-11 rounded-full border border-border bg-card/95 shadow-xs opacity-100 transition-opacity sm:size-8 sm:min-h-8 sm:min-w-8 sm:opacity-0 sm:group-hover:opacity-100 focus-visible:opacity-100 data-[state=open]:opacity-100"
        >
          <MoreHorizontal className="size-4" aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" onClick={(e) => e.stopPropagation()}>
        <DropdownMenuItem onSelect={() => void handleToggleUnread()}>
          {isUnread ? (
            <>
              <MailOpen aria-hidden="true" />
              <span>Đánh dấu đã đọc</span>
            </>
          ) : (
            <>
              <MailCheck aria-hidden="true" />
              <span>Đánh dấu là chưa đọc</span>
            </>
          )}
        </DropdownMenuItem>

        <DropdownMenuItem onSelect={() => void handleToggleMute()}>
          {isMuted ? (
            <>
              <Bell aria-hidden="true" />
              <span>Bật thông báo</span>
            </>
          ) : (
            <>
              <BellOff aria-hidden="true" />
              <span>Tắt thông báo</span>
            </>
          )}
        </DropdownMenuItem>

        <DropdownMenuItem
          onSelect={() => {
            void startCall(thread.id, "audio").catch((err: unknown) => {
              toast.error(
                err instanceof Error ? err.message : "Không thể bắt đầu cuộc gọi thoại.",
              );
            });
          }}
        >
          <Phone aria-hidden="true" />
          <span>Gọi thoại</span>
        </DropdownMenuItem>

        <DropdownMenuItem
          onSelect={() => {
            void startCall(thread.id, "video").catch((err: unknown) => {
              toast.error(
                err instanceof Error ? err.message : "Không thể bắt đầu cuộc gọi video.",
              );
            });
          }}
        >
          <Video aria-hidden="true" />
          <span>Gọi video</span>
        </DropdownMenuItem>

        <DropdownMenuItem onSelect={() => void handleToggleArchive()}>
          <Archive aria-hidden="true" />
          <span>{isArchived ? "Bỏ lưu trữ đoạn chat" : "Lưu trữ đoạn chat"}</span>
        </DropdownMenuItem>

        <DropdownMenuSeparator />

        {!isGroup && otherMember ? (
          <>
            <DropdownMenuItem onSelect={() => onOpenProfile(otherMember.profile)}>
              <User aria-hidden="true" />
              <span>Xem hồ sơ</span>
            </DropdownMenuItem>
            <DropdownMenuItem destructive onSelect={() => void handleBlockDirectUser()}>
              <ShieldAlert aria-hidden="true" />
              <span>Chặn</span>
            </DropdownMenuItem>
          </>
        ) : null}

        {isGroup ? (
          <DropdownMenuItem destructive onSelect={() => void handleLeaveGroup()}>
            <LogOut aria-hidden="true" />
            <span>Rời nhóm</span>
          </DropdownMenuItem>
        ) : null}

        <DropdownMenuItem destructive onSelect={() => void handleClearChat()}>
          <Trash2 aria-hidden="true" />
          <span>Xóa đoạn chat</span>
        </DropdownMenuItem>

        <DropdownMenuItem destructive onSelect={() => onOpenReport(thread)}>
          <Flag aria-hidden="true" />
          <span>Báo cáo</span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
