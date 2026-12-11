// SPDX-License-Identifier: MIT
import crypto from "node:crypto";
import { after, NextResponse } from "next/server";
import { z } from "zod";
import { env } from "@/lib/env";
import { serverEnv } from "@/lib/env.server";
import { createLiveKitRoomToken } from "@/lib/livekit/server";
import { dispatchCallPush } from "@/lib/push/dispatch";
import { enforceServerRateLimit, RateLimitError } from "@/lib/rate-limit";
import { AppError, ForbiddenError, ValidationError } from "@/lib/security/errors";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { requireAuthenticatedUser } from "@/lib/supabase/server";
import type {
  CallParticipantDTO,
  CallParticipantStatus,
  CallSessionDTO,
  CallStatus,
  CallType,
} from "@/types/domain";

const startCallSchema = z.object({
  threadId: z.string().uuid(),
  callType: z.enum(["audio", "video"]),
});

async function buildCallSessionDto(callId: string): Promise<CallSessionDTO | null> {
  const supabaseAdmin = createAdminSupabaseClient();
  const [{ data: call }, { data: participants }] = await Promise.all([
    supabaseAdmin.from("calls").select("*").eq("id", callId).maybeSingle(),
    supabaseAdmin.from("call_participants").select("*").eq("call_id", callId),
  ]);

  if (!call) {
    return null;
  }

  const participantDtos: CallParticipantDTO[] = (participants ?? []).map((p) => ({
    callId: p.call_id,
    userId: p.user_id,
    status: p.status as CallParticipantStatus,
    joinedAt: p.joined_at,
    leftAt: p.left_at,
  }));

  return {
    id: call.id,
    threadId: call.thread_id,
    initiatorId: call.initiator_id,
    callType: call.call_type as CallType,
    roomName: call.room_name,
    status: call.status as CallStatus,
    maxParticipants: call.max_participants,
    startedAt: call.started_at,
    endedAt: call.ended_at,
    participants: participantDtos,
  };
}

async function tryJoinExistingCallAtomic(params: {
  callId: string;
  userId: string;
  callerName: string;
  allowExpiredRetry: boolean;
}): Promise<NextResponse | null> {
  const supabaseAdmin = createAdminSupabaseClient();
  const { data: joinRows, error: joinError } = await supabaseAdmin.rpc(
    "join_call_atomic",
    {
      p_call_id: params.callId,
      p_user_id: params.userId,
    },
  );

  if (joinError) {
    throw new Error(`join_call_atomic failed: ${joinError.message}`);
  }

  const joinResult = joinRows?.[0];
  if (!joinResult) {
    return null;
  }

  if (joinResult.status === "expired" || joinResult.status === "ended") {
    if (params.allowExpiredRetry) {
      return null;
    }
    return NextResponse.json(
      { error: "Cuộc gọi đã hết thời gian chờ hoặc đã kết thúc." },
      { status: 410, headers: { "Cache-Control": "private, no-store" } },
    );
  }

  if (joinResult.status === "full") {
    return NextResponse.json(
      { error: "Cuộc gọi đã đạt số lượng người tham gia tối đa." },
      { status: 409, headers: { "Cache-Control": "private, no-store" } },
    );
  }

  if (joinResult.status === "forbidden") {
    throw new ForbiddenError("Không thể tham gia cuộc gọi.");
  }

  if (joinResult.status === "not_found") {
    return params.allowExpiredRetry
      ? null
      : NextResponse.json(
          { error: "Không tìm thấy cuộc gọi." },
          { status: 404, headers: { "Cache-Control": "private, no-store" } },
        );
  }

  const token = await createLiveKitRoomToken({
    roomName: joinResult.room_name,
    identity: params.userId,
    name: params.callerName,
  });

  const callDto = await buildCallSessionDto(params.callId);
  return NextResponse.json(
    {
      call: callDto,
      callId: params.callId,
      roomName: joinResult.room_name,
      token,
      serverUrl: env.NEXT_PUBLIC_LIVEKIT_URL,
    },
    { status: 200, headers: { "Cache-Control": "private, no-store" } },
  );
}

export async function POST(request: Request) {
  try {
    const { user } = await requireAuthenticatedUser();

    await enforceServerRateLimit({
      rateKey: `user:${user.id}`,
      action: "call_token",
      maxCount: 15,
      windowSeconds: 60,
    });

    const body: unknown = await request.json().catch(() => null);
    const parsed = startCallSchema.safeParse(body);
    if (!parsed.success) {
      throw new ValidationError("Thông tin cuộc gọi không hợp lệ.");
    }

    const { threadId, callType } = parsed.data;
    const supabaseAdmin = createAdminSupabaseClient();

    const [{ data: thread }, { data: activeMembers }, { data: profile }] =
      await Promise.all([
        supabaseAdmin.from("threads").select("id, type").eq("id", threadId).maybeSingle(),
        supabaseAdmin
          .from("thread_members")
          .select("user_id")
          .eq("thread_id", threadId)
          .is("left_at", null),
        supabaseAdmin
          .from("profiles")
          .select("display_name")
          .eq("id", user.id)
          .maybeSingle(),
      ]);

    if (!thread) {
      return NextResponse.json(
        { error: "Không tìm thấy cuộc trò chuyện." },
        { status: 404, headers: { "Cache-Control": "private, no-store" } },
      );
    }

    const memberIds = (activeMembers ?? []).map((m) => m.user_id);
    if (!memberIds.includes(user.id)) {
      throw new ForbiddenError("Bạn không phải thành viên của cuộc trò chuyện này.");
    }

    const otherMemberIds = memberIds.filter((id) => id !== user.id);
    const { data: blocks } =
      otherMemberIds.length > 0
        ? await supabaseAdmin
            .from("blocks")
            .select("blocker_id, blocked_id")
            .or(`blocker_id.eq.${user.id},blocked_id.eq.${user.id}`)
        : { data: [] };

    const blockedSet = new Set<string>();
    for (const block of blocks ?? []) {
      blockedSet.add(block.blocker_id === user.id ? block.blocked_id : block.blocker_id);
    }

    if (thread.type === "direct" && otherMemberIds.some((id) => blockedSet.has(id))) {
      throw new ForbiddenError("Không thể thực hiện cuộc gọi do cài đặt chặn.");
    }

    const callerName = profile?.display_name ?? "Thành viên";

    // Check for an existing ringing/active call in this thread and join atomically if still active
    const { data: existingCall } = await supabaseAdmin
      .from("calls")
      .select("id")
      .eq("thread_id", threadId)
      .in("status", ["ringing", "active"])
      .maybeSingle();

    if (existingCall) {
      const existingResponse = await tryJoinExistingCallAtomic({
        callId: existingCall.id,
        userId: user.id,
        callerName,
        allowExpiredRetry: true,
      });
      if (existingResponse) {
        return existingResponse;
      }
    }

    const roomName = `call_${crypto.randomUUID()}`;
    const { data: createdCall, error: createError } = await supabaseAdmin
      .from("calls")
      .insert({
        thread_id: threadId,
        initiator_id: user.id,
        call_type: callType,
        room_name: roomName,
        status: "ringing",
        max_participants: serverEnv.CALL_MAX_PARTICIPANTS,
      })
      .select("*")
      .single();

    if (createError || !createdCall) {
      // Handle race on partial unique index calls_one_active_per_thread_uidx
      if (createError?.code === "23505") {
        const { data: racingCall } = await supabaseAdmin
          .from("calls")
          .select("id")
          .eq("thread_id", threadId)
          .in("status", ["ringing", "active"])
          .maybeSingle();

        if (racingCall) {
          const racingResponse = await tryJoinExistingCallAtomic({
            callId: racingCall.id,
            userId: user.id,
            callerName,
            allowExpiredRetry: false,
          });
          if (racingResponse) {
            return racingResponse;
          }
        }
      }
      throw new Error(`Failed to create call: ${createError?.message ?? "unknown"}`);
    }

    const nowIso = new Date().toISOString();
    const participantRows = [
      {
        call_id: createdCall.id,
        user_id: user.id,
        status: "joined",
        joined_at: nowIso,
      },
      ...otherMemberIds
        .filter((id) => !blockedSet.has(id))
        .map((id) => ({
          call_id: createdCall.id,
          user_id: id,
          status: "invited",
          joined_at: null,
        })),
    ];

    await supabaseAdmin.from("call_participants").insert(participantRows);

    after(async () => {
      await dispatchCallPush({
        threadId,
        initiatorId: user.id,
        callId: createdCall.id,
        callType,
      });
    });

    const token = await createLiveKitRoomToken({
      roomName: createdCall.room_name,
      identity: user.id,
      name: callerName,
    });

    const callDto = await buildCallSessionDto(createdCall.id);

    return NextResponse.json(
      {
        call: callDto,
        callId: createdCall.id,
        roomName: createdCall.room_name,
        token,
        serverUrl: env.NEXT_PUBLIC_LIVEKIT_URL,
      },
      { status: 201, headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    if (error instanceof RateLimitError) {
      return NextResponse.json({ error: error.message }, { status: 429 });
    }
    if (error instanceof AppError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    return NextResponse.json({ error: "Không thể bắt đầu cuộc gọi." }, { status: 500 });
  }
}
