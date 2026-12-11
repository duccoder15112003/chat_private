// SPDX-License-Identifier: MIT
"use client";

import * as React from "react";
import { usePathname } from "next/navigation";
import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useUserPingRealtime } from "@/features/chat/hooks/use-chat-realtime";
import { ChatShellProvider, useChatShell } from "@/features/chat/hooks/use-chat-shell";
import {
  SIDEBAR_MAX_WIDTH,
  SIDEBAR_MIN_WIDTH,
  useResizableSidebar,
} from "@/features/chat/hooks/use-resizable-sidebar";
import { SettingsDialog } from "@/features/settings/components/settings-dialog";
import type {
  NotificationPreferences,
  PublicProfile,
  ThreadSummary,
} from "@/types/domain";
import { HelpDialog } from "./help-dialog";
import { LeftSidebar } from "./left-sidebar";

function ChatShellInner({ children }: { children: React.ReactNode }) {
  useUserPingRealtime();
  const pathname = usePathname();
  const {
    currentUser,
    setCurrentUser,
    preferences,
    setPreferences,
    settingsOpen,
    setSettingsOpen,
    helpOpen,
    setHelpOpen,
  } = useChatShell();

  const {
    width,
    isCollapsed,
    isDragging,
    toggleCollapsed,
    resetWidth,
    handlePointerDown,
    handleSeparatorKeyDown,
  } = useResizableSidebar();

  const isListRootMobile = pathname === "/chat";

  const sidebarStyle = React.useMemo(
    () =>
      ({
        "--chat-sidebar-w": isCollapsed ? "0px" : `${width}px`,
      }) as React.CSSProperties,
    [isCollapsed, width],
  );

  return (
    <div className="relative flex h-dvh w-full overflow-hidden bg-background text-foreground">
      <div
        style={sidebarStyle}
        className={`${
          isListRootMobile ? "flex w-full" : "hidden"
        } h-full shrink-0 overflow-hidden md:flex md:w-[var(--chat-sidebar-w)] ${
          isDragging ? "" : "md:transition-[width] md:duration-150 md:ease-out"
        }`}
      >
        {!isCollapsed || isListRootMobile ? <LeftSidebar /> : null}
      </div>

      {/* Desktop/Tablet draggable resize handle & collapse toggle */}
      <div
        role="separator"
        tabIndex={0}
        aria-orientation="vertical"
        aria-label="Kéo để thay đổi chiều rộng thanh danh sách đoạn chat"
        aria-valuemin={SIDEBAR_MIN_WIDTH}
        aria-valuemax={SIDEBAR_MAX_WIDTH}
        aria-valuenow={isCollapsed ? 0 : width}
        onPointerDown={handlePointerDown}
        onDoubleClick={resetWidth}
        onKeyDown={handleSeparatorKeyDown}
        className={`group relative z-20 hidden h-full w-1.5 shrink-0 cursor-col-resize items-center justify-center select-none focus-visible:outline-2 focus-visible:outline-ring md:flex ${
          isDragging ? "bg-primary/40" : "bg-transparent hover:bg-primary/25"
        }`}
      >
        <div
          className={`h-8 w-0.5 rounded-full transition-colors ${
            isDragging ? "bg-primary" : "bg-border group-hover:bg-primary/80"
          }`}
        />

        <Button
          type="button"
          variant="outline"
          size="icon-sm"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            toggleCollapsed();
          }}
          aria-label={
            isCollapsed
              ? "Mở rộng thanh danh sách đoạn chat"
              : "Thu gọn thanh danh sách đoạn chat"
          }
          title={
            isCollapsed
              ? "Mở rộng thanh bên (hoặc kéo sang phải)"
              : "Thu gọn thanh bên (hoặc kéo sang trái)"
          }
          className={`absolute top-3.5 z-30 size-7 rounded-full border border-border bg-card shadow-sm transition-opacity ${
            isCollapsed
              ? "left-2 opacity-100"
              : "-left-3 opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
          }`}
        >
          {isCollapsed ? (
            <PanelLeftOpen className="size-3.5" aria-hidden="true" />
          ) : (
            <PanelLeftClose className="size-3.5" aria-hidden="true" />
          )}
        </Button>
      </div>

      <main
        className={`${
          isListRootMobile ? "hidden md:flex" : "flex"
        } h-full min-w-0 flex-1 flex-col overflow-hidden`}
      >
        {children}
      </main>

      <SettingsDialog
        open={settingsOpen}
        onOpenChange={setSettingsOpen}
        profile={currentUser}
        preferences={preferences}
        onProfileUpdated={setCurrentUser}
        onPreferencesUpdated={setPreferences}
      />

      <HelpDialog open={helpOpen} onOpenChange={setHelpOpen} />
    </div>
  );
}

interface ChatAppShellProps {
  initialUser: PublicProfile;
  initialPreferences: NotificationPreferences;
  initialThreads: ThreadSummary[];
  children: React.ReactNode;
}

export function ChatAppShell({
  initialUser,
  initialPreferences,
  initialThreads,
  children,
}: ChatAppShellProps) {
  return (
    <ChatShellProvider
      initialUser={initialUser}
      initialPreferences={initialPreferences}
      initialThreads={initialThreads}
    >
      <ChatShellInner>{children}</ChatShellInner>
    </ChatShellProvider>
  );
}
