// SPDX-License-Identifier: MIT
import type { Metadata } from "next";
import Link from "next/link";
import { AuthCard } from "@/features/auth/components/auth-card";
import { LoginForm } from "@/features/auth/components/login-form";
import { sanitizeNextPath } from "@/lib/security/redirect";

export const metadata: Metadata = {
  title: "Đăng nhập",
};

interface LoginPageProps {
  searchParams: Promise<{ next?: string; error?: string }>;
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const params = await searchParams;
  const safeNext = sanitizeNextPath(params.next, "/chat");
  const initialError =
    params.error === "auth_callback_failed"
      ? "Xác thực không thành công hoặc liên kết đã hết hạn. Vui lòng thử lại."
      : undefined;

  const registerHref =
    safeNext !== "/chat" ? `/register?next=${encodeURIComponent(safeNext)}` : "/register";

  return (
    <AuthCard
      title="Đăng nhập"
      description="Chào mừng bạn quay lại. Đăng nhập để tiếp tục trò chuyện an toàn."
      footer={
        <p>
          Chưa có tài khoản?{" "}
          <Link
            href={registerHref}
            className="inline-flex min-h-11 items-center font-semibold text-primary hover:underline sm:min-h-0"
          >
            Đăng ký ngay
          </Link>
        </p>
      }
    >
      <LoginForm next={safeNext} initialError={initialError} />
    </AuthCard>
  );
}
