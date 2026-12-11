// SPDX-License-Identifier: MIT
import { NextResponse } from "next/server";
import { z } from "zod";
import {
  buildAvatarDeliveryUrl,
  buildPrivateDownloadUrl,
  buildSignedThumbnailUrl,
  destroyCloudinaryAsset,
  getDeliveryTypeForKind,
  verifyCloudinaryAsset,
} from "@/lib/cloudinary/server";
import {
  getMaxBytesForKind,
  validateCloudinaryResourceFormat,
  validateUploadMetadata,
} from "@/lib/cloudinary/validation";
import { enforceServerRateLimit, RateLimitError } from "@/lib/rate-limit";
import { AppError, ForbiddenError, ValidationError } from "@/lib/security/errors";
import { signAttachmentToken } from "@/lib/security/hmac";
import { requireAuthenticatedUser } from "@/lib/supabase/server";

const verifyRequestSchema = z.object({
  kind: z.enum(["image", "video", "audio", "file", "avatar"]),
  publicId: z.string().trim().min(1).max(300),
  fileName: z.string().trim().min(1).max(255),
  mimeType: z.string().trim().min(1).max(120),
  threadId: z.string().uuid().optional(),
});

export async function POST(request: Request) {
  try {
    const { supabase, user } = await requireAuthenticatedUser();

    await enforceServerRateLimit({
      rateKey: `user:${user.id}`,
      action: "cloudinary_verify",
      maxCount: 30,
      windowSeconds: 60,
    });

    const body: unknown = await request.json().catch(() => null);
    const parsed = verifyRequestSchema.safeParse(body);
    if (!parsed.success) {
      throw new ValidationError("Thông tin xác thực tệp không hợp lệ.");
    }

    const { kind, publicId, fileName, mimeType, threadId } = parsed.data;

    if (publicId.includes("..")) {
      throw new ValidationError("Mã tệp không hợp lệ.");
    }

    const expectedPrefix =
      kind === "avatar"
        ? `chat_private/${user.id}/avatars/`
        : threadId
          ? `chat_private/${user.id}/${threadId}/`
          : null;

    if (!expectedPrefix || !publicId.startsWith(expectedPrefix)) {
      throw new ForbiddenError("Bạn không có quyền xác thực tệp này.");
    }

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

    const preValidation = validateUploadMetadata({
      kind,
      fileName,
      mimeType,
      sizeBytes: 1,
    });

    if (!preValidation.valid) {
      throw new ValidationError(preValidation.error);
    }

    const deliveryType = getDeliveryTypeForKind(kind);
    const resource = await verifyCloudinaryAsset({
      publicId,
      resourceType: preValidation.resourceType,
      deliveryType,
    });

    const formatValidation = validateCloudinaryResourceFormat(kind, resource.format);
    if (!formatValidation.valid) {
      await destroyCloudinaryAsset({
        publicId: resource.publicId,
        resourceType: resource.resourceType,
        deliveryType: resource.deliveryType,
      }).catch(() => undefined);
      throw new ValidationError(formatValidation.error);
    }

    const maxBytes = getMaxBytesForKind(kind);
    if (resource.bytes <= 0 || resource.bytes > maxBytes) {
      await destroyCloudinaryAsset({
        publicId: resource.publicId,
        resourceType: resource.resourceType,
        deliveryType: resource.deliveryType,
      }).catch(() => undefined);
      throw new ValidationError("Kích thước tệp thực tế vượt quá giới hạn cho phép.");
    }

    if (kind === "avatar") {
      return NextResponse.json(
        {
          avatarUrl: buildAvatarDeliveryUrl(resource.publicId),
          publicId: resource.publicId,
        },
        { status: 200, headers: { "Cache-Control": "private, no-store" } },
      );
    }

    if (!threadId) {
      throw new ValidationError("Thiếu mã cuộc trò chuyện.");
    }

    const attachmentToken = signAttachmentToken({
      userId: user.id,
      threadId,
      publicId: resource.publicId,
      resourceType: resource.resourceType,
      deliveryType: resource.deliveryType,
      format: resource.format,
      fileName,
      mimeType: preValidation.normalizedMimeType,
      sizeBytes: resource.bytes,
      width: resource.width,
      height: resource.height,
      durationMs: resource.durationMs,
    });

    const signedUrl =
      resource.resourceType === "raw"
        ? buildPrivateDownloadUrl({
            publicId: resource.publicId,
            format: resource.format,
            deliveryType: resource.deliveryType,
            ttlSeconds: 300,
          })
        : buildSignedThumbnailUrl({
            publicId: resource.publicId,
            resourceType: resource.resourceType,
            deliveryType: resource.deliveryType,
          });

    return NextResponse.json(
      {
        attachment: {
          cloudinaryPublicId: resource.publicId,
          resourceType: resource.resourceType,
          deliveryType: resource.deliveryType,
          format: resource.format,
          fileName,
          mimeType: preValidation.normalizedMimeType,
          sizeBytes: resource.bytes,
          width: resource.width,
          height: resource.height,
          durationMs: resource.durationMs,
        },
        attachmentToken,
        signedUrl,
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
      { error: "Không thể xác thực tệp đã tải lên." },
      { status: 500 },
    );
  }
}
