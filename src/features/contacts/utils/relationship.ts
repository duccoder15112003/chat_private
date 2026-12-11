// SPDX-License-Identifier: MIT
import type {
  FriendRelationshipStatus,
  FriendRequestDTO,
  PublicProfile,
} from "@/types/domain";

export interface FriendStateIndex {
  contactIds: Set<string>;
  blockedIds: Set<string>;
  incomingBySenderId: Map<string, FriendRequestDTO>;
  outgoingByReceiverId: Map<string, FriendRequestDTO>;
}

export function buildFriendStateIndex(params: {
  contacts: PublicProfile[];
  incomingRequests: FriendRequestDTO[];
  outgoingRequests: FriendRequestDTO[];
  blockedUsers: PublicProfile[];
}): FriendStateIndex {
  const contactIds = new Set(params.contacts.map((c) => c.id));
  const blockedIds = new Set(params.blockedUsers.map((b) => b.id));
  const incomingBySenderId = new Map<string, FriendRequestDTO>();
  for (const req of params.incomingRequests) {
    if (req.status === "pending") {
      incomingBySenderId.set(req.senderId, req);
    }
  }
  const outgoingByReceiverId = new Map<string, FriendRequestDTO>();
  for (const req of params.outgoingRequests) {
    if (req.status === "pending") {
      outgoingByReceiverId.set(req.receiverId, req);
    }
  }
  return {
    contactIds,
    blockedIds,
    incomingBySenderId,
    outgoingByReceiverId,
  };
}

export function resolveFriendRelationship(
  targetUserId: string,
  index: FriendStateIndex,
): FriendRelationshipStatus {
  if (index.blockedIds.has(targetUserId)) {
    return { relation: "blocked", requestId: null };
  }
  if (index.contactIds.has(targetUserId)) {
    return { relation: "friends", requestId: null };
  }
  const incoming = index.incomingBySenderId.get(targetUserId);
  if (incoming) {
    return { relation: "incoming_pending", requestId: incoming.id };
  }
  const outgoing = index.outgoingByReceiverId.get(targetUserId);
  if (outgoing) {
    return { relation: "outgoing_pending", requestId: outgoing.id };
  }
  return { relation: "none", requestId: null };
}
