// SPDX-License-Identifier: MIT
"use client";

import * as React from "react";
import { CheckCircle2 } from "lucide-react";
import { toast } from "sonner";
import { togglePollVote } from "@/features/chat/api/mutations";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import type { PollDTO } from "@/types/domain";

interface PollCardProps {
  poll: PollDTO;
  currentUserId: string;
  onVoted: () => void;
}

export function PollCard({ poll, currentUserId, onVoted }: PollCardProps) {
  const supabase = React.useMemo(() => createBrowserSupabaseClient(), []);
  const [busyOptionId, setBusyOptionId] = React.useState<string | null>(null);

  const handleVote = async (optionId: string, votedByMe: boolean) => {
    setBusyOptionId(optionId);
    try {
      await togglePollVote({
        supabase,
        pollId: poll.id,
        optionId,
        userId: currentUserId,
        votedByMe,
      });
      onVoted();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Không thể bình chọn.");
    } finally {
      setBusyOptionId(null);
    }
  };

  return (
    <div className="min-w-56 max-w-xs space-y-2.5 rounded-2xl border border-border bg-card p-3.5 text-card-foreground shadow-xs">
      <div>
        <p className="text-sm font-semibold text-foreground">{poll.question}</p>
        <p className="text-[11px] text-muted-foreground">
          {poll.allowsMultiple ? "Chọn nhiều phương án" : "Chọn một phương án"} •{" "}
          {poll.totalVotes} lượt bình chọn
        </p>
      </div>

      <div className="space-y-1.5">
        {poll.options.map((option) => {
          const pct =
            poll.totalVotes > 0
              ? Math.round((option.voteCount / poll.totalVotes) * 100)
              : 0;
          const isBusy = busyOptionId === option.id;

          return (
            <button
              key={option.id}
              type="button"
              disabled={isBusy}
              onClick={() => void handleVote(option.id, option.votedByMe)}
              className={`relative flex min-h-10 w-full items-center justify-between gap-2 overflow-hidden rounded-xl border px-3 py-2 text-left text-xs transition-colors ${
                option.votedByMe
                  ? "border-primary bg-primary/10 font-semibold text-foreground"
                  : "border-border bg-background text-foreground hover:bg-muted"
              }`}
            >
              <span
                aria-hidden="true"
                style={{ width: `${pct}%` }}
                className="pointer-events-none absolute inset-y-0 left-0 bg-primary/15 transition-all duration-200"
              />
              <span className="relative z-10 flex items-center gap-1.5 truncate">
                {option.votedByMe ? (
                  <CheckCircle2
                    className="size-3.5 shrink-0 text-primary"
                    aria-hidden="true"
                  />
                ) : null}
                <span className="truncate">{option.text}</span>
              </span>
              <span className="relative z-10 shrink-0 font-medium text-muted-foreground">
                {option.voteCount} ({pct}%)
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
