// SPDX-License-Identifier: MIT
"use client";

import * as React from "react";
import { Flag } from "lucide-react";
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
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { reportTargetAction } from "@/features/contacts/actions";

interface ReportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  targetType: "message" | "thread" | "user";
  targetId: string;
  targetLabel?: string;
}

const PRESET_REASONS = [
  "Nội dung quấy rối hoặc làm phiền",
  "Tin nhắn rác (spam) hoặc lừa đảo",
  "Ngôn từ thù ghét hoặc xúc phạm",
  "Nội dung không phù hợp",
] as const;

export function ReportDialog({
  open,
  onOpenChange,
  targetType,
  targetId,
  targetLabel,
}: ReportDialogProps) {
  const [reason, setReason] = React.useState("");
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setIsSubmitting(true);
    const res = await reportTargetAction({
      targetType,
      targetId,
      reason,
    });
    setIsSubmitting(false);

    if (!res.ok) {
      toast.error(res.error ?? "Không thể gửi báo cáo.");
      return;
    }

    toast.success("Đã gửi báo cáo. Cảm ơn bạn đã phản hồi.");
    setReason("");
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Flag className="size-4 text-destructive" aria-hidden="true" />
            <span>Báo cáo vi phạm</span>
          </DialogTitle>
          <DialogDescription>
            {targetLabel
              ? `Gửi báo cáo về ${targetLabel}. Thông tin sẽ được bảo mật.`
              : "Chọn hoặc mô tả lý do bạn muốn báo cáo."}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {PRESET_REASONS.map((preset) => (
              <Button
                key={preset}
                type="button"
                variant={reason === preset ? "default" : "outline"}
                size="sm"
                onClick={() => setReason(preset)}
                className="h-auto py-1.5 text-left text-xs whitespace-normal"
              >
                {preset}
              </Button>
            ))}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="report-reason-textarea">Chi tiết lý do</Label>
            <Textarea
              id="report-reason-textarea"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Mô tả lý do báo cáo (tối thiểu 3 ký tự)..."
              minLength={3}
              maxLength={1000}
              rows={3}
              required
            />
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={isSubmitting}
            >
              Hủy
            </Button>
            <Button
              type="submit"
              variant="destructive"
              disabled={isSubmitting || reason.trim().length < 3}
            >
              {isSubmitting ? "Đang gửi..." : "Gửi báo cáo"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
