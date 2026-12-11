// SPDX-License-Identifier: MIT
"use client";

import * as React from "react";
import { Monitor, Moon, Sun } from "lucide-react";
import { toast } from "sonner";
import { useTheme } from "@/components/providers";
import { updatePreferencesAction } from "@/features/settings/actions";
import { cn } from "@/lib/utils";
import type { DarkModePreference, NotificationPreferences } from "@/types/domain";

interface AppearanceTabProps {
  preferences: NotificationPreferences;
  onPreferencesUpdated: (prefs: NotificationPreferences) => void;
}

const THEME_OPTIONS: readonly {
  value: DarkModePreference;
  label: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  {
    value: "off",
    label: "Tắt (Chế độ sáng)",
    description: "Nền sáng rõ nét phù hợp ban ngày",
    icon: Sun,
  },
  {
    value: "on",
    label: "Bật (Chế độ tối)",
    description: "Nền tối dịu mắt vào ban đêm",
    icon: Moon,
  },
  {
    value: "auto",
    label: "Tự động (Theo hệ thống)",
    description: "Đồng bộ theo cài đặt sáng/tối của thiết bị",
    icon: Monitor,
  },
];

export function AppearanceTab({ preferences, onPreferencesUpdated }: AppearanceTabProps) {
  const { mode, setMode } = useTheme();
  const currentMode = preferences.darkMode ?? mode;

  const handleSelectMode = async (nextMode: DarkModePreference) => {
    setMode(nextMode);
    const res = await updatePreferencesAction({ darkMode: nextMode });
    if (!res.ok || !res.data) {
      toast.error(res.error ?? "Không thể lưu chế độ giao diện.");
      return;
    }
    onPreferencesUpdated(res.data);
  };

  return (
    <div className="space-y-3" role="radiogroup" aria-label="Chế độ giao diện tối">
      {THEME_OPTIONS.map((option) => {
        const Icon = option.icon;
        const selected = currentMode === option.value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={() => void handleSelectMode(option.value)}
            className={cn(
              "flex min-h-14 w-full items-center gap-3 rounded-xl border p-3.5 text-left transition-colors",
              selected
                ? "border-primary bg-primary/10 text-foreground"
                : "border-border bg-card text-foreground hover:bg-muted",
            )}
          >
            <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-muted">
              <Icon className="size-5 text-primary" aria-hidden="true" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold">{option.label}</p>
              <p className="text-xs text-muted-foreground">{option.description}</p>
            </div>
          </button>
        );
      })}
    </div>
  );
}
