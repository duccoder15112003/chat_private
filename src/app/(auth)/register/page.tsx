// SPDX-License-Identifier: MIT
import type { Metadata } from "next";
import Link from "next/link";
import { AuthCard } from "@/features/auth/components/auth-card";
import { RegisterForm } from "@/features/auth/components/register-form";
import { sanitizeNextPath } from "@/lib/security/redirect";

export const metadata: Metadata = {
  title: "Đăng ký tài khoản",
};

interface RegisterPageProps {
  searchParams: Promise<{ next?: string }>;
}

export default async function RegisterPage({ searchParams }: RegisterPageProps) {
  const params = await searchParams;
  const safeNext = sanitizeNextPath(params.next, "/chat");

  const loginHref =
    safeNext !== "/chat" ? `/login?next=${encodeURIComponent(safeNext)}` : "/login";

  return (
    <AuthCard
      title="Tạo tài khoản"
      description="Tham gia Chat Private để nhắn tin riêng tư và gọi thoại/video chất lượng cao."
      footer={
        <p>
          Đã có tài khoản?{" "}
          <Link
            href={loginHref}
            className="inline-flex min-h-11 items-center font-semibold text-primary hover:underline sm:min-h-0"
          >
            Đăng nhập
          </Link>
        </p>
      }
    >
      <RegisterForm next={safeNext} />
    </AuthCard>
  );
}
