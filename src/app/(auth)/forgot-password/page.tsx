// SPDX-License-Identifier: MIT
import type { Metadata } from "next";
import Link from "next/link";
import { AuthCard } from "@/features/auth/components/auth-card";
import { ForgotPasswordForm } from "@/features/auth/components/forgot-password-form";

export const metadata: Metadata = {
  title: "Quên mật khẩu",
};

export default function ForgotPasswordPage() {
  return (
    <AuthCard
      title="Quên mật khẩu"
      description="Nhập email đã đăng ký để nhận liên kết đặt lại mật khẩu mới."
      footer={
        <p>
          Nhớ mật khẩu rồi?{" "}
          <Link
            href="/login"
            className="inline-flex min-h-11 items-center font-semibold text-primary hover:underline sm:min-h-0"
          >
            Quay lại đăng nhập
          </Link>
        </p>
      }
    >
      <ForgotPasswordForm />
    </AuthCard>
  );
}
