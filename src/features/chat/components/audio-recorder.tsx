// SPDX-License-Identifier: MIT
"use client";

import * as React from "react";
import { Loader2, Mic, SendHorizontal, Square, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

interface AudioRecorderProps {
  onCancel: () => void;
  onSendAudioBlob: (blob: Blob, mimeType: string, durationMs: number) => Promise<void>;
}

function formatDuration(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function AudioRecorder({ onCancel, onSendAudioBlob }: AudioRecorderProps) {
  const [isRecording, setIsRecording] = React.useState(false);
  const [isSending, setIsSending] = React.useState(false);
  const [durationMs, setDurationMs] = React.useState(0);
  const [recordedBlob, setRecordedBlob] = React.useState<Blob | null>(null);
  const [recordedMime, setRecordedMime] = React.useState("audio/webm");
  const [previewUrl, setPreviewUrl] = React.useState<string | null>(null);
  const [permissionError, setPermissionError] = React.useState<string | null>(null);

  const recorderRef = React.useRef<MediaRecorder | null>(null);
  const streamRef = React.useRef<MediaStream | null>(null);
  const chunksRef = React.useRef<Blob[]>([]);
  const startTimeRef = React.useRef<number>(0);

  const stopTracks = React.useCallback(() => {
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
  }, []);

  React.useEffect(() => {
    let active = true;

    const startRecording = async () => {
      if (
        typeof navigator === "undefined" ||
        !navigator.mediaDevices?.getUserMedia ||
        typeof MediaRecorder === "undefined"
      ) {
        setPermissionError("Trình duyệt của bạn không hỗ trợ ghi âm.");
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        if (!active) {
          for (const track of stream.getTracks()) track.stop();
          return;
        }
        streamRef.current = stream;

        const preferredTypes = [
          "audio/webm;codecs=opus",
          "audio/webm",
          "audio/ogg;codecs=opus",
          "audio/mp4",
        ];
        const supportedType = preferredTypes.find((type) =>
          MediaRecorder.isTypeSupported(type),
        );
        const recorder = supportedType
          ? new MediaRecorder(stream, { mimeType: supportedType })
          : new MediaRecorder(stream);

        recorderRef.current = recorder;
        chunksRef.current = [];
        startTimeRef.current = Date.now();
        setRecordedMime(recorder.mimeType || supportedType || "audio/webm");

        recorder.ondataavailable = (event) => {
          if (event.data.size > 0) {
            chunksRef.current.push(event.data);
          }
        };

        recorder.onstop = () => {
          stopTracks();
          const finalMime = recorder.mimeType || supportedType || "audio/webm";
          const blob = new Blob(chunksRef.current, { type: finalMime });
          setRecordedBlob(blob);
          setPreviewUrl(URL.createObjectURL(blob));
          setIsRecording(false);
        };

        recorder.start(200);
        setIsRecording(true);
      } catch {
        setPermissionError(
          "Không có quyền truy cập micro. Vui lòng cấp quyền trong trình duyệt.",
        );
      }
    };

    void startRecording();

    return () => {
      active = false;
      if (recorderRef.current && recorderRef.current.state !== "inactive") {
        recorderRef.current.stop();
      }
      stopTracks();
    };
  }, [stopTracks]);

  React.useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  React.useEffect(() => {
    if (!isRecording) {
      return;
    }
    const timer = window.setInterval(() => {
      setDurationMs(Date.now() - startTimeRef.current);
    }, 200);
    return () => window.clearInterval(timer);
  }, [isRecording]);

  const handleStopRecording = () => {
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      recorderRef.current.stop();
    }
  };

  const handleSend = async () => {
    if (!recordedBlob) {
      return;
    }
    setIsSending(true);
    try {
      await onSendAudioBlob(recordedBlob, recordedMime, durationMs);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Không thể gửi clip âm thanh.",
      );
      setIsSending(false);
    }
  };

  if (permissionError) {
    return (
      <div className="flex items-center justify-between gap-3 rounded-2xl border border-destructive/30 bg-destructive/10 px-4 py-2.5 text-sm text-destructive">
        <span>{permissionError}</span>
        <Button type="button" variant="ghost" size="sm" onClick={onCancel}>
          Đóng
        </Button>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-3 rounded-2xl border border-border bg-muted/70 px-3 py-2">
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        aria-label="Hủy ghi âm"
        onClick={onCancel}
        disabled={isSending}
      >
        <Trash2 className="size-4 text-destructive" aria-hidden="true" />
      </Button>

      <div className="flex min-w-0 flex-1 items-center gap-3">
        {isRecording ? (
          <>
            <span className="flex items-center gap-2 text-xs font-semibold text-destructive">
              <Mic className="size-4 animate-pulse" aria-hidden="true" />
              <span>Đang ghi</span>
            </span>
            <div className="flex flex-1 items-center gap-1" aria-hidden="true">
              <span className="h-3 w-1 animate-pulse rounded-full bg-primary" />
              <span className="h-5 w-1 animate-pulse rounded-full bg-primary/80" />
              <span className="h-2.5 w-1 animate-pulse rounded-full bg-primary/60" />
              <span className="h-4 w-1 animate-pulse rounded-full bg-primary/90" />
              <span className="h-3 w-1 animate-pulse rounded-full bg-primary/70" />
            </div>
            <span className="font-mono text-xs text-foreground">
              {formatDuration(durationMs)}
            </span>
          </>
        ) : previewUrl ? (
          <audio controls src={previewUrl} className="h-9 w-full max-w-xs" />
        ) : (
          <span className="text-xs text-muted-foreground">Đang chuẩn bị micro...</span>
        )}
      </div>

      {isRecording ? (
        <Button
          type="button"
          variant="destructive"
          size="sm"
          onClick={handleStopRecording}
        >
          <Square className="size-3.5" aria-hidden="true" />
          <span>Dừng</span>
        </Button>
      ) : (
        <Button
          type="button"
          size="sm"
          disabled={!recordedBlob || isSending}
          onClick={() => void handleSend()}
        >
          {isSending ? (
            <Loader2 className="size-4 animate-spin" aria-hidden="true" />
          ) : (
            <SendHorizontal className="size-4" aria-hidden="true" />
          )}
          <span>{isSending ? "Đang gửi" : "Gửi clip"}</span>
        </Button>
      )}
    </div>
  );
}
