// SPDX-License-Identifier: MIT
import { NextResponse } from "next/server";
import { z } from "zod";
import { env } from "@/lib/env";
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

    const { data: joinRows, error: joinError } = await supabaseAdmin.rpc(
      "join_call_atomic",
      {
        p_call_id: callId,
        p_user_id: user.id,
      },
    );

    if (joinError) {
      throw new Error(`join_call_atomic failed: ${joinError.message}`);
    }

    const joinResult = joinRows?.[0];
    if (!joinResult || joinResult.status === "not_found") {
      return NextResponse.json(
        { error: "Không tìm thấy cuộc gọi." },
        { status: 404, headers: { "Cache-Control": "private, no-store" } },
      );
    }

    if (joinResult.status === "forbidden") {
      throw new ForbiddenError("Bạn không có quyền tham gia cuộc gọi này.");
    }

    if (joinResult.status === "expired") {
      return NextResponse.json(
        { error: "Cuộc gọi đã hết thời gian chờ." },
        { status: 410, headers: { "Cache-Control": "private, no-store" } },
      );
    }

    if (joinResult.status === "ended") {
      return NextResponse.json(
        { error: "Cuộc gọi đã kết thúc." },
        { status: 410, headers: { "Cache-Control": "private, no-store" } },
      );
    }

    if (joinResult.status === "full") {
      return NextResponse.json(
        { error: "Cuộc gọi đã đạt số lượng người tham gia tối đa." },
        { status: 409, headers: { "Cache-Control": "private, no-store" } },
      );
    }

    const [{ data: profile }, { data: updatedCall }, { data: updatedParticipants }] =
      await Promise.all([
        supabaseAdmin
          .from("profiles")
          .select("display_name")
          .eq("id", user.id)
          .maybeSingle(),
        supabaseAdmin.from("calls").select("*").eq("id", callId).single(),
        supabaseAdmin.from("call_participants").select("*").eq("call_id", callId),
      ]);

    if (!updatedCall) {
      return NextResponse.json(
        { error: "Không tìm thấy cuộc gọi." },
        { status: 404, headers: { "Cache-Control": "private, no-store" } },
      );
    }

    const token = await createLiveKitRoomToken({
      roomName: joinResult.room_name,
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

    const callDto: CallSessionDTO = {
      id: updatedCall.id,
      threadId: updatedCall.thread_id,
      initiatorId: updatedCall.initiator_id,
      callType: updatedCall.call_type as CallType,
      roomName: updatedCall.room_name,
      status: updatedCall.status as CallStatus,
      maxParticipants: updatedCall.max_participants,
      startedAt: updatedCall.started_at,
      endedAt: updatedCall.ended_at,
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
