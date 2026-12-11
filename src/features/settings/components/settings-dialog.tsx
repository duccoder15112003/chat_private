// SPDX-License-Identifier: MIT
"use client";

import * as React from "react";
import { Bell, LogOut, Palette, Shield, User } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { logoutAction } from "@/features/auth/actions";
import type { NotificationPreferences, PublicProfile } from "@/types/domain";
import { AccountTab } from "./account-tab";
import { AppearanceTab } from "./appearance-tab";
import { NotificationsTab } from "./notifications-tab";
import { PrivacyTab } from "./privacy-tab";

interface SettingsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  profile: PublicProfile;
  preferences: NotificationPreferences;
  onProfileUpdated: (profile: PublicProfile) => void;
  onPreferencesUpdated: (prefs: NotificationPreferences) => void;
}

export function SettingsDialog({
  open,
  onOpenChange,
  profile,
  preferences,
  onProfileUpdated,
  onPreferencesUpdated,
}: SettingsDialogProps) {
  const [isLoggingOut, setIsLoggingOut] = React.useState(false);

  const handleLogout = async () => {
    setIsLoggingOut(true);
    await logoutAction();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>Cài đặt</DialogTitle>
          <DialogDescription>
            Quản lý hồ sơ cá nhân, thông báo, giao diện và quyền riêng tư của bạn.
          </DialogDescription>
        </DialogHeader>

        <Tabs defaultValue="account" className="w-full">
          <TabsList className="grid w-full grid-cols-5">
            <TabsTrigger value="account" className="gap-1.5 px-2 text-xs">
              <User className="size-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Tài khoản</span>
            </TabsTrigger>
            <TabsTrigger value="notifications" className="gap-1.5 px-2 text-xs">
              <Bell className="size-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Thông báo</span>
            </TabsTrigger>
            <TabsTrigger value="appearance" className="gap-1.5 px-2 text-xs">
              <Palette className="size-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Giao diện</span>
            </TabsTrigger>
            <TabsTrigger value="privacy" className="gap-1.5 px-2 text-xs">
              <Shield className="size-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Riêng tư</span>
            </TabsTrigger>
            <TabsTrigger value="logout" className="gap-1.5 px-2 text-xs text-destructive">
              <LogOut className="size-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Đăng xuất</span>
            </TabsTrigger>
          </TabsList>

          <TabsContent value="account" className="mt-4">
            <AccountTab
              profile={profile}
              preferences={preferences}
              onProfileUpdated={onProfileUpdated}
              onPreferencesUpdated={onPreferencesUpdated}
            />
          </TabsContent>

          <TabsContent value="notifications" className="mt-4">
            <NotificationsTab
              preferences={preferences}
              onPreferencesUpdated={onPreferencesUpdated}
            />
          </TabsContent>

          <TabsContent value="appearance" className="mt-4">
            <AppearanceTab
              preferences={preferences}
              onPreferencesUpdated={onPreferencesUpdated}
            />
          </TabsContent>

          <TabsContent value="privacy" className="mt-4">
            <PrivacyTab />
          </TabsContent>

          <TabsContent value="logout" className="mt-4">
            <div className="space-y-4 rounded-xl border border-border bg-muted/30 p-4">
              <p className="text-sm text-foreground">
                Bạn có chắc chắn muốn đăng xuất khỏi tài khoản trên thiết bị này không?
              </p>
              <Button
                variant="destructive"
                disabled={isLoggingOut}
                onClick={() => void handleLogout()}
              >
                <LogOut className="size-4" aria-hidden="true" />
                <span>{isLoggingOut ? "Đang đăng xuất..." : "Đăng xuất ngay"}</span>
              </Button>
            </div>
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}
