// SPDX-License-Identifier: MIT
"use client";

import * as React from "react";
import { STICKER_CATALOG, type StickerItem } from "@/lib/stickers/catalog";

interface StickerDrawerProps {
  onSelectSticker: (sticker: StickerItem) => void;
}

export function StickerDrawer({ onSelectSticker }: StickerDrawerProps) {
  return (
    <div
      role="region"
      aria-label="Chọn nhãn dán"
      className="w-72 overflow-hidden rounded-2xl border border-border bg-popover p-3 text-popover-foreground shadow-xl sm:w-80"
    >
      <p className="mb-2 text-xs font-semibold text-muted-foreground uppercase">
        Bộ nhãn dán Mèo dễ thương
      </p>
      <div className="grid max-h-64 grid-cols-4 gap-2 overflow-y-auto">
        {STICKER_CATALOG.map((sticker) => (
          <button
            key={sticker.id}
            type="button"
            title={sticker.label}
            aria-label={`Gửi nhãn dán ${sticker.label}`}
            onClick={() => onSelectSticker(sticker)}
            className="flex aspect-square items-center justify-center rounded-xl p-1.5 transition-colors hover:bg-muted"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={sticker.url}
              alt={sticker.label}
              className="size-14 object-contain"
              loading="lazy"
            />
          </button>
        ))}
      </div>
    </div>
  );
}
