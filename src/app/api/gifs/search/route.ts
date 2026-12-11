// SPDX-License-Identifier: MIT
import { NextResponse } from "next/server";
import { z } from "zod";
import { searchKlipyGifs } from "@/lib/klipy/client";
import { enforceServerRateLimit, RateLimitError } from "@/lib/rate-limit";
import { AppError, ValidationError } from "@/lib/security/errors";
import { requireAuthenticatedUser } from "@/lib/supabase/server";

const searchQuerySchema = z.object({
  q: z.string().trim().min(1).max(100),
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
    const parsed = searchQuerySchema.safeParse({
      q: searchParams.get("q") ?? "",
      pos: searchParams.get("pos") ?? undefined,
    });

    if (!parsed.success) {
      throw new ValidationError("Từ khóa tìm GIF phải từ 1 đến 100 ký tự.");
    }

    const result = await searchKlipyGifs(parsed.data.q, parsed.data.pos);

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
      { error: "Không thể tìm kiếm GIF lúc này." },
      { status: 502 },
    );
  }
}
