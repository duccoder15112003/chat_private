// SPDX-License-Identifier: MIT
import "server-only";
import { AccessToken } from "livekit-server-sdk";
import { serverEnv } from "@/lib/env.server";

export async function createLiveKitRoomToken(params: {
  roomName: string;
  identity: string;
  name: string;
  metadata?: string;
}): Promise<string> {
  const token = new AccessToken(serverEnv.LIVEKIT_API_KEY, serverEnv.LIVEKIT_API_SECRET, {
    identity: params.identity,
    name: params.name,
    ttl: "2h",
    metadata: params.metadata,
  });

  token.addGrant({
    roomJoin: true,
    room: params.roomName,
    canPublish: true,
    canSubscribe: true,
  });

  return token.toJwt();
}
