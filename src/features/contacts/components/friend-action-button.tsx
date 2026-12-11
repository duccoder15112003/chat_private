// SPDX-License-Identifier: MIT
"use client";

import * as React from "react";
import { Check, Clock, UserCheck, UserMinus, UserPlus, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  cancelFriendRequestAction,
  respondFriendRequestAction,
  sendFriendRequestAction,
  unfriendUserAction,
} from "@/features/contacts/actions";
import type { FriendRelationshipStatus } from "@/types/domain";

interface FriendActionButtonProps {
  targetUserId: string;
  targetDisplayName: string;
  status: FriendRelationshipStatus;
  onChanged?: () => void | Promise<void>;
  compact?: boolean;
  allowUnfriend?: boolean;
  className?: string;
}

export function FriendActionButton({
  targetUserId,
  targetDisplayName,
  status,
  onChanged,
  compact = false,
  allowUnfriend = false,
  className,
}: FriendActionButtonProps) {
  const [busy, setBusy] = React.useState(false);

  const runAction = async (fn: () => Promise<void>) => {
    setBusy(true);
    try {
      await fn();
      await onChanged?.();
    } finally {
      setBusy(false);
    }
  };

  if (status.relation === "blocked") {
    return null;
  }

  if (status.relation === "friends") {
    if (!allowUnfriend) {
      return (
        <span
          className={`inline-flex items-center gap-1.5 rounded-full bg-secondary px-2.5 py-1 text-xs font-medium text-secondary-foreground ${className ?? ""}`}
        >
          <UserCheck className="size-3.5" aria-hidden="true" />
          <span>Bạn bè</span>
        </span>
      );
    }

    return (
      <Button
        type="button"
        variant="outline"
        size={compact ? "sm" : "default"}
        disabled={busy}
        className={className}
        onClick={() =>
          void runAction(async () => {
            const res = await unfriendUserAction(targetUserId);
            if (!res.ok) {
              toast.error(res.error ?? "Không thể hủy kết bạn.");
              return;
            }
            toast.success(`Đã hủy kết bạn với ${targetDisplayName}.`);
          })
        }
      >
        <UserMinus className="size-4" aria-hidden="true" />
        <span>Hủy kết bạn</span>
      </Button>
    );
  }

  if (status.relation === "outgoing_pending" && status.requestId) {
    const requestId = status.requestId;
    return (
      <Button
        type="button"
        variant="secondary"
        size={compact ? "sm" : "default"}
        disabled={busy}
        className={className}
        onClick={() =>
          void runAction(async () => {
            const res = await cancelFriendRequestAction(requestId);
            if (!res.ok) {
              toast.error(res.error ?? "Không thể hủy lời mời kết bạn.");
              return;
            }
            toast.success(`Đã hủy lời mời kết bạn tới ${targetDisplayName}.`);
          })
        }
      >
        <Clock className="size-4" aria-hidden="true" />
        <span>{compact ? "Đã gửi" : "Hủy lời mời"}</span>
      </Button>
    );
  }

  if (status.relation === "incoming_pending" && status.requestId) {
    const requestId = status.requestId;
    return (
      <div className={`flex items-center gap-1.5 ${className ?? ""}`}>
        <Button
          type="button"
          size={compact ? "sm" : "default"}
          disabled={busy}
          onClick={() =>
            void runAction(async () => {
              const res = await respondFriendRequestAction(requestId, "accept");
              if (!res.ok) {
                toast.error(res.error ?? "Không thể chấp nhận lời mời.");
                return;
              }
              toast.success(`Bạn và ${targetDisplayName} đã trở thành bạn bè.`);
            })
          }
        >
          <Check className="size-4" aria-hidden="true" />
          <span>Chấp nhận</span>
        </Button>
        <Button
          type="button"
          variant="outline"
          size={compact ? "sm" : "default"}
          disabled={busy}
          aria-label={`Từ chối lời mời kết bạn từ ${targetDisplayName}`}
          onClick={() =>
            void runAction(async () => {
              const res = await respondFriendRequestAction(requestId, "decline");
              if (!res.ok) {
                toast.error(res.error ?? "Không thể từ chối lời mời.");
                return;
              }
              toast.success(`Đã từ chối lời mời từ ${targetDisplayName}.`);
            })
          }
        >
          <X className="size-4" aria-hidden="true" />
          {!compact ? <span>Từ chối</span> : null}
        </Button>
      </div>
    );
  }

  return (
    <Button
      type="button"
      variant="outline"
      size={compact ? "sm" : "default"}
      disabled={busy}
      className={className}
      onClick={() =>
        void runAction(async () => {
          const res = await sendFriendRequestAction(targetUserId);
          if (!res.ok) {
            toast.error(res.error ?? "Không thể gửi lời mời kết bạn.");
            return;
          }
          if (res.data?.status === "accepted") {
            toast.success(`Bạn và ${targetDisplayName} đã trở thành bạn bè.`);
          } else {
            toast.success(`Đã gửi lời mời kết bạn tới ${targetDisplayName}.`);
          }
        })
      }
    >
      <UserPlus className="size-4" aria-hidden="true" />
      <span>Kết bạn</span>
    </Button>
  );
}
