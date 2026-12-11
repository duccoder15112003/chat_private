// SPDX-License-Identifier: MIT
import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { env } from "@/lib/env";
import {
  buildCallSystemMessageContent,
  canJoinActiveCall,
  isCallRingingExpired,
} from "@/lib/livekit/call-state";
import { createLiveKitRoomToken } from "@/lib/livekit/server";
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

const callTokenSchema = z.object({
  callId: z.string().uuid(),
});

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
    const parsed = callTokenSchema.safeParse(body);
    if (!parsed.success) {
      throw new ValidationError("Mã cuộc gọi không hợp lệ.");
    }

    const { callId } = parsed.data;
    const supabaseAdmin = createAdminSupabaseClient();

    const { data: call } = await supabaseAdmin
      .from("calls")
      .select("*")
      .eq("id", callId)
      .maybeSingle();

    if (!call) {
      return NextResponse.json(
        { error: "Không tìm thấy cuộc gọi." },
        { status: 404, headers: { "Cache-Control": "private, no-store" } },
      );
    }

    const [{ data: membership }, { data: thread }, { data: blocks }, { data: profile }] =
      await Promise.all([
        supabaseAdmin
          .from("thread_members")
          .select("user_id")
          .eq("thread_id", call.thread_id)
          .eq("user_id", user.id)
          .is("left_at", null)
          .maybeSingle(),
        supabaseAdmin
          .from("threads")
          .select("id, type")
          .eq("id", call.thread_id)
          .maybeSingle(),
        supabaseAdmin
          .from("blocks")
          .select("blocker_id, blocked_id")
          .or(`blocker_id.eq.${user.id},blocked_id.eq.${user.id}`),
        supabaseAdmin
          .from("profiles")
          .select("display_name")
          .eq("id", user.id)
          .maybeSingle(),
      ]);

    if (!membership || !thread) {
      throw new ForbiddenError("Bạn không phải thành viên của cuộc trò chuyện này.");
    }

    const blockedSet = new Set<string>();
    for (const block of blocks ?? []) {
      blockedSet.add(block.blocker_id === user.id ? block.blocked_id : block.blocker_id);
    }

    if (blockedSet.has(call.initiator_id)) {
      throw new ForbiddenError("Không thể tham gia cuộc gọi do cài đặt chặn.");
    }

    if (thread.type === "direct") {
      const { data: otherMembers } = await supabaseAdmin
        .from("thread_members")
        .select("user_id")
        .eq("thread_id", call.thread_id)
        .neq("user_id", user.id);

      if ((otherMembers ?? []).some((m) => blockedSet.has(m.user_id))) {
        throw new ForbiddenError("Không thể tham gia cuộc gọi do cài đặt chặn.");
      }
    }

    if (isCallRingingExpired(call.status as CallStatus, call.started_at)) {
      const nowIso = new Date().toISOString();
      const { data: expiredRow } = await supabaseAdmin
        .from("calls")
        .update({ status: "missed", ended_at: nowIso })
        .eq("id", call.id)
        .eq("status", "ringing")
        .select("id")
        .maybeSingle();

      if (expiredRow) {
        await supabaseAdmin
          .from("call_participants")
          .update({ status: "missed" })
          .eq("call_id", call.id)
          .eq("status", "invited");

        await supabaseAdmin.from("messages").insert({
          client_message_id: crypto.randomUUID(),
          thread_id: call.thread_id,
          sender_id: call.initiator_id,
          type: "system",
          content: buildCallSystemMessageContent(call.call_type as CallType, "missed"),
          metadata: { callId: call.id, action: "call_missed" },
        });
      }

      return NextResponse.json(
        { error: "Cuộc gọi đã hết thời gian chờ." },
        { status: 410, headers: { "Cache-Control": "private, no-store" } },
      );
    }

    const { data: participants } = await supabaseAdmin
      .from("call_participants")
      .select("*")
      .eq("call_id", call.id);

    const joinedRows = (participants ?? []).filter((p) => p.status === "joined");
    const alreadyJoined = joinedRows.some((p) => p.user_id === user.id);
    const joinCheck = canJoinActiveCall({
      callStatus: call.status as CallStatus,
      joinedCount: joinedRows.length,
      maxParticipants: call.max_participants,
      alreadyJoined,
    });

    if (!joinCheck.allowed) {
      return NextResponse.json(
        { error: joinCheck.error },
        {
          status: joinCheck.status,
          headers: { "Cache-Control": "private, no-store" },
        },
      );
    }

    const nowIso = new Date().toISOString();
    await supabaseAdmin.from("call_participants").upsert(
      {
        call_id: call.id,
        user_id: user.id,
        status: "joined",
        joined_at: nowIso,
        left_at: null,
      },
      { onConflict: "call_id,user_id" },
    );

    if (call.status === "ringing" && user.id !== call.initiator_id) {
      await supabaseAdmin
        .from("calls")
        .update({ status: "active" })
        .eq("id", call.id)
        .eq("status", "ringing");
    }

    const [{ data: updatedCall }, { data: updatedParticipants }] = await Promise.all([
      supabaseAdmin.from("calls").select("*").eq("id", call.id).single(),
      supabaseAdmin.from("call_participants").select("*").eq("call_id", call.id),
    ]);

    const token = await createLiveKitRoomToken({
      roomName: call.room_name,
      identity: user.id,
      name: profile?.display_name ?? "Thành viên",
    });

    const participantDtos: CallParticipantDTO[] = (updatedParticipants ?? []).map(
      (p) => ({
        callId: p.call_id,
        userId: p.user_id,
        status: p.status as CallParticipantStatus,
        joinedAt: p.joined_at,
        leftAt: p.left_at,
      }),
    );

    const finalCall = updatedCall ?? call;
    const callDto: CallSessionDTO = {
      id: finalCall.id,
      threadId: finalCall.thread_id,
      initiatorId: finalCall.initiator_id,
      callType: finalCall.call_type as CallType,
      roomName: finalCall.room_name,
      status: finalCall.status as CallStatus,
      maxParticipants: finalCall.max_participants,
      startedAt: finalCall.started_at,
      endedAt: finalCall.ended_at,
      participants: participantDtos,
    };

    return NextResponse.json(
      {
        token,
        serverUrl: env.NEXT_PUBLIC_LIVEKIT_URL,
        call: callDto,
      },
      { status: 200, headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    if (error instanceof RateLimitError) {
      return NextResponse.json({ error: error.message }, { status: 429 });
    }
    if (error instanceof AppError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    return NextResponse.json(
      { error: "Không thể cấp mã tham gia cuộc gọi." },
      { status: 500 },
    );
  }
}
