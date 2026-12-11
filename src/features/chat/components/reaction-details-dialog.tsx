// SPDX-License-Identifier: MIT
"use client";

import * as React from "react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { getInitials } from "@/lib/utils";
import type { ReactionSummary } from "@/types/domain";

interface ReactionDetailsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  reactions: ReactionSummary[];
}

export function ReactionDetailsDialog({
  open,
  onOpenChange,
  reactions,
}: ReactionDetailsDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Cảm xúc về tin nhắn</DialogTitle>
          <DialogDescription>Danh sách thành viên đã bày tỏ cảm xúc.</DialogDescription>
        </DialogHeader>

        <div className="max-h-72 space-y-3 overflow-y-auto">
          {reactions.map((group) => (
            <div key={group.emoji} className="space-y-1.5">
              <p className="text-xs font-semibold text-muted-foreground">
                {group.emoji} ({group.count})
              </p>
              <ul className="space-y-1.5">
                {group.users.map((user) => (
                  <li key={user.id} className="flex items-center gap-2.5">
                    <Avatar className="size-7">
                      <AvatarImage
                        src={user.avatarUrl ?? undefined}
                        alt={user.displayName}
                      />
                      <AvatarFallback className="text-[10px]">
                        {getInitials(user.displayName)}
                      </AvatarFallback>
                    </Avatar>
                    <span className="truncate text-sm text-foreground">
                      {user.displayName}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
