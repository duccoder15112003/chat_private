// SPDX-License-Identifier: MIT
import { NextResponse } from "next/server";
import { z } from "zod";
import {
  buildPrivateDownloadUrl,
  buildSignedThumbnailUrl,
} from "@/lib/cloudinary/server";
import { AppError, ValidationError } from "@/lib/security/errors";
import { requireAuthenticatedUser } from "@/lib/supabase/server";
import type { AttachmentDeliveryType, AttachmentResourceType } from "@/types/domain";

const attachmentIdSchema = z.string().uuid();

export async function GET(request: Request) {
  try {
    const { supabase } = await requireAuthenticatedUser();
    const { searchParams } = new URL(request.url);
    const rawAttachmentId = searchParams.get("attachmentId");
    const parsedId = attachmentIdSchema.safeParse(rawAttachmentId);

    if (!parsedId.success) {
      throw new ValidationError("Mã tệp đính kèm không hợp lệ.");
    }

    const { data: attachment, error } = await supabase
      .from("attachments")
      .select("id, cloudinary_public_id, resource_type, delivery_type, format")
      .eq("id", parsedId.data)
      .maybeSingle();

    if (error || !attachment) {
      return NextResponse.json(
        { error: "Không tìm thấy tệp đính kèm." },
        { status: 404, headers: { "Cache-Control": "private, no-store" } },
      );
    }

    const resourceType = attachment.resource_type as AttachmentResourceType;
    const deliveryType = attachment.delivery_type as AttachmentDeliveryType;

    const url =
      resourceType === "raw"
        ? buildPrivateDownloadUrl({
            publicId: attachment.cloudinary_public_id,
            format: attachment.format,
            deliveryType,
            ttlSeconds: 300,
          })
        : buildSignedThumbnailUrl({
            publicId: attachment.cloudinary_public_id,
            resourceType,
            deliveryType,
          });

    if (searchParams.get("redirect") === "1") {
      return NextResponse.redirect(url, {
        status: 302,
        headers: { "Cache-Control": "private, no-store" },
      });
    }

    return NextResponse.json(
      { url },
      { status: 200, headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    if (error instanceof AppError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    return NextResponse.json(
      { error: "Không thể tạo liên kết tải tệp." },
      { status: 500 },
    );
  }
}
