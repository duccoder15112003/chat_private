// SPDX-License-Identifier: MIT
import { z } from "zod";
import { USERNAME_REGEX } from "@/features/auth/schemas";

export const updateProfileSchema = z.object({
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
      "Username gồm 3–30 ký tự chữ thường (a-z), số (0-9) hoặc gạch dưới (_).",
    ),
  bio: z.string().trim().max(200, "Giới thiệu bản thân tối đa 200 ký tự."),
  avatarUrl: z
    .string()
    .trim()
    .url("URL ảnh đại diện không hợp lệ.")
    .max(500)
    .refine((val) => val.startsWith("https://"), "URL ảnh đại diện phải dùng HTTPS.")
    .nullable()
    .optional(),
});

export const changePasswordSchema = z
  .object({
    newPassword: z
      .string()
      .min(8, "Mật khẩu mới phải có ít nhất 8 ký tự.")
      .max(128, "Mật khẩu tối đa 128 ký tự."),
    confirmPassword: z.string().min(1, "Vui lòng xác nhận mật khẩu mới."),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    path: ["confirmPassword"],
    message: "Mật khẩu xác nhận không khớp.",
  });

export const updatePreferencesSchema = z.object({
  soundEnabled: z.boolean().optional(),
  browserNotifications: z.boolean().optional(),
  doNotDisturb: z.boolean().optional(),
  darkMode: z.enum(["off", "on", "auto"]).optional(),
  activeStatusEnabled: z.boolean().optional(),
});

export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
export type UpdatePreferencesInput = z.infer<typeof updatePreferencesSchema>;
