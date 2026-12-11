// SPDX-License-Identifier: MIT
import { redirect } from "next/navigation";
import { CallsProvider } from "@/features/calls/components/calls-provider";
import { fetchThreadSummaries } from "@/features/chat/api/queries";
import { ChatAppShell } from "@/features/chat/components/chat-app-shell";
import { UnauthorizedError } from "@/lib/security/errors";
import { requireAuthenticatedUser } from "@/lib/supabase/server";
import type {
  DarkModePreference,
  NotificationPreferences,
  PublicProfile,
} from "@/types/domain";

export const dynamic = "force-dynamic";

export default async function AppLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  let authResult: Awaited<ReturnType<typeof requireAuthenticatedUser>>;
  try {
    authResult = await requireAuthenticatedUser();
  } catch (error) {
    if (error instanceof UnauthorizedError) {
      redirect("/login");
    }
    throw error;
  }

  const { supabase, user } = authResult;

  const [profileRes, prefsRes, initialThreads] = await Promise.all([
    supabase
      .from("profiles")
      .select("id, username, display_name, avatar_url, bio")
      .eq("id", user.id)
      .maybeSingle(),
    supabase.from("user_preferences").select("*").eq("user_id", user.id).maybeSingle(),
    fetchThreadSummaries(supabase, user.id),
  ]);

  const initialUser: PublicProfile = {
    id: user.id,
    username: profileRes.data?.username ?? "user",
    displayName: profileRes.data?.display_name ?? "Người dùng",
    avatarUrl: profileRes.data?.avatar_url ?? null,
    bio: profileRes.data?.bio ?? "",
    lastActiveAt: null,
  };

  const rawDarkMode = prefsRes.data?.dark_mode;
  const darkMode: DarkModePreference =
    rawDarkMode === "on" || rawDarkMode === "off" ? rawDarkMode : "auto";

  const initialPreferences: NotificationPreferences = {
    userId: user.id,
    soundEnabled: prefsRes.data?.sound_enabled ?? true,
    browserNotifications: prefsRes.data?.browser_notifications ?? false,
    doNotDisturb: prefsRes.data?.do_not_disturb ?? false,
    darkMode,
    activeStatusEnabled: prefsRes.data?.active_status_enabled ?? true,
    updatedAt: prefsRes.data?.updated_at ?? new Date().toISOString(),
  };

  return (
    <CallsProvider userId={user.id}>
      <ChatAppShell
        initialUser={initialUser}
        initialPreferences={initialPreferences}
        initialThreads={initialThreads}
      >
        {children}
      </ChatAppShell>
    </CallsProvider>
  );
}
