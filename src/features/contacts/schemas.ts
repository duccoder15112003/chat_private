// SPDX-License-Identifier: MIT
import { z } from "zod";

export const searchUsersSchema = z.object({
  query: z
    .string()
    .trim()
    .min(2, "Vui lòng nhập ít nhất 2 ký tự để tìm kiếm.")
    .max(120, "Từ khóa tìm kiếm quá dài."),
});

export const userTargetSchema = z.object({
  targetUserId: z.string().uuid("Mã người dùng không hợp lệ."),
});

export const reportTargetSchema = z.object({
  targetType: z.enum(["message", "thread", "user"]),
  targetId: z.string().uuid("Mã đối tượng báo cáo không hợp lệ."),
  reason: z
    .string()
    .trim()
    .min(3, "Vui lòng mô tả lý do tối thiểu 3 ký tự.")
    .max(1000, "Lý do báo cáo tối đa 1000 ký tự."),
});

export const EMAIL_SEARCH_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
