// SPDX-License-Identifier: MIT
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { signAttachmentToken, verifyAttachmentToken } from "@/lib/security/hmac";
import { sanitizeNextPath } from "@/lib/security/redirect";

const USER_ID = "11111111-1111-4111-8111-111111111111";
const OTHER_USER_ID = "22222222-2222-4222-8222-222222222222";
const THREAD_ID = "33333333-3333-4333-8333-333333333333";
const OTHER_THREAD_ID = "44444444-4444-4444-8444-444444444444";

describe("sanitizeNextPath", () => {
  it("allows safe relative application paths", () => {
    expect(sanitizeNextPath("/chat")).toBe("/chat");
    expect(sanitizeNextPath("/chat?x=1")).toBe("/chat?x=1");
    expect(sanitizeNextPath("/join/invite123456?from=email#top")).toBe(
      "/join/invite123456?from=email#top",
    );
  });

  it("rejects open-redirect and protocol injection vectors", () => {
    expect(sanitizeNextPath("//evil.com")).toBe("/chat");
    expect(sanitizeNextPath("/\\evil.com")).toBe("/chat");
    expect(sanitizeNextPath("https://evil.com")).toBe("/chat");
    expect(sanitizeNextPath("http://evil.com/chat")).toBe("/chat");
    expect(sanitizeNextPath("javascript:alert(1)")).toBe("/chat");
    expect(sanitizeNextPath("/%2f%2fevil.com")).toBe("/chat");
    expect(sanitizeNextPath("/%5cevil.com")).toBe("/chat");
    expect(sanitizeNextPath("/chat\r\nLocation: https://evil.com")).toBe("/chat");
    expect(sanitizeNextPath(null)).toBe("/chat");
    expect(sanitizeNextPath("")).toBe("/chat");
  });

  it("supports a custom fallback path", () => {
    expect(sanitizeNextPath("https://evil.com", "/login")).toBe("/login");
  });
});

describe("signAttachmentToken & verifyAttachmentToken", () => {
  const originalSecretKey = process.env.SUPABASE_SECRET_KEY;
  const originalCloudinaryKey = process.env.CLOUDINARY_API_KEY;
  const originalCloudinarySecret = process.env.CLOUDINARY_API_SECRET;
  const originalLivekitKey = process.env.LIVEKIT_API_KEY;
  const originalLivekitSecret = process.env.LIVEKIT_API_SECRET;
  const originalKlipyKey = process.env.KLIPY_API_KEY;
  const originalVapidPrivate = process.env.VAPID_PRIVATE_KEY;
  const originalVapidSubject = process.env.VAPID_SUBJECT;

  beforeEach(() => {
    process.env.SUPABASE_SECRET_KEY = "sb_secret_unit_test_hmac_key";
    process.env.CLOUDINARY_API_KEY = "unit-test-key";
    process.env.CLOUDINARY_API_SECRET = "unit-test-cloudinary-secret";
    process.env.LIVEKIT_API_KEY = "unit-test-lk-key";
    process.env.LIVEKIT_API_SECRET = "unit-test-lk-secret";
    process.env.KLIPY_API_KEY = "unit-test-klipy";
    process.env.VAPID_PRIVATE_KEY = "unit-test-vapid-priv";
    process.env.VAPID_SUBJECT = "mailto:test@example.com";
  });

  afterEach(() => {
    vi.useRealTimers();
    process.env.SUPABASE_SECRET_KEY = originalSecretKey;
    process.env.CLOUDINARY_API_KEY = originalCloudinaryKey;
    process.env.CLOUDINARY_API_SECRET = originalCloudinarySecret;
    process.env.LIVEKIT_API_KEY = originalLivekitKey;
    process.env.LIVEKIT_API_SECRET = originalLivekitSecret;
    process.env.KLIPY_API_KEY = originalKlipyKey;
    process.env.VAPID_PRIVATE_KEY = originalVapidPrivate;
    process.env.VAPID_SUBJECT = originalVapidSubject;
  });

  const basePayload = {
    userId: USER_ID,
    threadId: THREAD_ID,
    publicId: `chat_private/${USER_ID}/${THREAD_ID}/photo`,
    resourceType: "image" as const,
    deliveryType: "authenticated" as const,
    format: "webp",
    fileName: "photo.webp",
    mimeType: "image/webp",
    sizeBytes: 123456,
    width: 800,
    height: 600,
    durationMs: null,
  };

  it("signs and verifies a valid attachment token roundtrip", () => {
    const token = signAttachmentToken(basePayload, 900);
    const verified = verifyAttachmentToken(token, USER_ID, THREAD_ID);

    expect(verified.publicId).toBe(basePayload.publicId);
    expect(verified.fileName).toBe("photo.webp");
    expect(verified.sizeBytes).toBe(123456);
    expect(verified.userId).toBe(USER_ID);
    expect(verified.threadId).toBe(THREAD_ID);
  });

  it("rejects an expired attachment token", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-11T10:00:00Z"));
    const token = signAttachmentToken(basePayload, 60);

    vi.setSystemTime(new Date("2026-12-11T10:01:01Z"));
    expect(() => verifyAttachmentToken(token, USER_ID, THREAD_ID)).toThrow(/expired/i);
  });

  it("rejects tampered signature or tampered payload", () => {
    const token = signAttachmentToken(basePayload, 900);
    const [encodedPayload, signature] = token.split(".");
    const flippedSig = `${signature?.slice(0, -1) ?? ""}${signature?.endsWith("a") ? "b" : "a"}`;
    expect(() =>
      verifyAttachmentToken(`${encodedPayload}.${flippedSig}`, USER_ID, THREAD_ID),
    ).toThrow(/signature/i);

    const decoded = JSON.parse(
      Buffer.from(encodedPayload ?? "", "base64url").toString("utf8"),
    ) as Record<string, unknown>;
    decoded.sizeBytes = 999;
    const tamperedPayload = Buffer.from(JSON.stringify(decoded), "utf8").toString(
      "base64url",
    );
    expect(() =>
      verifyAttachmentToken(`${tamperedPayload}.${signature}`, USER_ID, THREAD_ID),
    ).toThrow(/signature/i);
  });

  it("rejects mismatched userId or threadId", () => {
    const token = signAttachmentToken(basePayload, 900);
    expect(() => verifyAttachmentToken(token, OTHER_USER_ID, THREAD_ID)).toThrow(
      /ownership/i,
    );
    expect(() => verifyAttachmentToken(token, USER_ID, OTHER_THREAD_ID)).toThrow(
      /ownership/i,
    );
  });
});
