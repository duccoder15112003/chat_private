// SPDX-License-Identifier: MIT
"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Camera, Check, Loader2, Search, Users, X } from "lucide-react";
import { toast } from "sonner";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useChatShell } from "@/features/chat/hooks/use-chat-shell";
import { uploadFileToCloudinary } from "@/features/chat/utils/upload";
import { searchUsersAction, startDirectChatAction } from "@/features/contacts/actions";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import { getInitials } from "@/lib/utils";
import type { PublicProfile } from "@/types/domain";

interface NewChatViewProps {
  initialContacts: PublicProfile[];
}

export function NewChatView({ initialContacts }: NewChatViewProps) {
  const router = useRouter();
  const supabase = React.useMemo(() => createBrowserSupabaseClient(), []);
  const { refetchThreads } = useChatShell();

  const [query, setQuery] = React.useState("");
  const [results, setResults] = React.useState<PublicProfile[]>(initialContacts);
  const [selected, setSelected] = React.useState<PublicProfile[]>([]);
  const [groupTitle, setGroupTitle] = React.useState("");
  const [groupAvatarUrl, setGroupAvatarUrl] = React.useState<string | null>(null);
  const [isSearching, setIsSearching] = React.useState(false);
  const [isUploadingAvatar, setIsUploadingAvatar] = React.useState(false);
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  const avatarInputRef = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      return;
    }

    const timer = window.setTimeout(async () => {
      setIsSearching(true);
      const res = await searchUsersAction(trimmed);
      setIsSearching(false);
      if (res.ok && res.data) {
        setResults(res.data);
      }
    }, 300);

    return () => window.clearTimeout(timer);
  }, [query]);

  const displayedResults = query.trim().length < 2 ? initialContacts : results;

  const toggleSelect = (person: PublicProfile) => {
    setSelected((prev) =>
      prev.some((p) => p.id === person.id)
        ? prev.filter((p) => p.id !== person.id)
        : [...prev, person],
    );
  };

  const handleGroupAvatarChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setIsUploadingAvatar(true);
    try {
      const res = await uploadFileToCloudinary({ file, kind: "avatar" });
      if ("avatarUrl" in res) {
        setGroupAvatarUrl(res.avatarUrl);
        toast.success("Đã tải ảnh nhóm lên.");
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Không thể tải ảnh nhóm lên.");
    } finally {
      setIsUploadingAvatar(false);
    }
  };

  const handleCreate = async () => {
    if (selected.length === 0) {
      return;
    }
    setIsSubmitting(true);
    try {
      if (selected.length === 1) {
        const res = await startDirectChatAction(selected[0]!.id);
        if (!res.ok || !res.data) {
          toast.error(res.error ?? "Không thể mở cuộc trò chuyện.");
          return;
        }
        await refetchThreads();
        router.push(`/chat/${res.data.threadId}`);
        return;
      }

      const { data: threadId, error } = await supabase.rpc("create_group_thread", {
        p_title: groupTitle.trim() || "",
        p_member_ids: selected.map((p) => p.id),
        p_avatar_url: groupAvatarUrl ?? undefined,
      });

      if (error || !threadId) {
        toast.error("Không thể tạo nhóm trò chuyện.");
        return;
      }

      await refetchThreads();
      router.push(`/chat/${threadId}`);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="flex h-full flex-col overflow-hidden bg-background">
      <header className="flex items-center gap-3 border-b border-border px-4 py-3 sm:px-6">
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Quay lại đoạn chat"
          onClick={() => router.push("/chat")}
          className="md:hidden"
        >
          <ArrowLeft className="size-5" aria-hidden="true" />
        </Button>
        <h1 className="text-lg font-semibold text-foreground">Tin nhắn mới</h1>
      </header>

      <div className="flex-1 overflow-y-auto px-4 py-4 sm:px-6">
        <div className="mx-auto flex w-full max-w-xl flex-col gap-5">
          {selected.length > 0 ? (
            <div className="flex flex-wrap gap-2">
              {selected.map((person) => (
                <span
                  key={person.id}
                  className="inline-flex items-center gap-1.5 rounded-full border border-border bg-muted px-3 py-1 text-xs font-medium text-foreground"
                >
                  <span>{person.displayName}</span>
                  <button
                    type="button"
                    aria-label={`Bỏ chọn ${person.displayName}`}
                    onClick={() => toggleSelect(person)}
                    className="text-muted-foreground hover:text-foreground"
                  >
                    <X className="size-3.5" aria-hidden="true" />
                  </button>
                </span>
              ))}
            </div>
          ) : null}

          {selected.length >= 2 ? (
            <div className="flex items-center gap-4 rounded-2xl border border-border bg-card p-4">
              <div className="relative">
                <Avatar className="size-14">
                  <AvatarImage src={groupAvatarUrl ?? undefined} alt="Ảnh nhóm" />
                  <AvatarFallback>
                    <Users className="size-6" aria-hidden="true" />
                  </AvatarFallback>
                </Avatar>
                <input
                  ref={avatarInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/avif"
                  className="sr-only"
                  aria-label="Chọn ảnh đại diện nhóm"
                  onChange={handleGroupAvatarChange}
                />
                <Button
                  type="button"
                  variant="secondary"
                  size="icon-sm"
                  disabled={isUploadingAvatar}
                  aria-label="Tải ảnh nhóm"
                  onClick={() => avatarInputRef.current?.click()}
                  className="absolute -right-1 -bottom-1 size-11 min-h-11 min-w-11 rounded-full border border-border sm:size-8 sm:min-h-8 sm:min-w-8"
                >
                  {isUploadingAvatar ? (
                    <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <Camera className="size-3.5" aria-hidden="true" />
                  )}
                </Button>
              </div>
              <div className="flex-1 space-y-1.5">
                <Label htmlFor="new-group-title">Tên nhóm (không bắt buộc)</Label>
                <Input
                  id="new-group-title"
                  value={groupTitle}
                  onChange={(e) => setGroupTitle(e.target.value)}
                  placeholder="Nhập tên nhóm..."
                  maxLength={100}
                />
              </div>
            </div>
          ) : null}

          <div className="relative">
            <Search
              className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Tìm người nhận theo tên, @username hoặc email chính xác..."
              aria-label="Tìm người nhận"
              className="pl-10"
            />
          </div>

          <div className="rounded-2xl border border-border bg-card">
            {isSearching ? (
              <div className="flex items-center justify-center gap-2 py-8 text-xs text-muted-foreground">
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                <span>Đang tìm kiếm...</span>
              </div>
            ) : displayedResults.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">
                Không tìm thấy người dùng phù hợp.
              </p>
            ) : (
              <ul className="divide-y divide-border">
                {displayedResults.map((person) => {
                  const isSelected = selected.some((p) => p.id === person.id);
                  return (
                    <li key={person.id}>
                      <button
                        type="button"
                        onClick={() => toggleSelect(person)}
                        className="flex min-h-14 w-full items-center justify-between gap-3 px-4 py-2.5 text-left transition-colors hover:bg-muted/70"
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
                        <span
                          aria-hidden="true"
                          className={`flex size-5 shrink-0 items-center justify-center rounded-full border ${
                            isSelected
                              ? "border-primary bg-primary text-on-primary"
                              : "border-input bg-background"
                          }`}
                        >
                          {isSelected ? <Check className="size-3.5" /> : null}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <Button
            type="button"
            disabled={selected.length === 0 || isSubmitting || isUploadingAvatar}
            onClick={() => void handleCreate()}
            className="w-full"
          >
            {isSubmitting
              ? "Đang khởi tạo..."
              : selected.length >= 2
                ? `Tạo nhóm (${selected.length + 1} thành viên)`
                : "Bắt đầu trò chuyện"}
          </Button>
        </div>
      </div>
    </div>
  );
}
