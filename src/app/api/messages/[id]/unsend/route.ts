// SPDX-License-Identifier: MIT
import { NextResponse } from "next/server";
import { z } from "zod";
import { destroyCloudinaryAsset } from "@/lib/cloudinary/server";
import { AppError, ForbiddenError, ValidationError } from "@/lib/security/errors";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { requireAuthenticatedUser } from "@/lib/supabase/server";
import type { UnsentAttachmentDescriptor } from "@/types/domain";

const messageIdSchema = z.string().uuid();

const unsentDescriptorSchema = z.object({
  cloudinary_public_id: z.string().min(1),
  resource_type: z.enum(["image", "video", "raw"]),
  delivery_type: z.enum(["authenticated", "upload"]),
});

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { supabase } = await requireAuthenticatedUser();
    const { id } = await context.params;
    const parsedId = messageIdSchema.safeParse(id);

    if (!parsedId.success) {
      throw new ValidationError("Mã tin nhắn không hợp lệ.");
    }

    const { data, error } = await supabase.rpc("unsend_message", {
      p_message_id: parsedId.data,
    });

    if (error) {
      if (
        error.message.toLowerCase().includes("forbidden") ||
        error.message.toLowerCase().includes("not found")
      ) {
        throw new ForbiddenError("Bạn không có quyền thu hồi tin nhắn này.");
      }
      throw new Error(`unsend_message RPC failed: ${error.message}`);
    }

    const descriptorsRaw = Array.isArray(data) ? data : [];
    const descriptors: UnsentAttachmentDescriptor[] = [];
    for (const item of descriptorsRaw) {
      const parsedItem = unsentDescriptorSchema.safeParse(item);
      if (parsedItem.success) {
        descriptors.push(parsedItem.data);
      }
    }

    let deletedAssetsCount = 0;
    if (descriptors.length > 0) {
      const supabaseAdmin = createAdminSupabaseClient();
      const uniqueByPublicId = new Map<string, UnsentAttachmentDescriptor>();
      for (const descriptor of descriptors) {
        uniqueByPublicId.set(descriptor.cloudinary_public_id, descriptor);
      }

      for (const descriptor of uniqueByPublicId.values()) {
        const { count, error: countError } = await supabaseAdmin
          .from("attachments")
          .select("id", { count: "exact", head: true })
          .eq("cloudinary_public_id", descriptor.cloudinary_public_id);

        if (!countError && count === 0) {
          await destroyCloudinaryAsset({
            publicId: descriptor.cloudinary_public_id,
            resourceType: descriptor.resource_type,
            deliveryType: descriptor.delivery_type,
          })
            .then(() => {
              deletedAssetsCount += 1;
            })
            .catch(() => undefined);
        }
      }
    }

    return NextResponse.json(
      { ok: true, deletedAssetsCount },
      { status: 200, headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    if (error instanceof AppError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    return NextResponse.json({ error: "Không thể thu hồi tin nhắn." }, { status: 500 });
  }
}
