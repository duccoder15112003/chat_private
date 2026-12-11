// SPDX-License-Identifier: MIT

import type { CallSessionDTO, CallStatus, ThreadType } from "@/types/domain";

export type CallUiStatus = "idle" | "ringing-outgoing" | "ringing-incoming" | "in-call";

export interface CallParticipantInfo {
  userId: string;
  displayName: string;
  avatarUrl: string | null;
}

export interface ActiveCallSession {
  call: CallSessionDTO;
  threadTitle: string;
  threadAvatarUrl: string | null;
  threadType: ThreadType;
  callerName: string;
  callerAvatarUrl: string | null;
  participantsById: Record<string, CallParticipantInfo>;
  token: string | null;
  serverUrl: string | null;
  ringtoneAllowed: boolean;
}

export interface CallMediaIssue {
  kind: "audio" | "video";
  reason: "permission-denied" | "not-found" | "device-in-use" | "other";
  message: string;
}

export interface CallChangeBroadcastPayload {
  id?: string;
  thread_id?: string;
  status?: CallStatus;
}

export interface CallStartApiResponse {
  call: CallSessionDTO;
  callId: string;
  roomName: string;
  token: string;
  serverUrl: string;
  error?: string;
}

export interface CallTokenApiResponse {
  call: CallSessionDTO;
  token: string;
  serverUrl: string;
  error?: string;
}
