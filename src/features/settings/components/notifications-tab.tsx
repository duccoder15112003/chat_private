// SPDX-License-Identifier: MIT
"use client";

import * as React from "react";
import { Bell, BellOff, Volume2 } from "lucide-react";
import { toast } from "sonner";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { updatePreferencesAction } from "@/features/settings/actions";
import { usePushSubscription } from "@/features/settings/hooks/use-push-subscription";
import type { NotificationPreferences } from "@/types/domain";

interface NotificationsTabProps {
  preferences: NotificationPreferences;
  onPreferencesUpdated: (prefs: NotificationPreferences) => void;
}

export function NotificationsTab({
  preferences,
  onPreferencesUpdated,
}: NotificationsTabProps) {
  const push = usePushSubscription();
  const [isUpdating, setIsUpdating] = React.useState(false);

  const handleTogglePreference = async (
    key: "soundEnabled" | "doNotDisturb",
    value: boolean,
  ) => {
    setIsUpdating(true);
    const res = await updatePreferencesAction({ [key]: value });
    setIsUpdating(false);
    if (!res.ok || !res.data) {
      toast.error(res.error ?? "Không thể cập nhật cài đặt thông báo.");
      return;
    }
    onPreferencesUpdated(res.data);
  };

  const handleToggleBrowserNotifications = async (checked: boolean) => {
    setIsUpdating(true);
    try {
      if (checked) {
        await push.subscribe();
      } else {
        await push.unsubscribe();
      }
      const res = await updatePreferencesAction({ browserNotifications: checked });
      if (res.ok && res.data) {
        onPreferencesUpdated(res.data);
      }
      toast.success(
        checked
          ? "Đã bật thông báo đẩy trên trình duyệt."
          : "Đã tắt thông báo trên trình duyệt.",
      );
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Không thể thay đổi cài đặt thông báo trình duyệt.",
      );
    } finally {
      setIsUpdating(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <Volume2 className="mt-0.5 size-4 text-muted-foreground" aria-hidden="true" />
          <div>
            <Label htmlFor="pref-sound" className="text-sm font-medium">
              Âm thanh thông báo
            </Label>
            <p className="text-xs text-muted-foreground">
              Phát âm thanh nhẹ khi có tin nhắn mới.
            </p>
          </div>
        </div>
        <Switch
          id="pref-sound"
          disabled={isUpdating}
          checked={preferences.soundEnabled}
          onCheckedChange={(checked) =>
            void handleTogglePreference("soundEnabled", checked)
          }
        />
      </div>

      <div className="flex items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <Bell className="mt-0.5 size-4 text-muted-foreground" aria-hidden="true" />
          <div>
            <Label htmlFor="pref-browser-push" className="text-sm font-medium">
              Thông báo trên trình duyệt
            </Label>
            <p className="text-xs text-muted-foreground">
              {push.isSupported
                ? "Nhận thông báo đẩy ngay cả khi bạn đang thu nhỏ hoặc đóng tab."
                : "Trình duyệt hiện tại không hỗ trợ Web Push."}
            </p>
          </div>
        </div>
        <Switch
          id="pref-browser-push"
          disabled={!push.isSupported || push.isLoading || isUpdating}
          checked={preferences.browserNotifications && push.isSubscribed}
          onCheckedChange={(checked) => void handleToggleBrowserNotifications(checked)}
        />
      </div>

      <div className="flex items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <BellOff className="mt-0.5 size-4 text-muted-foreground" aria-hidden="true" />
          <div>
            <Label htmlFor="pref-dnd" className="text-sm font-medium">
              Không làm phiền
            </Label>
            <p className="text-xs text-muted-foreground">
              Tạm tắt toàn bộ âm thanh và thông báo đẩy cho tin nhắn và cuộc gọi.
            </p>
          </div>
        </div>
        <Switch
          id="pref-dnd"
          disabled={isUpdating}
          checked={preferences.doNotDisturb}
          onCheckedChange={(checked) =>
            void handleTogglePreference("doNotDisturb", checked)
          }
        />
      </div>
    </div>
  );
}
