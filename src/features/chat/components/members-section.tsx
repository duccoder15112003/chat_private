// SPDX-License-Identifier: MIT
"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useVirtualizer } from "@tanstack/react-virtual";
import {
  Copy,
  Link2Off,
  MessageSquarePlus,
  MoreHorizontal,
  RefreshCw,
  Shield,
  ShieldOff,
  User,
  UserMinus,
  UserPlus,
} from "lucide-react";
import { toast } from "sonner";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  manageGroupInviteCode,
  removeGroupMember,
  updateGroupMemberRole,
} from "@/features/chat/api/mutations";
import { getMemberDisplayName } from "@/features/chat/utils/format";
import { startDirectChatAction } from "@/features/contacts/actions";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import { getInitials } from "@/lib/utils";
import type { PublicProfile, ThreadMemberDTO, ThreadSummary } from "@/types/domain";
import { AddMemberDialog } from "./add-member-dialog";

interface MembersSectionProps {
  thread: ThreadSummary;
  currentUserId: string;
  isAdmin: boolean;
  onUpdated: () => Promise<void>;
  onOpenProfile: (profile: PublicProfile) => void;
}

export function MembersSection({
  thread,
  currentUserId,
  isAdmin,
  onUpdated,
  onOpenProfile,
}: MembersSectionProps) {
  const router = useRouter();
  const supabase = React.useMemo(() => createBrowserSupabaseClient(), []);
  const parentRef = React.useRef<HTMLDivElement>(null);
  const [addMemberOpen, setAddMemberOpen] = React.useState(false);

  const activeMembers = React.useMemo(
    () => thread.members.filter((m) => m.leftAt === null),
    [thread.members],
  );
  const existingIds = React.useMemo(
    () => new Set(activeMembers.map((m) => m.userId)),
    [activeMembers],
  );

  const memberMap = React.useMemo(() => {
    const map = new Map<string, ThreadMemberDTO>();
    for (const m of thread.members) map.set(m.userId, m);
    return map;
  }, [thread.members]);

  const virtualizer = useVirtualizer({
    count: activeMembers.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => 56,
    overscan: 4,
  });

  const handleCopyInvite = async () => {
    try {
      let code = thread.inviteCode;
      if (!code && isAdmin) {
        code = await manageGroupInviteCode({
          supabase,
          threadId: thread.id,
          action: "generate",
        });
        await onUpdated();
      }
      if (!code) {
        toast.error("Quản trị viên chưa bật liên kết mời cho nhóm này.");
        return;
      }
      const inviteUrl = `${window.location.origin}/join/${encodeURIComponent(code)}`;
      await navigator.clipboard.writeText(inviteUrl);
      toast.success("Đã sao chép liên kết mời nhóm.");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Không thể sao chép liên kết mời.",
      );
    }
  };

  const handleInviteAction = async (action: "generate" | "revoke") => {
    try {
      await manageGroupInviteCode({ supabase, threadId: thread.id, action });
      await onUpdated();
      toast.success(
        action === "generate" ? "Đã tạo liên kết mời mới." : "Đã thu hồi liên kết mời.",
      );
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Không thể cập nhật liên kết mời.",
      );
    }
  };

  const handleDirectMessage = async (targetUserId: string) => {
    const res = await startDirectChatAction(targetUserId);
    if (!res.ok || !res.data) {
      toast.error(res.error ?? "Không thể mở cuộc trò chuyện.");
      return;
    }
    router.push(`/chat/${res.data.threadId}`);
  };

  const handleRoleToggle = async (member: ThreadMemberDTO) => {
    const nextRole = member.role === "admin" ? "member" : "admin";
    try {
      await updateGroupMemberRole({
        supabase,
        threadId: thread.id,
        targetUserId: member.userId,
        role: nextRole,
      });
      await onUpdated();
      toast.success(
        nextRole === "admin"
          ? `Đã đặt ${getMemberDisplayName(member)} làm quản trị viên.`
          : `Đã gỡ quyền quản trị viên của ${getMemberDisplayName(member)}.`,
      );
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Không thể cập nhật vai trò.");
    }
  };

  const handleKick = async (member: ThreadMemberDTO) => {
    try {
      await removeGroupMember({
        supabase,
        threadId: thread.id,
        targetUserId: member.userId,
      });
      await onUpdated();
      toast.success(`Đã xóa ${getMemberDisplayName(member)} khỏi nhóm.`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Không thể xóa thành viên.");
    }
  };

  return (
    <div className="space-y-2.5">
      <div ref={parentRef} className="max-h-60 overflow-y-auto pr-1">
        <div
          style={{
            height: `${virtualizer.getTotalSize()}px`,
            width: "100%",
            position: "relative",
          }}
        >
          {virtualizer.getVirtualItems().map((row) => {
            const member = activeMembers[row.index]!;
            const name = getMemberDisplayName(member);
            const adder = member.addedBy ? memberMap.get(member.addedBy) : undefined;
            const subtitle =
              member.role === "admin"
                ? "Quản trị viên"
                : member.joinedByInvite
                  ? "Tham gia bằng liên kết mời"
                  : adder
                    ? `Được thêm bởi ${getMemberDisplayName(adder)}`
                    : "Thành viên";

            return (
              <div
                key={member.userId}
                style={{
                  position: "absolute",
                  top: 0,
                  left: 0,
                  width: "100%",
                  height: `${row.size}px`,
                  transform: `translateY(${row.start}px)`,
                }}
                className="flex items-center justify-between gap-2 rounded-xl px-1.5 py-1 hover:bg-muted/70"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <Avatar className="size-9">
                    <AvatarImage src={member.profile.avatarUrl ?? undefined} alt={name} />
                    <AvatarFallback>{getInitials(name)}</AvatarFallback>
                  </Avatar>
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-foreground">
                      {name}
                    </p>
                    <p className="truncate text-[11px] text-muted-foreground">
                      {subtitle}
                    </p>
                  </div>
                </div>

                {member.userId !== currentUserId ? (
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Thao tác với ${name}`}
                        className="size-11 min-h-11 min-w-11 sm:size-8 sm:min-h-8 sm:min-w-8"
                      >
                        <MoreHorizontal className="size-4" aria-hidden="true" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem
                        onSelect={() => void handleDirectMessage(member.userId)}
                      >
                        <MessageSquarePlus aria-hidden="true" />
                        <span>Nhắn tin</span>
                      </DropdownMenuItem>
                      <DropdownMenuItem onSelect={() => onOpenProfile(member.profile)}>
                        <User aria-hidden="true" />
                        <span>Xem hồ sơ</span>
                      </DropdownMenuItem>
                      {isAdmin ? (
                        <>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem
                            onSelect={() => void handleRoleToggle(member)}
                          >
                            {member.role === "admin" ? (
                              <>
                                <ShieldOff aria-hidden="true" />
                                <span>Gỡ quản trị viên</span>
                              </>
                            ) : (
                              <>
                                <Shield aria-hidden="true" />
                                <span>Đặt làm quản trị viên</span>
                              </>
                            )}
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            destructive
                            onSelect={() => void handleKick(member)}
                          >
                            <UserMinus aria-hidden="true" />
                            <span>Xóa khỏi nhóm</span>
                          </DropdownMenuItem>
                        </>
                      ) : null}
                    </DropdownMenuContent>
                  </DropdownMenu>
                ) : null}
              </div>
            );
          })}
        </div>
      </div>

      <div className="flex flex-col gap-1.5 pt-1">
        {isAdmin ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setAddMemberOpen(true)}
            className="justify-start"
          >
            <UserPlus className="size-4" aria-hidden="true" />
            <span>Thêm người</span>
          </Button>
        ) : null}

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => void handleCopyInvite()}
          className="justify-start"
        >
          <Copy className="size-4" aria-hidden="true" />
          <span>Sao chép liên kết mời</span>
        </Button>

        {isAdmin ? (
          <div className="flex gap-1.5">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => void handleInviteAction("generate")}
              className="flex-1 text-xs"
            >
              <RefreshCw className="size-3.5" aria-hidden="true" />
              <span>Tạo lại</span>
            </Button>
            {thread.inviteCode ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => void handleInviteAction("revoke")}
                className="flex-1 text-xs text-destructive hover:text-destructive"
              >
                <Link2Off className="size-3.5" aria-hidden="true" />
                <span>Thu hồi</span>
              </Button>
            ) : null}
          </div>
        ) : null}
      </div>

      <AddMemberDialog
        open={addMemberOpen}
        onOpenChange={setAddMemberOpen}
        threadId={thread.id}
        existingMemberIds={existingIds}
        onMemberAdded={onUpdated}
      />
    </div>
  );
}
