// SPDX-License-Identifier: MIT
"use client";

import * as React from "react";
import {
  BarChart3,
  FileIcon,
  Film,
  ImagePlus,
  Loader2,
  Mic,
  Paperclip,
  PlusCircle,
  SendHorizontal,
  Smile,
  Sticker,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Textarea } from "@/components/ui/textarea";
import { isSingleLargeEmoji } from "@/features/chat/utils/format";
import {
  detectUploadKindForFile,
  uploadFileToCloudinary,
  type VerifiedAttachmentUpload,
} from "@/features/chat/utils/upload";
import type { StickerItem } from "@/lib/stickers/catalog";
import type { GifItemDTO, MessageItem, MessageType } from "@/types/domain";
import { AudioRecorder } from "./audio-recorder";
import { EmojiPickerPanel } from "./emoji-picker-popover";
import { GifDrawer } from "./gif-drawer";
import { PollCreatorDialog } from "./poll-creator-dialog";
import { StickerDrawer } from "./sticker-drawer";

interface PendingFileItem {
  localId: string;
  fileName: string;
  kind: "image" | "video" | "audio" | "file";
  uploading: boolean;
  uploaded?: VerifiedAttachmentUpload;
}

interface ComposerProps {
  threadId: string;
  isGroup: boolean;
  customEmoji: string;
  disabled: boolean;
  replyToMessage: MessageItem | null;
  onCancelReply: () => void;
  onTypingChange: (isTyping: boolean) => void;
  onSendMessage: (input: {
    type: Exclude<MessageType, "system">;
    content?: string | null;
    metadata?: Record<string, unknown>;
    replyToMessageId?: string | null;
    attachmentTokens?: string[];
    poll?: { question: string; allowsMultiple: boolean; options: string[] };
  }) => Promise<void>;
}

type ActiveDrawer = "none" | "emoji" | "sticker" | "gif";

export function Composer({
  threadId,
  isGroup,
  customEmoji,
  disabled,
  replyToMessage,
  onCancelReply,
  onTypingChange,
  onSendMessage,
}: ComposerProps) {
  const [text, setText] = React.useState("");
  const [drawer, setDrawer] = React.useState<ActiveDrawer>("none");
  const [isRecordingAudio, setIsRecordingAudio] = React.useState(false);
  const [pollDialogOpen, setPollDialogOpen] = React.useState(false);
  const [pendingFiles, setPendingFiles] = React.useState<PendingFileItem[]>([]);
  const [isDragging, setIsDragging] = React.useState(false);

  const fileInputRef = React.useRef<HTMLInputElement>(null);
  const typingTimeoutRef = React.useRef<number | null>(null);
  const drawerContainerRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        if (drawer !== "none") {
          setDrawer("none");
        } else if (replyToMessage) {
          onCancelReply();
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [drawer, replyToMessage, onCancelReply]);

  React.useEffect(() => {
    if (drawer === "none") {
      return;
    }
    const handleClickOutside = (event: MouseEvent) => {
      if (
        drawerContainerRef.current &&
        !drawerContainerRef.current.contains(event.target as Node)
      ) {
        setDrawer("none");
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [drawer]);

  const handleFilesSelected = async (files: FileList | File[]) => {
    const fileArray = Array.from(files).slice(0, 5);
    if (fileArray.length === 0) {
      return;
    }

    for (const file of fileArray) {
      const detectedKind = detectUploadKindForFile(file);
      const kind =
        detectedKind === "avatar"
          ? "image"
          : (detectedKind as "image" | "video" | "audio" | "file");
      const localId = crypto.randomUUID();

      setPendingFiles((prev) => [
        ...prev,
        { localId, fileName: file.name, kind, uploading: true },
      ]);

      try {
        const result = await uploadFileToCloudinary({
          file,
          kind,
          threadId,
        });
        if ("attachmentToken" in result) {
          setPendingFiles((prev) =>
            prev.map((item) =>
              item.localId === localId
                ? { ...item, uploading: false, uploaded: result }
                : item,
            ),
          );
        }
      } catch (error) {
        toast.error(
          error instanceof Error ? error.message : `Không thể tải ${file.name} lên.`,
        );
        setPendingFiles((prev) => prev.filter((item) => item.localId !== localId));
      }
    }
  };

  const handleTextChange = (value: string) => {
    setText(value);
    onTypingChange(value.trim().length > 0);

    if (typingTimeoutRef.current) {
      window.clearTimeout(typingTimeoutRef.current);
    }
    if (value.trim().length > 0) {
      typingTimeoutRef.current = window.setTimeout(() => {
        onTypingChange(false);
      }, 3000);
    }
  };

  const handleSend = async () => {
    if (disabled) {
      return;
    }
    if (pendingFiles.some((f) => f.uploading)) {
      toast.info("Vui lòng đợi tệp tải lên hoàn tất.");
      return;
    }

    const readyFiles = pendingFiles.filter((f) => Boolean(f.uploaded));
    const trimmed = text.trim();

    if (readyFiles.length > 0) {
      const firstKind = readyFiles[0]!.kind;
      const tokens = readyFiles
        .map((f) => f.uploaded?.attachmentToken)
        .filter((t): t is string => Boolean(t));

      setPendingFiles([]);
      setText("");
      onTypingChange(false);

      await onSendMessage({
        type: firstKind,
        content: trimmed || null,
        replyToMessageId: replyToMessage?.id ?? null,
        attachmentTokens: tokens,
      });
      onCancelReply();
      return;
    }

    if (!trimmed) {
      await onSendMessage({
        type: "emoji",
        content: customEmoji || "👍",
        replyToMessageId: replyToMessage?.id ?? null,
      });
      onCancelReply();
      return;
    }

    const msgType: "emoji" | "text" = isSingleLargeEmoji(trimmed) ? "emoji" : "text";
    setText("");
    onTypingChange(false);

    await onSendMessage({
      type: msgType,
      content: trimmed,
      replyToMessageId: replyToMessage?.id ?? null,
    });
    onCancelReply();
  };

  const handleSelectSticker = async (sticker: StickerItem) => {
    setDrawer("none");
    await onSendMessage({
      type: "sticker",
      content: sticker.label,
      metadata: {
        stickerId: sticker.id,
        label: sticker.label,
        url: sticker.url,
      },
      replyToMessageId: replyToMessage?.id ?? null,
    });
    onCancelReply();
  };

  const handleSelectGif = async (gif: GifItemDTO) => {
    setDrawer("none");
    await onSendMessage({
      type: "gif",
      content: gif.title || "GIF",
      metadata: {
        id: gif.id,
        title: gif.title,
        gifUrl: gif.gifUrl,
        previewUrl: gif.previewUrl,
        width: gif.width,
        height: gif.height,
      },
      replyToMessageId: replyToMessage?.id ?? null,
    });
    onCancelReply();
  };

  const handleSendAudioBlob = async (
    blob: Blob,
    mimeType: string,
    durationMs: number,
  ) => {
    const ext = mimeType.includes("ogg")
      ? "ogg"
      : mimeType.includes("mp4")
        ? "m4a"
        : "webm";
    const file = new File([blob], `voice-${Date.now()}.${ext}`, { type: mimeType });
    const result = await uploadFileToCloudinary({
      file,
      kind: "audio",
      threadId,
    });
    if ("attachmentToken" in result) {
      setIsRecordingAudio(false);
      await onSendMessage({
        type: "audio",
        content: null,
        metadata: { durationMs },
        replyToMessageId: replyToMessage?.id ?? null,
        attachmentTokens: [result.attachmentToken],
      });
      onCancelReply();
    }
  };

  const hasContentOrFiles =
    text.trim().length > 0 || pendingFiles.some((item) => Boolean(item.uploaded));

  return (
    <div
      ref={drawerContainerRef}
      onDragOver={(e) => {
        e.preventDefault();
        if (!disabled) setIsDragging(true);
      }}
      onDragLeave={() => setIsDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setIsDragging(false);
        if (!disabled && e.dataTransfer.files.length > 0) {
          void handleFilesSelected(e.dataTransfer.files);
        }
      }}
      className={`relative border-t border-border bg-card px-3 py-2.5 sm:px-4 ${
        isDragging ? "ring-2 ring-primary ring-inset" : ""
      }`}
    >
      {drawer !== "none" ? (
        <div className="absolute right-3 bottom-full z-30 mb-2 sm:right-4">
          {drawer === "emoji" ? (
            <EmojiPickerPanel
              onSelectEmoji={(emoji) => setText((prev) => prev + emoji)}
            />
          ) : drawer === "sticker" ? (
            <StickerDrawer onSelectSticker={(s) => void handleSelectSticker(s)} />
          ) : (
            <GifDrawer onSelectGif={(g) => void handleSelectGif(g)} />
          )}
        </div>
      ) : null}

      {replyToMessage ? (
        <div className="mb-2 flex items-center justify-between gap-2 rounded-xl border border-border bg-muted/60 px-3 py-2 text-xs">
          <div className="min-w-0 flex-1">
            <p className="font-semibold text-foreground">
              Đang trả lời {replyToMessage.sender?.displayName ?? "tin nhắn"}
            </p>
            <p className="truncate text-muted-foreground">
              {replyToMessage.isUnsent
                ? "Tin nhắn đã thu hồi"
                : replyToMessage.content || "Tệp đính kèm"}
            </p>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label="Hủy trả lời"
            onClick={onCancelReply}
            className="size-11 min-h-11 min-w-11 sm:size-7 sm:min-h-7 sm:min-w-7"
          >
            <X className="size-3.5" aria-hidden="true" />
          </Button>
        </div>
      ) : null}

      {pendingFiles.length > 0 ? (
        <div className="mb-2 flex flex-wrap gap-2">
          {pendingFiles.map((item) => (
            <div
              key={item.localId}
              className="flex items-center gap-2 rounded-xl border border-border bg-muted/60 px-2.5 py-1.5 text-xs"
            >
              {item.uploading ? (
                <Loader2
                  className="size-3.5 animate-spin text-primary"
                  aria-hidden="true"
                />
              ) : item.kind === "image" ? (
                <ImagePlus className="size-3.5 text-primary" aria-hidden="true" />
              ) : (
                <FileIcon className="size-3.5 text-primary" aria-hidden="true" />
              )}
              <span className="max-w-36 truncate text-foreground">{item.fileName}</span>
              <button
                type="button"
                aria-label={`Bỏ tệp ${item.fileName}`}
                onClick={() =>
                  setPendingFiles((prev) =>
                    prev.filter((f) => f.localId !== item.localId),
                  )
                }
                className="text-muted-foreground hover:text-foreground"
              >
                <X className="size-3.5" aria-hidden="true" />
              </button>
            </div>
          ))}
        </div>
      ) : null}

      {isRecordingAudio ? (
        <AudioRecorder
          onCancel={() => setIsRecordingAudio(false)}
          onSendAudioBlob={handleSendAudioBlob}
        />
      ) : (
        <div className="flex items-end gap-1.5 sm:gap-2">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                disabled={disabled}
                aria-label="Thêm tiện ích soạn tin"
              >
                <PlusCircle className="size-5 text-primary" aria-hidden="true" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start">
              <DropdownMenuItem onSelect={() => setIsRecordingAudio(true)}>
                <Mic aria-hidden="true" />
                <span>Gửi clip âm thanh</span>
              </DropdownMenuItem>
              {isGroup ? (
                <DropdownMenuItem onSelect={() => setPollDialogOpen(true)}>
                  <BarChart3 aria-hidden="true" />
                  <span>Tạo thăm dò ý kiến</span>
                </DropdownMenuItem>
              ) : null}
              <DropdownMenuItem
                onSelect={() => setDrawer((d) => (d === "sticker" ? "none" : "sticker"))}
                className="sm:hidden"
              >
                <Sticker aria-hidden="true" />
                <span>Chọn nhãn dán</span>
              </DropdownMenuItem>
              <DropdownMenuItem
                onSelect={() => setDrawer((d) => (d === "gif" ? "none" : "gif"))}
                className="sm:hidden"
              >
                <Film aria-hidden="true" />
                <span>Chọn ảnh GIF</span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          <input
            ref={fileInputRef}
            type="file"
            multiple
            className="sr-only"
            aria-label="Chọn tệp đính kèm"
            onChange={(e) => {
              if (e.target.files) {
                void handleFilesSelected(e.target.files);
              }
              e.target.value = "";
            }}
          />

          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            disabled={disabled}
            aria-label="Đính kèm ảnh, video hoặc tài liệu"
            onClick={() => fileInputRef.current?.click()}
          >
            <Paperclip className="size-5 text-primary" aria-hidden="true" />
          </Button>

          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            disabled={disabled}
            aria-label="Chọn nhãn dán"
            onClick={() => setDrawer((d) => (d === "sticker" ? "none" : "sticker"))}
            className="hidden sm:inline-flex"
          >
            <Sticker className="size-5 text-primary" aria-hidden="true" />
          </Button>

          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            disabled={disabled}
            aria-label="Chọn ảnh GIF"
            onClick={() => setDrawer((d) => (d === "gif" ? "none" : "gif"))}
            className="hidden text-xs font-bold text-primary sm:inline-flex"
          >
            GIF
          </Button>

          <div className="relative flex-1">
            <Textarea
              value={text}
              disabled={disabled}
              rows={1}
              maxLength={10000}
              placeholder={
                disabled ? "Không thể gửi tin nhắn lúc này" : "Nhập tin nhắn..."
              }
              aria-label="Nội dung tin nhắn"
              onChange={(e) => handleTextChange(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  void handleSend();
                }
              }}
              onPaste={(e) => {
                const pastedFiles = e.clipboardData.files;
                if (pastedFiles && pastedFiles.length > 0) {
                  e.preventDefault();
                  void handleFilesSelected(pastedFiles);
                }
              }}
              className="max-h-32 min-h-11 resize-none rounded-2xl bg-muted/60 pr-10 py-2.5"
            />
            <button
              type="button"
              disabled={disabled}
              aria-label="Mở bảng biểu tượng cảm xúc"
              onClick={() => setDrawer((d) => (d === "emoji" ? "none" : "emoji"))}
              className="absolute right-0.5 bottom-0.5 inline-flex size-11 min-h-11 min-w-11 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground sm:right-2 sm:bottom-2 sm:size-8 sm:min-h-8 sm:min-w-8"
            >
              <Smile className="size-4" aria-hidden="true" />
            </button>
          </div>

          <Button
            type="button"
            variant={hasContentOrFiles ? "default" : "ghost"}
            size={hasContentOrFiles ? "default" : "icon"}
            disabled={disabled}
            aria-label={hasContentOrFiles ? "Gửi tin nhắn" : `Gửi nhanh ${customEmoji}`}
            onClick={() => void handleSend()}
            className={hasContentOrFiles ? "rounded-full px-4" : "rounded-full text-xl"}
          >
            {hasContentOrFiles ? (
              <>
                <SendHorizontal className="size-4" aria-hidden="true" />
                <span className="hidden sm:inline">Gửi</span>
              </>
            ) : (
              <span>{customEmoji || "👍"}</span>
            )}
          </Button>
        </div>
      )}

      <PollCreatorDialog
        open={pollDialogOpen}
        onOpenChange={setPollDialogOpen}
        onCreatePoll={async (poll) => {
          await onSendMessage({
            type: "poll",
            content: poll.question,
            poll,
          });
        }}
      />
    </div>
  );
}
