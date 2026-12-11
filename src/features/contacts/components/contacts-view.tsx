// SPDX-License-Identifier: MIT
"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Clock,
  Inbox,
  MessageSquarePlus,
  Search,
  ShieldOff,
  UserCheck,
  UserPlus,
  Users,
  UserX,
} from "lucide-react";
import { toast } from "sonner";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useChatShell } from "@/features/chat/hooks/use-chat-shell";
import {
  type ContactsOverviewData,
  searchUsersAction,
  startDirectChatAction,
  unblockUserAction,
  unfriendUserAction,
} from "@/features/contacts/actions";
import { FriendActionButton } from "@/features/contacts/components/friend-action-button";
import { useFriendsOverview } from "@/features/contacts/hooks/use-friends-overview";
import { formatRelativeTimeVi, getInitials } from "@/lib/utils";
import type { PublicProfile } from "@/types/domain";

interface ContactsViewProps {
  initialOverview: ContactsOverviewData;
}

export function ContactsView({ initialOverview }: ContactsViewProps) {
  const router = useRouter();
  const { currentUser, refetchThreads } = useChatShell();
  const {
    contacts,
    incomingRequests,
    outgoingRequests,
    blockedUsers,
    getRelationship,
    refetchOverview,
  } = useFriendsOverview(currentUser.id, initialOverview);

  const [searchQuery, setSearchQuery] = React.useState("");
  const [searchResults, setSearchResults] = React.useState<PublicProfile[]>([]);
  const [isSearching, setIsSearching] = React.useState(false);
  const [searchError, setSearchError] = React.useState<string | null>(null);
  const [pendingActionId, setPendingActionId] = React.useState<string | null>(null);

  const defaultTab = incomingRequests.length > 0 ? "incoming" : "contacts";

  React.useEffect(() => {
    const trimmed = searchQuery.trim();
    if (trimmed.length < 2) {
      return;
    }

    const timer = window.setTimeout(async () => {
      setIsSearching(true);
      setSearchError(null);
      const res = await searchUsersAction(trimmed);
      setIsSearching(false);
      if (!res.ok) {
        setSearchError(res.error ?? "Không thể tìm kiếm người dùng.");
        setSearchResults([]);
        return;
      }
      setSearchResults(res.data ?? []);
    }, 300);

    return () => window.clearTimeout(timer);
  }, [searchQuery]);

  const displayedSearchResults = searchQuery.trim().length < 2 ? [] : searchResults;
  const displayedSearchError = searchQuery.trim().length < 2 ? null : searchError;

  const handleFriendChanged = React.useCallback(async () => {
    await Promise.all([refetchOverview(), refetchThreads()]);
  }, [refetchOverview, refetchThreads]);

  const handleStartChat = async (targetUserId: string) => {
    setPendingActionId(targetUserId);
    const res = await startDirectChatAction(targetUserId);
    setPendingActionId(null);
    if (!res.ok || !res.data) {
      toast.error(res.error ?? "Không thể bắt đầu cuộc trò chuyện.");
      return;
    }
    router.push(`/chat/${res.data.threadId}`);
  };

  const handleUnfriend = async (profile: PublicProfile) => {
    setPendingActionId(profile.id);
    const res = await unfriendUserAction(profile.id);
    setPendingActionId(null);
    if (!res.ok) {
      toast.error(res.error ?? "Không thể hủy kết bạn.");
      return;
    }
    toast.success(`Đã hủy kết bạn với ${profile.displayName}.`);
    await handleFriendChanged();
  };

  const handleUnblock = async (profile: PublicProfile) => {
    setPendingActionId(profile.id);
    const res = await unblockUserAction(profile.id);
    setPendingActionId(null);
    if (!res.ok) {
      toast.error(res.error ?? "Không thể bỏ chặn người dùng.");
      return;
    }
    toast.success(`Đã bỏ chặn ${profile.displayName}.`);
    await handleFriendChanged();
  };

  return (
    <div className="flex h-full flex-col overflow-hidden bg-background">
      <header className="flex items-center gap-3 border-b border-border px-4 py-3 sm:px-6">
        <Button
          variant="ghost"
          size="icon"
          aria-label="Quay lại đoạn chat"
          onClick={() => router.push("/chat")}
          className="md:hidden"
        >
          <ArrowLeft className="size-5" aria-hidden="true" />
        </Button>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-lg font-semibold text-foreground">Bạn bè</h1>
          <p className="truncate text-xs text-muted-foreground">
            Tìm kiếm, gửi lời mời kết bạn và quản lý danh sách bạn bè
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => router.push("/chat/new")}
          className="shrink-0"
        >
          <MessageSquarePlus className="size-4" aria-hidden="true" />
          <span>Tin nhắn mới</span>
        </Button>
      </header>

      <div className="flex-1 overflow-y-auto px-4 py-4 sm:px-6">
        <div className="mx-auto flex w-full max-w-2xl flex-col gap-6">
          <section aria-label="Tìm kiếm và kết bạn" className="space-y-3">
            <label
              htmlFor="contacts-search-input"
              className="flex items-center gap-1.5 text-sm font-medium text-foreground"
            >
              <UserPlus className="size-4 text-primary" aria-hidden="true" />
              <span>Tìm bạn mới</span>
            </label>
            <div className="relative">
              <Search
                className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                id="contacts-search-input"
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Nhập tên, @username hoặc email chính xác..."
                className="pl-10"
              />
            </div>

            {searchQuery.trim().length >= 2 ? (
              <div className="rounded-xl border border-border bg-card p-3">
                <div className="mb-2 flex items-center justify-between">
                  <h2 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                    Kết quả tìm kiếm
                  </h2>
                  {isSearching ? (
                    <span className="text-xs text-muted-foreground">Đang tìm...</span>
                  ) : null}
                </div>

                {displayedSearchError ? (
                  <p role="alert" className="py-2 text-sm text-destructive">
                    {displayedSearchError}
                  </p>
                ) : displayedSearchResults.length === 0 && !isSearching ? (
                  <p className="py-3 text-sm text-muted-foreground">
                    Không tìm thấy người dùng phù hợp.
                  </p>
                ) : (
                  <ul className="divide-y divide-border">
                    {displayedSearchResults.map((person) => {
                      const relation = getRelationship(person.id);
                      const busy = pendingActionId === person.id;
                      return (
                        <li
                          key={person.id}
                          className="flex flex-wrap items-center justify-between gap-3 py-2.5"
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            <Avatar className="size-10">
                              <AvatarImage
                                src={person.avatarUrl ?? undefined}
                                alt={person.displayName}
                              />
                              <AvatarFallback>
                                {getInitials(person.displayName)}
                              </AvatarFallback>
                            </Avatar>
                            <div className="min-w-0">
                              <p className="truncate text-sm font-medium text-foreground">
                                {person.displayName}
                              </p>
                              <p className="truncate text-xs text-muted-foreground">
                                @{person.username}
                              </p>
                            </div>
                          </div>

                          <div className="flex shrink-0 items-center gap-2">
                            <FriendActionButton
                              targetUserId={person.id}
                              targetDisplayName={person.displayName}
                              status={relation}
                              onChanged={handleFriendChanged}
                              compact
                            />
                            <Button
                              size="sm"
                              disabled={busy}
                              onClick={() => void handleStartChat(person.id)}
                            >
                              <MessageSquarePlus className="size-4" aria-hidden="true" />
                              <span>Nhắn tin</span>
                            </Button>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            ) : null}
          </section>

          <Tabs defaultValue={defaultTab} className="w-full">
            <TabsList className="grid w-full grid-cols-2 sm:grid-cols-4">
              <TabsTrigger value="incoming" className="gap-1.5">
                <Inbox className="size-4 shrink-0" aria-hidden="true" />
                <span className="truncate">Lời mời</span>
                {incomingRequests.length > 0 ? (
                  <Badge variant="destructive" className="h-5 px-1.5 text-[11px]">
                    {incomingRequests.length}
                  </Badge>
                ) : null}
              </TabsTrigger>
              <TabsTrigger value="outgoing" className="gap-1.5">
                <Clock className="size-4 shrink-0" aria-hidden="true" />
                <span className="truncate">Đã gửi ({outgoingRequests.length})</span>
              </TabsTrigger>
              <TabsTrigger value="contacts" className="gap-1.5">
                <Users className="size-4 shrink-0" aria-hidden="true" />
                <span className="truncate">Bạn bè ({contacts.length})</span>
              </TabsTrigger>
              <TabsTrigger value="blocked" className="gap-1.5">
                <ShieldOff className="size-4 shrink-0" aria-hidden="true" />
                <span className="truncate">Đã chặn ({blockedUsers.length})</span>
              </TabsTrigger>
            </TabsList>

            <TabsContent value="incoming">
              {incomingRequests.length === 0 ? (
                <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-muted/30 px-6 py-10 text-center">
                  <Inbox
                    className="mb-3 size-8 text-muted-foreground"
                    aria-hidden="true"
                  />
                  <p className="text-sm font-medium text-foreground">
                    Không có lời mời kết bạn nào
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Khi có người gửi lời mời kết bạn, bạn sẽ thấy ngay tại đây.
                  </p>
                </div>
              ) : (
                <ul className="divide-y divide-border rounded-2xl border border-border bg-card px-4">
                  {incomingRequests.map((req) => (
                    <li
                      key={req.id}
                      className="flex flex-wrap items-center justify-between gap-3 py-3"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <Avatar className="size-11">
                          <AvatarImage
                            src={req.profile.avatarUrl ?? undefined}
                            alt={req.profile.displayName}
                          />
                          <AvatarFallback>
                            {getInitials(req.profile.displayName)}
                          </AvatarFallback>
                        </Avatar>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-foreground">
                            {req.profile.displayName}
                          </p>
                          <p className="truncate text-xs text-muted-foreground">
                            @{req.profile.username} ·{" "}
                            {formatRelativeTimeVi(req.createdAt)}
                          </p>
                          {req.message ? (
                            <p className="mt-1 text-xs text-foreground/80">
                              &ldquo;{req.message}&rdquo;
                            </p>
                          ) : null}
                        </div>
                      </div>

                      <FriendActionButton
                        targetUserId={req.profile.id}
                        targetDisplayName={req.profile.displayName}
                        status={{ relation: "incoming_pending", requestId: req.id }}
                        onChanged={handleFriendChanged}
                        compact
                      />
                    </li>
                  ))}
                </ul>
              )}
            </TabsContent>

            <TabsContent value="outgoing">
              {outgoingRequests.length === 0 ? (
                <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-muted/30 px-6 py-10 text-center">
                  <Clock
                    className="mb-3 size-8 text-muted-foreground"
                    aria-hidden="true"
                  />
                  <p className="text-sm font-medium text-foreground">
                    Chưa có lời mời nào đang chờ phản hồi
                  </p>
                </div>
              ) : (
                <ul className="divide-y divide-border rounded-2xl border border-border bg-card px-4">
                  {outgoingRequests.map((req) => (
                    <li
                      key={req.id}
                      className="flex flex-wrap items-center justify-between gap-3 py-3"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <Avatar className="size-11">
                          <AvatarImage
                            src={req.profile.avatarUrl ?? undefined}
                            alt={req.profile.displayName}
                          />
                          <AvatarFallback>
                            {getInitials(req.profile.displayName)}
                          </AvatarFallback>
                        </Avatar>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-foreground">
                            {req.profile.displayName}
                          </p>
                          <p className="truncate text-xs text-muted-foreground">
                            @{req.profile.username} · Đã gửi{" "}
                            {formatRelativeTimeVi(req.createdAt)}
                          </p>
                        </div>
                      </div>

                      <FriendActionButton
                        targetUserId={req.profile.id}
                        targetDisplayName={req.profile.displayName}
                        status={{ relation: "outgoing_pending", requestId: req.id }}
                        onChanged={handleFriendChanged}
                        compact
                      />
                    </li>
                  ))}
                </ul>
              )}
            </TabsContent>

            <TabsContent value="contacts">
              {contacts.length === 0 ? (
                <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-muted/30 px-6 py-10 text-center">
                  <UserCheck
                    className="mb-3 size-8 text-muted-foreground"
                    aria-hidden="true"
                  />
                  <p className="text-sm font-medium text-foreground">
                    Bạn chưa có bạn bè nào
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Tìm kiếm người dùng ở trên để gửi lời mời kết bạn và trò chuyện nhanh
                    hơn.
                  </p>
                </div>
              ) : (
                <ul className="divide-y divide-border rounded-2xl border border-border bg-card px-4">
                  {contacts.map((person) => {
                    const busy = pendingActionId === person.id;
                    return (
                      <li
                        key={person.id}
                        className="flex items-center justify-between gap-3 py-3"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <Avatar className="size-11">
                            <AvatarImage
                              src={person.avatarUrl ?? undefined}
                              alt={person.displayName}
                            />
                            <AvatarFallback>
                              {getInitials(person.displayName)}
                            </AvatarFallback>
                          </Avatar>
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-foreground">
                              {person.displayName}
                            </p>
                            <p className="truncate text-xs text-muted-foreground">
                              @{person.username}
                            </p>
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-2">
                          <Button
                            size="sm"
                            disabled={busy}
                            onClick={() => void handleStartChat(person.id)}
                          >
                            <MessageSquarePlus className="size-4" aria-hidden="true" />
                            <span>Nhắn tin</span>
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            disabled={busy}
                            aria-label={`Hủy kết bạn với ${person.displayName}`}
                            onClick={() => void handleUnfriend(person)}
                          >
                            <UserX
                              className="size-4 text-muted-foreground"
                              aria-hidden="true"
                            />
                          </Button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </TabsContent>

            <TabsContent value="blocked">
              {blockedUsers.length === 0 ? (
                <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-muted/30 px-6 py-10 text-center">
                  <ShieldOff
                    className="mb-3 size-8 text-muted-foreground"
                    aria-hidden="true"
                  />
                  <p className="text-sm font-medium text-foreground">
                    Bạn chưa chặn người dùng nào
                  </p>
                </div>
              ) : (
                <ul className="divide-y divide-border rounded-2xl border border-border bg-card px-4">
                  {blockedUsers.map((person) => {
                    const busy = pendingActionId === person.id;
                    return (
                      <li
                        key={person.id}
                        className="flex items-center justify-between gap-3 py-3"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <Avatar className="size-10">
                            <AvatarImage
                              src={person.avatarUrl ?? undefined}
                              alt={person.displayName}
                            />
                            <AvatarFallback>
                              {getInitials(person.displayName)}
                            </AvatarFallback>
                          </Avatar>
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-foreground">
                              {person.displayName}
                            </p>
                            <p className="truncate text-xs text-muted-foreground">
                              @{person.username}
                            </p>
                          </div>
                        </div>

                        <Button
                          variant="outline"
                          size="sm"
                          disabled={busy}
                          onClick={() => void handleUnblock(person)}
                        >
                          Bỏ chặn
                        </Button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </TabsContent>
          </Tabs>
        </div>
      </div>
    </div>
  );
}
