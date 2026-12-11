// SPDX-License-Identifier: MIT
import { describe, expect, it } from "vitest";
import {
  cancelFriendRequestSchema,
  respondFriendRequestSchema,
  sendFriendRequestSchema,
} from "@/features/contacts/schemas";
import {
  buildFriendStateIndex,
  resolveFriendRelationship,
} from "@/features/contacts/utils/relationship";
import type { FriendRequestDTO, PublicProfile } from "@/types/domain";

const ALICE: PublicProfile = {
  id: "11111111-1111-4111-8111-111111111111",
  username: "alice",
  displayName: "Alice",
  avatarUrl: null,
  lastActiveAt: null,
};

const BOB: PublicProfile = {
  id: "22222222-2222-4222-8222-222222222222",
  username: "bob",
  displayName: "Bob",
  avatarUrl: null,
  lastActiveAt: null,
};

const CHARLIE: PublicProfile = {
  id: "33333333-3333-4333-8333-333333333333",
  username: "charlie",
  displayName: "Charlie",
  avatarUrl: null,
  lastActiveAt: null,
};

const DAVE: PublicProfile = {
  id: "44444444-4444-4444-8444-444444444444",
  username: "dave",
  displayName: "Dave",
  avatarUrl: null,
  lastActiveAt: null,
};

const ME_ID = "99999999-9999-4999-8999-999999999999";

function makeRequest(
  overrides: Partial<FriendRequestDTO> & {
    id: string;
    senderId: string;
    receiverId: string;
    profile: PublicProfile;
  },
): FriendRequestDTO {
  return {
    status: "pending",
    message: "",
    createdAt: "2026-12-11T00:00:00Z",
    respondedAt: null,
    ...overrides,
  };
}

describe("friend relationship resolver", () => {
  it("resolves friends, incoming, outgoing, blocked, and none accurately", () => {
    const index = buildFriendStateIndex({
      contacts: [ALICE],
      incomingRequests: [
        makeRequest({
          id: "req-in-1",
          senderId: BOB.id,
          receiverId: ME_ID,
          profile: BOB,
        }),
      ],
      outgoingRequests: [
        makeRequest({
          id: "req-out-1",
          senderId: ME_ID,
          receiverId: CHARLIE.id,
          profile: CHARLIE,
        }),
      ],
      blockedUsers: [DAVE],
    });

    expect(resolveFriendRelationship(ALICE.id, index)).toEqual({
      relation: "friends",
      requestId: null,
    });
    expect(resolveFriendRelationship(BOB.id, index)).toEqual({
      relation: "incoming_pending",
      requestId: "req-in-1",
    });
    expect(resolveFriendRelationship(CHARLIE.id, index)).toEqual({
      relation: "outgoing_pending",
      requestId: "req-out-1",
    });
    expect(resolveFriendRelationship(DAVE.id, index)).toEqual({
      relation: "blocked",
      requestId: null,
    });
    expect(
      resolveFriendRelationship("55555555-5555-4555-8555-555555555555", index),
    ).toEqual({
      relation: "none",
      requestId: null,
    });
  });

  it("ignores non-pending friend requests in the index", () => {
    const index = buildFriendStateIndex({
      contacts: [],
      incomingRequests: [
        makeRequest({
          id: "req-declined",
          senderId: BOB.id,
          receiverId: ME_ID,
          status: "declined",
          profile: BOB,
        }),
      ],
      outgoingRequests: [
        makeRequest({
          id: "req-canceled",
          senderId: ME_ID,
          receiverId: CHARLIE.id,
          status: "canceled",
          profile: CHARLIE,
        }),
      ],
      blockedUsers: [],
    });

    expect(resolveFriendRelationship(BOB.id, index)).toEqual({
      relation: "none",
      requestId: null,
    });
    expect(resolveFriendRelationship(CHARLIE.id, index)).toEqual({
      relation: "none",
      requestId: null,
    });
  });
});

describe("friend request schemas", () => {
  it("validates sendFriendRequestSchema with optional message", () => {
    const ok = sendFriendRequestSchema.safeParse({
      targetUserId: ALICE.id,
      message: "Xin chào, kết bạn nhé!",
    });
    expect(ok.success).toBe(true);

    const tooLong = sendFriendRequestSchema.safeParse({
      targetUserId: ALICE.id,
      message: "a".repeat(151),
    });
    expect(tooLong.success).toBe(false);

    const badUuid = sendFriendRequestSchema.safeParse({
      targetUserId: "not-a-uuid",
    });
    expect(badUuid.success).toBe(false);
  });

  it("validates respondFriendRequestSchema and cancelFriendRequestSchema", () => {
    expect(
      respondFriendRequestSchema.safeParse({
        requestId: ALICE.id,
        action: "accept",
      }).success,
    ).toBe(true);

    expect(
      respondFriendRequestSchema.safeParse({
        requestId: ALICE.id,
        action: "invalid",
      }).success,
    ).toBe(false);

    expect(
      cancelFriendRequestSchema.safeParse({
        requestId: ALICE.id,
      }).success,
    ).toBe(true);
  });
});
