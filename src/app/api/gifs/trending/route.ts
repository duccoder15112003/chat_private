// SPDX-License-Identifier: MIT
import { NextResponse } from "next/server";
import { z } from "zod";
import { fetchTrendingGifs } from "@/lib/klipy/client";
import { enforceServerRateLimit, RateLimitError } from "@/lib/rate-limit";
import { AppError, ValidationError } from "@/lib/security/errors";
import { requireAuthenticatedUser } from "@/lib/supabase/server";

const trendingQuerySchema = z.object({
  pos: z.string().trim().max(64).optional(),
});

export async function GET(request: Request) {
  try {
    const { user } = await requireAuthenticatedUser();

    await enforceServerRateLimit({
      rateKey: `user:${user.id}`,
      action: "gif_search",
      maxCount: 60,
      windowSeconds: 60,
    });

    const { searchParams } = new URL(request.url);
    const parsed = trendingQuerySchema.safeParse({
      pos: searchParams.get("pos") ?? undefined,
    });

    if (!parsed.success) {
      throw new ValidationError("Tham số tìm GIF không hợp lệ.");
    }

    const result = await fetchTrendingGifs(parsed.data.pos);

    return NextResponse.json(result, {
      status: 200,
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    if (error instanceof RateLimitError) {
      return NextResponse.json({ error: error.message }, { status: 429 });
    }
    if (error instanceof AppError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    return NextResponse.json(
      { error: "Không thể tải danh sách GIF thịnh hành." },
      { status: 502 },
    );
  }
}
