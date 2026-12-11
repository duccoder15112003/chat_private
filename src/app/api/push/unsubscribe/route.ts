// SPDX-License-Identifier: MIT
import { NextResponse } from "next/server";
import { z } from "zod";
import { AppError, ValidationError } from "@/lib/security/errors";
import { requireAuthenticatedUser } from "@/lib/supabase/server";

const unsubscribeSchema = z.object({
  endpoint: z
    .string()
    .trim()
    .url()
    .max(2048)
    .refine((val) => val.startsWith("https://"), {
      message: "Endpoint phải sử dụng HTTPS.",
    }),
});

export async function DELETE(request: Request) {
  try {
    const { supabase, user } = await requireAuthenticatedUser();
    const body: unknown = await request.json().catch(() => null);
    const parsed = unsubscribeSchema.safeParse(body);

    if (!parsed.success) {
      throw new ValidationError("Endpoint hủy thông báo đẩy không hợp lệ.");
    }

    const { error } = await supabase
      .from("push_subscriptions")
      .delete()
      .eq("user_id", user.id)
      .eq("endpoint", parsed.data.endpoint);

    if (error) {
      throw new Error(`Failed to remove push subscription: ${error.message}`);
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
      { error: "Không thể hủy đăng ký thông báo đẩy." },
      { status: 500 },
    );
  }
}
