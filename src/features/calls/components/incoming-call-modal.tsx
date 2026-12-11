// SPDX-License-Identifier: MIT
"use client";

import * as React from "react";
import { Phone, PhoneIncoming, PhoneOff, Video } from "lucide-react";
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
import { getInitials } from "@/lib/utils";
import type { ActiveCallSession } from "../types";

export interface IncomingCallModalProps {
  open: boolean;
  session: ActiveCallSession | null;
  isSubmitting: boolean;
  onAccept: () => void;
  onDecline: () => void;
}

export function IncomingCallModal({
  open,
  session,
  isSubmitting,
  onAccept,
  onDecline,
}: IncomingCallModalProps) {
  if (!session) {
    return null;
  }

  const isVideo = session.call.callType === "video";
  const callTypeLabel = isVideo ? "Cuộc gọi video đến" : "Cuộc gọi thoại đến";
  const displayAvatar = session.callerAvatarUrl ?? session.threadAvatarUrl;
  const displayTitle =
    session.threadType === "group" ? session.threadTitle : session.callerName;

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen && !isSubmitting) {
          onDecline();
        }
      }}
    >
      <DialogContent
        showCloseButton={false}
        onInteractOutside={(event) => event.preventDefault()}
        onEscapeKeyDown={(event) => {
          if (isSubmitting) {
            event.preventDefault();
          }
        }}
        className="max-w-sm border-border bg-card p-6 text-center shadow-2xl"
        aria-describedby="incoming-call-description"
      >
        <DialogHeader className="items-center pr-0 text-center">
          <div className="relative mb-3 flex items-center justify-center">
            <span
              aria-hidden="true"
              className="absolute inline-flex size-24 rounded-full bg-accent/20 motion-safe:animate-ping"
            />
            <Avatar className="relative size-20 border-2 border-accent shadow-md">
              {displayAvatar ? (
                <AvatarImage src={displayAvatar} alt={displayTitle} />
              ) : null}
              <AvatarFallback className="text-lg font-bold">
                {getInitials(displayTitle)}
              </AvatarFallback>
            </Avatar>
          </div>

          <div className="inline-flex items-center gap-1.5 rounded-full bg-accent/15 px-3 py-1 text-xs font-semibold text-accent">
            {isVideo ? (
              <Video className="size-3.5" aria-hidden="true" />
            ) : (
              <PhoneIncoming className="size-3.5" aria-hidden="true" />
            )}
            <span>{callTypeLabel}</span>
          </div>

          <DialogTitle className="mt-2 text-xl font-semibold text-foreground">
            {displayTitle}
          </DialogTitle>
          <DialogDescription
            id="incoming-call-description"
            className="text-sm text-muted-foreground"
          >
            {session.threadType === "group"
              ? `${session.callerName} đang mời bạn tham gia cuộc gọi nhóm`
              : "Đang đổ chuông..."}
          </DialogDescription>
        </DialogHeader>

        <DialogFooter className="mt-4 flex-row justify-center gap-4 sm:justify-center">
          <Button
            type="button"
            variant="destructive"
            size="lg"
            disabled={isSubmitting}
            onClick={onDecline}
            aria-label="Từ chối cuộc gọi"
            className="min-h-12 min-w-32 flex-1 rounded-full"
          >
            <PhoneOff className="size-5" aria-hidden="true" />
            <span>Từ chối</span>
          </Button>

          <Button
            type="button"
            variant="accent"
            size="lg"
            disabled={isSubmitting}
            onClick={onAccept}
            aria-label="Nghe cuộc gọi"
            className="min-h-12 min-w-32 flex-1 rounded-full"
          >
            {isVideo ? (
              <Video className="size-5" aria-hidden="true" />
            ) : (
              <Phone className="size-5" aria-hidden="true" />
            )}
            <span>{isSubmitting ? "Đang kết nối..." : "Nghe"}</span>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
