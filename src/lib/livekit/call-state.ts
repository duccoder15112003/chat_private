// SPDX-License-Identifier: MIT
import type {
  CallParticipantStatus,
  CallStatus,
  CallType,
  ThreadType,
} from "@/types/domain";

export const CALL_RING_TIMEOUT_MS = 35_000;

export type CallRespondAction = "decline" | "end" | "timeout";

export function isCallRingingExpired(
  status: CallStatus,
  startedAtIso: string,
  nowMs: number = Date.now(),
): boolean {
  if (status !== "ringing") {
    return false;
  }
  const startedMs = new Date(startedAtIso).getTime();
  if (Number.isNaN(startedMs)) {
    return false;
  }
  return nowMs - startedMs > CALL_RING_TIMEOUT_MS;
}

export function buildCallSystemMessageContent(
  callType: CallType,
  outcome: "missed" | "declined" | "ended",
): string {
  if (outcome === "missed") {
    return callType === "video" ? "Cuộc gọi video nhỡ" : "Cuộc gọi thoại nhỡ";
  }
  if (outcome === "declined") {
    return "Cuộc gọi bị từ chối";
  }
  return "Cuộc gọi đã kết thúc";
}

export function canJoinActiveCall(params: {
  callStatus: CallStatus;
  joinedCount: number;
  maxParticipants: number;
  alreadyJoined: boolean;
}): { allowed: true } | { allowed: false; status: number; error: string } {
  if (params.callStatus !== "ringing" && params.callStatus !== "active") {
    return {
      allowed: false,
      status: 410,
      error: "Cuộc gọi đã kết thúc.",
    };
  }

  if (!params.alreadyJoined && params.joinedCount >= params.maxParticipants) {
    return {
      allowed: false,
      status: 409,
      error: "Cuộc gọi đã đạt số lượng người tham gia tối đa.",
    };
  }

  return { allowed: true };
}

export interface CallTransitionResult {
  ignored: boolean;
  nextCallStatus: CallStatus;
  shouldSetEndedAt: boolean;
  actorParticipantStatus: CallParticipantStatus | null;
  markRemainingInvitedAs: CallParticipantStatus | null;
  systemMessage: string | null;
}

export function resolveCallRespondTransition(params: {
  callStatus: CallStatus;
  callType: CallType;
  threadType: ThreadType;
  initiatorId: string;
  actorId: string;
  action: CallRespondAction;
  participants: Array<{ userId: string; status: CallParticipantStatus }>;
}): CallTransitionResult {
  const { callStatus, callType, threadType, initiatorId, actorId, action, participants } =
    params;

  if (action === "timeout") {
    if (callStatus !== "ringing") {
      return {
        ignored: true,
        nextCallStatus: callStatus,
        shouldSetEndedAt: false,
        actorParticipantStatus: null,
        markRemainingInvitedAs: null,
        systemMessage: null,
      };
    }

    return {
      ignored: false,
      nextCallStatus: "missed",
      shouldSetEndedAt: true,
      actorParticipantStatus: null,
      markRemainingInvitedAs: "missed",
      systemMessage: buildCallSystemMessageContent(callType, "missed"),
    };
  }

  if (callStatus !== "ringing" && callStatus !== "active") {
    return {
      ignored: true,
      nextCallStatus: callStatus,
      shouldSetEndedAt: false,
      actorParticipantStatus: null,
      markRemainingInvitedAs: null,
      systemMessage: null,
    };
  }

  if (action === "decline") {
    if (actorId === initiatorId) {
      return {
        ignored: true,
        nextCallStatus: callStatus,
        shouldSetEndedAt: false,
        actorParticipantStatus: null,
        markRemainingInvitedAs: null,
        systemMessage: null,
      };
    }

    if (threadType === "direct") {
      return {
        ignored: false,
        nextCallStatus: "declined",
        shouldSetEndedAt: true,
        actorParticipantStatus: "declined",
        markRemainingInvitedAs: "declined",
        systemMessage: buildCallSystemMessageContent(callType, "declined"),
      };
    }

    // Group call: only terminate as 'declined' when all non-initiator invited participants have declined
    // and no non-initiator is currently joined.
    const remainingNonInitiator = participants.filter(
      (p) => p.userId !== initiatorId && p.userId !== actorId,
    );
    const hasPendingOrJoined = remainingNonInitiator.some(
      (p) => p.status === "invited" || p.status === "joined",
    );

    if (hasPendingOrJoined || callStatus === "active") {
      return {
        ignored: false,
        nextCallStatus: callStatus,
        shouldSetEndedAt: false,
        actorParticipantStatus: "declined",
        markRemainingInvitedAs: null,
        systemMessage: null,
      };
    }

    return {
      ignored: false,
      nextCallStatus: "declined",
      shouldSetEndedAt: true,
      actorParticipantStatus: "declined",
      markRemainingInvitedAs: null,
      systemMessage: buildCallSystemMessageContent(callType, "declined"),
    };
  }

  // action === "end"
  const outcome = callStatus === "ringing" ? "missed" : "ended";
  return {
    ignored: false,
    nextCallStatus: "ended",
    shouldSetEndedAt: true,
    actorParticipantStatus: "left",
    markRemainingInvitedAs: callStatus === "ringing" ? "missed" : "left",
    systemMessage: buildCallSystemMessageContent(callType, outcome),
  };
}
