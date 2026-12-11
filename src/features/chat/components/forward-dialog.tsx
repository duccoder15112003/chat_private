// SPDX-License-Identifier: MIT
"use client";

import * as React from "react";
import { Check, Forward, Search } from "lucide-react";
import { toast } from "sonner";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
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
import { forwardMessageViaApi } from "@/features/chat/api/mutations";
import { getThreadAvatarUrl, getThreadDisplayName } from "@/features/chat/utils/format";
import { getInitials } from "@/lib/utils";
import type { ThreadSummary } from "@/types/domain";

interface ForwardDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  sourceMessageId: string | null;
  threads: ThreadSummary[];
  currentUserId: string;
}

export function ForwardDialog({
  open,
  onOpenChange,
  sourceMessageId,
  threads,
  currentUserId,
}: ForwardDialogProps) {
  const [search, setSearch] = React.useState("");
  const [selectedIds, setSelectedIds] = React.useState<string[]>([]);
  const [isSending, setIsSending] = React.useState(false);

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      setSearch("");
      setSelectedIds([]);
    }
    onOpenChange(nextOpen);
  };

  const filteredThreads = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return threads.filter((t) => {
      const name = getThreadDisplayName(t, currentUserId).toLowerCase();
      return !q || name.includes(q);
    });
  }, [threads, search, currentUserId]);

  const toggleThread = (threadId: string) => {
    setSelectedIds((prev) => {
      if (prev.includes(threadId)) {
        return prev.filter((id) => id !== threadId);
      }
      if (prev.length >= 10) {
        toast.error("Chỉ có thể chuyển tiếp tối đa 10 cuộc trò chuyện cùng lúc.");
        return prev;
      }
      return [...prev, threadId];
    });
  };

  const handleSubmit = async () => {
    if (!sourceMessageId || selectedIds.length === 0) {
      return;
    }
    setIsSending(true);
    try {
      await forwardMessageViaApi({
        sourceMessageId,
        targetThreadIds: selectedIds,
      });
      toast.success("Đã chuyển tiếp tin nhắn.");
      onOpenChange(false);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Không thể chuyển tiếp tin nhắn.",
      );
    } finally {
      setIsSending(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Forward className="size-4 text-primary" aria-hidden="true" />
            <span>Chuyển tiếp tin nhắn</span>
          </DialogTitle>
          <DialogDescription>
            Chọn tối đa 10 cuộc trò chuyện để gửi tiếp tin nhắn này.
          </DialogDescription>
        </DialogHeader>

        <div className="relative">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm cuộc trò chuyện..."
            aria-label="Tìm cuộc trò chuyện để chuyển tiếp"
            className="pl-9"
          />
        </div>

        <ul className="max-h-64 divide-y divide-border overflow-y-auto rounded-xl border border-border">
          {filteredThreads.length === 0 ? (
            <li className="px-4 py-6 text-center text-sm text-muted-foreground">
              Không tìm thấy cuộc trò chuyện nào.
            </li>
          ) : (
            filteredThreads.map((thread) => {
              const name = getThreadDisplayName(thread, currentUserId);
              const avatar = getThreadAvatarUrl(thread, currentUserId);
              const selected = selectedIds.includes(thread.id);

              return (
                <li key={thread.id}>
                  <button
                    type="button"
                    onClick={() => toggleThread(thread.id)}
                    className="flex min-h-12 w-full items-center justify-between gap-3 px-3 py-2 text-left transition-colors hover:bg-muted"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <Avatar className="size-9">
                        <AvatarImage src={avatar ?? undefined} alt={name} />
                        <AvatarFallback>{getInitials(name)}</AvatarFallback>
                      </Avatar>
                      <span className="truncate text-sm font-medium text-foreground">
                        {name}
                      </span>
                    </div>
                    <span
                      aria-hidden="true"
                      className={`flex size-5 shrink-0 items-center justify-center rounded-full border ${
                        selected
                          ? "border-primary bg-primary text-on-primary"
                          : "border-input bg-background"
                      }`}
                    >
                      {selected ? <Check className="size-3.5" /> : null}
                    </span>
                  </button>
                </li>
              );
            })
          )}
        </ul>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={isSending}
          >
            Hủy
          </Button>
          <Button
            type="button"
            disabled={isSending || selectedIds.length === 0}
            onClick={() => void handleSubmit()}
          >
            {isSending ? "Đang chuyển tiếp..." : `Chuyển tiếp (${selectedIds.length})`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
