// SPDX-License-Identifier: MIT
import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { resolveCallRespondTransition } from "@/lib/livekit/call-state";
import { AppError, ForbiddenError, ValidationError } from "@/lib/security/errors";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { requireAuthenticatedUser } from "@/lib/supabase/server";
import type {
  CallParticipantStatus,
  CallStatus,
  CallType,
  ThreadType,
} from "@/types/domain";

const respondCallSchema = z.object({
  callId: z.string().uuid(),
  action: z.enum(["decline", "end", "timeout"]),
});

export async function POST(request: Request) {
  try {
    const { user } = await requireAuthenticatedUser();
    const body: unknown = await request.json().catch(() => null);
    const parsed = respondCallSchema.safeParse(body);

    if (!parsed.success) {
      throw new ValidationError("Yêu cầu phản hồi cuộc gọi không hợp lệ.");
    }

    const { callId, action } = parsed.data;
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

    const { data: membership } = await supabaseAdmin
      .from("thread_members")
      .select("user_id")
      .eq("thread_id", call.thread_id)
      .eq("user_id", user.id)
      .is("left_at", null)
      .maybeSingle();

    if (!membership) {
      throw new ForbiddenError("Bạn không phải thành viên của cuộc trò chuyện này.");
    }

    if (action === "decline") {
      if (user.id === call.initiator_id) {
        return NextResponse.json(
          { ok: true, ignored: true, status: call.status },
          { status: 200, headers: { "Cache-Control": "private, no-store" } },
        );
      }

      const { data: declineRows, error: declineError } = await supabaseAdmin.rpc(
        "decline_call_atomic",
        {
          p_call_id: callId,
          p_user_id: user.id,
        },
      );

      if (declineError) {
        throw new Error(`decline_call_atomic failed: ${declineError.message}`);
      }

      const declineResult = declineRows?.[0];
      if (!declineResult || declineResult.outcome === "not_found") {
        return NextResponse.json(
          { error: "Không tìm thấy cuộc gọi." },
          { status: 404, headers: { "Cache-Control": "private, no-store" } },
        );
      }

      if (declineResult.outcome === "already_ended") {
        return NextResponse.json(
          { ok: true, ignored: true, status: call.status },
          { status: 200, headers: { "Cache-Control": "private, no-store" } },
        );
      }

      return NextResponse.json(
        {
          ok: true,
          ignored: false,
          status: declineResult.outcome === "call_declined" ? "declined" : call.status,
        },
        { status: 200, headers: { "Cache-Control": "private, no-store" } },
      );
    }

    const [{ data: thread }, { data: participants }] = await Promise.all([
      supabaseAdmin
        .from("threads")
        .select("id, type")
        .eq("id", call.thread_id)
        .maybeSingle(),
      supabaseAdmin
        .from("call_participants")
        .select("user_id, status")
        .eq("call_id", call.id),
    ]);

    if (!thread) {
      return NextResponse.json(
        { error: "Không tìm thấy cuộc trò chuyện." },
        { status: 404, headers: { "Cache-Control": "private, no-store" } },
      );
    }

    const transition = resolveCallRespondTransition({
      callStatus: call.status as CallStatus,
      callType: call.call_type as CallType,
      threadType: thread.type as ThreadType,
      initiatorId: call.initiator_id,
      actorId: user.id,
      action,
      participants: (participants ?? []).map((p) => ({
        userId: p.user_id,
        status: p.status as CallParticipantStatus,
      })),
    });

    if (transition.ignored) {
      return NextResponse.json(
        {
          ok: true,
          ignored: true,
          status: call.status,
        },
        { status: 200, headers: { "Cache-Control": "private, no-store" } },
      );
    }

    const nowIso = new Date().toISOString();

    if (transition.actorParticipantStatus) {
      await supabaseAdmin
        .from("call_participants")
        .update({
          status: transition.actorParticipantStatus,
          ...(transition.actorParticipantStatus === "left" ? { left_at: nowIso } : {}),
        })
        .eq("call_id", call.id)
        .eq("user_id", user.id);
    }

    if (transition.nextCallStatus !== call.status) {
      const { data: updatedCall } = await supabaseAdmin
        .from("calls")
        .update({
          status: transition.nextCallStatus,
          ...(transition.shouldSetEndedAt ? { ended_at: nowIso } : {}),
        })
        .eq("id", call.id)
        .eq("status", call.status)
        .select("id")
        .maybeSingle();

      // Only emit remaining-participant updates and system message if this request won the transition
      if (updatedCall) {
        if (transition.markRemainingInvitedAs) {
          await supabaseAdmin
            .from("call_participants")
            .update({ status: transition.markRemainingInvitedAs })
            .eq("call_id", call.id)
            .eq("status", "invited");
        }

        if (transition.nextCallStatus === "ended") {
          await supabaseAdmin
            .from("call_participants")
            .update({ status: "left", left_at: nowIso })
            .eq("call_id", call.id)
            .eq("status", "joined");
        }

        if (transition.systemMessage) {
          await supabaseAdmin.from("messages").insert({
            client_message_id: crypto.randomUUID(),
            thread_id: call.thread_id,
            sender_id: call.initiator_id,
            type: "system",
            content: transition.systemMessage,
            metadata: {
              callId: call.id,
              callType: call.call_type,
              status: transition.nextCallStatus,
            },
          });
        }
      }
    }

    return NextResponse.json(
      {
        ok: true,
        ignored: false,
        status: transition.nextCallStatus,
      },
      { status: 200, headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    if (error instanceof AppError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    return NextResponse.json(
      { error: "Không thể cập nhật trạng thái cuộc gọi." },
      { status: 500 },
    );
  }
}
