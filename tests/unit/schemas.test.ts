// SPDX-License-Identifier: MIT
import { describe, expect, it } from "vitest";
import {
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
} from "@/features/auth/schemas";
import {
  EMAIL_SEARCH_REGEX,
  reportTargetSchema,
  searchUsersSchema,
  userTargetSchema,
} from "@/features/contacts/schemas";
import {
  changePasswordSchema,
  updatePreferencesSchema,
  updateProfileSchema,
} from "@/features/settings/schemas";

describe("auth schemas", () => {
  it("validates registerSchema and normalizes username/email", () => {
    const parsed = registerSchema.parse({
      displayName: "  Nguyễn Minh Anh  ",
      username: "Minh_Anh_99",
      email: "  MinhAnh@Example.COM ",
      password: "Password123!",
    });
    expect(parsed.displayName).toBe("Nguyễn Minh Anh");
    expect(parsed.username).toBe("minh_anh_99");
    expect(parsed.email).toBe("minhanh@example.com");

    expect(
      registerSchema.safeParse({
        displayName: "Anh",
        username: "ab",
        email: "anh@example.com",
        password: "Password123!",
      }).success,
    ).toBe(false);

    expect(
      registerSchema.safeParse({
        displayName: "Anh",
        username: "bad-user!",
        email: "anh@example.com",
        password: "Password123!",
      }).success,
    ).toBe(false);

    expect(
      registerSchema.safeParse({
        displayName: "Anh",
        username: "valid_user",
        email: "anh@example.com",
        password: "short",
      }).success,
    ).toBe(false);
  });

  it("validates loginSchema and forgotPasswordSchema", () => {
    expect(
      loginSchema.safeParse({ identifier: "user_1", password: "secret" }).success,
    ).toBe(true);
    expect(loginSchema.safeParse({ identifier: " ", password: "secret" }).success).toBe(
      false,
    );
    expect(forgotPasswordSchema.safeParse({ email: "user@example.com" }).success).toBe(
      true,
    );
    expect(forgotPasswordSchema.safeParse({ email: "not-email" }).success).toBe(false);
  });

  it("validates resetPasswordSchema matching passwords", () => {
    expect(
      resetPasswordSchema.safeParse({
        password: "newpassword123",
        confirmPassword: "newpassword123",
      }).success,
    ).toBe(true);

    const mismatch = resetPasswordSchema.safeParse({
      password: "newpassword123",
      confirmPassword: "differentpassword",
    });
    expect(mismatch.success).toBe(false);
  });
});

describe("contacts schemas", () => {
  it("validates searchUsersSchema and EMAIL_SEARCH_REGEX", () => {
    expect(searchUsersSchema.safeParse({ query: "ab" }).success).toBe(true);
    expect(searchUsersSchema.safeParse({ query: "a" }).success).toBe(false);
    expect(EMAIL_SEARCH_REGEX.test("user@example.com")).toBe(true);
    expect(EMAIL_SEARCH_REGEX.test("username_only")).toBe(false);
  });

  it("validates userTargetSchema and reportTargetSchema", () => {
    const validUuid = "11111111-1111-4111-8111-111111111111";
    expect(userTargetSchema.safeParse({ targetUserId: validUuid }).success).toBe(true);
    expect(userTargetSchema.safeParse({ targetUserId: "not-a-uuid" }).success).toBe(
      false,
    );

    expect(
      reportTargetSchema.safeParse({
        targetType: "message",
        targetId: validUuid,
        reason: "Nội dung quấy rối",
      }).success,
    ).toBe(true);

    expect(
      reportTargetSchema.safeParse({
        targetType: "message",
        targetId: validUuid,
        reason: "hi",
      }).success,
    ).toBe(false);
  });
});

describe("settings schemas", () => {
  it("validates updateProfileSchema HTTPS avatarUrl and bio limits", () => {
    expect(
      updateProfileSchema.safeParse({
        displayName: "Minh",
        username: "minh_01",
        bio: "Xin chào",
        avatarUrl: "https://res.cloudinary.com/demo/image/upload/a.png",
      }).success,
    ).toBe(true);

    expect(
      updateProfileSchema.safeParse({
        displayName: "Minh",
        username: "minh_01",
        bio: "Xin chào",
        avatarUrl: "http://insecure.example.com/a.png",
      }).success,
    ).toBe(false);
  });

  it("validates changePasswordSchema and updatePreferencesSchema", () => {
    expect(
      changePasswordSchema.safeParse({
        newPassword: "StrongPassword123",
        confirmPassword: "StrongPassword123",
      }).success,
    ).toBe(true);

    expect(
      changePasswordSchema.safeParse({
        newPassword: "StrongPassword123",
        confirmPassword: "WrongPassword",
      }).success,
    ).toBe(false);

    expect(
      updatePreferencesSchema.safeParse({
        soundEnabled: false,
        browserNotifications: true,
        doNotDisturb: true,
        darkMode: "auto",
        activeStatusEnabled: false,
      }).success,
    ).toBe(true);

    expect(
      updatePreferencesSchema.safeParse({
        darkMode: "invalid-mode",
      }).success,
    ).toBe(false);
  });
});
