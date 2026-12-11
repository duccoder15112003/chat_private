// SPDX-License-Identifier: MIT
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import {
  MAX_MEDIA_UPLOAD_BYTES,
  MAX_STANDARD_UPLOAD_BYTES,
  normalizeMimeType,
  validateCloudinaryResourceFormat,
  validateUploadMetadata,
} from "@/lib/cloudinary/validation";
import {
  CALL_RING_TIMEOUT_MS,
  canJoinActiveCall,
  isCallRingingExpired,
  resolveCallRespondTransition,
} from "@/lib/livekit/call-state";
import { signAttachmentToken, verifyAttachmentToken } from "@/lib/security/hmac";
import { sanitizeNextPath } from "@/lib/security/redirect";

const USER_A = "11111111-1111-4111-8111-111111111111";
const USER_B = "22222222-2222-4222-8222-222222222222";
const USER_C = "33333333-3333-4333-8333-333333333333";
const THREAD_1 = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const THREAD_2 = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

describe("Challenger: sanitizeNextPath open-redirect probes", () => {
  it("blocks protocol-relative, backslash, encoded-slash, control-char, and external URLs", () => {
    const vectors = [
      "//evil.com",
      "///evil.com",
      "/\\evil.com",
      "\\evil.com",
      "/%2f/evil.com",
      "/%2f%2fevil.com",
      "/%2F/evil.com",
      "/%5cevil.com",
      "/%5Cevil.com",
      "/a/../..//evil.com",
      "/%09/evil.com",
      "/%0a/evil.com",
      "/%0d/evil.com",
      "https://evil.com",
      "http://evil.com/chat",
      "HTTPS://evil.com",
      "javascript:alert(1)",
      "data:text/html,<script>alert(1)</script>",
      "/chat\u0000/evil",
      "/chat\r\nSet-Cookie: a=b",
      "/chat with space",
      "/chat%20with%20space",
      "/chat?q=100%invalid",
      "evil.com",
      "",
      null,
      undefined,
    ];

    for (const vector of vectors) {
      expect(sanitizeNextPath(vector)).toBe("/chat");
    }
  });

  it("preserves safe relative paths with query and hash", () => {
    expect(sanitizeNextPath("/chat")).toBe("/chat");
    expect(sanitizeNextPath("/chat/123?focus=abc#msg")).toBe("/chat/123?focus=abc#msg");
    expect(sanitizeNextPath("/join/invite_ABC-123")).toBe("/join/invite_ABC-123");
    // Double-encoded path stays safely on same origin
    expect(sanitizeNextPath("/%252f/evil.com")).toBe("/%252f/evil.com");
  });
});

describe("Challenger: HMAC attachment token security probes", () => {
  const savedEnv = { ...process.env };

  beforeEach(() => {
    process.env.SUPABASE_SECRET_KEY = "sb_secret_challenger_test_key_0001";
    process.env.CLOUDINARY_API_KEY = "cloud_key_test";
    process.env.CLOUDINARY_API_SECRET = "cloud_secret_challenger_test_0001";
    process.env.LIVEKIT_API_KEY = "lk_key_test";
    process.env.LIVEKIT_API_SECRET = "lk_secret_test";
    process.env.KLIPY_API_KEY = "klipy_key_test";
    process.env.VAPID_PRIVATE_KEY = "vapid_priv_test";
    process.env.VAPID_SUBJECT = "mailto:security@example.test";
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-11T12:00:00Z"));
  });

  afterEach(() => {
    vi.useRealTimers();
    process.env = { ...savedEnv };
  });

  const basePayload = {
    userId: USER_A,
    threadId: THREAD_1,
    publicId: `chat_private/${USER_A}/${THREAD_1}/asset_1`,
    resourceType: "image" as const,
    deliveryType: "authenticated" as const,
    format: "webp",
    fileName: "photo.webp",
    mimeType: "image/webp",
    sizeBytes: 4096,
    width: 800,
    height: 600,
    durationMs: null,
  };

  it("rejects tampered payload, tampered signature, and malformed tokens", () => {
    const token = signAttachmentToken(basePayload, 300);
    const [encodedPayload, signature] = token.split(".");
    expect(encodedPayload).toBeTruthy();
    expect(signature).toBeTruthy();

    // Tamper payload claims (sizeBytes) while keeping original signature
    const decoded = JSON.parse(
      Buffer.from(encodedPayload!, "base64url").toString("utf8"),
    ) as Record<string, unknown>;
    decoded.sizeBytes = 1;
    const tamperedPayload = Buffer.from(JSON.stringify(decoded), "utf8").toString(
      "base64url",
    );
    expect(() =>
      verifyAttachmentToken(`${tamperedPayload}.${signature}`, USER_A, THREAD_1),
    ).toThrow();

    // Tamper signature byte
    const flippedSig = (signature![0] === "A" ? "B" : "A") + signature!.slice(1);
    expect(() =>
      verifyAttachmentToken(`${encodedPayload}.${flippedSig}`, USER_A, THREAD_1),
    ).toThrow();

    // Malformed formats
    expect(() => verifyAttachmentToken("no-dot", USER_A, THREAD_1)).toThrow();
    expect(() => verifyAttachmentToken(`${token}.extra`, USER_A, THREAD_1)).toThrow();
    expect(() => verifyAttachmentToken(".", USER_A, THREAD_1)).toThrow();
  });

  it("rejects expired tokens at exact exp boundary and after expiry", () => {
    const token = signAttachmentToken(basePayload, 10);
    // Still valid at t + 9s
    vi.advanceTimersByTime(9_000);
    expect(verifyAttachmentToken(token, USER_A, THREAD_1).publicId).toBe(
      basePayload.publicId,
    );

    // Expired at t + 10s (payload.exp <= nowSeconds)
    vi.advanceTimersByTime(1_000);
    expect(() => verifyAttachmentToken(token, USER_A, THREAD_1)).toThrow(/expired/i);
  });

  it("rejects wrong-user and wrong-thread replay attacks", () => {
    const token = signAttachmentToken(basePayload, 300);

    expect(() => verifyAttachmentToken(token, USER_B, THREAD_1)).toThrow(
      /ownership mismatch/i,
    );
    expect(() => verifyAttachmentToken(token, USER_A, THREAD_2)).toThrow(
      /ownership mismatch/i,
    );
  });
});

describe("Challenger: upload validation boundary probes", () => {
  it("blocks double extensions and uppercase dangerous extensions", () => {
    expect(
      validateUploadMetadata({
        kind: "file",
        fileName: "payload.pdf.exe",
        mimeType: "application/pdf",
        sizeBytes: 1024,
      }).valid,
    ).toBe(false);

    expect(
      validateUploadMetadata({
        kind: "image",
        fileName: "SHELL.SVG",
        mimeType: "image/png",
        sizeBytes: 1024,
      }).valid,
    ).toBe(false);

    expect(
      validateUploadMetadata({
        kind: "file",
        fileName: "EVIL.HTML",
        mimeType: "text/plain",
        sizeBytes: 1024,
      }).valid,
    ).toBe(false);

    // Trailing-dot, leading-dot, and dot-only filename bypass vectors
    for (const fileName of ["payload.exe.", "payload.exe..", ".js", ".svg", "..."]) {
      expect(
        validateUploadMetadata({
          kind: "file",
          fileName,
          mimeType: "application/pdf",
          sizeBytes: 1024,
        }).valid,
      ).toBe(false);
    }

    expect(
      validateUploadMetadata({
        kind: "image",
        fileName: "icon.svg.",
        mimeType: "image/png",
        sizeBytes: 1024,
      }).valid,
    ).toBe(false);
  });

  it("validates actual Cloudinary resource.format to block disguised SVG/HTML assets", () => {
    expect(validateCloudinaryResourceFormat("image", "svg").valid).toBe(false);
    expect(validateCloudinaryResourceFormat("image", "html").valid).toBe(false);
    expect(validateCloudinaryResourceFormat("avatar", "svg").valid).toBe(false);
    expect(validateCloudinaryResourceFormat("avatar", "html").valid).toBe(false);
    expect(validateCloudinaryResourceFormat("file", "svg").valid).toBe(false);
    expect(validateCloudinaryResourceFormat("file", "html").valid).toBe(false);

    expect(validateCloudinaryResourceFormat("image", "png").valid).toBe(true);
    expect(validateCloudinaryResourceFormat("image", "webp").valid).toBe(true);
    expect(validateCloudinaryResourceFormat("avatar", "webp").valid).toBe(true);
    expect(validateCloudinaryResourceFormat("video", "webm").valid).toBe(true);
    expect(validateCloudinaryResourceFormat("audio", "webm").valid).toBe(true);
    expect(validateCloudinaryResourceFormat("file", "pdf").valid).toBe(true);
  });

  it("handles codec-parameterized MIME types vs dangerous MIME types", () => {
    expect(normalizeMimeType("audio/webm;codecs=opus")).toBe("audio/webm");
    expect(normalizeMimeType("TEXT/HTML;charset=utf-8")).toBe("text/html");

    const audioRes = validateUploadMetadata({
      kind: "audio",
      fileName: "voice.webm",
      mimeType: "audio/webm;codecs=opus",
      sizeBytes: 2048,
    });
    expect(audioRes).toEqual({
      valid: true,
      normalizedMimeType: "audio/webm",
      resourceType: "video",
      maxBytes: MAX_MEDIA_UPLOAD_BYTES,
    });

    const htmlRes = validateUploadMetadata({
      kind: "file",
      fileName: "notes.txt",
      mimeType: "text/html;charset=utf-8",
      sizeBytes: 512,
    });
    expect(htmlRes.valid).toBe(false);
  });

  it("enforces exact 10 MiB and 25 MiB size boundaries", () => {
    expect(MAX_STANDARD_UPLOAD_BYTES).toBe(10_485_760);
    expect(MAX_MEDIA_UPLOAD_BYTES).toBe(26_214_400);

    expect(
      validateUploadMetadata({
        kind: "image",
        fileName: "exact.png",
        mimeType: "image/png",
        sizeBytes: 10_485_760,
      }).valid,
    ).toBe(true);

    expect(
      validateUploadMetadata({
        kind: "image",
        fileName: "over.png",
        mimeType: "image/png",
        sizeBytes: 10_485_761,
      }).valid,
    ).toBe(false);

    expect(
      validateUploadMetadata({
        kind: "file",
        fileName: "exact.pdf",
        mimeType: "application/pdf",
        sizeBytes: 10_485_760,
      }).valid,
    ).toBe(true);

    expect(
      validateUploadMetadata({
        kind: "file",
        fileName: "over.pdf",
        mimeType: "application/pdf",
        sizeBytes: 10_485_761,
      }).valid,
    ).toBe(false);

    expect(
      validateUploadMetadata({
        kind: "video",
        fileName: "exact.mp4",
        mimeType: "video/mp4",
        sizeBytes: 26_214_400,
      }).valid,
    ).toBe(true);

    expect(
      validateUploadMetadata({
        kind: "video",
        fileName: "over.mp4",
        mimeType: "video/mp4",
        sizeBytes: 26_214_401,
      }).valid,
    ).toBe(false);

    expect(
      validateUploadMetadata({
        kind: "audio",
        fileName: "over.ogg",
        mimeType: "audio/ogg",
        sizeBytes: 26_214_401,
      }).valid,
    ).toBe(false);
  });
});

describe("Challenger: call state-machine race & boundary probes", () => {
  it("ignores timeout once call is active and checks exact 35s ringing expiry boundary", () => {
    const startedAt = "2026-12-11T12:00:00.000Z";
    const startMs = new Date(startedAt).getTime();

    expect(
      isCallRingingExpired("ringing", startedAt, startMs + CALL_RING_TIMEOUT_MS),
    ).toBe(false);
    expect(
      isCallRingingExpired("ringing", startedAt, startMs + CALL_RING_TIMEOUT_MS + 1),
    ).toBe(true);
    expect(
      isCallRingingExpired("active", startedAt, startMs + CALL_RING_TIMEOUT_MS + 60_000),
    ).toBe(false);

    const lateTimeout = resolveCallRespondTransition({
      callStatus: "active",
      callType: "video",
      threadType: "direct",
      initiatorId: USER_A,
      actorId: USER_A,
      action: "timeout",
      participants: [
        { userId: USER_A, status: "joined" },
        { userId: USER_B, status: "joined" },
      ],
    });
    expect(lateTimeout.ignored).toBe(true);
    expect(lateTimeout.nextCallStatus).toBe("active");
    expect(lateTimeout.systemMessage).toBeNull();
  });

  it("keeps active group call alive when a single callee declines", () => {
    const result = resolveCallRespondTransition({
      callStatus: "active",
      callType: "video",
      threadType: "group",
      initiatorId: USER_A,
      actorId: USER_C,
      action: "decline",
      participants: [
        { userId: USER_A, status: "joined" },
        { userId: USER_B, status: "joined" },
        { userId: USER_C, status: "invited" },
      ],
    });

    expect(result.ignored).toBe(false);
    expect(result.nextCallStatus).toBe("active");
    expect(result.shouldSetEndedAt).toBe(false);
    expect(result.actorParticipantStatus).toBe("declined");
    expect(result.systemMessage).toBeNull();
  });

  it("only declines a ringing group call when the last invited callee declines", () => {
    const firstDecline = resolveCallRespondTransition({
      callStatus: "ringing",
      callType: "audio",
      threadType: "group",
      initiatorId: USER_A,
      actorId: USER_B,
      action: "decline",
      participants: [
        { userId: USER_A, status: "joined" },
        { userId: USER_B, status: "invited" },
        { userId: USER_C, status: "invited" },
      ],
    });
    expect(firstDecline.nextCallStatus).toBe("ringing");
    expect(firstDecline.shouldSetEndedAt).toBe(false);

    const finalDecline = resolveCallRespondTransition({
      callStatus: "ringing",
      callType: "audio",
      threadType: "group",
      initiatorId: USER_A,
      actorId: USER_C,
      action: "decline",
      participants: [
        { userId: USER_A, status: "joined" },
        { userId: USER_B, status: "declined" },
        { userId: USER_C, status: "invited" },
      ],
    });
    expect(finalDecline.nextCallStatus).toBe("declined");
    expect(finalDecline.shouldSetEndedAt).toBe(true);
    expect(finalDecline.systemMessage).toBe("Cuộc gọi bị từ chối");
  });

  it("enforces maxParticipants cap while allowing already-joined reconnect", () => {
    expect(
      canJoinActiveCall({
        callStatus: "active",
        joinedCount: 8,
        maxParticipants: 8,
        alreadyJoined: false,
      }),
    ).toEqual({
      allowed: false,
      status: 409,
      error: "Cuộc gọi đã đạt số lượng người tham gia tối đa.",
    });

    expect(
      canJoinActiveCall({
        callStatus: "active",
        joinedCount: 8,
        maxParticipants: 8,
        alreadyJoined: true,
      }),
    ).toEqual({ allowed: true });

    expect(
      canJoinActiveCall({
        callStatus: "missed",
        joinedCount: 1,
        maxParticipants: 8,
        alreadyJoined: false,
      }),
    ).toEqual({
      allowed: false,
      status: 410,
      error: "Cuộc gọi đã kết thúc.",
    });
  });
});

describe("Challenger: next.config.ts CSP local Supabase connect-src", () => {
  const originalEnv = { ...process.env };

  afterEach(() => {
    process.env = { ...originalEnv };
    vi.resetModules();
  });

  it("allows local Supabase origins in production mode when NEXT_PUBLIC_SUPABASE_URL is local", async () => {
    vi.resetModules();
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:54321");

    const { default: nextConfig } = await import("../../next.config");
    const headerRules = await nextConfig.headers?.();
    const cspHeader = headerRules?.[0]?.headers.find(
      (h) => h.key === "Content-Security-Policy",
    );

    expect(cspHeader?.value).toContain("http://127.0.0.1:54321");
    expect(cspHeader?.value).toContain("ws://127.0.0.1:54321");
    expect(cspHeader?.value).toContain("http://localhost:54321");
    expect(cspHeader?.value).toContain("ws://localhost:54321");
  });

  it("omits local Supabase origins in production mode when NEXT_PUBLIC_SUPABASE_URL is remote", async () => {
    vi.resetModules();
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");

    const { default: nextConfig } = await import("../../next.config");
    const headerRules = await nextConfig.headers?.();
    const cspHeader = headerRules?.[0]?.headers.find(
      (h) => h.key === "Content-Security-Policy",
    );

    expect(cspHeader?.value).not.toContain("127.0.0.1:54321");
    expect(cspHeader?.value).not.toContain("localhost:54321");
    expect(cspHeader?.value).toContain("https://*.supabase.co");
  });
});
