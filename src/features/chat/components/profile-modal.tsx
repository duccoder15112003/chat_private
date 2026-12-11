// SPDX-License-Identifier: MIT
"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { MessageSquarePlus, ShieldAlert } from "lucide-react";
import { toast } from "sonner";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useChatShell } from "@/features/chat/hooks/use-chat-shell";
import { getActiveStatusLabel } from "@/features/chat/utils/format";
import { blockUserAction, startDirectChatAction } from "@/features/contacts/actions";
import { FriendActionButton } from "@/features/contacts/components/friend-action-button";
import { useFriendsOverview } from "@/features/contacts/hooks/use-friends-overview";
import { getInitials } from "@/lib/utils";
import type { PublicProfile } from "@/types/domain";

interface ProfileModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  profile: PublicProfile | null;
  onlineUserIds: Set<string>;
  viewerActiveStatusEnabled: boolean;
  onBlocked?: () => void;
}

export function ProfileModal({
  open,
  onOpenChange,
  profile,
  onlineUserIds,
  viewerActiveStatusEnabled,
  onBlocked,
}: ProfileModalProps) {
  const router = useRouter();
  const { currentUser, refetchThreads } = useChatShell();
  const { getRelationship, refetchOverview } = useFriendsOverview(currentUser.id);
  const [busy, setBusy] = React.useState(false);

  if (!profile) {
    return null;
  }

  const isSelf = profile.id === currentUser.id;
  const relationship = getRelationship(profile.id);

  const activeText = getActiveStatusLabel(
    profile,
    onlineUserIds,
    viewerActiveStatusEnabled,
  );

  const handleMessage = async () => {
    setBusy(true);
    const res = await startDirectChatAction(profile.id);
    setBusy(false);
    if (!res.ok || !res.data) {
      toast.error(res.error ?? "Không thể mở cuộc trò chuyện.");
      return;
    }
    onOpenChange(false);
    router.push(`/chat/${res.data.threadId}`);
  };

  const handleBlock = async () => {
    setBusy(true);
    const res = await blockUserAction(profile.id);
    setBusy(false);
    if (!res.ok) {
      toast.error(res.error ?? "Không thể chặn người dùng.");
      return;
    }
    toast.success(`Đã chặn ${profile.displayName}.`);
    await refetchOverview();
    onOpenChange(false);
    onBlocked?.();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Hồ sơ người dùng</DialogTitle>
          <DialogDescription>Thông tin công khai của thành viên.</DialogDescription>
        </DialogHeader>

        <div className="flex flex-col items-center gap-3 py-2 text-center">
          <Avatar className="size-20">
            <AvatarImage src={profile.avatarUrl ?? undefined} alt={profile.displayName} />
            <AvatarFallback className="text-lg">
              {getInitials(profile.displayName)}
            </AvatarFallback>
          </Avatar>
          <div>
            <h3 className="text-lg font-semibold text-foreground">
              {profile.displayName}
            </h3>
            <p className="text-sm text-muted-foreground">@{profile.username}</p>
            {activeText ? (
              <p className="mt-1 text-xs font-medium text-accent">{activeText}</p>
            ) : null}
          </div>
          {profile.bio ? (
            <p className="rounded-xl bg-muted/60 px-3.5 py-2 text-sm text-foreground">
              {profile.bio}
            </p>
          ) : null}
        </div>

        {!isSelf ? (
          <div className="flex flex-col gap-2">
            <Button disabled={busy} onClick={() => void handleMessage()}>
              <MessageSquarePlus className="size-4" aria-hidden="true" />
              <span>Nhắn tin</span>
            </Button>
            <FriendActionButton
              targetUserId={profile.id}
              targetDisplayName={profile.displayName}
              status={relationship}
              allowUnfriend
              className="w-full justify-center"
              onChanged={async () => {
                await Promise.all([refetchOverview(), refetchThreads()]);
              }}
            />
            <Button
              variant="ghost"
              disabled={busy}
              onClick={() => void handleBlock()}
              className="text-destructive hover:bg-destructive/10 hover:text-destructive"
            >
              <ShieldAlert className="size-4" aria-hidden="true" />
              <span>Chặn người dùng này</span>
            </Button>
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
