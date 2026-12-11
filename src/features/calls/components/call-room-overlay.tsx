// SPDX-License-Identifier: MIT
"use client";

import * as React from "react";
import {
  LiveKitRoom,
  RoomAudioRenderer,
  useConnectionState,
  useLocalParticipant,
  useParticipants,
  useRoomContext,
  useStartAudio,
  useTracks,
} from "@livekit/components-react";
import {
  ConnectionState,
  DisconnectReason,
  MediaDeviceFailure,
  Track,
} from "livekit-client";
import { AlertTriangle, Phone, RefreshCw, Users, Video, Volume2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { classifyMediaDeviceError, useCallDevices } from "../hooks/use-call-devices";
import type { ActiveCallSession, CallMediaIssue, CallUiStatus } from "../types";
import { CallControlsBar } from "./call-controls-bar";
import { ParticipantTileCard } from "./participant-tile";

export interface CallRoomOverlayProps {
  session: ActiveCallSession;
  uiStatus: Exclude<CallUiStatus, "idle" | "ringing-incoming">;
  isEnding: boolean;
  onEndCall: () => void;
  onUnexpectedDisconnect: () => void;
}

function formatCallDuration(totalSeconds: number): string {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

function getParticipantGridClass(count: number): string {
  if (count <= 1) {
    return "grid-cols-1 max-w-2xl mx-auto";
  }
  if (count === 2) {
    return "grid-cols-1 sm:grid-cols-2 max-w-4xl mx-auto";
  }
  if (count <= 4) {
    return "grid-cols-1 sm:grid-cols-2 max-w-5xl mx-auto";
  }
  return "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4";
}

function buildIssueFromFailure(
  failure: MediaDeviceFailure | undefined,
  kind: MediaDeviceKind | undefined,
): CallMediaIssue {
  const issueKind: "audio" | "video" = kind === "videoinput" ? "video" : "audio";
  const label = issueKind === "audio" ? "micro" : "camera";

  if (failure === MediaDeviceFailure.PermissionDenied) {
    return {
      kind: issueKind,
      reason: "permission-denied",
      message: `Trình duyệt đang chặn quyền truy cập ${label}. Hãy nhấn biểu tượng ổ khóa trên thanh địa chỉ để cấp quyền ${label}, sau đó nhấn Thử lại.`,
    };
  }
  if (failure === MediaDeviceFailure.NotFound) {
    return {
      kind: issueKind,
      reason: "not-found",
      message: `Không tìm thấy thiết bị ${label}. Hãy kiểm tra thiết bị hoặc tiếp tục ở chế độ chỉ nghe.`,
    };
  }
  if (failure === MediaDeviceFailure.DeviceInUse) {
    return {
      kind: issueKind,
      reason: "device-in-use",
      message: `Thiết bị ${label} đang được ứng dụng khác sử dụng. Hãy đóng ứng dụng đó rồi thử lại.`,
    };
  }
  return {
    kind: issueKind,
    reason: "other",
    message: `Không thể truy cập ${label}. Bạn có thể thử lại hoặc tiếp tục ở chế độ chỉ nghe.`,
  };
}

interface CallRoomContentProps {
  session: ActiveCallSession;
  uiStatus: Exclude<CallUiStatus, "idle" | "ringing-incoming">;
  isEnding: boolean;
  mediaIssue: CallMediaIssue | null;
  listenOnly: boolean;
  onSetMediaIssue: (issue: CallMediaIssue | null) => void;
  onEnableListenOnly: (kind: "audio" | "video") => void;
  onClearListenOnly: () => void;
  onEndCall: () => void;
}

function CallRoomContent({
  session,
  uiStatus,
  isEnding,
  mediaIssue,
  listenOnly,
  onSetMediaIssue,
  onEnableListenOnly,
  onClearListenOnly,
  onEndCall,
}: CallRoomContentProps) {
  const room = useRoomContext();
  const connectionState = useConnectionState(room);
  const participants = useParticipants();
  const cameraTracks = useTracks([Track.Source.Camera]);
  const {
    isMicrophoneEnabled,
    isCameraEnabled,
    lastMicrophoneError,
    lastCameraError,
    localParticipant,
  } = useLocalParticipant();

  const { mergedProps: startAudioProps, canPlayAudio } = useStartAudio({
    room,
    props: {},
  });

  const devices = useCallDevices({
    room,
    onDeviceError: onSetMediaIssue,
  });

  const [isTogglingMic, setIsTogglingMic] = React.useState(false);
  const [isTogglingCamera, setIsTogglingCamera] = React.useState(false);
  const [isRetryingMedia, setIsRetryingMedia] = React.useState(false);
  const [elapsedSeconds, setElapsedSeconds] = React.useState(0);

  React.useEffect(() => {
    if (lastMicrophoneError && !listenOnly) {
      onSetMediaIssue(classifyMediaDeviceError(lastMicrophoneError, "audio"));
    }
  }, [lastMicrophoneError, listenOnly, onSetMediaIssue]);

  React.useEffect(() => {
    if (lastCameraError) {
      onSetMediaIssue(classifyMediaDeviceError(lastCameraError, "video"));
    }
  }, [lastCameraError, onSetMediaIssue]);

  const isConnectedInCall =
    uiStatus === "in-call" && connectionState === ConnectionState.Connected;

  React.useEffect(() => {
    if (!isConnectedInCall) {
      return;
    }
    const connectedAtMs = Date.now();
    const resetId = window.setTimeout(() => {
      setElapsedSeconds(0);
    }, 0);
    const timer = window.setInterval(() => {
      setElapsedSeconds(Math.floor((Date.now() - connectedAtMs) / 1000));
    }, 1000);
    return () => {
      window.clearTimeout(resetId);
      window.clearInterval(timer);
    };
  }, [isConnectedInCall]);

  const handleToggleMic = async () => {
    setIsTogglingMic(true);
    try {
      const nextState = !isMicrophoneEnabled;
      await localParticipant.setMicrophoneEnabled(nextState);
      if (nextState) {
        onClearListenOnly();
        onSetMediaIssue(null);
        await devices.refreshDevices();
      }
    } catch (error) {
      onSetMediaIssue(classifyMediaDeviceError(error, "audio"));
    } finally {
      setIsTogglingMic(false);
    }
  };

  const handleToggleCamera = async () => {
    setIsTogglingCamera(true);
    try {
      const nextState = !isCameraEnabled;
      await localParticipant.setCameraEnabled(nextState);
      if (nextState) {
        onSetMediaIssue(null);
        await devices.refreshDevices();
      }
    } catch (error) {
      onSetMediaIssue(classifyMediaDeviceError(error, "video"));
    } finally {
      setIsTogglingCamera(false);
    }
  };

  const handleRetryMedia = async () => {
    if (!mediaIssue) {
      return;
    }
    setIsRetryingMedia(true);
    try {
      if (mediaIssue.kind === "audio") {
        onClearListenOnly();
        await localParticipant.setMicrophoneEnabled(true);
      } else {
        await localParticipant.setCameraEnabled(true);
      }
      onSetMediaIssue(null);
      await devices.refreshDevices();
    } catch (error) {
      onSetMediaIssue(classifyMediaDeviceError(error, mediaIssue.kind));
    } finally {
      setIsRetryingMedia(false);
    }
  };

  const maxParticipants = Math.max(2, Math.min(8, session.call.maxParticipants || 8));
  const visibleParticipants = participants.slice(0, maxParticipants);
  const cameraTrackByIdentity = new Map(
    cameraTracks.map((trackRef) => [trackRef.participant.identity, trackRef]),
  );

  const statusText = (() => {
    if (uiStatus === "ringing-outgoing") {
      return "Đang đổ chuông...";
    }
    if (connectionState === ConnectionState.Reconnecting) {
      return "Đang kết nối lại...";
    }
    if (connectionState === ConnectionState.Connecting) {
      return "Đang kết nối...";
    }
    if (connectionState === ConnectionState.Connected) {
      return `Đang trò chuyện • ${formatCallDuration(elapsedSeconds)}`;
    }
    return "Đang chuẩn bị phòng gọi...";
  })();

  const callTitle =
    session.threadType === "group" ? session.threadTitle : session.callerName;

  return (
    <div className="flex h-full flex-col bg-background text-foreground">
      {/* Header */}
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-card px-4 py-3 sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
            {session.call.callType === "video" ? (
              <Video className="size-5" aria-hidden="true" />
            ) : (
              <Phone className="size-5" aria-hidden="true" />
            )}
          </div>
          <div className="min-w-0">
            <h2 className="truncate text-base font-semibold text-foreground sm:text-lg">
              {callTitle}
            </h2>
            <p className="text-xs text-muted-foreground" aria-live="polite">
              {statusText}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {listenOnly ? <Badge variant="secondary">Chế độ chỉ nghe</Badge> : null}
          <Badge variant="outline" className="gap-1.5 px-2.5 py-1">
            <Users className="size-3.5" aria-hidden="true" />
            <span>
              {visibleParticipants.length}/{maxParticipants}
            </span>
          </Badge>
        </div>
      </header>

      {/* Banners */}
      <div className="space-y-2 px-4 pt-3 sm:px-6">
        {uiStatus === "ringing-outgoing" ? (
          <div
            role="status"
            className="flex items-center justify-between gap-3 rounded-xl border border-primary/25 bg-primary/10 px-4 py-2.5 text-sm text-foreground"
          >
            <span>Đang đổ chuông... Đang chờ người nhận trả lời.</span>
          </div>
        ) : null}

        {!canPlayAudio ? (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-warning/40 bg-warning/10 px-4 py-2.5 text-sm text-foreground"
          >
            <span>Trình duyệt đang tạm chặn tự động phát âm thanh cuộc gọi.</span>
            <Button
              type="button"
              variant="accent"
              size="default"
              onClick={startAudioProps.onClick}
              className="min-h-11"
            >
              <Volume2 className="size-4" aria-hidden="true" />
              <span>Bật âm thanh</span>
            </Button>
          </div>
        ) : null}

        {mediaIssue ? (
          <div
            role="alert"
            className="flex flex-col gap-3 rounded-xl border border-destructive/40 bg-destructive/10 p-4 text-sm text-foreground sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="flex items-start gap-2.5">
              <AlertTriangle
                className="mt-0.5 size-5 shrink-0 text-destructive"
                aria-hidden="true"
              />
              <div>
                <p className="font-semibold">
                  {mediaIssue.kind === "audio"
                    ? "Không thể sử dụng Micro"
                    : "Không thể sử dụng Camera"}
                </p>
                <p className="mt-0.5 text-muted-foreground">{mediaIssue.message}</p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <Button
                type="button"
                variant="outline"
                size="default"
                disabled={isRetryingMedia}
                onClick={() => {
                  void handleRetryMedia();
                }}
                className="min-h-11"
              >
                <RefreshCw className="size-4" aria-hidden="true" />
                <span>{isRetryingMedia ? "Đang thử lại..." : "Thử lại"}</span>
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="default"
                onClick={() => onEnableListenOnly(mediaIssue.kind)}
                className="min-h-11"
              >
                <span>
                  {mediaIssue.kind === "audio"
                    ? "Tiếp tục chỉ nghe"
                    : "Tiếp tục không dùng camera"}
                </span>
              </Button>
            </div>
          </div>
        ) : null}
      </div>

      {/* Participant Grid */}
      <main className="flex-1 overflow-y-auto p-4 sm:p-6">
        <div
          className={cn(
            "grid h-full w-full items-center gap-3 sm:gap-4",
            getParticipantGridClass(visibleParticipants.length),
          )}
        >
          {visibleParticipants.map((participant) => (
            <ParticipantTileCard
              key={participant.sid || participant.identity}
              participant={participant}
              cameraTrackRef={cameraTrackByIdentity.get(participant.identity)}
              profile={session.participantsById[participant.identity]}
            />
          ))}
        </div>
      </main>

      <RoomAudioRenderer />

      <CallControlsBar
        isMicEnabled={isMicrophoneEnabled}
        isCameraEnabled={isCameraEnabled}
        isTogglingMic={isTogglingMic}
        isTogglingCamera={isTogglingCamera}
        isEnding={isEnding}
        devices={devices}
        onToggleMic={() => {
          void handleToggleMic();
        }}
        onToggleCamera={() => {
          void handleToggleCamera();
        }}
        onEndCall={onEndCall}
      />
    </div>
  );
}

export function CallRoomOverlay({
  session,
  uiStatus,
  isEnding,
  onEndCall,
  onUnexpectedDisconnect,
}: CallRoomOverlayProps) {
  const [mediaIssue, setMediaIssue] = React.useState<CallMediaIssue | null>(null);
  const [listenOnly, setListenOnly] = React.useState(false);
  const [videoDisabledFallback, setVideoDisabledFallback] = React.useState(false);

  if (!session.token || !session.serverUrl) {
    return null;
  }

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-background"
      role="dialog"
      aria-modal="true"
      aria-label="Phòng gọi trực tuyến"
    >
      <LiveKitRoom
        serverUrl={session.serverUrl}
        token={session.token}
        connect={true}
        audio={!listenOnly}
        video={session.call.callType === "video" && !listenOnly && !videoDisabledFallback}
        onMediaDeviceFailure={(failure, kind) => {
          setMediaIssue(buildIssueFromFailure(failure, kind));
        }}
        onError={(error) => {
          const message = error.message.toLowerCase();
          if (
            message.includes("permission") ||
            message.includes("notallowed") ||
            message.includes("notfound") ||
            message.includes("device")
          ) {
            setMediaIssue(classifyMediaDeviceError(error, "audio"));
          }
        }}
        onDisconnected={(reason) => {
          if (reason !== DisconnectReason.CLIENT_INITIATED && !isEnding) {
            onUnexpectedDisconnect();
          }
        }}
        className="flex h-full w-full flex-col"
      >
        <CallRoomContent
          session={session}
          uiStatus={uiStatus}
          isEnding={isEnding}
          mediaIssue={mediaIssue}
          listenOnly={listenOnly}
          onSetMediaIssue={setMediaIssue}
          onEnableListenOnly={(kind) => {
            if (kind === "audio") {
              setListenOnly(true);
            } else {
              setVideoDisabledFallback(true);
            }
            setMediaIssue(null);
          }}
          onClearListenOnly={() => {
            setListenOnly(false);
          }}
          onEndCall={onEndCall}
        />
      </LiveKitRoom>
    </div>
  );
}
