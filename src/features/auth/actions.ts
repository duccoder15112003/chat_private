// SPDX-License-Identifier: MIT
"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import type { z } from "zod";
import { env } from "@/lib/env";
import {
  enforceServerRateLimit,
  getClientIpFromHeaders,
  hashRateLimitKey,
  RateLimitError,
} from "@/lib/rate-limit";
import { sanitizeNextPath } from "@/lib/security/redirect";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import {
  type ForgotPasswordInput,
  forgotPasswordSchema,
  type LoginInput,
  loginSchema,
  type RegisterInput,
  registerSchema,
  type ResetPasswordInput,
  resetPasswordSchema,
  USERNAME_REGEX,
} from "./schemas";

export interface AuthActionResult {
  ok: boolean;
  message?: string;
  fieldErrors?: Record<string, string>;
  requiresEmailVerification?: boolean;
}

const GENERIC_LOGIN_ERROR = "Tên đăng nhập, email hoặc mật khẩu không đúng.";
const GENERIC_FORGOT_PASSWORD_MESSAGE =
  "Nếu email tồn tại trong hệ thống, liên kết đặt lại mật khẩu đã được gửi.";

function getAppUrl(): string {
  return env.NEXT_PUBLIC_APP_URL.replace(/\/+$/, "");
}

function extractFieldErrors(error: z.ZodError): Record<string, string> {
  const fieldErrors: Record<string, string> = {};
  for (const issue of error.issues) {
    const field = issue.path[0];
    if (typeof field === "string" && !fieldErrors[field]) {
      fieldErrors[field] = issue.message;
    }
  }
  return fieldErrors;
}

export async function registerAction(
  input: RegisterInput & { next?: string | null },
): Promise<AuthActionResult> {
  const parsed = registerSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: "Vui lòng kiểm tra lại thông tin đăng ký.",
      fieldErrors: extractFieldErrors(parsed.error),
    };
  }

  try {
    const headersList = await headers();
    const clientIp = getClientIpFromHeaders(headersList);
    await enforceServerRateLimit({
      rateKey: `ip:${hashRateLimitKey(clientIp)}`,
      action: "register",
      maxCount: 5,
      windowSeconds: 600,
    });
  } catch (error) {
    if (error instanceof RateLimitError) {
      return { ok: false, message: error.message };
    }
    return {
      ok: false,
      message: "Không thể xử lý yêu cầu đăng ký lúc này. Vui lòng thử lại sau.",
    };
  }

  const supabaseAdmin = createAdminSupabaseClient();
  const { data: existingProfile, error: usernameCheckError } = await supabaseAdmin
    .from("profiles")
    .select("id")
    .eq("username", parsed.data.username)
    .maybeSingle();

  if (usernameCheckError) {
    return {
      ok: false,
      message: "Không thể kiểm tra tên đăng nhập lúc này. Vui lòng thử lại sau.",
    };
  }

  if (existingProfile) {
    return {
      ok: false,
      message: "Tên đăng nhập này đã được sử dụng.",
      fieldErrors: {
        username: "Tên đăng nhập này đã được sử dụng.",
      },
    };
  }

  const safeNext = sanitizeNextPath(input.next, "/chat");
  const emailRedirectTo = `${getAppUrl()}/auth/callback?next=${encodeURIComponent(safeNext)}`;

  const supabase = await createServerSupabaseClient();
  const { data, error: signUpError } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      data: {
        display_name: parsed.data.displayName,
        username: parsed.data.username,
      },
      emailRedirectTo,
    },
  });

  if (signUpError) {
    return {
      ok: false,
      message:
        "Không thể đăng ký với thông tin này. Vui lòng kiểm tra email hoặc thử đăng nhập.",
    };
  }

  if (data.session) {
    redirect(safeNext);
  }

  return {
    ok: true,
    requiresEmailVerification: true,
    message:
      "Đăng ký thành công! Vui lòng kiểm tra hộp thư email để xác nhận tài khoản trước khi đăng nhập.",
  };
}

export async function loginAction(
  input: LoginInput & { next?: string | null },
): Promise<AuthActionResult> {
  const parsed = loginSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: "Vui lòng nhập đầy đủ thông tin đăng nhập.",
      fieldErrors: extractFieldErrors(parsed.error),
    };
  }

  const normalizedIdentifier = parsed.data.identifier.trim().toLowerCase();

  try {
    const headersList = await headers();
    const clientIp = getClientIpFromHeaders(headersList);
    await enforceServerRateLimit({
      rateKey: `ip:${hashRateLimitKey(`${clientIp}:${normalizedIdentifier}`)}`,
      action: "login",
      maxCount: 10,
      windowSeconds: 300,
    });
  } catch (error) {
    if (error instanceof RateLimitError) {
      return { ok: false, message: error.message };
    }
    return {
      ok: false,
      message: "Không thể xử lý đăng nhập lúc này. Vui lòng thử lại sau.",
    };
  }

  let emailToAuthenticate: string | null = null;

  if (normalizedIdentifier.includes("@")) {
    emailToAuthenticate = normalizedIdentifier;
  } else if (USERNAME_REGEX.test(normalizedIdentifier)) {
    const supabaseAdmin = createAdminSupabaseClient();
    const { data: profile } = await supabaseAdmin
      .from("profiles")
      .select("id")
      .eq("username", normalizedIdentifier)
      .maybeSingle();

    if (profile?.id) {
      const { data: authUserData } = await supabaseAdmin.auth.admin.getUserById(
        profile.id,
      );
      emailToAuthenticate = authUserData.user?.email ?? null;
    }
  }

  if (!emailToAuthenticate) {
    return { ok: false, message: GENERIC_LOGIN_ERROR };
  }

  const supabase = await createServerSupabaseClient();
  const { error: signInError } = await supabase.auth.signInWithPassword({
    email: emailToAuthenticate,
    password: parsed.data.password,
  });

  if (signInError) {
    return { ok: false, message: GENERIC_LOGIN_ERROR };
  }

  redirect(sanitizeNextPath(input.next, "/chat"));
}

export async function signInWithGoogleAction(
  next?: string | null,
): Promise<AuthActionResult> {
  const safeNext = sanitizeNextPath(next, "/chat");
  const redirectTo = `${getAppUrl()}/auth/callback?next=${encodeURIComponent(safeNext)}`;

  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo,
    },
  });

  if (error || !data.url) {
    return {
      ok: false,
      message: "Không thể kết nối đăng nhập với Google. Vui lòng thử lại sau.",
    };
  }

  redirect(data.url);
}

export async function forgotPasswordAction(
  input: ForgotPasswordInput,
): Promise<AuthActionResult> {
  const parsed = forgotPasswordSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: "Vui lòng nhập địa chỉ email hợp lệ.",
      fieldErrors: extractFieldErrors(parsed.error),
    };
  }

  const supabase = await createServerSupabaseClient();
  await supabase.auth.resetPasswordForEmail(parsed.data.email, {
    redirectTo: `${getAppUrl()}/auth/callback?next=/reset-password`,
  });

  return {
    ok: true,
    message: GENERIC_FORGOT_PASSWORD_MESSAGE,
  };
}

export async function resetPasswordAction(
  input: ResetPasswordInput,
): Promise<AuthActionResult> {
  const parsed = resetPasswordSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: "Vui lòng kiểm tra lại mật khẩu mới.",
      fieldErrors: extractFieldErrors(parsed.error),
    };
  }

  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return {
      ok: false,
      message:
        "Phiên đặt lại mật khẩu đã hết hạn hoặc không hợp lệ. Vui lòng yêu cầu liên kết mới.",
    };
  }

  const { error: updateError } = await supabase.auth.updateUser({
    password: parsed.data.password,
  });

  if (updateError) {
    return {
      ok: false,
      message: "Không thể đặt lại mật khẩu. Vui lòng chọn mật khẩu mạnh hơn và thử lại.",
    };
  }

  redirect("/chat");
}

export async function logoutAction(): Promise<void> {
  const supabase = await createServerSupabaseClient();
  await supabase.auth.signOut();
  redirect("/login");
}
