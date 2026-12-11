// SPDX-License-Identifier: MIT
import { describe, expect, it } from "vitest";
import {
  clampSidebarWidth,
  shouldCollapseSidebar,
  SIDEBAR_COLLAPSE_THRESHOLD,
  SIDEBAR_DEFAULT_WIDTH,
  SIDEBAR_MAX_WIDTH,
  SIDEBAR_MIN_WIDTH,
} from "@/features/chat/hooks/use-resizable-sidebar";

describe("resizable sidebar helpers", () => {
  it("clamps width within min and max bounds", () => {
    expect(clampSidebarWidth(100)).toBe(SIDEBAR_MIN_WIDTH);
    expect(clampSidebarWidth(340.4)).toBe(340);
    expect(clampSidebarWidth(900)).toBe(SIDEBAR_MAX_WIDTH);
    expect(clampSidebarWidth(Number.NaN)).toBe(SIDEBAR_DEFAULT_WIDTH);
  });

  it("detects collapse threshold accurately", () => {
    expect(shouldCollapseSidebar(SIDEBAR_COLLAPSE_THRESHOLD - 1)).toBe(true);
    expect(shouldCollapseSidebar(SIDEBAR_COLLAPSE_THRESHOLD)).toBe(false);
    expect(shouldCollapseSidebar(300)).toBe(false);
    expect(shouldCollapseSidebar(Number.NaN)).toBe(false);
  });
});
