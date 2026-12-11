// SPDX-License-Identifier: MIT
"use client";

import * as React from "react";
import { Loader2, Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import type { GifItemDTO } from "@/types/domain";

interface GifDrawerProps {
  onSelectGif: (gif: GifItemDTO) => void;
}

export function GifDrawer({ onSelectGif }: GifDrawerProps) {
  const [query, setQuery] = React.useState("");
  const [gifs, setGifs] = React.useState<GifItemDTO[]>([]);
  const [isLoading, setIsLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    const controller = new AbortController();
    const trimmed = query.trim();
    const timer = window.setTimeout(
      async () => {
        setIsLoading(true);
        setError(null);
        try {
          const endpoint = trimmed
            ? `/api/gifs/search?q=${encodeURIComponent(trimmed)}`
            : "/api/gifs/trending";
          const res = await fetch(endpoint, { signal: controller.signal });
          const json = (await res.json().catch(() => null)) as {
            items?: GifItemDTO[];
            gifs?: GifItemDTO[];
            results?: GifItemDTO[];
            error?: string;
          } | null;

          if (!res.ok || !json) {
            throw new Error(json?.error ?? "Không thể tải danh sách GIF.");
          }

          const list = json.items ?? json.gifs ?? json.results ?? [];
          setGifs(list);
        } catch (err) {
          if ((err as Error).name !== "AbortError") {
            setError(err instanceof Error ? err.message : "Không thể tải GIF.");
          }
        } finally {
          setIsLoading(false);
        }
      },
      trimmed ? 320 : 0,
    );

    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [query]);

  return (
    <div
      role="region"
      aria-label="Tìm và gửi GIF"
      className="w-72 overflow-hidden rounded-2xl border border-border bg-popover p-3 text-popover-foreground shadow-xl sm:w-80"
    >
      <div className="relative mb-2">
        <Search
          className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground"
          aria-hidden="true"
        />
        <Input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Tìm kiếm GIF..."
          aria-label="Tìm kiếm GIF"
          className="h-9 pl-8 text-xs"
        />
      </div>

      <div className="max-h-60 overflow-y-auto">
        {isLoading ? (
          <div className="flex h-36 items-center justify-center gap-2 text-xs text-muted-foreground">
            <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            <span>Đang tải GIF...</span>
          </div>
        ) : error ? (
          <p role="alert" className="py-6 text-center text-xs text-destructive">
            {error}
          </p>
        ) : gifs.length === 0 ? (
          <p className="py-6 text-center text-xs text-muted-foreground">
            Không tìm thấy GIF phù hợp.
          </p>
        ) : (
          <div className="grid grid-cols-2 gap-1.5">
            {gifs.map((gif) => (
              <button
                key={gif.id}
                type="button"
                aria-label={gif.title || "Gửi ảnh GIF"}
                onClick={() => onSelectGif(gif)}
                className="overflow-hidden rounded-lg border border-border bg-muted transition-opacity hover:opacity-90"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={gif.previewUrl}
                  alt={gif.title || "GIF"}
                  className="h-24 w-full object-cover"
                  loading="lazy"
                />
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
