// SPDX-License-Identifier: MIT
import { NextResponse } from "next/server";
import { z } from "zod";
import { AppError, ValidationError } from "@/lib/security/errors";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { requireAuthenticatedUser } from "@/lib/supabase/server";

const subscribeSchema = z.object({
  endpoint: z
    .string()
    .trim()
    .url()
    .max(2048)
    .refine((val) => val.startsWith("https://"), {
      message: "Endpoint phải sử dụng HTTPS.",
    }),
  keys: z.object({
    p256dh: z.string().trim().min(10).max(512),
    auth: z.string().trim().min(10).max(256),
  }),
});

export async function POST(request: Request) {
  try {
    const { user } = await requireAuthenticatedUser();
    const body: unknown = await request.json().catch(() => null);
    const parsed = subscribeSchema.safeParse(body);

    if (!parsed.success) {
      throw new ValidationError("Thông tin đăng ký thông báo đẩy không hợp lệ.");
    }

    const userAgentHeader = request.headers.get("user-agent");
    const userAgent = userAgentHeader ? userAgentHeader.slice(0, 500) : null;

    // endpoint has a UNIQUE constraint across users (shared browser profile switch):
    // upsert under service_role after strict auth verification so user_id rebinds cleanly.
    const supabaseAdmin = createAdminSupabaseClient();
    const { error } = await supabaseAdmin.from("push_subscriptions").upsert(
      {
        user_id: user.id,
        endpoint: parsed.data.endpoint,
        p256dh: parsed.data.keys.p256dh,
        auth: parsed.data.keys.auth,
        user_agent: userAgent,
      },
      { onConflict: "endpoint" },
    );

    if (error) {
      throw new Error(`Failed to save push subscription: ${error.message}`);
    }

    return NextResponse.json(
      { ok: true },
      { status: 200, headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    if (error instanceof AppError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    return NextResponse.json(
      { error: "Không thể đăng ký nhận thông báo đẩy." },
      { status: 500 },
    );
  }
}
