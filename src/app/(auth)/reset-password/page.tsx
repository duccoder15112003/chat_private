// SPDX-License-Identifier: MIT
import type { Metadata } from "next";
import Link from "next/link";
import { AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AuthCard } from "@/features/auth/components/auth-card";
import { ResetPasswordForm } from "@/features/auth/components/reset-password-form";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Đặt lại mật khẩu",
};

export const dynamic = "force-dynamic";

export default async function ResetPasswordPage() {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  const hasValidSession = !error && Boolean(user);

  return (
    <AuthCard
      title="Đặt lại mật khẩu"
      description="Tạo mật khẩu mới bảo mật cho tài khoản Chat Private của bạn."
      footer={
        <p>
          <Link
            href="/login"
            className="inline-flex min-h-11 items-center font-semibold text-primary hover:underline sm:min-h-0"
          >
            Quay lại đăng nhập
          </Link>
        </p>
      }
    >
      {hasValidSession ? (
        <ResetPasswordForm />
      ) : (
        <div className="space-y-4">
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-lg border border-destructive/30 bg-destructive/10 px-3.5 py-3 text-sm text-destructive"
          >
            <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <span>
              Liên kết đặt lại mật khẩu không hợp lệ hoặc đã hết hạn. Vui lòng yêu cầu
              liên kết mới.
            </span>
          </div>
          <Button asChild className="w-full">
            <Link href="/forgot-password">Yêu cầu liên kết mới</Link>
          </Button>
        </div>
      )}
    </AuthCard>
  );
}
