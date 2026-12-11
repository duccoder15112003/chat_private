// SPDX-License-Identifier: MIT
"use client";

import * as React from "react";

export const SIDEBAR_MIN_WIDTH = 240;
export const SIDEBAR_MAX_WIDTH = 480;
export const SIDEBAR_DEFAULT_WIDTH = 320;
export const SIDEBAR_COLLAPSE_THRESHOLD = 160;
const STORAGE_WIDTH_KEY = "chat-private:sidebar-width";
const STORAGE_COLLAPSED_KEY = "chat-private:sidebar-collapsed";
const LAYOUT_EVENT = "chat-private:sidebar-layout-changed";

export function clampSidebarWidth(rawWidth: number): number {
  if (!Number.isFinite(rawWidth)) {
    return SIDEBAR_DEFAULT_WIDTH;
  }
  return Math.min(SIDEBAR_MAX_WIDTH, Math.max(SIDEBAR_MIN_WIDTH, Math.round(rawWidth)));
}

export function shouldCollapseSidebar(rawWidth: number): boolean {
  return Number.isFinite(rawWidth) && rawWidth < SIDEBAR_COLLAPSE_THRESHOLD;
}

function subscribeSidebarLayout(onStoreChange: () => void): () => void {
  if (typeof window === "undefined") {
    return () => {};
  }
  window.addEventListener("storage", onStoreChange);
  window.addEventListener(LAYOUT_EVENT, onStoreChange);
  return () => {
    window.removeEventListener("storage", onStoreChange);
    window.removeEventListener(LAYOUT_EVENT, onStoreChange);
  };
}

function readStoredWidth(): number {
  if (typeof window === "undefined") {
    return SIDEBAR_DEFAULT_WIDTH;
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_WIDTH_KEY);
    return raw !== null ? clampSidebarWidth(Number(raw)) : SIDEBAR_DEFAULT_WIDTH;
  } catch {
    return SIDEBAR_DEFAULT_WIDTH;
  }
}

function readStoredCollapsed(): boolean {
  if (typeof window === "undefined") {
    return false;
  }
  try {
    return window.localStorage.getItem(STORAGE_COLLAPSED_KEY) === "true";
  } catch {
    return false;
  }
}

function getServerWidthSnapshot(): number {
  return SIDEBAR_DEFAULT_WIDTH;
}

function getServerCollapsedSnapshot(): boolean {
  return false;
}

function writeSidebarLayout(patch: { width?: number; collapsed?: boolean }): void {
  if (typeof window === "undefined") {
    return;
  }
  try {
    if (patch.width !== undefined) {
      window.localStorage.setItem(
        STORAGE_WIDTH_KEY,
        String(clampSidebarWidth(patch.width)),
      );
    }
    if (patch.collapsed !== undefined) {
      window.localStorage.setItem(STORAGE_COLLAPSED_KEY, String(patch.collapsed));
    }
  } catch {
    // Ignore storage access errors in restricted browsing modes.
  }
  window.dispatchEvent(new Event(LAYOUT_EVENT));
}

export function useResizableSidebar() {
  const width = React.useSyncExternalStore(
    subscribeSidebarLayout,
    readStoredWidth,
    getServerWidthSnapshot,
  );
  const isCollapsed = React.useSyncExternalStore(
    subscribeSidebarLayout,
    readStoredCollapsed,
    getServerCollapsedSnapshot,
  );
  const [isDragging, setIsDragging] = React.useState<boolean>(false);

  const toggleCollapsed = React.useCallback(() => {
    writeSidebarLayout({ collapsed: !readStoredCollapsed() });
  }, []);

  const resetWidth = React.useCallback(() => {
    writeSidebarLayout({ collapsed: false, width: SIDEBAR_DEFAULT_WIDTH });
  }, []);

  const handlePointerDown = React.useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      if (event.button !== 0) {
        return;
      }
      event.preventDefault();
      setIsDragging(true);

      const previousUserSelect = document.body.style.userSelect;
      const previousCursor = document.body.style.cursor;
      document.body.style.userSelect = "none";
      document.body.style.cursor = "col-resize";

      const handlePointerMove = (moveEvent: PointerEvent) => {
        const nextX = moveEvent.clientX;
        if (shouldCollapseSidebar(nextX)) {
          writeSidebarLayout({ collapsed: true });
          return;
        }
        writeSidebarLayout({ collapsed: false, width: nextX });
      };

      const handlePointerUp = () => {
        setIsDragging(false);
        document.body.style.userSelect = previousUserSelect;
        document.body.style.cursor = previousCursor;
        window.removeEventListener("pointermove", handlePointerMove);
        window.removeEventListener("pointerup", handlePointerUp);
        window.removeEventListener("pointercancel", handlePointerUp);
      };

      window.addEventListener("pointermove", handlePointerMove);
      window.addEventListener("pointerup", handlePointerUp);
      window.addEventListener("pointercancel", handlePointerUp);
    },
    [],
  );

  const handleSeparatorKeyDown = React.useCallback(
    (event: React.KeyboardEvent<HTMLDivElement>) => {
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        if (isCollapsed) return;
        const next = width - 16;
        if (shouldCollapseSidebar(next)) {
          writeSidebarLayout({ collapsed: true });
        } else {
          writeSidebarLayout({ width: next });
        }
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        if (isCollapsed) {
          writeSidebarLayout({ collapsed: false });
        } else {
          writeSidebarLayout({ width: width + 16 });
        }
      } else if (event.key === "Home") {
        event.preventDefault();
        writeSidebarLayout({ collapsed: false, width: SIDEBAR_MIN_WIDTH });
      } else if (event.key === "End") {
        event.preventDefault();
        writeSidebarLayout({ collapsed: false, width: SIDEBAR_MAX_WIDTH });
      } else if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        toggleCollapsed();
      }
    },
    [isCollapsed, width, toggleCollapsed],
  );

  return {
    width,
    isCollapsed,
    isDragging,
    toggleCollapsed,
    resetWidth,
    handlePointerDown,
    handleSeparatorKeyDown,
  };
}
