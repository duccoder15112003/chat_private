// SPDX-License-Identifier: MIT
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { parseClientEnv } from "@/lib/env";
import { parseServerEnv } from "@/lib/env.server";

const VALID_CLIENT_ENV = {
  NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co",
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test_key_123",
  NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME: "demo-cloud",
  NEXT_PUBLIC_LIVEKIT_URL: "wss://demo.livekit.cloud",
  NEXT_PUBLIC_VAPID_PUBLIC_KEY: "BNtestVapidPublicKey",
  NEXT_PUBLIC_APP_URL: "https://chat.example.com",
};

const VALID_SERVER_ENV = {
  SUPABASE_SECRET_KEY: "sb_secret_test_key_123",
  CLOUDINARY_API_KEY: "1234567890",
  CLOUDINARY_API_SECRET: "cloudinary-secret",
  LIVEKIT_API_KEY: "lk-key",
  LIVEKIT_API_SECRET: "lk-secret",
  CALL_MAX_PARTICIPANTS: "8",
  KLIPY_API_KEY: "klipy-key",
  VAPID_PRIVATE_KEY: "vapid-private-key",
  VAPID_SUBJECT: "mailto:admin@example.com",
};

describe("parseClientEnv", () => {
  it("parses valid client environment variables and defaults NEXT_PUBLIC_APP_URL", () => {
    const { NEXT_PUBLIC_APP_URL: _omitted, ...withoutAppUrl } = VALID_CLIENT_ENV;
    void _omitted;
    const parsed = parseClientEnv(withoutAppUrl);
    expect(parsed.NEXT_PUBLIC_SUPABASE_URL).toBe("https://example.supabase.co");
    expect(parsed.NEXT_PUBLIC_APP_URL).toBe("http://localhost:3000");
  });

  it("rejects service_role in NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", () => {
    expect(() =>
      parseClientEnv({
        ...VALID_CLIENT_ENV,
        NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "service_role_secret_leak",
      }),
    ).toThrow(/service_role/);
  });

  it("rejects invalid Supabase or App URLs", () => {
    expect(() =>
      parseClientEnv({
        ...VALID_CLIENT_ENV,
        NEXT_PUBLIC_SUPABASE_URL: "not-a-url",
      }),
    ).toThrow(/NEXT_PUBLIC_SUPABASE_URL/);

    expect(() =>
      parseClientEnv({
        ...VALID_CLIENT_ENV,
        NEXT_PUBLIC_APP_URL: "invalid-url",
      }),
    ).toThrow(/NEXT_PUBLIC_APP_URL/);
  });

  it("rejects non-WebSocket LiveKit URLs", () => {
    expect(() =>
      parseClientEnv({
        ...VALID_CLIENT_ENV,
        NEXT_PUBLIC_LIVEKIT_URL: "https://demo.livekit.cloud",
      }),
    ).toThrow(/wss:\/\//);
  });
});

describe("parseServerEnv", () => {
  it("parses valid server environment variables and coerces CALL_MAX_PARTICIPANTS", () => {
    const parsed = parseServerEnv({
      ...VALID_SERVER_ENV,
      CALL_MAX_PARTICIPANTS: "6",
      VAPID_SUBJECT: "https://chat.example.com",
    });
    expect(parsed.CALL_MAX_PARTICIPANTS).toBe(6);
    expect(parsed.VAPID_SUBJECT).toBe("https://chat.example.com");
  });

  it("rejects sb_publishable_ keys in SUPABASE_SECRET_KEY", () => {
    expect(() =>
      parseServerEnv({
        ...VALID_SERVER_ENV,
        SUPABASE_SECRET_KEY: "sb_publishable_wrong_key",
      }),
    ).toThrow(/publishable/);
  });

  it("rejects CALL_MAX_PARTICIPANTS outside 2..8", () => {
    expect(() =>
      parseServerEnv({
        ...VALID_SERVER_ENV,
        CALL_MAX_PARTICIPANTS: "1",
      }),
    ).toThrow(/CALL_MAX_PARTICIPANTS/);

    expect(() =>
      parseServerEnv({
        ...VALID_SERVER_ENV,
        CALL_MAX_PARTICIPANTS: "9",
      }),
    ).toThrow(/CALL_MAX_PARTICIPANTS/);
  });

  it("rejects VAPID_SUBJECT without mailto: or https://", () => {
    expect(() =>
      parseServerEnv({
        ...VALID_SERVER_ENV,
        VAPID_SUBJECT: "http://insecure.example.com",
      }),
    ).toThrow(/VAPID_SUBJECT/);

    expect(() =>
      parseServerEnv({
        ...VALID_SERVER_ENV,
        VAPID_SUBJECT: "admin@example.com",
      }),
    ).toThrow(/VAPID_SUBJECT/);
  });
});
