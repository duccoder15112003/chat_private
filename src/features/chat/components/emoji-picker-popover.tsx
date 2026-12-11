// SPDX-License-Identifier: MIT
"use client";

import * as React from "react";
import { EmojiPicker } from "frimousse";

interface EmojiPickerPanelProps {
  onSelectEmoji: (emoji: string) => void;
  className?: string;
}

export function EmojiPickerPanel({ onSelectEmoji, className }: EmojiPickerPanelProps) {
  return (
    <div
      className={`w-72 overflow-hidden rounded-2xl border border-border bg-popover p-2 text-popover-foreground shadow-xl sm:w-80 ${className ?? ""}`}
    >
      <EmojiPicker.Root
        locale="vi"
        columns={8}
        onEmojiSelect={({ emoji }) => onSelectEmoji(emoji)}
        className="flex h-72 flex-col"
      >
        <EmojiPicker.Search
          placeholder="Tìm biểu tượng cảm xúc..."
          aria-label="Tìm biểu tượng cảm xúc"
          className="mb-2 h-9 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-ring"
        />
        <EmojiPicker.Viewport className="relative flex-1 overflow-y-auto">
          <EmojiPicker.Loading className="flex h-full items-center justify-center text-xs text-muted-foreground">
            Đang tải biểu tượng...
          </EmojiPicker.Loading>
          <EmojiPicker.Empty className="flex h-full items-center justify-center text-xs text-muted-foreground">
            {({ search }) => `Không tìm thấy "${search}"`}
          </EmojiPicker.Empty>
          <EmojiPicker.List
            components={{
              CategoryHeader: ({ category, ...props }) => (
                <div
                  {...props}
                  className="sticky top-0 z-10 bg-popover/95 px-2 py-1 text-[11px] font-semibold text-muted-foreground backdrop-blur-xs"
                >
                  {category.label}
                </div>
              ),
              Row: ({ children, ...props }) => (
                <div {...props} className="grid grid-cols-8 gap-0.5 px-1">
                  {children}
                </div>
              ),
              Emoji: ({ emoji, ...props }) => (
                <button
                  type="button"
                  {...props}
                  aria-label={emoji.label}
                  className={`flex size-8 items-center justify-center rounded-lg text-lg transition-colors ${
                    emoji.isActive ? "bg-muted" : "hover:bg-muted"
                  }`}
                >
                  {emoji.emoji}
                </button>
              ),
            }}
          />
        </EmojiPicker.Viewport>
      </EmojiPicker.Root>
    </div>
  );
}
