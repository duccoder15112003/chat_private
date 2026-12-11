// SPDX-License-Identifier: MIT
"use client";

import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useTheme } from "@/components/providers";
import { fetchThreadSummaries } from "@/features/chat/api/queries";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import type {
  NotificationPreferences,
  PublicProfile,
  ThreadSummary,
} from "@/types/domain";

export type LeftSidebarViewMode = "inbox" | "requests" | "archived";

interface ChatShellContextValue {
  currentUser: PublicProfile;
  setCurrentUser: React.Dispatch<React.SetStateAction<PublicProfile>>;
  preferences: NotificationPreferences;
  setPreferences: React.Dispatch<React.SetStateAction<NotificationPreferences>>;
  threads: ThreadSummary[];
  isLoadingThreads: boolean;
  refetchThreads: () => Promise<void>;
  activeThreadId: string | null;
  setActiveThreadId: (threadId: string | null) => void;
  rightSidebarOpen: boolean;
  setRightSidebarOpen: React.Dispatch<React.SetStateAction<boolean>>;
  leftViewMode: LeftSidebarViewMode;
  setLeftViewMode: React.Dispatch<React.SetStateAction<LeftSidebarViewMode>>;
  settingsOpen: boolean;
  setSettingsOpen: React.Dispatch<React.SetStateAction<boolean>>;
  helpOpen: boolean;
  setHelpOpen: React.Dispatch<React.SetStateAction<boolean>>;
  onlineUserIds: Set<string>;
  setThreadOnlineUsers: (threadId: string, userIds: string[]) => void;
}

const ChatShellContext = React.createContext<ChatShellContextValue | null>(null);

interface ChatShellProviderProps {
  initialUser: PublicProfile;
  initialPreferences: NotificationPreferences;
  initialThreads: ThreadSummary[];
  children: React.ReactNode;
}

function subscribeDesktopMedia(onStoreChange: () => void): () => void {
  if (typeof window === "undefined") {
    return () => {};
  }
  const media = window.matchMedia("(min-width: 1200px)");
  media.addEventListener("change", onStoreChange);
  return () => media.removeEventListener("change", onStoreChange);
}

function getDesktopMediaSnapshot(): boolean {
  if (typeof window === "undefined") {
    return false;
  }
  return window.matchMedia("(min-width: 1200px)").matches;
}

function getServerDesktopMediaSnapshot(): boolean {
  return false;
}

export function ChatShellProvider({
  initialUser,
  initialPreferences,
  initialThreads,
  children,
}: ChatShellProviderProps) {
  const supabase = React.useMemo(() => createBrowserSupabaseClient(), []);
  const queryClient = useQueryClient();
  const { setMode } = useTheme();

  const [currentUser, setCurrentUser] = React.useState<PublicProfile>(initialUser);
  const [preferences, setPreferences] =
    React.useState<NotificationPreferences>(initialPreferences);
  const [activeThreadId, setActiveThreadId] = React.useState<string | null>(null);
  const isDesktop1200 = React.useSyncExternalStore(
    subscribeDesktopMedia,
    getDesktopMediaSnapshot,
    getServerDesktopMediaSnapshot,
  );
  const [rightSidebarOverride, setRightSidebarOverride] = React.useState<boolean | null>(
    null,
  );
  const rightSidebarOpen = rightSidebarOverride ?? isDesktop1200;
  const setRightSidebarOpen = React.useCallback<
    React.Dispatch<React.SetStateAction<boolean>>
  >((updater) => {
    setRightSidebarOverride((prev) => {
      const current = prev ?? getDesktopMediaSnapshot();
      return typeof updater === "function" ? updater(current) : updater;
    });
  }, []);
  const [leftViewMode, setLeftViewMode] = React.useState<LeftSidebarViewMode>("inbox");
  const [settingsOpen, setSettingsOpen] = React.useState(false);
  const [helpOpen, setHelpOpen] = React.useState(false);
  const [presenceByThread, setPresenceByThread] = React.useState<
    Record<string, string[]>
  >({});

  React.useEffect(() => {
    setMode(preferences.darkMode);
  }, [preferences.darkMode, setMode]);

  const { data: threads = initialThreads, isLoading: isLoadingThreads } = useQuery({
    queryKey: ["threads", currentUser.id],
    queryFn: () => fetchThreadSummaries(supabase, currentUser.id),
    initialData: initialThreads,
    staleTime: 15_000,
  });

  const refetchThreads = React.useCallback(async () => {
    await queryClient.invalidateQueries({ queryKey: ["threads", currentUser.id] });
  }, [queryClient, currentUser.id]);

  const setThreadOnlineUsers = React.useCallback(
    (threadId: string, userIds: string[]) => {
      setPresenceByThread((prev) => ({
        ...prev,
        [threadId]: userIds,
      }));
    },
    [],
  );

  const onlineUserIds = React.useMemo(() => {
    const merged = new Set<string>();
    for (const list of Object.values(presenceByThread)) {
      for (const id of list) {
        merged.add(id);
      }
    }
    return merged;
  }, [presenceByThread]);

  const value = React.useMemo<ChatShellContextValue>(
    () => ({
      currentUser,
      setCurrentUser,
      preferences,
      setPreferences,
      threads,
      isLoadingThreads,
      refetchThreads,
      activeThreadId,
      setActiveThreadId,
      rightSidebarOpen,
      setRightSidebarOpen,
      leftViewMode,
      setLeftViewMode,
      settingsOpen,
      setSettingsOpen,
      helpOpen,
      setHelpOpen,
      onlineUserIds,
      setThreadOnlineUsers,
    }),
    [
      currentUser,
      preferences,
      threads,
      isLoadingThreads,
      refetchThreads,
      activeThreadId,
      rightSidebarOpen,
      setRightSidebarOpen,
      leftViewMode,
      settingsOpen,
      helpOpen,
      onlineUserIds,
      setThreadOnlineUsers,
    ],
  );

  return <ChatShellContext.Provider value={value}>{children}</ChatShellContext.Provider>;
}

export function useChatShell(): ChatShellContextValue {
  const ctx = React.useContext(ChatShellContext);
  if (!ctx) {
    throw new Error("useChatShell must be used within ChatShellProvider");
  }
  return ctx;
}
