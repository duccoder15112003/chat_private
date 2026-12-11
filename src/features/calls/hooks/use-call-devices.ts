// SPDX-License-Identifier: MIT
"use client";

import * as React from "react";
import { useMediaDeviceSelect } from "@livekit/components-react";
import {
  MediaDeviceFailure,
  Room,
  RoomEvent,
  supportsAudioOutputSelection,
} from "livekit-client";
import type { CallMediaIssue } from "../types";

export function classifyMediaDeviceError(
  error: unknown,
  kind: "audio" | "video",
): CallMediaIssue {
  const deviceLabel = kind === "audio" ? "micro" : "camera";
  const failure = MediaDeviceFailure.getFailure(error);
  const errorName = error instanceof Error ? error.name : "";

  if (
    failure === MediaDeviceFailure.PermissionDenied ||
    errorName === "NotAllowedError" ||
    errorName === "PermissionDeniedError"
  ) {
    return {
      kind,
      reason: "permission-denied",
      message: `Trình duyệt đang chặn quyền truy cập ${deviceLabel}. Hãy nhấn biểu tượng ổ khóa trên thanh địa chỉ để cho phép ${deviceLabel}, sau đó nhấn Thử lại.`,
    };
  }

  if (
    failure === MediaDeviceFailure.NotFound ||
    errorName === "NotFoundError" ||
    errorName === "DevicesNotFoundError"
  ) {
    return {
      kind,
      reason: "not-found",
      message: `Không tìm thấy thiết bị ${deviceLabel} khả dụng. Hãy kiểm tra kết nối thiết bị hoặc tiếp tục ở chế độ chỉ nghe.`,
    };
  }

  if (
    failure === MediaDeviceFailure.DeviceInUse ||
    errorName === "NotReadableError" ||
    errorName === "TrackStartError"
  ) {
    return {
      kind,
      reason: "device-in-use",
      message: `Thiết bị ${deviceLabel} đang được ứng dụng khác sử dụng. Hãy đóng ứng dụng khác rồi thử lại.`,
    };
  }

  return {
    kind,
    reason: "other",
    message: `Không thể truy cập ${deviceLabel}. Vui lòng kiểm tra lại quyền và thiết bị trên máy.`,
  };
}

export interface UseCallDevicesOptions {
  room: Room;
  onDeviceError?: (issue: CallMediaIssue) => void;
}

export interface UseCallDevicesResult {
  audioInputDevices: MediaDeviceInfo[];
  audioOutputDevices: MediaDeviceInfo[];
  videoInputDevices: MediaDeviceInfo[];
  activeAudioInputId: string;
  activeAudioOutputId: string;
  activeVideoInputId: string;
  canSelectAudioOutput: boolean;
  setAudioInputDevice: (deviceId: string) => Promise<void>;
  setAudioOutputDevice: (deviceId: string) => Promise<void>;
  setVideoInputDevice: (deviceId: string) => Promise<void>;
  refreshDevices: () => Promise<void>;
}

export function useCallDevices({
  room,
  onDeviceError,
}: UseCallDevicesOptions): UseCallDevicesResult {
  const canSelectAudioOutput = React.useMemo(() => supportsAudioOutputSelection(), []);

  const handleAudioError = React.useCallback(
    (err: Error) => {
      onDeviceError?.(classifyMediaDeviceError(err, "audio"));
    },
    [onDeviceError],
  );

  const handleVideoError = React.useCallback(
    (err: Error) => {
      onDeviceError?.(classifyMediaDeviceError(err, "video"));
    },
    [onDeviceError],
  );

  const audioInput = useMediaDeviceSelect({
    kind: "audioinput",
    room,
    requestPermissions: false,
    onError: handleAudioError,
  });

  const audioOutput = useMediaDeviceSelect({
    kind: "audiooutput",
    room,
    requestPermissions: false,
    onError: handleAudioError,
  });

  const videoInput = useMediaDeviceSelect({
    kind: "videoinput",
    room,
    requestPermissions: false,
    onError: handleVideoError,
  });

  const [fallbackDevices, setFallbackDevices] = React.useState<{
    audioinput: MediaDeviceInfo[];
    audiooutput: MediaDeviceInfo[];
    videoinput: MediaDeviceInfo[];
  }>({
    audioinput: [],
    audiooutput: [],
    videoinput: [],
  });

  const fetchDevices = React.useCallback(async () => {
    try {
      const [inputs, outputs, cameras] = await Promise.all([
        Room.getLocalDevices("audioinput", false),
        canSelectAudioOutput
          ? Room.getLocalDevices("audiooutput", false)
          : Promise.resolve([]),
        Room.getLocalDevices("videoinput", false),
      ]);
      return {
        audioinput: inputs,
        audiooutput: outputs,
        videoinput: cameras,
      };
    } catch {
      return null;
    }
  }, [canSelectAudioOutput]);

  const refreshDevices = React.useCallback(async () => {
    const next = await fetchDevices();
    if (next) {
      setFallbackDevices(next);
    }
  }, [fetchDevices]);

  React.useEffect(() => {
    let active = true;

    const syncDevices = () => {
      void fetchDevices().then((next) => {
        if (active && next) {
          setFallbackDevices(next);
        }
      });
    };

    syncDevices();
    room.on(RoomEvent.LocalTrackPublished, syncDevices);
    room.on(RoomEvent.MediaDevicesChanged, syncDevices);

    return () => {
      active = false;
      room.off(RoomEvent.LocalTrackPublished, syncDevices);
      room.off(RoomEvent.MediaDevicesChanged, syncDevices);
    };
  }, [room, fetchDevices]);

  const audioInputDevices =
    audioInput.devices.length > 0 ? audioInput.devices : fallbackDevices.audioinput;
  const audioOutputDevices = canSelectAudioOutput
    ? audioOutput.devices.length > 0
      ? audioOutput.devices
      : fallbackDevices.audiooutput
    : [];
  const videoInputDevices =
    videoInput.devices.length > 0 ? videoInput.devices : fallbackDevices.videoinput;

  const setAudioInputDevice = React.useCallback(
    async (deviceId: string) => {
      await audioInput.setActiveMediaDevice(deviceId);
    },
    [audioInput],
  );

  const setAudioOutputDevice = React.useCallback(
    async (deviceId: string) => {
      if (!canSelectAudioOutput) {
        return;
      }
      await audioOutput.setActiveMediaDevice(deviceId);
    },
    [audioOutput, canSelectAudioOutput],
  );

  const setVideoInputDevice = React.useCallback(
    async (deviceId: string) => {
      await videoInput.setActiveMediaDevice(deviceId);
    },
    [videoInput],
  );

  return {
    audioInputDevices,
    audioOutputDevices,
    videoInputDevices,
    activeAudioInputId: audioInput.activeDeviceId,
    activeAudioOutputId: audioOutput.activeDeviceId,
    activeVideoInputId: videoInput.activeDeviceId,
    canSelectAudioOutput,
    setAudioInputDevice,
    setAudioOutputDevice,
    setVideoInputDevice,
    refreshDevices,
  };
}
