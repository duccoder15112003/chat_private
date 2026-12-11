// SPDX-License-Identifier: MIT
"use server";

import { revalidatePath } from "next/cache";
import { UnauthorizedError } from "@/lib/security/errors";
import { requireAuthenticatedUser } from "@/lib/supabase/server";
import type { NotificationPreferences, PublicProfile } from "@/types/domain";
import {
  type ChangePasswordInput,
  changePasswordSchema,
  type UpdatePreferencesInput,
  updatePreferencesSchema,
  type UpdateProfileInput,
  updateProfileSchema,
} from "./schemas";

export interface SettingsActionResult<T = undefined> {
  ok: boolean;
  data?: T;
  error?: string;
}

export async function updateProfileAction(
  input: UpdateProfileInput,
): Promise<SettingsActionResult<PublicProfile>> {
  try {
    const { supabase, user } = await requireAuthenticatedUser();
    const parsed = updateProfileSchema.safeParse(input);
    if (!parsed.success) {
      return {
        ok: false,
        error: parsed.error.issues[0]?.message ?? "Thông tin hồ sơ không hợp lệ.",
      };
    }

    const updatePayload: {
      display_name: string;
      username: string;
      bio: string;
      avatar_url?: string | null;
    } = {
      display_name: parsed.data.displayName,
      username: parsed.data.username,
      bio: parsed.data.bio,
    };

    if (parsed.data.avatarUrl !== undefined) {
      updatePayload.avatar_url = parsed.data.avatarUrl;
    }

    const { data, error } = await supabase
      .from("profiles")
      .update(updatePayload)
      .eq("id", user.id)
      .select("id, username, display_name, avatar_url, bio")
      .single();

    if (error || !data) {
      if (error?.code === "23505") {
        return { ok: false, error: "Username này đã có người sử dụng." };
      }
      return { ok: false, error: "Không thể cập nhật hồ sơ lúc này." };
    }

    revalidatePath("/chat");
    revalidatePath("/contacts");

    return {
      ok: true,
      data: {
        id: data.id,
        username: data.username,
        displayName: data.display_name,
        avatarUrl: data.avatar_url,
        bio: data.bio,
        lastActiveAt: null,
      },
    };
  } catch (error) {
    if (error instanceof UnauthorizedError) {
      return { ok: false, error: error.message };
    }
    return { ok: false, error: "Đã xảy ra lỗi khi cập nhật hồ sơ." };
  }
}

export async function changePasswordAction(
  input: ChangePasswordInput,
): Promise<SettingsActionResult> {
  try {
    const { supabase } = await requireAuthenticatedUser();
    const parsed = changePasswordSchema.safeParse(input);
    if (!parsed.success) {
      return {
        ok: false,
        error: parsed.error.issues[0]?.message ?? "Mật khẩu mới không hợp lệ.",
      };
    }

    const { error } = await supabase.auth.updateUser({
      password: parsed.data.newPassword,
    });

    if (error) {
      return {
        ok: false,
        error: "Không thể đổi mật khẩu. Vui lòng chọn mật khẩu mạnh hơn và thử lại.",
      };
    }

    return { ok: true };
  } catch (error) {
    if (error instanceof UnauthorizedError) {
      return { ok: false, error: error.message };
    }
    return { ok: false, error: "Đã xảy ra lỗi khi đổi mật khẩu." };
  }
}

export async function updatePreferencesAction(
  input: UpdatePreferencesInput,
): Promise<SettingsActionResult<NotificationPreferences>> {
  try {
    const { supabase, user } = await requireAuthenticatedUser();
    const parsed = updatePreferencesSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, error: "Tùy chọn cài đặt không hợp lệ." };
    }

    const patch: {
      sound_enabled?: boolean;
      browser_notifications?: boolean;
      do_not_disturb?: boolean;
      dark_mode?: string;
      active_status_enabled?: boolean;
    } = {};

    if (parsed.data.soundEnabled !== undefined) {
      patch.sound_enabled = parsed.data.soundEnabled;
    }
    if (parsed.data.browserNotifications !== undefined) {
      patch.browser_notifications = parsed.data.browserNotifications;
    }
    if (parsed.data.doNotDisturb !== undefined) {
      patch.do_not_disturb = parsed.data.doNotDisturb;
    }
    if (parsed.data.darkMode !== undefined) {
      patch.dark_mode = parsed.data.darkMode;
    }
    if (parsed.data.activeStatusEnabled !== undefined) {
      patch.active_status_enabled = parsed.data.activeStatusEnabled;
    }

    const { data, error } = await supabase
      .from("user_preferences")
      .upsert(
        {
          user_id: user.id,
          ...patch,
        },
        { onConflict: "user_id" },
      )
      .select("*")
      .single();

    if (error || !data) {
      return { ok: false, error: "Không thể lưu tùy chọn cài đặt." };
    }

    return {
      ok: true,
      data: {
        userId: data.user_id,
        soundEnabled: data.sound_enabled,
        browserNotifications: data.browser_notifications,
        doNotDisturb: data.do_not_disturb,
        darkMode:
          data.dark_mode === "on" || data.dark_mode === "off" ? data.dark_mode : "auto",
        activeStatusEnabled: data.active_status_enabled,
        updatedAt: data.updated_at,
      },
    };
  } catch (error) {
    if (error instanceof UnauthorizedError) {
      return { ok: false, error: error.message };
    }
    return { ok: false, error: "Đã xảy ra lỗi khi lưu cài đặt." };
  }
}

export async function getBlockedUsersAction(): Promise<
  SettingsActionResult<PublicProfile[]>
> {
  try {
    const { supabase, user } = await requireAuthenticatedUser();
    const { data, error } = await supabase
      .from("blocks")
      .select(
        "blocked_id, profiles!blocks_blocked_id_fkey(id, username, display_name, avatar_url, bio)",
      )
      .eq("blocker_id", user.id)
      .order("created_at", { ascending: false });

    if (error) {
      return { ok: false, error: "Không thể tải danh sách đã chặn." };
    }

    const blocked: PublicProfile[] = [];
    for (const row of data ?? []) {
      const profile = row.profiles;
      if (!profile) {
        continue;
      }
      blocked.push({
        id: profile.id,
        username: profile.username,
        displayName: profile.display_name,
        avatarUrl: profile.avatar_url,
        bio: profile.bio,
        lastActiveAt: null,
      });
    }

    return { ok: true, data: blocked };
  } catch (error) {
    if (error instanceof UnauthorizedError) {
      return { ok: false, error: error.message };
    }
    return { ok: false, error: "Không thể tải danh sách đã chặn." };
  }
}
