// SPDX-License-Identifier: MIT
import { after, NextResponse } from "next/server";
import { z } from "zod";
import {
  buildPrivateDownloadUrl,
  buildSignedThumbnailUrl,
} from "@/lib/cloudinary/server";
import { dispatchMessagePush } from "@/lib/push/dispatch";
import { RateLimitError } from "@/lib/rate-limit";
import { AppError, ForbiddenError, ValidationError } from "@/lib/security/errors";
import { type AttachmentTokenPayload, verifyAttachmentToken } from "@/lib/security/hmac";
import { findStickerById } from "@/lib/stickers/catalog";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { requireAuthenticatedUser } from "@/lib/supabase/server";
import type { Json } from "@/types/database";
import type {
  AttachmentDeliveryType,
  AttachmentDTO,
  AttachmentResourceType,
  MessageItem,
  MessageType,
  PollDTO,
} from "@/types/domain";

const sendMessageSchema = z.object({
  clientMessageId: z.string().uuid(),
  threadId: z.string().uuid(),
  type: z.enum([
    "text",
    "image",
    "video",
    "file",
    "audio",
    "sticker",
    "gif",
    "emoji",
    "poll",
  ]),
  content: z.string().max(10000).nullable().optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
  replyToMessageId: z.string().uuid().nullable().optional(),
  attachmentTokens: z.array(z.string().min(1)).max(10).optional(),
  poll: z
    .object({
      question: z.string().trim().min(1).max(300),
      allowsMultiple: z.boolean().default(false),
      options: z.array(z.string().trim().min(1).max(120)).min(2).max(10),
    })
    .optional(),
});

function isAllowedKlipyHttpsUrl(value: unknown): value is string {
  if (typeof value !== "string") {
    return false;
  }
  try {
    const parsed = new URL(value);
    if (parsed.protocol !== "https:") {
      return false;
    }
    const hostname = parsed.hostname.toLowerCase();
    return hostname === "klipy.com" || hostname.endsWith(".klipy.com");
  } catch {
    return false;
  }
}

function sanitizeMessageMetadata(
  type: MessageType,
  rawMetadata: Record<string, unknown> | undefined,
): Record<string, unknown> {
  const input = rawMetadata ?? {};

  if (type === "gif") {
    const gifUrl = input.gifUrl;
    const previewUrl = input.previewUrl;
    if (!isAllowedKlipyHttpsUrl(gifUrl)) {
      throw new ValidationError("Liên kết GIF không hợp lệ.");
    }
    if (
      previewUrl !== undefined &&
      previewUrl !== null &&
      !isAllowedKlipyHttpsUrl(previewUrl)
    ) {
      throw new ValidationError("Liên kết xem trước GIF không hợp lệ.");
    }
    return {
      id: typeof input.id === "string" ? input.id.slice(0, 120) : undefined,
      title: typeof input.title === "string" ? input.title.slice(0, 200) : "",
      gifUrl,
      previewUrl: isAllowedKlipyHttpsUrl(previewUrl) ? previewUrl : gifUrl,
      width:
        typeof input.width === "number" && input.width > 0
          ? Math.round(input.width)
          : undefined,
      height:
        typeof input.height === "number" && input.height > 0
          ? Math.round(input.height)
          : undefined,
    };
  }

  if (type === "sticker") {
    const stickerId = typeof input.stickerId === "string" ? input.stickerId : undefined;
    if (!stickerId) {
      throw new ValidationError("Thiếu mã nhãn dán.");
    }
    const sticker = findStickerById(stickerId);
    if (!sticker) {
      throw new ValidationError("Nhãn dán không tồn tại.");
    }
    return {
      stickerId: sticker.id,
      label: sticker.label,
      url: sticker.url,
    };
  }

  return input;
}

function buildSignedAttachmentDto(row: {
  id: string;
  message_id: string;
  cloudinary_public_id: string;
  resource_type: string;
  delivery_type: string;
  format: string | null;
  file_name: string;
  mime_type: string;
  size_bytes: number;
  width: number | null;
  height: number | null;
  duration_ms: number | null;
  created_at: string;
}): AttachmentDTO {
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
}

export async function POST(request: Request) {
  try {
    const { supabase, user } = await requireAuthenticatedUser();
    const body: unknown = await request.json().catch(() => null);
    const parsed = sendMessageSchema.safeParse(body);

    if (!parsed.success) {
      throw new ValidationError("Dữ liệu tin nhắn không hợp lệ.");
    }

    const {
      clientMessageId,
      threadId,
      type,
      content,
      metadata,
      replyToMessageId,
      attachmentTokens,
      poll,
    } = parsed.data;

    const normalizedContent = content?.trim() ? content : null;

    if ((type === "text" || type === "emoji") && !normalizedContent?.trim()) {
      throw new ValidationError("Nội dung tin nhắn không được để trống.");
    }

    if (
      (type === "image" || type === "video" || type === "file" || type === "audio") &&
      (!attachmentTokens || attachmentTokens.length === 0)
    ) {
      throw new ValidationError("Tin nhắn đa phương tiện phải có tệp đính kèm hợp lệ.");
    }

    if (type === "poll" && !poll) {
      throw new ValidationError("Thiếu thông tin cuộc thăm dò ý kiến.");
    }

    const sanitizedMetadata = sanitizeMessageMetadata(type, metadata);

    const verifiedTokens: AttachmentTokenPayload[] = [];
    for (const token of attachmentTokens ?? []) {
      try {
        verifiedTokens.push(verifyAttachmentToken(token, user.id, threadId));
      } catch {
        throw new ForbiddenError(
          "Mã xác thực tệp đính kèm không hợp lệ hoặc đã hết hạn.",
        );
      }
    }

    const { data: insertedMessage, error: insertError } = await supabase
      .from("messages")
      .insert({
        client_message_id: clientMessageId,
        thread_id: threadId,
        sender_id: user.id,
        type,
        content:
          type === "poll" && !normalizedContent && poll
            ? poll.question
            : normalizedContent,
        metadata: sanitizedMetadata as NonNullable<Json>,
        reply_to_message_id: replyToMessageId ?? null,
      })
      .select("*")
      .single();

    if (insertError) {
      if (insertError.code === "23505") {
        const { data: existingMessage } = await supabase
          .from("messages")
          .select("*")
          .eq("sender_id", user.id)
          .eq("client_message_id", clientMessageId)
          .maybeSingle();

        if (existingMessage) {
          if (existingMessage.thread_id !== threadId) {
            throw new ForbiddenError(
              "Mã tin nhắn đã được sử dụng trong cuộc trò chuyện khác.",
            );
          }

          const { data: existingAttachments } = await supabase
            .from("attachments")
            .select("*")
            .eq("message_id", existingMessage.id);

          let existingPollDto: PollDTO | null = null;
          if (existingMessage.type === "poll") {
            const { data: existingPoll } = await supabase
              .from("polls")
              .select("*")
              .eq("message_id", existingMessage.id)
              .maybeSingle();

            if (existingPoll) {
              const [{ data: existingOptions }, { data: existingVotes }] =
                await Promise.all([
                  supabase
                    .from("poll_options")
                    .select("*")
                    .eq("poll_id", existingPoll.id)
                    .order("position", { ascending: true }),
                  supabase
                    .from("poll_votes")
                    .select("option_id, user_id")
                    .eq("poll_id", existingPoll.id),
                ]);

              const votesByOption = new Map<string, Set<string>>();
              for (const vote of existingVotes ?? []) {
                let voters = votesByOption.get(vote.option_id);
                if (!voters) {
                  voters = new Set<string>();
                  votesByOption.set(vote.option_id, voters);
                }
                voters.add(vote.user_id);
              }

              existingPollDto = {
                id: existingPoll.id,
                messageId: existingPoll.message_id,
                question: existingPoll.question,
                allowsMultiple: existingPoll.allows_multiple,
                totalVotes: (existingVotes ?? []).length,
                options: (existingOptions ?? []).map((opt) => {
                  const voters = votesByOption.get(opt.id);
                  return {
                    id: opt.id,
                    pollId: opt.poll_id,
                    text: opt.text,
                    position: opt.position,
                    voteCount: voters ? voters.size : 0,
                    votedByMe: voters ? voters.has(user.id) : false,
                  };
                }),
                createdAt: existingPoll.created_at,
              };
            }
          }

          const messageDto: MessageItem = {
            id: existingMessage.id,
            clientMessageId: existingMessage.client_message_id,
            threadId: existingMessage.thread_id,
            senderId: existingMessage.sender_id,
            type: existingMessage.type as MessageType,
            content: existingMessage.content,
            metadata: (existingMessage.metadata ?? {}) as Record<string, unknown>,
            replyToMessageId: existingMessage.reply_to_message_id,
            isUnsent: existingMessage.is_unsent,
            createdAt: existingMessage.created_at,
            updatedAt: existingMessage.updated_at,
            deliveryStatus: "sent",
            attachments: (existingAttachments ?? []).map(buildSignedAttachmentDto),
            reactions: [],
            poll: existingPollDto,
          };

          return NextResponse.json(
            { message: messageDto },
            { status: 200, headers: { "Cache-Control": "private, no-store" } },
          );
        }
      }

      if (insertError.code === "42501") {
        if (insertError.message.toLowerCase().includes("rate limit")) {
          throw new RateLimitError();
        }
        throw new ForbiddenError(
          "Không thể gửi tin nhắn vào cuộc trò chuyện này hoặc bạn đang thao tác quá nhanh.",
        );
      }

      throw new ValidationError("Không thể gửi tin nhắn.");
    }

    if (
      !insertedMessage ||
      insertedMessage.sender_id !== user.id ||
      insertedMessage.thread_id !== threadId
    ) {
      throw new ForbiddenError("Xác minh quyền sở hữu tin nhắn thất bại.");
    }

    const supabaseAdmin = createAdminSupabaseClient();
    let attachmentDtos: AttachmentDTO[] = [];

    if (verifiedTokens.length > 0) {
      const { data: insertedAttachments, error: attError } = await supabaseAdmin
        .from("attachments")
        .insert(
          verifiedTokens.map((item) => ({
            message_id: insertedMessage.id,
            cloudinary_public_id: item.publicId,
            resource_type: item.resourceType,
            delivery_type: item.deliveryType,
            format: item.format,
            file_name: item.fileName,
            mime_type: item.mimeType,
            size_bytes: item.sizeBytes,
            width: item.width,
            height: item.height,
            duration_ms: item.durationMs,
          })),
        )
        .select("*");

      if (attError) {
        await supabaseAdmin.from("messages").delete().eq("id", insertedMessage.id);
        throw new ValidationError("Không thể lưu tệp đính kèm.");
      }

      attachmentDtos = (insertedAttachments ?? []).map(buildSignedAttachmentDto);
    }

    let pollDto: PollDTO | null = null;
    if (type === "poll" && poll) {
      const { data: insertedPoll, error: pollError } = await supabaseAdmin
        .from("polls")
        .insert({
          message_id: insertedMessage.id,
          question: poll.question,
          allows_multiple: poll.allowsMultiple,
        })
        .select("*")
        .single();

      if (pollError || !insertedPoll) {
        await supabaseAdmin.from("messages").delete().eq("id", insertedMessage.id);
        throw new ValidationError("Không thể tạo cuộc thăm dò ý kiến.");
      }

      const { data: insertedOptions, error: optionsError } = await supabaseAdmin
        .from("poll_options")
        .insert(
          poll.options.map((text, idx) => ({
            poll_id: insertedPoll.id,
            text,
            position: idx,
          })),
        )
        .select("*")
        .order("position", { ascending: true });

      if (optionsError || !insertedOptions) {
        await supabaseAdmin.from("messages").delete().eq("id", insertedMessage.id);
        throw new ValidationError("Không thể tạo lựa chọn thăm dò ý kiến.");
      }

      pollDto = {
        id: insertedPoll.id,
        messageId: insertedPoll.message_id,
        question: insertedPoll.question,
        allowsMultiple: insertedPoll.allows_multiple,
        totalVotes: 0,
        options: insertedOptions.map((opt) => ({
          id: opt.id,
          pollId: opt.poll_id,
          text: opt.text,
          position: opt.position,
          voteCount: 0,
          votedByMe: false,
        })),
        createdAt: insertedPoll.created_at,
      };
    }

    after(async () => {
      await dispatchMessagePush({
        threadId,
        senderId: user.id,
        messageId: insertedMessage.id,
        type,
        content: insertedMessage.content,
      });
    });

    const messageDto: MessageItem = {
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
      poll: pollDto,
    };

    return NextResponse.json(
      { message: messageDto },
      { status: 201, headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    if (error instanceof RateLimitError) {
      return NextResponse.json({ error: error.message }, { status: 429 });
    }
    if (error instanceof AppError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    return NextResponse.json(
      { error: "Đã xảy ra lỗi khi gửi tin nhắn." },
      { status: 500 },
    );
  }
}
