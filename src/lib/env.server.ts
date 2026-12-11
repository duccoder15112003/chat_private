// SPDX-License-Identifier: MIT
import "server-only";
import { z } from "zod";

export const serverEnvSchema = z.object({
  SUPABASE_SECRET_KEY: z
    .string()
    .min(1, "SUPABASE_SECRET_KEY is required")
    .refine(
      (val) => !val.startsWith("sb_publishable_"),
      "SUPABASE_SECRET_KEY must not be a publishable key",
    ),
  CLOUDINARY_API_KEY: z.string().min(1, "CLOUDINARY_API_KEY is required"),
  CLOUDINARY_API_SECRET: z.string().min(1, "CLOUDINARY_API_SECRET is required"),
  LIVEKIT_API_KEY: z.string().min(1, "LIVEKIT_API_KEY is required"),
  LIVEKIT_API_SECRET: z.string().min(1, "LIVEKIT_API_SECRET is required"),
  CALL_MAX_PARTICIPANTS: z.coerce.number().int().min(2).max(8).default(8),
  KLIPY_API_KEY: z.string().min(1, "KLIPY_API_KEY is required"),
  VAPID_PRIVATE_KEY: z.string().min(1, "VAPID_PRIVATE_KEY is required"),
  VAPID_SUBJECT: z
    .string()
    .min(1, "VAPID_SUBJECT is required")
    .refine(
      (val) => val.startsWith("mailto:") || val.startsWith("https://"),
      "VAPID_SUBJECT must start with mailto: or https://",
    ),
});

export type ServerEnv = z.infer<typeof serverEnvSchema>;

export function parseServerEnv(raw: Record<string, unknown>): ServerEnv {
  const result = serverEnvSchema.safeParse(raw);
  if (!result.success) {
    const details = result.error.issues
      .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
      .join("; ");
    throw new Error(`Invalid server environment configuration: ${details}`);
  }
  return result.data;
}

let cachedServerEnv: ServerEnv | null = null;

export function getServerEnv(): ServerEnv {
  if (!cachedServerEnv) {
    cachedServerEnv = parseServerEnv({
      SUPABASE_SECRET_KEY: process.env.SUPABASE_SECRET_KEY,
      CLOUDINARY_API_KEY: process.env.CLOUDINARY_API_KEY,
      CLOUDINARY_API_SECRET: process.env.CLOUDINARY_API_SECRET,
      LIVEKIT_API_KEY: process.env.LIVEKIT_API_KEY,
      LIVEKIT_API_SECRET: process.env.LIVEKIT_API_SECRET,
      CALL_MAX_PARTICIPANTS: process.env.CALL_MAX_PARTICIPANTS ?? 8,
      KLIPY_API_KEY: process.env.KLIPY_API_KEY,
      VAPID_PRIVATE_KEY: process.env.VAPID_PRIVATE_KEY,
      VAPID_SUBJECT: process.env.VAPID_SUBJECT,
    });
  }
  return cachedServerEnv;
}

export const serverEnv: ServerEnv = new Proxy({} as ServerEnv, {
  get(_target, prop: keyof ServerEnv) {
    return getServerEnv()[prop];
  },
});
