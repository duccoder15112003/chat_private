// SPDX-License-Identifier: MIT
import crypto from "node:crypto";
import { after, NextResponse } from "next/server";
import { z } from "zod";
import {
  buildPrivateDownloadUrl,
  buildSignedThumbnailUrl,
} from "@/lib/cloudinary/server";
import { dispatchMessagePush } from "@/lib/push/dispatch";
import { AppError, ForbiddenError, ValidationError } from "@/lib/security/errors";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { requireAuthenticatedUser } from "@/lib/supabase/server";
import type { Json } from "@/types/database";
import type {
  AttachmentDeliveryType,
  AttachmentDTO,
  AttachmentResourceType,
  MessageItem,
  MessageType,
} from "@/types/domain";

const forwardMessageSchema = z.object({
  sourceMessageId: z.string().uuid(),
  targetThreadIds: z.array(z.string().uuid()).min(1).max(10),
});

export async function POST(request: Request) {
  try {
    const { supabase, user } = await requireAuthenticatedUser();
    const body: unknown = await request.json().catch(() => null);
    const parsed = forwardMessageSchema.safeParse(body);

    if (!parsed.success) {
      throw new ValidationError("Dữ liệu chuyển tiếp tin nhắn không hợp lệ.");
    }

    const { sourceMessageId } = parsed.data;
    const targetThreadIds = Array.from(new Set(parsed.data.targetThreadIds));

    // Fetch source message and attachments under user's SSR client to enforce RLS
    const { data: sourceMessage, error: sourceError } = await supabase
      .from("messages")
      .select("*")
      .eq("id", sourceMessageId)
      .maybeSingle();

    if (sourceError || !sourceMessage) {
      return NextResponse.json(
        { error: "Không tìm thấy tin nhắn gốc hoặc bạn không có quyền truy cập." },
        { status: 404, headers: { "Cache-Control": "private, no-store" } },
      );
    }

    if (sourceMessage.is_unsent) {
      throw new ValidationError("Không thể chuyển tiếp tin nhắn đã thu hồi.");
    }

    if (sourceMessage.type === "system" || sourceMessage.type === "poll") {
      throw new ValidationError("Không thể chuyển tiếp loại tin nhắn này.");
    }

    const { data: sourceAttachments, error: attFetchError } = await supabase
      .from("attachments")
      .select("*")
      .eq("message_id", sourceMessage.id);

    if (attFetchError) {
      throw new Error(`Failed to fetch source attachments: ${attFetchError.message}`);
    }

    const baseMetadata =
      sourceMessage.metadata &&
      typeof sourceMessage.metadata === "object" &&
      !Array.isArray(sourceMessage.metadata)
        ? (sourceMessage.metadata as Record<string, unknown>)
        : {};

    const forwardedMetadata = {
      ...baseMetadata,
      forwarded: true,
      forwardedFromMessageId: sourceMessage.id,
    } as NonNullable<Json>;

    const supabaseAdmin = createAdminSupabaseClient();
    const createdMessages: MessageItem[] = [];
    const failedThreadIds: string[] = [];

    for (const targetThreadId of targetThreadIds) {
      const { data: insertedMessage, error: insertError } = await supabase
        .from("messages")
        .insert({
          client_message_id: crypto.randomUUID(),
          thread_id: targetThreadId,
          sender_id: user.id,
          type: sourceMessage.type,
          content: sourceMessage.content,
          metadata: forwardedMetadata,
        })
        .select("*")
        .single();

      if (insertError || !insertedMessage) {
        failedThreadIds.push(targetThreadId);
        continue;
      }

      let attachmentDtos: AttachmentDTO[] = [];

      if (sourceAttachments && sourceAttachments.length > 0) {
        const { data: copiedAttachments, error: copyError } = await supabaseAdmin
          .from("attachments")
          .insert(
            sourceAttachments.map((att) => ({
              message_id: insertedMessage.id,
              cloudinary_public_id: att.cloudinary_public_id,
              resource_type: att.resource_type,
              delivery_type: att.delivery_type,
              format: att.format,
              file_name: att.file_name,
              mime_type: att.mime_type,
              size_bytes: att.size_bytes,
              width: att.width,
              height: att.height,
              duration_ms: att.duration_ms,
            })),
          )
          .select("*");

        if (copyError) {
          await supabaseAdmin.from("messages").delete().eq("id", insertedMessage.id);
          failedThreadIds.push(targetThreadId);
          continue;
        }

        attachmentDtos = (copiedAttachments ?? []).map((row) => {
          const resourceType = row.resource_type as AttachmentResourceType;
          const deliveryType = row.delivery_type as AttachmentDeliveryType;
          const signedUrl =
            resourceType === "raw"
              ? buildPrivateDownloadUrl({
                  publicId: row.cloudinary_public_id,
                  format: row.format,
                  deliveryType,
                  ttlSeconds: 300,
                })
              : buildSignedThumbnailUrl({
                  publicId: row.cloudinary_public_id,
                  resourceType,
                  deliveryType,
                });

          return {
            id: row.id,
            messageId: row.message_id,
            cloudinaryPublicId: row.cloudinary_public_id,
            resourceType,
            deliveryType,
            format: row.format,
            fileName: row.file_name,
            mimeType: row.mime_type,
            sizeBytes: row.size_bytes,
            width: row.width,
            height: row.height,
            durationMs: row.duration_ms,
            signedUrl,
            createdAt: row.created_at,
          };
        });
      }

      createdMessages.push({
        id: insertedMessage.id,
        clientMessageId: insertedMessage.client_message_id,
        threadId: insertedMessage.thread_id,
        senderId: insertedMessage.sender_id,
        type: insertedMessage.type as MessageType,
        content: insertedMessage.content,
        metadata: (insertedMessage.metadata ?? {}) as Record<string, unknown>,
        replyToMessageId: insertedMessage.reply_to_message_id,
        isUnsent: insertedMessage.is_unsent,
        createdAt: insertedMessage.created_at,
        updatedAt: insertedMessage.updated_at,
        deliveryStatus: "sent",
        attachments: attachmentDtos,
        reactions: [],
        poll: null,
      });
    }

    if (createdMessages.length === 0) {
      throw new ForbiddenError(
        "Không thể chuyển tiếp tin nhắn tới các cuộc trò chuyện đã chọn.",
      );
    }

    after(async () => {
      await Promise.allSettled(
        createdMessages.map((msg) =>
          dispatchMessagePush({
            threadId: msg.threadId,
            senderId: user.id,
            messageId: msg.id,
            type: msg.type,
            content: msg.content,
          }),
        ),
      );
    });

    return NextResponse.json(
      { messages: createdMessages, failedThreadIds },
      { status: 201, headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    if (error instanceof AppError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    return NextResponse.json(
      { error: "Không thể chuyển tiếp tin nhắn." },
      { status: 500 },
    );
  }
}
