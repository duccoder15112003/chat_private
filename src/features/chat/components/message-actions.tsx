// SPDX-License-Identifier: MIT
"use client";

import * as React from "react";
import {
  EyeOff,
  Flag,
  Forward,
  MoreVertical,
  Pin,
  PinOff,
  Plus,
  Reply,
  RotateCcw,
  SmilePlus,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { QUICK_REACTION_EMOJIS } from "@/features/chat/utils/format";
import type { MessageItem } from "@/types/domain";
import { EmojiPickerPanel } from "./emoji-picker-popover";

interface MessageActionsProps {
  message: MessageItem;
  isOwn: boolean;
  isPinned: boolean;
  forceOpenMenu?: boolean;
  onCloseForceMenu?: () => void;
  onReact: (emoji: string) => void;
  onReply: () => void;
  onUnsend: () => void;
  onHideForSelf: () => void;
  onForward: () => void;
  onTogglePin: () => void;
  onReport: () => void;
}

export function MessageActions({
  message,
  isOwn,
  isPinned,
  forceOpenMenu = false,
  onCloseForceMenu,
  onReact,
  onReply,
  onUnsend,
  onHideForSelf,
  onForward,
  onTogglePin,
  onReport,
}: MessageActionsProps) {
  const [showReactionTray, setShowReactionTray] = React.useState(false);
  const [showFullPicker, setShowFullPicker] = React.useState(false);

  if (message.isUnsent || message.type === "system") {
    return null;
  }

  return (
    <div
      className={`relative flex items-center gap-0.5 transition-opacity ${
        forceOpenMenu || showReactionTray || showFullPicker
          ? "opacity-100"
          : "opacity-0 group-hover:opacity-100 focus-within:opacity-100"
      }`}
    >
      <div className="relative">
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label="Thả cảm xúc"
          onClick={() => {
            setShowReactionTray((v) => !v);
            setShowFullPicker(false);
          }}
          className="size-11 min-h-11 min-w-11 rounded-full text-muted-foreground hover:text-foreground sm:size-8 sm:min-h-8 sm:min-w-8"
        >
          <SmilePlus className="size-4" aria-hidden="true" />
        </Button>

        {showReactionTray ? (
          <div
            role="toolbar"
            aria-label="Chọn nhanh cảm xúc"
            className={`absolute bottom-full z-30 mb-1 flex items-center gap-1 rounded-full border border-border bg-popover p-1 shadow-lg ${
              isOwn ? "right-0" : "left-0"
            }`}
          >
            {QUICK_REACTION_EMOJIS.map((emoji) => (
              <button
                key={emoji}
                type="button"
                aria-label={`Thả cảm xúc ${emoji}`}
                onClick={() => {
                  onReact(emoji);
                  setShowReactionTray(false);
                }}
                className="flex size-8 items-center justify-center rounded-full text-base transition-transform hover:scale-115 hover:bg-muted"
              >
                {emoji}
              </button>
            ))}
            <button
              type="button"
              aria-label="Mở bảng biểu tượng cảm xúc đầy đủ"
              onClick={() => {
                setShowReactionTray(false);
                setShowFullPicker(true);
              }}
              className="flex size-8 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <Plus className="size-4" aria-hidden="true" />
            </button>
          </div>
        ) : null}

        {showFullPicker ? (
          <div
            className={`absolute bottom-full z-40 mb-1 ${isOwn ? "right-0" : "left-0"}`}
          >
            <EmojiPickerPanel
              onSelectEmoji={(emoji) => {
                onReact(emoji);
                setShowFullPicker(false);
              }}
            />
          </div>
        ) : null}
      </div>

      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        aria-label="Trả lời tin nhắn"
        onClick={onReply}
        className="size-11 min-h-11 min-w-11 rounded-full text-muted-foreground hover:text-foreground sm:size-8 sm:min-h-8 sm:min-w-8"
      >
        <Reply className="size-4" aria-hidden="true" />
      </Button>

      <DropdownMenu
        open={forceOpenMenu ? true : undefined}
        onOpenChange={(open) => {
          if (!open) onCloseForceMenu?.();
        }}
      >
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label="Thao tác khác với tin nhắn"
            className="size-11 min-h-11 min-w-11 rounded-full text-muted-foreground hover:text-foreground sm:size-8 sm:min-h-8 sm:min-w-8"
          >
            <MoreVertical className="size-4" aria-hidden="true" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align={isOwn ? "end" : "start"}>
          {isOwn ? (
            <DropdownMenuItem destructive onSelect={onUnsend}>
              <RotateCcw aria-hidden="true" />
              <span>Thu hồi với mọi người</span>
            </DropdownMenuItem>
          ) : null}

          <DropdownMenuItem onSelect={onHideForSelf}>
            <EyeOff aria-hidden="true" />
            <span>Xóa ở phía bạn</span>
          </DropdownMenuItem>

          {message.type !== "poll" ? (
            <DropdownMenuItem onSelect={onForward}>
              <Forward aria-hidden="true" />
              <span>Chuyển tiếp</span>
            </DropdownMenuItem>
          ) : null}

          <DropdownMenuItem onSelect={onTogglePin}>
            {isPinned ? (
              <>
                <PinOff aria-hidden="true" />
                <span>Bỏ ghim</span>
              </>
            ) : (
              <>
                <Pin aria-hidden="true" />
                <span>Ghim</span>
              </>
            )}
          </DropdownMenuItem>

          {!isOwn ? (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem destructive onSelect={onReport}>
                <Flag aria-hidden="true" />
                <span>Báo cáo</span>
              </DropdownMenuItem>
            </>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
