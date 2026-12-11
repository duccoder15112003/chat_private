// SPDX-License-Identifier: MIT
"use client";

import * as React from "react";
import { ShieldOff } from "lucide-react";
import { toast } from "sonner";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { unblockUserAction } from "@/features/contacts/actions";
import { getBlockedUsersAction } from "@/features/settings/actions";
import { getInitials } from "@/lib/utils";
import type { PublicProfile } from "@/types/domain";

export function PrivacyTab() {
  const [blockedUsers, setBlockedUsers] = React.useState<PublicProfile[]>([]);
  const [isLoading, setIsLoading] = React.useState(true);
  const [unblockingId, setUnblockingId] = React.useState<string | null>(null);

  React.useEffect(() => {
    let active = true;
    void getBlockedUsersAction().then((res) => {
      if (!active) {
        return;
      }
      setIsLoading(false);
      if (res.ok && res.data) {
        setBlockedUsers(res.data);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const handleUnblock = async (person: PublicProfile) => {
    setUnblockingId(person.id);
    const res = await unblockUserAction(person.id);
    setUnblockingId(null);
    if (!res.ok) {
      toast.error(res.error ?? "Không thể bỏ chặn.");
      return;
    }
    setBlockedUsers((prev) => prev.filter((item) => item.id !== person.id));
    toast.success(`Đã bỏ chặn ${person.displayName}.`);
  };

  if (isLoading) {
    return (
      <div className="space-y-3">
        <Skeleton className="h-14 w-full rounded-xl" />
        <Skeleton className="h-14 w-full rounded-xl" />
      </div>
    );
  }

  if (blockedUsers.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border bg-muted/30 px-6 py-8 text-center">
        <ShieldOff className="mb-2 size-7 text-muted-foreground" aria-hidden="true" />
        <p className="text-sm font-medium text-foreground">Danh sách chặn đang trống</p>
        <p className="mt-1 text-xs text-muted-foreground">
          Người bạn chặn sẽ không thể gửi tin nhắn hoặc gọi cho bạn.
        </p>
      </div>
    );
  }

  return (
    <ul className="divide-y divide-border rounded-xl border border-border px-3">
      {blockedUsers.map((person) => (
        <li key={person.id} className="flex items-center justify-between gap-3 py-3">
          <div className="flex min-w-0 items-center gap-3">
            <Avatar className="size-10">
              <AvatarImage src={person.avatarUrl ?? undefined} alt={person.displayName} />
              <AvatarFallback>{getInitials(person.displayName)}</AvatarFallback>
            </Avatar>
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-foreground">
                {person.displayName}
              </p>
              <p className="truncate text-xs text-muted-foreground">@{person.username}</p>
            </div>
          </div>
          <Button
            variant="outline"
            size="sm"
            disabled={unblockingId === person.id}
            onClick={() => void handleUnblock(person)}
          >
            Bỏ chặn
          </Button>
        </li>
      ))}
    </ul>
  );
}
