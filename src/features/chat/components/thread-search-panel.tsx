// SPDX-License-Identifier: MIT
"use client";

import * as React from "react";
import { ArrowLeft, Loader2, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import { formatRelativeTimeVi } from "@/lib/utils";
import type { Database } from "@/types/database";

interface ThreadSearchPanelProps {
  threadId: string;
  onBack: () => void;
  onSelectMessage: (messageId: string) => void;
}

type MessageRow = Database["public"]["Tables"]["messages"]["Row"];

export function ThreadSearchPanel({
  threadId,
  onBack,
  onSelectMessage,
}: ThreadSearchPanelProps) {
  const supabase = React.useMemo(() => createBrowserSupabaseClient(), []);
  const [query, setQuery] = React.useState("");
  const [results, setResults] = React.useState<MessageRow[]>([]);
  const [isLoading, setIsLoading] = React.useState(false);

  React.useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 1) {
      return;
    }

    const timer = window.setTimeout(async () => {
      setIsLoading(true);
      const { data } = await supabase.rpc("search_messages_in_thread", {
        p_thread_id: threadId,
        p_query: trimmed,
        p_limit: 30,
      });
      setIsLoading(false);
      setResults(data ?? []);
    }, 280);

    return () => window.clearTimeout(timer);
  }, [query, supabase, threadId]);

  const displayedResults = query.trim().length < 1 ? [] : results;

  return (
    <div className="flex h-full flex-col bg-card">
      <div className="flex items-center gap-2 border-b border-border px-3 py-3">
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label="Quay lại thông tin đoạn chat"
          onClick={onBack}
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
        </Button>
        <h2 className="text-sm font-semibold text-foreground">Tìm trong đoạn chat</h2>
      </div>

      <div className="p-3">
        <div className="relative">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Nhập từ khóa tin nhắn..."
            aria-label="Tìm kiếm nội dung trong đoạn chat"
            className="pl-9"
          />
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-3 pb-4">
        {isLoading ? (
          <div className="flex items-center justify-center gap-2 py-8 text-xs text-muted-foreground">
            <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            <span>Đang tìm kiếm...</span>
          </div>
        ) : query.trim().length === 0 ? (
          <p className="py-6 text-center text-xs text-muted-foreground">
            Tìm kiếm tin nhắn theo nội dung tiếng Việt có dấu hoặc không dấu.
          </p>
        ) : displayedResults.length === 0 ? (
          <p className="py-6 text-center text-xs text-muted-foreground">
            Không tìm thấy tin nhắn nào khớp từ khóa.
          </p>
        ) : (
          <ul className="space-y-1.5">
            {displayedResults.map((msg) => (
              <li key={msg.id}>
                <button
                  type="button"
                  onClick={() => onSelectMessage(msg.id)}
                  className="w-full rounded-xl border border-border bg-background p-2.5 text-left transition-colors hover:bg-muted"
                >
                  <p className="line-clamp-2 text-xs text-foreground">{msg.content}</p>
                  <p className="mt-1 text-[11px] text-muted-foreground">
                    {formatRelativeTimeVi(msg.created_at)}
                  </p>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
