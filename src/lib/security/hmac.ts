// SPDX-License-Identifier: MIT
import "server-only";
import crypto from "node:crypto";
import { z } from "zod";
import { serverEnv } from "@/lib/env.server";
import type { AttachmentDeliveryType, AttachmentResourceType } from "@/types/domain";

export interface AttachmentTokenPayload {
  userId: string;
  threadId: string;
  publicId: string;
  resourceType: AttachmentResourceType;
  deliveryType: AttachmentDeliveryType;
  format: string | null;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  width: number | null;
  height: number | null;
  durationMs: number | null;
  exp: number;
}

const attachmentTokenPayloadSchema = z.object({
  userId: z.string().uuid(),
  threadId: z.string().uuid(),
  publicId: z.string().min(1).max(300),
  resourceType: z.enum(["image", "video", "raw"]),
  deliveryType: z.enum(["authenticated", "upload"]),
  format: z.string().max(30).nullable(),
  fileName: z.string().min(1).max(255),
  mimeType: z.string().min(1).max(120),
  sizeBytes: z.number().int().positive(),
  width: z.number().int().positive().nullable(),
  height: z.number().int().positive().nullable(),
  durationMs: z.number().int().nonnegative().nullable(),
  exp: z.number().int().positive(),
});

function deriveAttachmentHmacKey(): Buffer {
  return crypto
    .createHash("sha256")
    .update(`${serverEnv.SUPABASE_SECRET_KEY}:${serverEnv.CLOUDINARY_API_SECRET}`, "utf8")
    .digest();
}

export function signAttachmentToken(
  payload: Omit<AttachmentTokenPayload, "exp">,
  ttlSeconds = 900,
): string {
  if (!Number.isInteger(ttlSeconds) || ttlSeconds <= 0) {
    throw new Error("Invalid attachment token TTL");
  }

  const fullPayload: AttachmentTokenPayload = {
    ...payload,
    exp: Math.floor(Date.now() / 1000) + ttlSeconds,
  };

  const validated = attachmentTokenPayloadSchema.parse(fullPayload);
  const encodedPayload = Buffer.from(JSON.stringify(validated), "utf8").toString(
    "base64url",
  );
  const signature = crypto
    .createHmac("sha256", deriveAttachmentHmacKey())
    .update(encodedPayload, "utf8")
    .digest("base64url");

  return `${encodedPayload}.${signature}`;
}

export function verifyAttachmentToken(
  token: string,
  expectedUserId: string,
  expectedThreadId: string,
): AttachmentTokenPayload {
  const parts = token.split(".");
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    throw new Error("Invalid attachment token format");
  }

  const [encodedPayload, providedSignature] = parts;
  const expectedSignature = crypto
    .createHmac("sha256", deriveAttachmentHmacKey())
    .update(encodedPayload, "utf8")
    .digest();

  let providedBuffer: Buffer;
  try {
    providedBuffer = Buffer.from(providedSignature, "base64url");
  } catch {
    throw new Error("Invalid attachment token signature encoding");
  }

  if (
    providedBuffer.length !== expectedSignature.length ||
    !crypto.timingSafeEqual(providedBuffer, expectedSignature)
  ) {
    throw new Error("Invalid attachment token signature");
  }

  let parsedRaw: unknown;
  try {
    const decodedJson = Buffer.from(encodedPayload, "base64url").toString("utf8");
    parsedRaw = JSON.parse(decodedJson);
  } catch {
    throw new Error("Invalid attachment token payload");
  }

  const parsedResult = attachmentTokenPayloadSchema.safeParse(parsedRaw);
  if (!parsedResult.success) {
    throw new Error("Malformed attachment token claims");
  }

  const payload = parsedResult.data;
  const nowSeconds = Math.floor(Date.now() / 1000);
  if (payload.exp <= nowSeconds) {
    throw new Error("Attachment token expired");
  }

  if (payload.userId !== expectedUserId || payload.threadId !== expectedThreadId) {
    throw new Error("Attachment token ownership mismatch");
  }

  return payload;
}
