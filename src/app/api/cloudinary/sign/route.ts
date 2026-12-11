// SPDX-License-Identifier: MIT
import { NextResponse } from "next/server";
import { z } from "zod";
import { generateUploadSignature } from "@/lib/cloudinary/server";
import { validateUploadMetadata } from "@/lib/cloudinary/validation";
import { enforceServerRateLimit, RateLimitError } from "@/lib/rate-limit";
import { AppError, ForbiddenError, ValidationError } from "@/lib/security/errors";
import { requireAuthenticatedUser } from "@/lib/supabase/server";

const signRequestSchema = z.object({
  kind: z.enum(["image", "video", "audio", "file", "avatar"]),
  fileName: z.string().trim().min(1).max(255),
  mimeType: z.string().trim().min(1).max(120),
  sizeBytes: z.number().int().positive(),
  threadId: z.string().uuid().optional(),
});

export async function POST(request: Request) {
  try {
    const { supabase, user } = await requireAuthenticatedUser();

    await enforceServerRateLimit({
      rateKey: `user:${user.id}`,
      action: "cloudinary_sign",
      maxCount: 30,
      windowSeconds: 60,
    });

    const body: unknown = await request.json().catch(() => null);
    const parsed = signRequestSchema.safeParse(body);
    if (!parsed.success) {
      throw new ValidationError("Thông tin tệp tải lên không hợp lệ.");
    }

    const { kind, fileName, mimeType, sizeBytes, threadId } = parsed.data;

    if (kind !== "avatar") {
      if (!threadId) {
        throw new ValidationError("Thiếu mã cuộc trò chuyện.");
      }

      const { data: membership, error: memberError } = await supabase
        .from("thread_members")
        .select("thread_id")
        .eq("thread_id", threadId)
        .eq("user_id", user.id)
        .is("left_at", null)
        .maybeSingle();

      if (memberError || !membership) {
        throw new ForbiddenError("Bạn không phải thành viên của cuộc trò chuyện này.");
      }
    }

    const validation = validateUploadMetadata({
      kind,
      fileName,
      mimeType,
      sizeBytes,
    });

    if (!validation.valid) {
      throw new ValidationError(validation.error);
    }

    const signed = generateUploadSignature({
      userId: user.id,
      threadId: kind === "avatar" ? undefined : threadId,
      kind,
      resourceType: validation.resourceType,
    });

    return NextResponse.json(signed, {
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
      { error: "Không thể tạo chữ ký tải tệp lên." },
      { status: 500 },
    );
  }
}
