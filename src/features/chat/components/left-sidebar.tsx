// SPDX-License-Identifier: MIT
"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Archive,
  ArrowLeft,
  HelpCircle,
  Inbox,
  LogOut,
  MessageSquarePlus,
  MoreHorizontal,
  Search,
  Settings,
  SquarePen,
  UserPlus,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { logoutAction } from "@/features/auth/actions";
import { searchMessagesAcrossThreads } from "@/features/chat/api/queries";
import { useChatShell } from "@/features/chat/hooks/use-chat-shell";
import { getThreadDisplayName } from "@/features/chat/utils/format";
import { searchUsersAction, startDirectChatAction } from "@/features/contacts/actions";
import { FriendActionButton } from "@/features/contacts/components/friend-action-button";
import { useFriendsOverview } from "@/features/contacts/hooks/use-friends-overview";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import { formatRelativeTimeVi, getInitials } from "@/lib/utils";
import type { PublicProfile, ThreadSummary } from "@/types/domain";
import { MuteDialog } from "./mute-dialog";
import { ProfileModal } from "./profile-modal";
import { ReportDialog } from "./report-dialog";
import { ThreadListItem } from "./thread-list-item";

type FilterTab = "all" | "unread" | "group";

export function LeftSidebar() {
  const router = useRouter();
  const supabase = React.useMemo(() => createBrowserSupabaseClient(), []);
  const {
    currentUser,
    preferences,
    threads,
    refetchThreads,
    activeThreadId,
    leftViewMode,
    setLeftViewMode,
    setSettingsOpen,
    setHelpOpen,
    onlineUserIds,
  } = useChatShell();
  const { incomingCount, getRelationship, refetchOverview } = useFriendsOverview(
    currentUser.id,
  );

  const [filterTab, setFilterTab] = React.useState<FilterTab>("all");
  const [searchQuery, setSearchQuery] = React.useState("");
  const [searchedUsers, setSearchedUsers] = React.useState<PublicProfile[]>([]);
  const [searchedMessages, setSearchedMessages] = React.useState<
    { id: string; threadId: string; content: string; createdAt: string }[]
  >([]);
  const [isSearchingRemote, setIsSearchingRemote] = React.useState(false);

  const [muteThreadId, setMuteThreadId] = React.useState<string | null>(null);
  const [reportThread, setReportThread] = React.useState<ThreadSummary | null>(null);
  const [profileModalUser, setProfileModalUser] = React.useState<PublicProfile | null>(
    null,
  );

  const threadIds = React.useMemo(() => threads.map((t) => t.id), [threads]);

  React.useEffect(() => {
    const trimmed = searchQuery.trim();
    if (trimmed.length < 2) {
      return;
    }

    const timer = window.setTimeout(async () => {
      setIsSearchingRemote(true);
      const [usersRes, msgsRes] = await Promise.all([
        searchUsersAction(trimmed),
        searchMessagesAcrossThreads(supabase, threadIds, trimmed),
      ]);
      setIsSearchingRemote(false);
      setSearchedUsers(usersRes.ok ? (usersRes.data ?? []) : []);
      setSearchedMessages(msgsRes);
    }, 320);

    return () => window.clearTimeout(timer);
  }, [searchQuery, supabase, threadIds]);

  const displayedSearchedUsers = searchQuery.trim().length >= 2 ? searchedUsers : [];
  const displayedSearchedMessages =
    searchQuery.trim().length >= 2 ? searchedMessages : [];

  const pendingCount = React.useMemo(
    () =>
      threads.filter((t) => {
        const me = t.members.find((m) => m.userId === currentUser.id);
        return me?.requestStatus === "pending";
      }).length,
    [threads, currentUser.id],
  );

  const visibleThreads = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    return threads.filter((thread) => {
      const me = thread.members.find((m) => m.userId === currentUser.id);
      const isPending = me?.requestStatus === "pending";
      const isArchived = Boolean(thread.settings?.isArchived);

      if (leftViewMode === "requests") {
        if (!isPending) return false;
      } else if (leftViewMode === "archived") {
        if (!isArchived || isPending) return false;
      } else {
        if (isPending || isArchived) return false;
      }

      if (filterTab === "unread" && thread.unreadCount === 0) {
        return false;
      }
      if (filterTab === "group" && thread.type !== "group") {
        return false;
      }

      if (q) {
        const title = getThreadDisplayName(thread, currentUser.id).toLowerCase();
        return title.includes(q);
      }

      return true;
    });
  }, [threads, currentUser.id, leftViewMode, filterTab, searchQuery]);

  const handleOpenUserChat = async (targetUserId: string) => {
    const res = await startDirectChatAction(targetUserId);
    if (!res.ok || !res.data) {
      toast.error(res.error ?? "Không thể mở cuộc trò chuyện.");
      return;
    }
    setSearchQuery("");
    router.push(`/chat/${res.data.threadId}`);
  };

  return (
    <aside
      aria-label="Danh sách cuộc trò chuyện"
      className="flex h-full w-full flex-col border-r border-border bg-card"
    >
      <div className="flex items-center justify-between gap-2 px-4 pt-3.5 pb-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            aria-label="Mở hồ sơ và cài đặt cá nhân"
            className="relative rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            <Avatar className="size-9">
              <AvatarImage
                src={currentUser.avatarUrl ?? undefined}
                alt={currentUser.displayName}
              />
              <AvatarFallback>{getInitials(currentUser.displayName)}</AvatarFallback>
            </Avatar>
          </button>
          <h1 className="truncate text-xl font-bold text-foreground">
            {leftViewMode === "requests"
              ? "Tin nhắn đang chờ"
              : leftViewMode === "archived"
                ? "Đã lưu trữ"
                : "Đoạn chat"}
          </h1>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <Button
            variant="ghost"
            size="icon-sm"
            asChild
            aria-label={
              incomingCount > 0
                ? `Bạn bè (${incomingCount} lời mời kết bạn)`
                : "Bạn bè và tìm kiếm kết bạn"
            }
            className="relative"
          >
            <Link href="/contacts">
              <UserPlus className="size-4" aria-hidden="true" />
              {incomingCount > 0 ? (
                <span className="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-semibold text-destructive-foreground">
                  {incomingCount > 9 ? "9+" : incomingCount}
                </span>
              ) : null}
            </Link>
          </Button>

          <Button variant="ghost" size="icon-sm" asChild aria-label="Tin nhắn mới">
            <Link href="/chat/new">
              <SquarePen className="size-4" aria-hidden="true" />
            </Link>
          </Button>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon-sm" aria-label="Menu tùy chọn">
                <MoreHorizontal className="size-4" aria-hidden="true" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={() => router.push("/contacts")}>
                <Users aria-hidden="true" />
                <span>Bạn bè{incomingCount > 0 ? ` (${incomingCount})` : ""}</span>
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => setLeftViewMode("requests")}>
                <Inbox aria-hidden="true" />
                <span>
                  Tin nhắn đang chờ{pendingCount > 0 ? ` (${pendingCount})` : ""}
                </span>
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => setLeftViewMode("archived")}>
                <Archive aria-hidden="true" />
                <span>Đoạn chat đã lưu trữ</span>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={() => setSettingsOpen(true)}>
                <Settings aria-hidden="true" />
                <span>Cài đặt</span>
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => setHelpOpen(true)}>
                <HelpCircle aria-hidden="true" />
                <span>Trợ giúp</span>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem destructive onSelect={() => void logoutAction()}>
                <LogOut aria-hidden="true" />
                <span>Đăng xuất</span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {leftViewMode !== "inbox" ? (
        <div className="px-4 pb-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setLeftViewMode("inbox")}
            className="h-9 px-2 text-xs text-primary"
          >
            <ArrowLeft className="size-3.5" aria-hidden="true" />
            <span>Quay lại hộp thư chính</span>
          </Button>
        </div>
      ) : null}

      <div className="space-y-2.5 px-4 pb-2.5">
        <div className="relative">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Tìm người dùng, nhóm, tin nhắn..."
            aria-label="Tìm kiếm người dùng, nhóm hoặc nội dung tin nhắn"
            className="h-10 rounded-full bg-muted/60 pl-9"
          />
        </div>

        {leftViewMode === "inbox" ? (
          <Tabs
            value={filterTab}
            onValueChange={(v) => setFilterTab(v as FilterTab)}
            className="w-full"
          >
            <TabsList className="grid min-h-9 w-full grid-cols-3">
              <TabsTrigger value="all" className="min-h-8 text-xs">
                Tất cả
              </TabsTrigger>
              <TabsTrigger value="unread" className="min-h-8 text-xs">
                Chưa đọc
              </TabsTrigger>
              <TabsTrigger value="group" className="min-h-8 text-xs">
                Nhóm
              </TabsTrigger>
            </TabsList>
          </Tabs>
        ) : null}
      </div>

      <div className="flex-1 overflow-y-auto px-2 pb-4">
        {visibleThreads.length === 0 ? (
          <div className="px-4 py-8 text-center">
            <p className="text-sm font-medium text-foreground">
              {leftViewMode === "requests"
                ? "Không có tin nhắn đang chờ"
                : leftViewMode === "archived"
                  ? "Chưa có đoạn chat nào được lưu trữ"
                  : "Không có cuộc trò chuyện nào"}
            </p>
            {leftViewMode === "inbox" && !searchQuery.trim() ? (
              <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
                <Button variant="default" size="sm" asChild>
                  <Link href="/contacts">
                    <UserPlus className="size-4" aria-hidden="true" />
                    <span>Tìm &amp; Kết bạn</span>
                  </Link>
                </Button>
                <Button variant="outline" size="sm" asChild>
                  <Link href="/chat/new">
                    <MessageSquarePlus className="size-4" aria-hidden="true" />
                    <span>Tin nhắn mới</span>
                  </Link>
                </Button>
              </div>
            ) : null}
          </div>
        ) : (
          <div className="space-y-0.5">
            {visibleThreads.map((thread) => (
              <ThreadListItem
                key={thread.id}
                thread={thread}
                currentUserId={currentUser.id}
                isActive={thread.id === activeThreadId}
                onlineUserIds={onlineUserIds}
                viewerActiveStatusEnabled={preferences.activeStatusEnabled}
                onRefreshThreads={refetchThreads}
                onOpenMute={(id) => setMuteThreadId(id)}
                onOpenReport={(t) => setReportThread(t)}
                onOpenProfile={(p) => setProfileModalUser(p)}
              />
            ))}
          </div>
        )}

        {searchQuery.trim().length >= 2 ? (
          <div className="mt-4 space-y-4 border-t border-border px-2 pt-3">
            {isSearchingRemote ? (
              <p className="text-xs text-muted-foreground">Đang tìm kiếm thêm...</p>
            ) : null}

            {displayedSearchedUsers.length > 0 ? (
              <div className="space-y-1.5">
                <p className="px-1 text-xs font-semibold text-muted-foreground uppercase">
                  Mọi người
                </p>
                {displayedSearchedUsers.map((person) => (
                  <div
                    key={person.id}
                    className="flex min-h-11 items-center gap-2 rounded-xl px-2 py-1.5 hover:bg-muted"
                  >
                    <button
                      type="button"
                      onClick={() => void handleOpenUserChat(person.id)}
                      className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                    >
                      <Avatar className="size-9 shrink-0">
                        <AvatarImage
                          src={person.avatarUrl ?? undefined}
                          alt={person.displayName}
                        />
                        <AvatarFallback>{getInitials(person.displayName)}</AvatarFallback>
                      </Avatar>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-foreground">
                          {person.displayName}
                        </p>
                        <p className="truncate text-xs text-muted-foreground">
                          @{person.username}
                        </p>
                      </div>
                    </button>
                    <FriendActionButton
                      targetUserId={person.id}
                      targetDisplayName={person.displayName}
                      status={getRelationship(person.id)}
                      compact
                      onChanged={async () => {
                        await Promise.all([refetchOverview(), refetchThreads()]);
                      }}
                    />
                  </div>
                ))}
              </div>
            ) : null}

            {displayedSearchedMessages.length > 0 ? (
              <div className="space-y-1.5">
                <p className="px-1 text-xs font-semibold text-muted-foreground uppercase">
                  Tin nhắn khớp từ khóa
                </p>
                {displayedSearchedMessages.map((hit) => {
                  const parentThread = threads.find((t) => t.id === hit.threadId);
                  const threadTitle = parentThread
                    ? getThreadDisplayName(parentThread, currentUser.id)
                    : "Cuộc trò chuyện";
                  return (
                    <Link
                      key={hit.id}
                      href={`/chat/${hit.threadId}?focus=${encodeURIComponent(hit.id)}`}
                      className="block rounded-xl px-2.5 py-2 hover:bg-muted"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-xs font-semibold text-foreground">
                          {threadTitle}
                        </span>
                        <span className="shrink-0 text-[11px] text-muted-foreground">
                          {formatRelativeTimeVi(hit.createdAt)}
                        </span>
                      </div>
                      <p className="mt-0.5 truncate text-xs text-muted-foreground">
                        {hit.content}
                      </p>
                    </Link>
                  );
                })}
              </div>
            ) : null}
          </div>
        ) : null}
      </div>

      {muteThreadId ? (
        <MuteDialog
          open={Boolean(muteThreadId)}
          onOpenChange={(open) => {
            if (!open) setMuteThreadId(null);
          }}
          threadId={muteThreadId}
          userId={currentUser.id}
          onUpdated={refetchThreads}
        />
      ) : null}

      {reportThread ? (
        <ReportDialog
          open={Boolean(reportThread)}
          onOpenChange={(open) => {
            if (!open) setReportThread(null);
          }}
          targetType="thread"
          targetId={reportThread.id}
          targetLabel={getThreadDisplayName(reportThread, currentUser.id)}
        />
      ) : null}

      <ProfileModal
        open={Boolean(profileModalUser)}
        onOpenChange={(open) => {
          if (!open) setProfileModalUser(null);
        }}
        profile={profileModalUser}
        onlineUserIds={onlineUserIds}
        viewerActiveStatusEnabled={preferences.activeStatusEnabled}
        onBlocked={() => void refetchThreads()}
      />
    </aside>
  );
}
