// SPDX-License-Identifier: MIT
"use client";

import * as React from "react";
import { BarChart3, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";

interface PollCreatorDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreatePoll: (poll: {
    question: string;
    allowsMultiple: boolean;
    options: string[];
  }) => Promise<void>;
}

export function PollCreatorDialog({
  open,
  onOpenChange,
  onCreatePoll,
}: PollCreatorDialogProps) {
  const [question, setQuestion] = React.useState("");
  const [options, setOptions] = React.useState(["", ""]);
  const [allowsMultiple, setAllowsMultiple] = React.useState(false);
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      setQuestion("");
      setOptions(["", ""]);
      setAllowsMultiple(false);
    }
    onOpenChange(nextOpen);
  };

  const validOptions = options.map((o) => o.trim()).filter(Boolean);
  const canSubmit = question.trim().length >= 1 && validOptions.length >= 2;

  const handleOptionChange = (index: number, value: string) => {
    setOptions((prev) => prev.map((item, idx) => (idx === index ? value : item)));
  };

  const handleAddOption = () => {
    if (options.length < 10) {
      setOptions((prev) => [...prev, ""]);
    }
  };

  const handleRemoveOption = (index: number) => {
    if (options.length > 2) {
      setOptions((prev) => prev.filter((_, idx) => idx !== index));
    }
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!canSubmit) {
      return;
    }
    setIsSubmitting(true);
    try {
      await onCreatePoll({
        question: question.trim(),
        allowsMultiple,
        options: validOptions,
      });
      onOpenChange(false);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <BarChart3 className="size-4 text-primary" aria-hidden="true" />
            <span>Tạo thăm dò ý kiến</span>
          </DialogTitle>
          <DialogDescription>
            Đặt câu hỏi và thêm tối thiểu 2 lựa chọn để mọi người bình chọn.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="poll-question">Câu hỏi</Label>
            <Input
              id="poll-question"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="Ví dụ: Cuối tuần này đi đâu?"
              maxLength={300}
              required
            />
          </div>

          <div className="space-y-2">
            <Label>Các lựa chọn</Label>
            {options.map((opt, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <Input
                  value={opt}
                  onChange={(e) => handleOptionChange(idx, e.target.value)}
                  placeholder={`Lựa chọn ${idx + 1}`}
                  maxLength={120}
                  required={idx < 2}
                />
                {options.length > 2 ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Xóa lựa chọn ${idx + 1}`}
                    onClick={() => handleRemoveOption(idx)}
                  >
                    <Trash2 className="size-4 text-muted-foreground" aria-hidden="true" />
                  </Button>
                ) : null}
              </div>
            ))}

            {options.length < 10 ? (
              <Button type="button" variant="outline" size="sm" onClick={handleAddOption}>
                <Plus className="size-4" aria-hidden="true" />
                <span>Thêm lựa chọn</span>
              </Button>
            ) : null}
          </div>

          <div className="flex items-center justify-between gap-3 rounded-xl border border-border px-3 py-2.5">
            <Label htmlFor="poll-allows-multiple" className="text-sm font-normal">
              Cho phép chọn nhiều phương án
            </Label>
            <Switch
              id="poll-allows-multiple"
              checked={allowsMultiple}
              onCheckedChange={setAllowsMultiple}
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
            <Button type="submit" disabled={!canSubmit || isSubmitting}>
              {isSubmitting ? "Đang tạo..." : "Tạo thăm dò"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
