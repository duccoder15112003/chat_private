// SPDX-License-Identifier: MIT
"use client";

import * as React from "react";
import {
  type TrackReference,
  useIsSpeaking,
  VideoTrack,
} from "@livekit/components-react";
import type { LocalParticipant, RemoteParticipant } from "livekit-client";
import { Mic, MicOff } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { cn, getInitials } from "@/lib/utils";
import type { CallParticipantInfo } from "../types";

export interface ParticipantTileCardProps {
  participant: LocalParticipant | RemoteParticipant;
  cameraTrackRef: TrackReference | undefined;
  profile: CallParticipantInfo | undefined;
}

export function ParticipantTileCard({
  participant,
  cameraTrackRef,
  profile,
}: ParticipantTileCardProps) {
  const isSpeaking = useIsSpeaking(participant);
  const displayName = profile?.displayName ?? participant.name ?? "Thành viên";
  const label = participant.isLocal ? `${displayName} (Bạn)` : displayName;
  const avatarUrl = profile?.avatarUrl ?? null;

  const hasLiveVideo =
    cameraTrackRef !== undefined &&
    cameraTrackRef.publication !== undefined &&
    !cameraTrackRef.publication.isMuted;

  const isMicEnabled = participant.isMicrophoneEnabled;

  return (
    <div
      className={cn(
        "relative flex min-h-48 w-full items-center justify-center overflow-hidden rounded-2xl border bg-muted/70 transition-shadow sm:min-h-56",
        isSpeaking ? "border-accent ring-2 ring-accent" : "border-border",
      )}
      aria-label={label}
    >
      {hasLiveVideo ? (
        <VideoTrack
          trackRef={cameraTrackRef}
          className={cn("size-full object-cover", participant.isLocal && "-scale-x-100")}
        />
      ) : (
        <div className="flex flex-col items-center justify-center gap-3 p-4">
          <Avatar
            className={cn(
              "size-20 border-2",
              isSpeaking ? "border-accent" : "border-border",
            )}
          >
            {avatarUrl ? <AvatarImage src={avatarUrl} alt={displayName} /> : null}
            <AvatarFallback className="text-lg font-bold">
              {getInitials(displayName)}
            </AvatarFallback>
          </Avatar>
          <span className="text-xs font-medium text-muted-foreground">
            Camera đang tắt
          </span>
        </div>
      )}

      <div className="absolute inset-x-3 bottom-3 flex items-center justify-between gap-2">
        <div className="inline-flex max-w-[75%] items-center gap-1.5 rounded-full bg-background/85 px-3 py-1 text-xs font-medium text-foreground shadow-xs backdrop-blur-xs">
          {isSpeaking ? (
            <Mic className="size-3.5 shrink-0 text-accent" aria-hidden="true" />
          ) : null}
          <span className="truncate">{label}</span>
        </div>

        <div
          className={cn(
            "inline-flex size-8 items-center justify-center rounded-full shadow-xs backdrop-blur-xs",
            isMicEnabled
              ? "bg-background/85 text-foreground"
              : "bg-destructive text-on-destructive",
          )}
          aria-label={isMicEnabled ? "Micro đang bật" : "Micro đang tắt"}
          title={isMicEnabled ? "Micro đang bật" : "Micro đang tắt"}
        >
          {isMicEnabled ? (
            <Mic className="size-3.5" aria-hidden="true" />
          ) : (
            <MicOff className="size-3.5" aria-hidden="true" />
          )}
        </div>
      </div>
    </div>
  );
}
