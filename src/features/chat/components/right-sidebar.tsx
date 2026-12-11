// SPDX-License-Identifier: MIT
"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Bell,
  BellOff,
  Camera,
  ChevronDown,
  ChevronRight,
  Flag,
  FolderOpen,
  LogOut,
  Palette,
  Pin,
  Search,
  ShieldAlert,
  Smile,
  Trash2,
  User,
  Users,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import {
  leaveGroupThread,
  updateThreadCustomization,
  updateThreadMemberSettings,
} from "@/features/chat/api/mutations";
import {
  getActiveStatusLabel,
  getOtherDirectMember,
  getThreadAvatarUrl,
  getThreadDisplayName,
  isThreadMutedNow,
  THREAD_THEMES,
} from "@/features/chat/utils/format";
import { uploadFileToCloudinary } from "@/features/chat/utils/upload";
import { blockUserAction } from "@/features/contacts/actions";
import { FriendActionButton } from "@/features/contacts/components/friend-action-button";
import { useFriendsOverview } from "@/features/contacts/hooks/use-friends-overview";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import { getInitials } from "@/lib/utils";
import type {
  AttachmentDTO,
  MessageItem,
  PublicProfile,
  ThemeId,
  ThreadSummary,
} from "@/types/domain";
import { EmojiPickerPanel } from "./emoji-picker-popover";
import { MediaLinksPanel } from "./media-links-panel";
import { MembersSection } from "./members-section";
import { MuteDialog } from "./mute-dialog";
import { NicknamesDialog } from "./nicknames-dialog";
import { ProfileModal } from "./profile-modal";
import { ReportDialog } from "./report-dialog";
import { ThreadSearchPanel } from "./thread-search-panel";

type SubPanel = "main" | "search" | "media";

interface RightSidebarProps {
  thread: ThreadSummary;
  currentUserId: string;
  pinnedMessages: MessageItem[];
  onlineUserIds: Set<string>;
  viewerActiveStatusEnabled: boolean;
  onClose: () => void;
  onRefreshThread: () => Promise<void>;
  onSelectPinnedMessage: (messageId: string) => void;
  onOpenLightbox: (attachment: AttachmentDTO) => void;
}

function CollapsibleSection({
  title,
  defaultOpen = false,
  children,
}: {
  title: string;
  defaultOpen?: boolean;
  children: React.ReactNode;
}) {
  const [open, setOpen] = React.useState(defaultOpen);
  return (
    <div className="border-b border-border py-2">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="flex min-h-11 w-full items-center justify-between rounded-xl px-2 py-2 text-left text-sm font-semibold text-foreground hover:bg-muted/70"
      >
        <span>{title}</span>
        {open ? (
          <ChevronDown className="size-4 text-muted-foreground" aria-hidden="true" />
        ) : (
          <ChevronRight className="size-4 text-muted-foreground" aria-hidden="true" />
        )}
      </button>
      {open ? <div className="px-2 pt-1 pb-2">{children}</div> : null}
    </div>
  );
}

export function RightSidebar({
  thread,
  currentUserId,
  pinnedMessages,
  onlineUserIds,
  viewerActiveStatusEnabled,
  onClose,
  onRefreshThread,
  onSelectPinnedMessage,
  onOpenLightbox,
}: RightSidebarProps) {
  const router = useRouter();
  const supabase = React.useMemo(() => createBrowserSupabaseClient(), []);
  const { getRelationship, refetchOverview } = useFriendsOverview(currentUserId);
  const [subPanel, setSubPanel] = React.useState<SubPanel>("main");
  const [muteOpen, setMuteOpen] = React.useState(false);
  const [nicknamesOpen, setNicknamesOpen] = React.useState(false);
  const [reportOpen, setReportOpen] = React.useState(false);
  const [profileModalUser, setProfileModalUser] = React.useState<PublicProfile | null>(
    null,
  );
  const [emojiDialogOpen, setEmojiDialogOpen] = React.useState(false);
  const [groupEditOpen, setGroupEditOpen] = React.useState(false);
  const [groupTitleDraft, setGroupTitleDraft] = React.useState(thread.title ?? "");
  const [isSavingGroup, setIsSavingGroup] = React.useState(false);
  const groupAvatarInputRef = React.useRef<HTMLInputElement>(null);

  const isGroup = thread.type === "group";
  const myMember = thread.members.find((m) => m.userId === currentUserId);
  const isAdmin = isGroup && myMember?.role === "admin";
  const otherDirect = getOtherDirectMember(thread, currentUserId);
  const title = getThreadDisplayName(thread, currentUserId);
  const avatarUrl = getThreadAvatarUrl(thread, currentUserId);
  const isMuted = isThreadMutedNow(thread.settings?.isMuted, thread.settings?.muteUntil);
  const readReceiptsEnabled = thread.settings?.readReceiptsEnabled ?? true;

  const activeText =
    !isGroup && otherDirect
      ? getActiveStatusLabel(
          otherDirect.profile,
          onlineUserIds,
          viewerActiveStatusEnabled,
        )
      : isGroup
        ? `${thread.members.filter((m) => m.leftAt === null).length} thành viên`
        : "";

  if (subPanel === "search") {
    return (
      <ThreadSearchPanel
        threadId={thread.id}
        onBack={() => setSubPanel("main")}
        onSelectMessage={(msgId) => {
          onSelectPinnedMessage(msgId);
          setSubPanel("main");
        }}
      />
    );
  }

  if (subPanel === "media") {
    return (
      <MediaLinksPanel
        threadId={thread.id}
        onBack={() => setSubPanel("main")}
        onOpenLightbox={onOpenLightbox}
      />
    );
  }

  const handleToggleMute = async () => {
    if (!isMuted) {
      setMuteOpen(true);
      return;
    }
    try {
      await updateThreadMemberSettings({
        supabase,
        threadId: thread.id,
        userId: currentUserId,
        patch: { is_muted: false, mute_until: null },
      });
      await onRefreshThread();
      toast.success("Đã bật lại thông báo.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Không thể bật thông báo.");
    }
  };

  const handleThemeChange = async (themeId: ThemeId) => {
    try {
      await updateThreadCustomization({
        supabase,
        threadId: thread.id,
        patch: { theme_id: themeId },
      });
      await onRefreshThread();
      toast.success("Đã đổi chủ đề đoạn chat.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Không thể đổi chủ đề.");
    }
  };

  const handleCustomEmojiSelect = async (emoji: string) => {
    try {
      await updateThreadCustomization({
        supabase,
        threadId: thread.id,
        patch: { custom_emoji: emoji },
      });
      await onRefreshThread();
      setEmojiDialogOpen(false);
      toast.success("Đã đổi biểu tượng cảm xúc nhanh.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Không thể đổi emoji nhanh.");
    }
  };

  const handleGroupAvatarUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    try {
      const res = await uploadFileToCloudinary({ file, kind: "avatar" });
      if ("avatarUrl" in res) {
        await updateThreadCustomization({
          supabase,
          threadId: thread.id,
          patch: { avatar_url: res.avatarUrl },
        });
        await onRefreshThread();
        toast.success("Đã cập nhật ảnh nhóm.");
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Không thể tải ảnh nhóm lên.");
    }
  };

  const handleSaveGroupTitle = async (event: React.FormEvent) => {
    event.preventDefault();
    setIsSavingGroup(true);
    try {
      await updateThreadCustomization({
        supabase,
        threadId: thread.id,
        patch: { title: groupTitleDraft.trim() || null },
      });
      await onRefreshThread();
      setGroupEditOpen(false);
      toast.success("Đã đổi tên nhóm.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Không thể đổi tên nhóm.");
    } finally {
      setIsSavingGroup(false);
    }
  };

  const handleToggleReadReceipts = async (checked: boolean) => {
    try {
      await updateThreadMemberSettings({
        supabase,
        threadId: thread.id,
        userId: currentUserId,
        patch: { read_receipts_enabled: checked },
      });
      await onRefreshThread();
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Không thể cập nhật cài đặt thông báo đã xem.",
      );
    }
  };

  const handleLeaveGroup = async () => {
    try {
      await leaveGroupThread({ supabase, threadId: thread.id, userId: currentUserId });
      await onRefreshThread();
      toast.success("Đã rời khỏi nhóm.");
      router.push("/chat");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Không thể rời nhóm.");
    }
  };

  const handleBlockDirect = async () => {
    if (!otherDirect) return;
    const res = await blockUserAction(otherDirect.userId);
    if (!res.ok) {
      toast.error(res.error ?? "Không thể chặn người dùng.");
      return;
    }
    toast.success(`Đã chặn ${otherDirect.profile.displayName}.`);
    await onRefreshThread();
  };

  const handleClearChat = async () => {
    try {
      await updateThreadMemberSettings({
        supabase,
        threadId: thread.id,
        userId: currentUserId,
        patch: { cleared_at: new Date().toISOString() },
      });
      await onRefreshThread();
      toast.success("Đã xóa lịch sử trò chuyện ở phía bạn.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Không thể xóa đoạn chat.");
    }
  };

  return (
    <aside
      aria-label="Thông tin cuộc trò chuyện"
      className="flex h-full w-full flex-col border-l border-border bg-card"
    >
      <div className="flex items-center justify-between border-b border-border px-3 py-2.5 lg:justify-end">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={onClose}
          className="md:hidden"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          <span>Quay lại</span>
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label="Đóng thông tin đoạn chat"
          onClick={onClose}
          className="hidden md:inline-flex"
        >
          <X className="size-4" aria-hidden="true" />
        </Button>
      </div>

      <div className="flex-1 overflow-y-auto px-3 pb-6">
        <div className="flex flex-col items-center py-5 text-center">
          <Avatar className="size-18">
            <AvatarImage src={avatarUrl ?? undefined} alt={title} />
            <AvatarFallback className="text-lg">{getInitials(title)}</AvatarFallback>
          </Avatar>
          <h2 className="mt-3 text-base font-bold text-foreground">{title}</h2>
          {activeText ? (
            <p className="mt-0.5 text-xs text-muted-foreground">{activeText}</p>
          ) : null}

          {!isGroup && otherDirect ? (
            <div className="mt-3">
              <FriendActionButton
                targetUserId={otherDirect.userId}
                targetDisplayName={otherDirect.profile.displayName}
                status={getRelationship(otherDirect.userId)}
                allowUnfriend
                compact
                onChanged={async () => {
                  await Promise.all([refetchOverview(), onRefreshThread()]);
                }}
              />
            </div>
          ) : null}

          <div className="mt-4 flex items-center justify-center gap-4">
            <button
              type="button"
              onClick={() => void handleToggleMute()}
              className="flex flex-col items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
            >
              <span className="flex size-10 items-center justify-center rounded-full bg-muted">
                {isMuted ? (
                  <Bell className="size-4" aria-hidden="true" />
                ) : (
                  <BellOff className="size-4" aria-hidden="true" />
                )}
              </span>
              <span>{isMuted ? "Bật TB" : "Tắt TB"}</span>
            </button>

            <button
              type="button"
              onClick={() => setSubPanel("search")}
              className="flex flex-col items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
            >
              <span className="flex size-10 items-center justify-center rounded-full bg-muted">
                <Search className="size-4" aria-hidden="true" />
              </span>
              <span>Tìm kiếm</span>
            </button>

            {!isGroup && otherDirect ? (
              <button
                type="button"
                onClick={() => setProfileModalUser(otherDirect.profile)}
                className="flex flex-col items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
              >
                <span className="flex size-10 items-center justify-center rounded-full bg-muted">
                  <User className="size-4" aria-hidden="true" />
                </span>
                <span>Hồ sơ</span>
              </button>
            ) : null}
          </div>
        </div>

        <CollapsibleSection title="Thông tin đoạn chat" defaultOpen>
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
              <Pin className="size-3.5" aria-hidden="true" />
              <span>Tin nhắn đã ghim ({pinnedMessages.length})</span>
            </div>
            {pinnedMessages.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                Chưa có tin nhắn nào được ghim.
              </p>
            ) : (
              <ul className="space-y-1.5">
                {pinnedMessages.map((msg) => (
                  <li key={msg.id}>
                    <button
                      type="button"
                      onClick={() => onSelectPinnedMessage(msg.id)}
                      className="w-full rounded-xl border border-border bg-background p-2 text-left text-xs hover:bg-muted"
                    >
                      <p className="truncate font-medium text-foreground">
                        {msg.content || "Tệp đính kèm"}
                      </p>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </CollapsibleSection>

        <CollapsibleSection title="Tùy chỉnh đoạn chat">
          <div className="space-y-3">
            <div>
              <p className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                <Palette className="size-3.5" aria-hidden="true" />
                <span>Chủ đề</span>
              </p>
              <div className="grid grid-cols-3 gap-1.5">
                {THREAD_THEMES.map((theme) => (
                  <button
                    key={theme.id}
                    type="button"
                    onClick={() => void handleThemeChange(theme.id)}
                    className={`flex items-center gap-1.5 rounded-lg border px-2 py-1.5 text-xs ${
                      thread.themeId === theme.id
                        ? "border-primary bg-primary/10 font-semibold"
                        : "border-border hover:bg-muted"
                    }`}
                  >
                    <span
                      className="size-3 shrink-0 rounded-full"
                      style={{ backgroundColor: theme.swatchHex }}
                      aria-hidden="true"
                    />
                    <span className="truncate">{theme.label}</span>
                  </button>
                ))}
              </div>
            </div>

            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setEmojiDialogOpen(true)}
              className="w-full justify-start"
            >
              <Smile className="size-4" aria-hidden="true" />
              <span>Đổi emoji nhanh ({thread.customEmoji})</span>
            </Button>

            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setNicknamesOpen(true)}
              className="w-full justify-start"
            >
              <Users className="size-4" aria-hidden="true" />
              <span>Chỉnh sửa biệt danh</span>
            </Button>

            {isAdmin ? (
              <>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setGroupTitleDraft(thread.title ?? "");
                    setGroupEditOpen(true);
                  }}
                  className="w-full justify-start"
                >
                  <Users className="size-4" aria-hidden="true" />
                  <span>Đổi tên nhóm</span>
                </Button>
                <input
                  ref={groupAvatarInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/avif"
                  className="sr-only"
                  aria-label="Chọn ảnh đại diện nhóm"
                  onChange={handleGroupAvatarUpload}
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => groupAvatarInputRef.current?.click()}
                  className="w-full justify-start"
                >
                  <Camera className="size-4" aria-hidden="true" />
                  <span>Thay đổi ảnh nhóm</span>
                </Button>
              </>
            ) : null}
          </div>
        </CollapsibleSection>

        {isGroup ? (
          <CollapsibleSection title="Thành viên">
            <MembersSection
              thread={thread}
              currentUserId={currentUserId}
              isAdmin={isAdmin}
              onUpdated={onRefreshThread}
              onOpenProfile={(p) => setProfileModalUser(p)}
            />
          </CollapsibleSection>
        ) : null}

        <div className="border-b border-border py-2">
          <button
            type="button"
            onClick={() => setSubPanel("media")}
            className="flex min-h-11 w-full items-center justify-between rounded-xl px-2 py-2 text-left text-sm font-semibold text-foreground hover:bg-muted/70"
          >
            <span className="flex items-center gap-2">
              <FolderOpen className="size-4 text-muted-foreground" aria-hidden="true" />
              <span>File phương tiện, file và liên kết</span>
            </span>
            <ChevronRight className="size-4 text-muted-foreground" aria-hidden="true" />
          </button>
        </div>

        <CollapsibleSection title="Quyền riêng tư và hỗ trợ">
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2 px-2 py-1.5">
              <span className="text-xs font-medium text-foreground">
                Thông báo đã xem
              </span>
              <Switch
                aria-label="Bật hoặc tắt thông báo đã xem"
                checked={readReceiptsEnabled}
                onCheckedChange={(checked) => void handleToggleReadReceipts(checked)}
              />
            </div>

            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => void handleToggleMute()}
              className="w-full justify-start"
            >
              {isMuted ? (
                <>
                  <Bell className="size-4" aria-hidden="true" />
                  <span>Bật thông báo</span>
                </>
              ) : (
                <>
                  <BellOff className="size-4" aria-hidden="true" />
                  <span>Tắt thông báo</span>
                </>
              )}
            </Button>

            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setReportOpen(true)}
              className="w-full justify-start text-destructive hover:text-destructive"
            >
              <Flag className="size-4" aria-hidden="true" />
              <span>Báo cáo</span>
            </Button>

            {isGroup ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => void handleLeaveGroup()}
                className="w-full justify-start text-destructive hover:text-destructive"
              >
                <LogOut className="size-4" aria-hidden="true" />
                <span>Rời nhóm</span>
              </Button>
            ) : (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => void handleBlockDirect()}
                className="w-full justify-start text-destructive hover:text-destructive"
              >
                <ShieldAlert className="size-4" aria-hidden="true" />
                <span>Chặn</span>
              </Button>
            )}

            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => void handleClearChat()}
              className="w-full justify-start text-destructive hover:text-destructive"
            >
              <Trash2 className="size-4" aria-hidden="true" />
              <span>Xóa đoạn chat</span>
            </Button>
          </div>
        </CollapsibleSection>
      </div>

      <MuteDialog
        open={muteOpen}
        onOpenChange={setMuteOpen}
        threadId={thread.id}
        userId={currentUserId}
        onUpdated={onRefreshThread}
      />

      <NicknamesDialog
        open={nicknamesOpen}
        onOpenChange={setNicknamesOpen}
        threadId={thread.id}
        members={thread.members}
        onUpdated={onRefreshThread}
      />

      <ReportDialog
        open={reportOpen}
        onOpenChange={setReportOpen}
        targetType="thread"
        targetId={thread.id}
        targetLabel={title}
      />

      <ProfileModal
        open={Boolean(profileModalUser)}
        onOpenChange={(open) => {
          if (!open) setProfileModalUser(null);
        }}
        profile={profileModalUser}
        onlineUserIds={onlineUserIds}
        viewerActiveStatusEnabled={viewerActiveStatusEnabled}
        onBlocked={() => void onRefreshThread()}
      />

      <Dialog open={emojiDialogOpen} onOpenChange={setEmojiDialogOpen}>
        <DialogContent className="w-fit max-w-sm p-3">
          <DialogHeader>
            <DialogTitle className="text-sm">Chọn emoji nhanh</DialogTitle>
            <DialogDescription className="sr-only">
              Chọn biểu tượng cảm xúc mặc định cho đoạn chat
            </DialogDescription>
          </DialogHeader>
          <EmojiPickerPanel
            onSelectEmoji={(emoji) => void handleCustomEmojiSelect(emoji)}
            className="border-0 p-0 shadow-none"
          />
        </DialogContent>
      </Dialog>

      <Dialog open={groupEditOpen} onOpenChange={setGroupEditOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Đổi tên nhóm</DialogTitle>
            <DialogDescription>Nhập tên mới cho cuộc trò chuyện nhóm.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveGroupTitle} className="space-y-4">
            <Input
              value={groupTitleDraft}
              onChange={(e) => setGroupTitleDraft(e.target.value)}
              placeholder="Tên nhóm..."
              maxLength={100}
            />
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setGroupEditOpen(false)}
              >
                Hủy
              </Button>
              <Button type="submit" disabled={isSavingGroup}>
                {isSavingGroup ? "Đang lưu..." : "Lưu tên nhóm"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </aside>
  );
}
