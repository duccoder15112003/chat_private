// SPDX-License-Identifier: MIT
"use client";

import * as React from "react";
import { Loader2, Search, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { addGroupMemberViaRpc } from "@/features/chat/api/mutations";
import { searchUsersAction } from "@/features/contacts/actions";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import { getInitials } from "@/lib/utils";
import type { PublicProfile } from "@/types/domain";

interface AddMemberDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  threadId: string;
  existingMemberIds: Set<string>;
  onMemberAdded: () => Promise<void>;
}

export function AddMemberDialog({
  open,
  onOpenChange,
  threadId,
  existingMemberIds,
  onMemberAdded,
}: AddMemberDialogProps) {
  const supabase = React.useMemo(() => createBrowserSupabaseClient(), []);
  const [query, setQuery] = React.useState("");
  const [results, setResults] = React.useState<PublicProfile[]>([]);
  const [isSearching, setIsSearching] = React.useState(false);
  const [addingId, setAddingId] = React.useState<string | null>(null);

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      setQuery("");
      setResults([]);
    }
    onOpenChange(nextOpen);
  };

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
        setResults(res.data.filter((u) => !existingMemberIds.has(u.id)));
      }
    }, 300);

    return () => window.clearTimeout(timer);
  }, [query, existingMemberIds]);

  const displayedResults = query.trim().length < 2 ? [] : results;

  const handleAdd = async (person: PublicProfile) => {
    setAddingId(person.id);
    try {
      await addGroupMemberViaRpc({
        supabase,
        threadId,
        targetUserId: person.id,
      });
      await onMemberAdded();
      setResults((prev) => prev.filter((item) => item.id !== person.id));
      toast.success(`Đã thêm ${person.displayName} vào nhóm.`);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Không thể thêm thành viên vào nhóm.",
      );
    } finally {
      setAddingId(null);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Thêm người vào nhóm</DialogTitle>
          <DialogDescription>
            Tìm kiếm người dùng theo tên, @username hoặc email chính xác.
          </DialogDescription>
        </DialogHeader>

        <div className="relative">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Tìm người dùng..."
            aria-label="Tìm người dùng để thêm vào nhóm"
            className="pl-9"
          />
        </div>

        <div className="max-h-64 overflow-y-auto">
          {isSearching ? (
            <div className="flex items-center justify-center gap-2 py-6 text-xs text-muted-foreground">
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              <span>Đang tìm kiếm...</span>
            </div>
          ) : displayedResults.length === 0 ? (
            <p className="py-6 text-center text-xs text-muted-foreground">
              {query.trim().length < 2
                ? "Nhập ít nhất 2 ký tự để tìm kiếm."
                : "Không tìm thấy người dùng phù hợp."}
            </p>
          ) : (
            <ul className="divide-y divide-border">
              {displayedResults.map((person) => (
                <li
                  key={person.id}
                  className="flex items-center justify-between gap-3 py-2.5"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <Avatar className="size-9">
                      <AvatarImage
                        src={person.avatarUrl ?? undefined}
                        alt={person.displayName}
                      />
                      <AvatarFallback>{getInitials(person.displayName)}</AvatarFallback>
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
                  <Button
                    type="button"
                    size="sm"
                    disabled={addingId === person.id}
                    onClick={() => void handleAdd(person)}
                  >
                    <UserPlus className="size-3.5" aria-hidden="true" />
                    <span>Thêm</span>
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
