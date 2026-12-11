// SPDX-License-Identifier: MIT
"use client";

import * as React from "react";
import { AlertCircle, CheckCircle2, Eye, EyeOff, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { registerAction } from "@/features/auth/actions";
import { registerSchema } from "@/features/auth/schemas";
import { GoogleOAuthButton } from "./google-oauth-button";

interface RegisterFormProps {
  next?: string;
}

export function RegisterForm({ next }: RegisterFormProps) {
  const [displayName, setDisplayName] = React.useState("");
  const [username, setUsername] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [showPassword, setShowPassword] = React.useState(false);
  const [formError, setFormError] = React.useState<string | null>(null);
  const [successMessage, setSuccessMessage] = React.useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = React.useState<Record<string, string>>({});
  const [isPending, startTransition] = React.useTransition();

  function validateField(
    field: "displayName" | "username" | "email" | "password",
    value: string,
  ) {
    const partial = registerSchema.shape[field].safeParse(value);
    setFieldErrors((prev) => {
      const copy = { ...prev };
      if (partial.success) {
        delete copy[field];
      } else {
        copy[field] = partial.error.issues[0]?.message ?? "Giá trị không hợp lệ.";
      }
      return copy;
    });
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    setSuccessMessage(null);

    const parsed = registerSchema.safeParse({ displayName, username, email, password });
    if (!parsed.success) {
      const nextErrors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0];
        if (typeof key === "string" && !nextErrors[key]) {
          nextErrors[key] = issue.message;
        }
      }
      setFieldErrors(nextErrors);
      return;
    }

    setFieldErrors({});
    startTransition(async () => {
      const result = await registerAction({ ...parsed.data, next });
      if (result?.ok) {
        setSuccessMessage(
          result.message ??
            "Đăng ký thành công! Vui lòng kiểm tra email để xác nhận tài khoản.",
        );
        return;
      }
      if (result && !result.ok) {
        setFormError(result.message ?? "Không thể tạo tài khoản.");
        if (result.fieldErrors) {
          setFieldErrors(result.fieldErrors);
        }
      }
    });
  }

  return (
    <div className="space-y-5">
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
          <Label htmlFor="reg-display-name">Tên hiển thị</Label>
          <Input
            id="reg-display-name"
            name="displayName"
            type="text"
            autoComplete="name"
            placeholder="Ví dụ: Nguyễn Minh Anh"
            value={displayName}
            onChange={(event) => setDisplayName(event.target.value)}
            onBlur={() => validateField("displayName", displayName)}
            aria-invalid={Boolean(fieldErrors.displayName)}
            aria-describedby={
              fieldErrors.displayName ? "reg-display-name-error" : undefined
            }
            disabled={isPending}
          />
          {fieldErrors.displayName ? (
            <p id="reg-display-name-error" className="text-xs text-destructive">
              {fieldErrors.displayName}
            </p>
          ) : null}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="reg-username">Tên đăng nhập</Label>
          <Input
            id="reg-username"
            name="username"
            type="text"
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            placeholder="minh_anh_99"
            value={username}
            onChange={(event) => setUsername(event.target.value.toLowerCase())}
            onBlur={() => validateField("username", username)}
            aria-invalid={Boolean(fieldErrors.username)}
            aria-describedby={
              fieldErrors.username ? "reg-username-error" : "reg-username-hint"
            }
            disabled={isPending}
          />
          {fieldErrors.username ? (
            <p id="reg-username-error" className="text-xs text-destructive">
              {fieldErrors.username}
            </p>
          ) : (
            <p id="reg-username-hint" className="text-xs text-muted-foreground">
              3–30 ký tự gồm chữ thường (a-z), số (0-9) hoặc dấu gạch dưới (_).
            </p>
          )}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="reg-email">Email</Label>
          <Input
            id="reg-email"
            name="email"
            type="email"
            autoComplete="email"
            inputMode="email"
            placeholder="ban@example.com"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            onBlur={() => validateField("email", email)}
            aria-invalid={Boolean(fieldErrors.email)}
            aria-describedby={fieldErrors.email ? "reg-email-error" : undefined}
            disabled={isPending}
          />
          {fieldErrors.email ? (
            <p id="reg-email-error" className="text-xs text-destructive">
              {fieldErrors.email}
            </p>
          ) : null}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="reg-password">Mật khẩu</Label>
          <div className="relative">
            <Input
              id="reg-password"
              name="password"
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              placeholder="Ít nhất 8 ký tự"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              onBlur={() => validateField("password", password)}
              aria-invalid={Boolean(fieldErrors.password)}
              aria-describedby={fieldErrors.password ? "reg-password-error" : undefined}
              disabled={isPending}
              className="pr-12"
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
              aria-pressed={showPassword}
              className="absolute top-0 right-0 flex size-11 items-center justify-center rounded-r-lg text-muted-foreground hover:text-foreground"
            >
              {showPassword ? (
                <EyeOff className="size-4" aria-hidden="true" />
              ) : (
                <Eye className="size-4" aria-hidden="true" />
              )}
            </button>
          </div>
          {fieldErrors.password ? (
            <p id="reg-password-error" className="text-xs text-destructive">
              {fieldErrors.password}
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
              <span>Đang tạo tài khoản...</span>
            </>
          ) : (
            <span>Tạo tài khoản</span>
          )}
        </Button>
      </form>

      <div className="relative flex items-center gap-3">
        <Separator className="flex-1" />
        <span className="text-xs font-medium text-muted-foreground">hoặc</span>
        <Separator className="flex-1" />
      </div>

      <GoogleOAuthButton next={next} onError={(message) => setFormError(message)} />
    </div>
  );
}
