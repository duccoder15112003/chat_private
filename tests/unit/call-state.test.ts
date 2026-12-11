// SPDX-License-Identifier: MIT
import { describe, expect, it } from "vitest";
import {
  buildCallSystemMessageContent,
  CALL_RING_TIMEOUT_MS,
  canJoinActiveCall,
  isCallRingingExpired,
  resolveCallRespondTransition,
} from "@/lib/livekit/call-state";

describe("isCallRingingExpired", () => {
  it("checks the 35s ringing timeout boundary accurately", () => {
    const startIso = "2026-12-11T10:00:00.000Z";
    const startMs = new Date(startIso).getTime();

    expect(
      isCallRingingExpired("ringing", startIso, startMs + CALL_RING_TIMEOUT_MS),
    ).toBe(false);
    expect(
      isCallRingingExpired("ringing", startIso, startMs + CALL_RING_TIMEOUT_MS + 1),
    ).toBe(true);
    expect(
      isCallRingingExpired("active", startIso, startMs + CALL_RING_TIMEOUT_MS + 60_000),
    ).toBe(false);
  });
});

describe("canJoinActiveCall", () => {
  it("enforces maxParticipants and rejects ended/declined/missed calls", () => {
    expect(
      canJoinActiveCall({
        callStatus: "active",
        joinedCount: 7,
        maxParticipants: 8,
        alreadyJoined: false,
      }),
    ).toEqual({ allowed: true });

    expect(
      canJoinActiveCall({
        callStatus: "active",
        joinedCount: 8,
        maxParticipants: 8,
        alreadyJoined: false,
      }),
    ).toMatchObject({ allowed: false, status: 409 });

    expect(
      canJoinActiveCall({
        callStatus: "active",
        joinedCount: 8,
        maxParticipants: 8,
        alreadyJoined: true,
      }),
    ).toEqual({ allowed: true });

    for (const closedStatus of ["ended", "declined", "missed"] as const) {
      expect(
        canJoinActiveCall({
          callStatus: closedStatus,
          joinedCount: 1,
          maxParticipants: 8,
          alreadyJoined: false,
        }),
      ).toMatchObject({ allowed: false, status: 410 });
    }
  });
});

describe("resolveCallRespondTransition", () => {
  const initiatorId = "user-a";
  const calleeB = "user-b";
  const calleeC = "user-c";

  it("ignores timeout when call is already active or closed", () => {
    const res = resolveCallRespondTransition({
      callStatus: "active",
      callType: "video",
      threadType: "direct",
      initiatorId,
      actorId: initiatorId,
      action: "timeout",
      participants: [
        { userId: initiatorId, status: "joined" },
        { userId: calleeB, status: "joined" },
      ],
    });
    expect(res.ignored).toBe(true);
    expect(res.nextCallStatus).toBe("active");
  });

  it("marks ringing call as missed on timeout", () => {
    const res = resolveCallRespondTransition({
      callStatus: "ringing",
      callType: "video",
      threadType: "direct",
      initiatorId,
      actorId: initiatorId,
      action: "timeout",
      participants: [
        { userId: initiatorId, status: "joined" },
        { userId: calleeB, status: "invited" },
      ],
    });
    expect(res.ignored).toBe(false);
    expect(res.nextCallStatus).toBe("missed");
    expect(res.shouldSetEndedAt).toBe(true);
    expect(res.markRemainingInvitedAs).toBe("missed");
    expect(res.systemMessage).toBe("Cuộc gọi video nhỡ");
  });

  it("terminates 1-1 call immediately when callee declines", () => {
    const res = resolveCallRespondTransition({
      callStatus: "ringing",
      callType: "audio",
      threadType: "direct",
      initiatorId,
      actorId: calleeB,
      action: "decline",
      participants: [
        { userId: initiatorId, status: "joined" },
        { userId: calleeB, status: "invited" },
      ],
    });
    expect(res.ignored).toBe(false);
    expect(res.nextCallStatus).toBe("declined");
    expect(res.shouldSetEndedAt).toBe(true);
    expect(res.actorParticipantStatus).toBe("declined");
    expect(res.systemMessage).toBe("Cuộc gọi bị từ chối");
  });

  it("keeps group call ringing when only one callee declines and another is still invited", () => {
    const partialDecline = resolveCallRespondTransition({
      callStatus: "ringing",
      callType: "video",
      threadType: "group",
      initiatorId,
      actorId: calleeB,
      action: "decline",
      participants: [
        { userId: initiatorId, status: "joined" },
        { userId: calleeB, status: "invited" },
        { userId: calleeC, status: "invited" },
      ],
    });
    expect(partialDecline.ignored).toBe(false);
    expect(partialDecline.nextCallStatus).toBe("ringing");
    expect(partialDecline.shouldSetEndedAt).toBe(false);
    expect(partialDecline.actorParticipantStatus).toBe("declined");
    expect(partialDecline.systemMessage).toBeNull();

    const finalDecline = resolveCallRespondTransition({
      callStatus: "ringing",
      callType: "video",
      threadType: "group",
      initiatorId,
      actorId: calleeC,
      action: "decline",
      participants: [
        { userId: initiatorId, status: "joined" },
        { userId: calleeB, status: "declined" },
        { userId: calleeC, status: "invited" },
      ],
    });
    expect(finalDecline.ignored).toBe(false);
    expect(finalDecline.nextCallStatus).toBe("declined");
    expect(finalDecline.shouldSetEndedAt).toBe(true);
    expect(finalDecline.systemMessage).toBe("Cuộc gọi bị từ chối");
  });
});

describe("buildCallSystemMessageContent", () => {
  it("returns localized Vietnamese call summary messages", () => {
    expect(buildCallSystemMessageContent("audio", "missed")).toBe("Cuộc gọi thoại nhỡ");
    expect(buildCallSystemMessageContent("video", "missed")).toBe("Cuộc gọi video nhỡ");
    expect(buildCallSystemMessageContent("audio", "declined")).toBe(
      "Cuộc gọi bị từ chối",
    );
    expect(buildCallSystemMessageContent("video", "ended")).toBe("Cuộc gọi đã kết thúc");
  });
});
