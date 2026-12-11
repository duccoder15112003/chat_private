// SPDX-License-Identifier: MIT
"use client";

import * as React from "react";
import { HelpCircle, Keyboard, Lock, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

interface HelpDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function HelpDialog({ open, onOpenChange }: HelpDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <HelpCircle className="size-5 text-primary" aria-hidden="true" />
            <span>Trợ giúp &amp; Phím tắt</span>
          </DialogTitle>
          <DialogDescription>
            Hướng dẫn nhanh các thao tác trong Chat Private.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 text-sm text-foreground">
          <div className="flex items-start gap-3 rounded-xl border border-border bg-muted/30 p-3">
            <Keyboard
              className="mt-0.5 size-4 shrink-0 text-primary"
              aria-hidden="true"
            />
            <div className="space-y-1">
              <p className="font-semibold">Phím tắt soạn tin</p>
              <p className="text-xs text-muted-foreground">
                Nhấn <strong>Enter</strong> để gửi nhanh, <strong>Shift + Enter</strong>{" "}
                để xuống dòng, và <strong>Esc</strong> để hủy trả lời hoặc đóng hộp thoại.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3 rounded-xl border border-border bg-muted/30 p-3">
            <Lock className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
            <div className="space-y-1">
              <p className="font-semibold">Quyền riêng tư &amp; Tin nhắn chờ</p>
              <p className="text-xs text-muted-foreground">
                Tin nhắn từ người chưa có trong danh bạ được đưa vào mục{" "}
                <strong>Tin nhắn đang chờ</strong>. Bạn có thể chấp nhận, xóa hoặc chặn.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3 rounded-xl border border-border bg-muted/30 p-3">
            <ShieldCheck
              className="mt-0.5 size-4 shrink-0 text-primary"
              aria-hidden="true"
            />
            <div className="space-y-1">
              <p className="font-semibold">Thu hồi &amp; Xóa tin nhắn</p>
              <p className="text-xs text-muted-foreground">
                <strong>Thu hồi với mọi người</strong> sẽ xóa tin nhắn và tệp đính kèm cho
                tất cả thành viên. <strong>Xóa ở phía bạn</strong> chỉ ẩn tin nhắn khỏi
                lịch sử của riêng bạn.
              </p>
            </div>
          </div>
        </div>

        <DialogFooter>
          <Button type="button" onClick={() => onOpenChange(false)}>
            Đã hiểu
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
