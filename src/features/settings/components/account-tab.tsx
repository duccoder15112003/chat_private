// SPDX-License-Identifier: MIT
"use client";

import * as React from "react";
import { Camera, KeyRound, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { uploadFileToCloudinary } from "@/features/chat/utils/upload";
import {
  changePasswordAction,
  updatePreferencesAction,
  updateProfileAction,
} from "@/features/settings/actions";
import { getInitials } from "@/lib/utils";
import type { NotificationPreferences, PublicProfile } from "@/types/domain";

interface AccountTabProps {
  profile: PublicProfile;
  preferences: NotificationPreferences;
  onProfileUpdated: (profile: PublicProfile) => void;
  onPreferencesUpdated: (prefs: NotificationPreferences) => void;
}

export function AccountTab({
  profile,
  preferences,
  onProfileUpdated,
  onPreferencesUpdated,
}: AccountTabProps) {
  const [displayName, setDisplayName] = React.useState(profile.displayName);
  const [username, setUsername] = React.useState(profile.username);
  const [bio, setBio] = React.useState(profile.bio ?? "");
  const [avatarUrl, setAvatarUrl] = React.useState<string | null>(profile.avatarUrl);
  const [isUploadingAvatar, setIsUploadingAvatar] = React.useState(false);
  const [isSavingProfile, setIsSavingProfile] = React.useState(false);

  const [newPassword, setNewPassword] = React.useState("");
  const [confirmPassword, setConfirmPassword] = React.useState("");
  const [isSavingPassword, setIsSavingPassword] = React.useState(false);

  const fileInputRef = React.useRef<HTMLInputElement>(null);

  const handleAvatarChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) {
      return;
    }

    setIsUploadingAvatar(true);
    try {
      const result = await uploadFileToCloudinary({ file, kind: "avatar" });
      if ("avatarUrl" in result) {
        setAvatarUrl(result.avatarUrl);
        const saved = await updateProfileAction({
          displayName,
          username,
          bio,
          avatarUrl: result.avatarUrl,
        });
        if (saved.ok && saved.data) {
          onProfileUpdated(saved.data);
          toast.success("Đã cập nhật ảnh đại diện.");
        } else {
          toast.error(saved.error ?? "Không thể lưu ảnh đại diện.");
        }
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Tải ảnh đại diện thất bại.");
    } finally {
      setIsUploadingAvatar(false);
    }
  };

  const handleSaveProfile = async (event: React.FormEvent) => {
    event.preventDefault();
    setIsSavingProfile(true);
    const res = await updateProfileAction({
      displayName,
      username,
      bio,
      avatarUrl,
    });
    setIsSavingProfile(false);
    if (!res.ok || !res.data) {
      toast.error(res.error ?? "Không thể lưu thông tin hồ sơ.");
      return;
    }
    onProfileUpdated(res.data);
    toast.success("Đã lưu thông tin hồ sơ.");
  };

  const handleChangePassword = async (event: React.FormEvent) => {
    event.preventDefault();
    setIsSavingPassword(true);
    const res = await changePasswordAction({ newPassword, confirmPassword });
    setIsSavingPassword(false);
    if (!res.ok) {
      toast.error(res.error ?? "Không thể đổi mật khẩu.");
      return;
    }
    setNewPassword("");
    setConfirmPassword("");
    toast.success("Đã đổi mật khẩu thành công.");
  };

  const handleToggleActiveStatus = async (checked: boolean) => {
    const res = await updatePreferencesAction({ activeStatusEnabled: checked });
    if (!res.ok || !res.data) {
      toast.error(res.error ?? "Không thể cập nhật trạng thái hoạt động.");
      return;
    }
    onPreferencesUpdated(res.data);
    toast.success(
      checked ? "Đã bật trạng thái hoạt động." : "Đã tắt trạng thái hoạt động.",
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4">
        <div className="relative">
          <Avatar className="size-16">
            <AvatarImage src={avatarUrl ?? undefined} alt={displayName} />
            <AvatarFallback>{getInitials(displayName)}</AvatarFallback>
          </Avatar>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/avif"
            className="sr-only"
            aria-label="Chọn ảnh đại diện mới"
            onChange={handleAvatarChange}
          />
          <Button
            type="button"
            variant="secondary"
            size="icon-sm"
            disabled={isUploadingAvatar}
            aria-label="Đổi ảnh đại diện"
            onClick={() => fileInputRef.current?.click()}
            className="absolute -right-1 -bottom-1 rounded-full border border-border shadow-sm"
          >
            {isUploadingAvatar ? (
              <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Camera className="size-3.5" aria-hidden="true" />
            )}
          </Button>
        </div>
        <div className="min-w-0">
          <p className="truncate text-base font-semibold text-foreground">
            {displayName}
          </p>
          <p className="truncate text-xs text-muted-foreground">@{username}</p>
        </div>
      </div>

      <form onSubmit={handleSaveProfile} className="space-y-3">
        <div className="space-y-1.5">
          <Label htmlFor="settings-display-name">Tên hiển thị</Label>
          <Input
            id="settings-display-name"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            maxLength={80}
            required
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="settings-username">Tên người dùng (username)</Label>
          <Input
            id="settings-username"
            value={username}
            onChange={(e) => setUsername(e.target.value.toLowerCase())}
            maxLength={30}
            required
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="settings-bio">Giới thiệu</Label>
          <Textarea
            id="settings-bio"
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            maxLength={200}
            rows={2}
            placeholder="Giới thiệu ngắn về bạn..."
          />
        </div>
        <Button type="submit" disabled={isSavingProfile}>
          {isSavingProfile ? "Đang lưu..." : "Lưu hồ sơ"}
        </Button>
      </form>

      <Separator />

      <div className="flex items-center justify-between gap-4">
        <div>
          <Label htmlFor="active-status-switch" className="text-sm font-medium">
            Hiển thị trạng thái hoạt động
          </Label>
          <p className="text-xs text-muted-foreground">
            Cho phép người khác thấy khi bạn đang trực tuyến hoặc hoạt động gần đây.
          </p>
        </div>
        <Switch
          id="active-status-switch"
          checked={preferences.activeStatusEnabled}
          onCheckedChange={(checked) => void handleToggleActiveStatus(checked)}
        />
      </div>

      <Separator />

      <form onSubmit={handleChangePassword} className="space-y-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
          <KeyRound className="size-4 text-muted-foreground" aria-hidden="true" />
          <span>Đổi mật khẩu</span>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="settings-new-password">Mật khẩu mới</Label>
          <Input
            id="settings-new-password"
            type="password"
            autoComplete="new-password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder="Ít nhất 8 ký tự"
            minLength={8}
            required
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="settings-confirm-password">Xác nhận mật khẩu mới</Label>
          <Input
            id="settings-confirm-password"
            type="password"
            autoComplete="new-password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            minLength={8}
            required
          />
        </div>
        <Button type="submit" variant="outline" disabled={isSavingPassword}>
          {isSavingPassword ? "Đang cập nhật..." : "Cập nhật mật khẩu"}
        </Button>
      </form>
    </div>
  );
}
