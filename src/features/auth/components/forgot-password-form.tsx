// SPDX-License-Identifier: MIT
"use client";

import * as React from "react";
import { AlertCircle, CheckCircle2, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { forgotPasswordAction } from "@/features/auth/actions";
import { forgotPasswordSchema } from "@/features/auth/schemas";

export function ForgotPasswordForm() {
  const [email, setEmail] = React.useState("");
  const [formError, setFormError] = React.useState<string | null>(null);
  const [successMessage, setSuccessMessage] = React.useState<string | null>(null);
  const [fieldError, setFieldError] = React.useState<string | null>(null);
  const [isPending, startTransition] = React.useTransition();

  function validateEmail(value: string) {
    const parsed = forgotPasswordSchema.shape.email.safeParse(value);
    setFieldError(parsed.success ? null : (parsed.error.issues[0]?.message ?? null));
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    setSuccessMessage(null);

    const parsed = forgotPasswordSchema.safeParse({ email });
    if (!parsed.success) {
      setFieldError(parsed.error.issues[0]?.message ?? "Email không hợp lệ.");
      return;
    }

    setFieldError(null);
    startTransition(async () => {
      const result = await forgotPasswordAction(parsed.data);
      if (result.ok) {
        setSuccessMessage(
          result.message ??
            "Nếu email tồn tại trong hệ thống, liên kết đặt lại mật khẩu đã được gửi.",
        );
      } else {
        setFormError(result.message ?? "Không thể gửi yêu cầu đặt lại mật khẩu.");
      }
    });
  }

  return (
    <div className="space-y-4">
      {formError ? (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-lg border border-destructive/30 bg-destructive/10 px-3.5 py-3 text-sm text-destructive"
        >
          <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>{formError}</span>
        </div>
      ) : null}

      {successMessage ? (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-lg border border-accent/30 bg-accent/10 px-3.5 py-3 text-sm text-accent"
        >
          <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>{successMessage}</span>
        </div>
      ) : null}

      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <div className="space-y-1.5">
          <Label htmlFor="forgot-email">Email tài khoản</Label>
          <Input
            id="forgot-email"
            name="email"
            type="email"
            autoComplete="email"
            inputMode="email"
            placeholder="ban@example.com"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            onBlur={() => validateEmail(email)}
            aria-invalid={Boolean(fieldError)}
            aria-describedby={fieldError ? "forgot-email-error" : undefined}
            disabled={isPending}
          />
          {fieldError ? (
            <p id="forgot-email-error" className="text-xs text-destructive">
              {fieldError}
            </p>
          ) : null}
        </div>

        <Button
          type="submit"
          className="w-full"
          disabled={isPending}
          aria-busy={isPending}
        >
          {isPending ? (
            <>
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              <span>Đang gửi liên kết...</span>
            </>
          ) : (
            <span>Gửi liên kết đặt lại mật khẩu</span>
          )}
        </Button>
      </form>
    </div>
  );
}
