// SPDX-License-Identifier: MIT
import { z } from "zod";

export const USERNAME_REGEX = /^[a-z0-9_]{3,30}$/;

export const registerSchema = z.object({
  displayName: z
    .string()
    .trim()
    .min(1, "Vui lòng nhập tên hiển thị.")
    .max(80, "Tên hiển thị tối đa 80 ký tự."),
  username: z
    .string()
    .trim()
    .toLowerCase()
    .regex(
      USERNAME_REGEX,
      "Tên đăng nhập gồm 3–30 ký tự chữ thường (a-z), số (0-9) hoặc dấu gạch dưới (_).",
    ),
  email: z.string().trim().toLowerCase().email("Địa chỉ email không hợp lệ."),
  password: z
    .string()
    .min(8, "Mật khẩu phải có ít nhất 8 ký tự.")
    .max(128, "Mật khẩu tối đa 128 ký tự."),
});

export const loginSchema = z.object({
  identifier: z
    .string()
    .trim()
    .min(1, "Vui lòng nhập tên đăng nhập hoặc email.")
    .max(255, "Thông tin đăng nhập quá dài."),
  password: z.string().min(1, "Vui lòng nhập mật khẩu.").max(128, "Mật khẩu quá dài."),
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().toLowerCase().email("Địa chỉ email không hợp lệ."),
});

export const resetPasswordSchema = z
  .object({
    password: z
      .string()
      .min(8, "Mật khẩu mới phải có ít nhất 8 ký tự.")
      .max(128, "Mật khẩu tối đa 128 ký tự."),
    confirmPassword: z.string().min(1, "Vui lòng xác nhận mật khẩu mới."),
  })
  .refine((data) => data.password === data.confirmPassword, {
    path: ["confirmPassword"],
    message: "Mật khẩu xác nhận không khớp.",
  });

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;
