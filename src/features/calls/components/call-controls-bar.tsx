// SPDX-License-Identifier: MIT
"use client";

import * as React from "react";
import {
  ChevronDown,
  Mic,
  MicOff,
  PhoneOff,
  Video,
  VideoOff,
  Volume2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { UseCallDevicesResult } from "../hooks/use-call-devices";

export interface CallControlsBarProps {
  isMicEnabled: boolean;
  isCameraEnabled: boolean;
  isTogglingMic: boolean;
  isTogglingCamera: boolean;
  isEnding: boolean;
  devices: UseCallDevicesResult;
  onToggleMic: () => void;
  onToggleCamera: () => void;
  onEndCall: () => void;
}

function getDeviceLabel(device: MediaDeviceInfo, prefix: string, index: number): string {
  const trimmed = device.label.trim();
  return trimmed.length > 0 ? trimmed : `${prefix} ${index + 1}`;
}

export function CallControlsBar({
  isMicEnabled,
  isCameraEnabled,
  isTogglingMic,
  isTogglingCamera,
  isEnding,
  devices,
  onToggleMic,
  onToggleCamera,
  onEndCall,
}: CallControlsBarProps) {
  return (
    <div
      className="flex flex-wrap items-center justify-center gap-2 border-t border-border bg-card/95 px-3 py-3 backdrop-blur-xs sm:gap-3 sm:px-6"
      role="toolbar"
      aria-label="Điều khiển cuộc gọi"
    >
      {/* Microphone toggle + device selector */}
      <div className="inline-flex items-center rounded-full border border-border bg-background p-0.5">
        <Button
          type="button"
          variant={isMicEnabled ? "ghost" : "destructive"}
          size="default"
          disabled={isTogglingMic || isEnding}
          onClick={onToggleMic}
          aria-pressed={isMicEnabled}
          aria-label={isMicEnabled ? "Tắt mic" : "Bật mic"}
          className="min-h-11 rounded-full px-3 sm:px-4"
        >
          {isMicEnabled ? (
            <Mic className="size-4" aria-hidden="true" />
          ) : (
            <MicOff className="size-4" aria-hidden="true" />
          )}
          <span className="hidden sm:inline">{isMicEnabled ? "Tắt mic" : "Bật mic"}</span>
        </Button>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              disabled={isEnding}
              aria-label="Chọn micro"
              className="size-11 min-h-11 min-w-11 rounded-full"
            >
              <ChevronDown className="size-4" aria-hidden="true" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="center" className="max-w-72">
            <DropdownMenuLabel>Micro</DropdownMenuLabel>
            {devices.audioInputDevices.length === 0 ? (
              <DropdownMenuItem disabled>Không tìm thấy micro</DropdownMenuItem>
            ) : (
              <DropdownMenuRadioGroup
                value={devices.activeAudioInputId}
                onValueChange={(id) => {
                  void devices.setAudioInputDevice(id);
                }}
              >
                {devices.audioInputDevices.map((device, index) => (
                  <DropdownMenuRadioItem
                    key={device.deviceId || `mic-${index}`}
                    value={device.deviceId}
                  >
                    <span className="truncate">
                      {getDeviceLabel(device, "Micro", index)}
                    </span>
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {/* Camera toggle + device selector */}
      <div className="inline-flex items-center rounded-full border border-border bg-background p-0.5">
        <Button
          type="button"
          variant={isCameraEnabled ? "ghost" : "secondary"}
          size="default"
          disabled={isTogglingCamera || isEnding}
          onClick={onToggleCamera}
          aria-pressed={isCameraEnabled}
          aria-label={isCameraEnabled ? "Tắt camera" : "Bật camera"}
          className="min-h-11 rounded-full px-3 sm:px-4"
        >
          {isCameraEnabled ? (
            <Video className="size-4" aria-hidden="true" />
          ) : (
            <VideoOff className="size-4" aria-hidden="true" />
          )}
          <span className="hidden sm:inline">
            {isCameraEnabled ? "Tắt camera" : "Bật camera"}
          </span>
        </Button>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              disabled={isEnding}
              aria-label="Chọn camera"
              className="size-11 min-h-11 min-w-11 rounded-full"
            >
              <ChevronDown className="size-4" aria-hidden="true" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="center" className="max-w-72">
            <DropdownMenuLabel>Camera</DropdownMenuLabel>
            {devices.videoInputDevices.length === 0 ? (
              <DropdownMenuItem disabled>Không tìm thấy camera</DropdownMenuItem>
            ) : (
              <DropdownMenuRadioGroup
                value={devices.activeVideoInputId}
                onValueChange={(id) => {
                  void devices.setVideoInputDevice(id);
                }}
              >
                {devices.videoInputDevices.map((device, index) => (
                  <DropdownMenuRadioItem
                    key={device.deviceId || `cam-${index}`}
                    value={device.deviceId}
                  >
                    <span className="truncate">
                      {getDeviceLabel(device, "Camera", index)}
                    </span>
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {/* Speaker / audio output device selector when browser supports setSinkId */}
      {devices.canSelectAudioOutput ? (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              variant="outline"
              size="default"
              disabled={isEnding}
              aria-label="Chọn loa"
              className="min-h-11 rounded-full px-3 sm:px-4"
            >
              <Volume2 className="size-4" aria-hidden="true" />
              <span className="hidden sm:inline">Loa</span>
              <ChevronDown className="size-4" aria-hidden="true" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="center" className="max-w-72">
            <DropdownMenuLabel>Loa</DropdownMenuLabel>
            {devices.audioOutputDevices.length === 0 ? (
              <DropdownMenuItem disabled>Không tìm thấy loa</DropdownMenuItem>
            ) : (
              <DropdownMenuRadioGroup
                value={devices.activeAudioOutputId}
                onValueChange={(id) => {
                  void devices.setAudioOutputDevice(id);
                }}
              >
                {devices.audioOutputDevices.map((device, index) => (
                  <DropdownMenuRadioItem
                    key={device.deviceId || `spk-${index}`}
                    value={device.deviceId}
                  >
                    <span className="truncate">
                      {getDeviceLabel(device, "Loa", index)}
                    </span>
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      ) : null}

      {/* Hangup */}
      <Button
        type="button"
        variant="destructive"
        size="default"
        disabled={isEnding}
        onClick={onEndCall}
        aria-label="Kết thúc cuộc gọi"
        className="min-h-11 rounded-full px-5"
      >
        <PhoneOff className="size-4" aria-hidden="true" />
        <span>{isEnding ? "Đang kết thúc..." : "Kết thúc"}</span>
      </Button>
    </div>
  );
}
