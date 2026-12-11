// SPDX-License-Identifier: MIT
"use client";

import * as React from "react";
import { usePathname } from "next/navigation";
import { useUserPingRealtime } from "@/features/chat/hooks/use-chat-realtime";
import { ChatShellProvider, useChatShell } from "@/features/chat/hooks/use-chat-shell";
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

  const isListRootMobile = pathname === "/chat";

  return (
    <div className="flex h-dvh w-full overflow-hidden bg-background text-foreground">
      <div
        className={`${
          isListRootMobile ? "flex w-full" : "hidden"
        } h-full shrink-0 md:flex md:w-[280px] min-[1200px]:w-[var(--sidebar-width)]`}
      >
        <LeftSidebar />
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
