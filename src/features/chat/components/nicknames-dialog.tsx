// SPDX-License-Identifier: MIT
"use client";

import * as React from "react";
import { Check, Pencil } from "lucide-react";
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
import { Input } from "@/components/ui/input";
import { updateMemberNickname } from "@/features/chat/api/mutations";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import { getInitials } from "@/lib/utils";
import type { ThreadMemberDTO } from "@/types/domain";

interface NicknamesDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  threadId: string;
  members: ThreadMemberDTO[];
  onUpdated: () => Promise<void>;
}

export function NicknamesDialog({
  open,
  onOpenChange,
  threadId,
  members,
  onUpdated,
}: NicknamesDialogProps) {
  const supabase = React.useMemo(() => createBrowserSupabaseClient(), []);
  const [editingUserId, setEditingUserId] = React.useState<string | null>(null);
  const [draft, setDraft] = React.useState("");
  const [isSaving, setIsSaving] = React.useState(false);

  const activeMembers = members.filter((m) => m.leftAt === null);

  const handleSave = async (targetUserId: string) => {
    setIsSaving(true);
    try {
      await updateMemberNickname({
        supabase,
        threadId,
        targetUserId,
        nickname: draft,
      });
      await onUpdated();
      setEditingUserId(null);
      toast.success("Đã cập nhật biệt danh.");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Không thể cập nhật biệt danh.",
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Biệt danh</DialogTitle>
          <DialogDescription>
            Đặt biệt danh hiển thị trong cuộc trò chuyện này.
          </DialogDescription>
        </DialogHeader>

        <ul className="max-h-80 divide-y divide-border overflow-y-auto">
          {activeMembers.map((member) => {
            const isEditing = editingUserId === member.userId;
            return (
              <li
                key={member.userId}
                className="flex items-center justify-between gap-3 py-2.5"
              >
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  <Avatar className="size-9">
                    <AvatarImage
                      src={member.profile.avatarUrl ?? undefined}
                      alt={member.profile.displayName}
                    />
                    <AvatarFallback>
                      {getInitials(member.profile.displayName)}
                    </AvatarFallback>
                  </Avatar>

                  {isEditing ? (
                    <Input
                      value={draft}
                      onChange={(e) => setDraft(e.target.value)}
                      placeholder={member.profile.displayName}
                      maxLength={50}
                      className="h-9"
                    />
                  ) : (
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-foreground">
                        {member.nickname?.trim() || member.profile.displayName}
                      </p>
                      <p className="truncate text-xs text-muted-foreground">
                        {member.profile.displayName}
                      </p>
                    </div>
                  )}
                </div>

                {isEditing ? (
                  <Button
                    type="button"
                    size="icon-sm"
                    disabled={isSaving}
                    aria-label="Lưu biệt danh"
                    onClick={() => void handleSave(member.userId)}
                  >
                    <Check className="size-4" aria-hidden="true" />
                  </Button>
                ) : (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Đặt biệt danh cho ${member.profile.displayName}`}
                    onClick={() => {
                      setEditingUserId(member.userId);
                      setDraft(member.nickname ?? "");
                    }}
                  >
                    <Pencil className="size-4" aria-hidden="true" />
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      </DialogContent>
    </Dialog>
  );
}
