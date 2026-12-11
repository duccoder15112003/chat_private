// SPDX-License-Identifier: MIT
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  extractSafeUrls,
  isSingleLargeEmoji,
  isThreadMutedNow,
  parseSafeTextSegments,
} from "@/features/chat/utils/format";
import { findStickerById, STICKER_CATALOG } from "@/lib/stickers/catalog";
import { formatRelativeTimeVi } from "@/lib/utils";

describe("isThreadMutedNow", () => {
  const now = new Date("2026-12-11T12:00:00.000Z");

  it("returns false when isMuted is false or nullish", () => {
    expect(isThreadMutedNow(false, null, now)).toBe(false);
    expect(isThreadMutedNow(null, "2026-12-11T13:00:00.000Z", now)).toBe(false);
  });

  it("returns true for indefinite mute (null muteUntil)", () => {
    expect(isThreadMutedNow(true, null, now)).toBe(true);
    expect(isThreadMutedNow(true, undefined, now)).toBe(true);
  });

  it("checks future vs expired muteUntil timestamps", () => {
    expect(isThreadMutedNow(true, "2026-12-11T13:00:00.000Z", now)).toBe(true);
    expect(isThreadMutedNow(true, "2026-12-11T11:59:59.000Z", now)).toBe(false);
    expect(isThreadMutedNow(true, "2026-12-11T12:00:00.000Z", now)).toBe(false);
  });
});

describe("formatRelativeTimeVi", () => {
  const now = new Date("2026-12-11T12:00:00.000Z");

  it("formats seconds, minutes, hours, days, and older dates in Vietnamese", () => {
    expect(formatRelativeTimeVi("2026-12-11T11:59:30.000Z", now)).toBe("Vừa xong");
    expect(formatRelativeTimeVi("2026-12-11T11:42:00.000Z", now)).toBe("18 phút");
    expect(formatRelativeTimeVi("2026-12-11T10:00:00.000Z", now)).toBe("2 giờ");
    expect(formatRelativeTimeVi("2026-12-08T12:00:00.000Z", now)).toBe("3 ngày");
    expect(formatRelativeTimeVi("2026-11-20T12:00:00.000Z", now)).toMatch(/20\/11\/2026/);
  });

  it("returns empty string for invalid date input", () => {
    expect(formatRelativeTimeVi("not-a-date", now)).toBe("");
  });
});

describe("STICKER_CATALOG integrity", () => {
  it("contains 12 unique stickers with valid /stickers/*.svg files on disk", () => {
    expect(STICKER_CATALOG).toHaveLength(12);
    const ids = new Set<string>();

    for (const sticker of STICKER_CATALOG) {
      expect(ids.has(sticker.id)).toBe(false);
      ids.add(sticker.id);
      expect(sticker.url).toMatch(/^\/stickers\/[a-z0-9-]+\.svg$/);
      const diskPath = path.join(process.cwd(), "public", sticker.url.slice(1));
      expect(fs.existsSync(diskPath)).toBe(true);
    }

    expect(findStickerById("cat-hi")?.label).toBe("Xin chào");
    expect(findStickerById("non-existent")).toBeUndefined();
  });
});

describe("chat message formatting helpers", () => {
  it("extracts only safe https:// links and ignores javascript:/http: schemes", () => {
    const content =
      "Xem https://example.com/docs?a=1, đừng mở http://insecure.com hoặc javascript:alert(1)!";
    const segments = parseSafeTextSegments(content);
    expect(extractSafeUrls(content)).toEqual(["https://example.com/docs?a=1"]);
    expect(segments.some((s) => s.type === "link" && s.value.includes("http://"))).toBe(
      false,
    );
  });

  it("detects single or short pure emoji messages", () => {
    expect(isSingleLargeEmoji("👍")).toBe(true);
    expect(isSingleLargeEmoji("❤️")).toBe(true);
    expect(isSingleLargeEmoji("Xin chào 👍")).toBe(false);
  });
});
