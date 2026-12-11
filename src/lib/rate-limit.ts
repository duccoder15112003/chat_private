// SPDX-License-Identifier: MIT
import "server-only";
import crypto from "node:crypto";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";

export type RateLimitAction =
  | "login"
  | "register"
  | "cloudinary_sign"
  | "cloudinary_verify"
  | "call_token"
  | "gif_search"
  | "user_email_search";

export class RateLimitError extends Error {
  public readonly status = 429;

  constructor(message = "Bạn thao tác quá nhanh, vui lòng thử lại sau.") {
    super(message);
    this.name = "RateLimitError";
  }
}

export interface EnforceServerRateLimitInput {
  rateKey: string;
  action: RateLimitAction;
  maxCount: number;
  windowSeconds: number;
}

const IP_PATTERN = /^[0-9a-fA-F:.]{2,45}$/;

export function getClientIpFromHeaders(headersList: Headers): string {
  const forwardedFor = headersList.get("x-forwarded-for");
  if (forwardedFor) {
    const firstIp = forwardedFor.split(",")[0]?.trim();
    if (firstIp && IP_PATTERN.test(firstIp)) {
      return firstIp;
    }
  }

  const realIp = headersList.get("x-real-ip")?.trim();
  if (realIp && IP_PATTERN.test(realIp)) {
    return realIp;
  }

  return "unknown";
}

export function hashRateLimitKey(raw: string): string {
  return crypto.createHash("sha256").update(raw, "utf8").digest("hex");
}

export async function enforceServerRateLimit({
  rateKey,
  action,
  maxCount,
  windowSeconds,
}: EnforceServerRateLimitInput): Promise<void> {
  const supabaseAdmin = createAdminSupabaseClient();
  const { data, error } = await supabaseAdmin.rpc("check_server_rate_limit", {
    p_rate_key: rateKey,
    p_action: action,
    p_max_count: maxCount,
    p_window_seconds: windowSeconds,
  });

  if (error) {
    throw new Error(`Server rate limit check failed: ${error.message}`);
  }

  if (data !== true) {
    throw new RateLimitError();
  }
}
