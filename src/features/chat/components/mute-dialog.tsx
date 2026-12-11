// SPDX-License-Identifier: MIT
"use client";

import * as React from "react";
import { BellOff } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { updateThreadMemberSettings } from "@/features/chat/api/mutations";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";

interface MuteDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  threadId: string;
  userId: string;
  onUpdated: () => Promise<void>;
}

const MUTE_DURATIONS: readonly { label: string; minutes: number | null }[] = [
  { label: "Trong 15 phút", minutes: 15 },
  { label: "Trong 1 giờ", minutes: 60 },
  { label: "Trong 8 giờ", minutes: 8 * 60 },
  { label: "Trong 24 giờ", minutes: 24 * 60 },
  { label: "Cho đến khi bật lại", minutes: null },
];

export function MuteDialog({
  open,
  onOpenChange,
  threadId,
  userId,
  onUpdated,
}: MuteDialogProps) {
  const supabase = React.useMemo(() => createBrowserSupabaseClient(), []);
  const [selectedMinutes, setSelectedMinutes] = React.useState<number | null>(15);
  const [isSaving, setIsSaving] = React.useState(false);

  const handleConfirm = async () => {
    setIsSaving(true);
    try {
      const muteUntil =
        selectedMinutes === null
          ? null
          : new Date(Date.now() + selectedMinutes * 60 * 1000).toISOString();

      await updateThreadMemberSettings({
        supabase,
        threadId,
        userId,
        patch: {
          is_muted: true,
          mute_until: muteUntil,
        },
      });
      await onUpdated();
      toast.success("Đã tắt thông báo cho cuộc trò chuyện này.");
      onOpenChange(false);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Không thể tắt thông báo lúc này.",
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <BellOff className="size-4 text-muted-foreground" aria-hidden="true" />
            <span>Tắt thông báo</span>
          </DialogTitle>
          <DialogDescription>
            Bạn sẽ không nhận được âm thanh hay thông báo đẩy từ cuộc trò chuyện này trong
            khoảng thời gian đã chọn.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-2" role="radiogroup" aria-label="Thời gian tắt thông báo">
          {MUTE_DURATIONS.map((option) => {
            const checked = selectedMinutes === option.minutes;
            return (
              <button
                key={option.label}
                type="button"
                role="radio"
                aria-checked={checked}
                onClick={() => setSelectedMinutes(option.minutes)}
                className={`flex min-h-11 w-full items-center justify-between rounded-xl border px-3.5 py-2 text-sm transition-colors ${
                  checked
                    ? "border-primary bg-primary/10 font-semibold text-foreground"
                    : "border-border bg-card text-foreground hover:bg-muted"
                }`}
              >
                <span>{option.label}</span>
              </button>
            );
          })}
        </div>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={isSaving}
          >
            Hủy
          </Button>
          <Button type="button" onClick={() => void handleConfirm()} disabled={isSaving}>
            {isSaving ? "Đang lưu..." : "Xác nhận"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
