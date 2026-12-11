// SPDX-License-Identifier: MIT
"use client";

import * as React from "react";
import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { getAttachmentSrc } from "@/features/chat/utils/format";
import type { AttachmentDTO } from "@/types/domain";

interface MediaLightboxProps {
  attachment: AttachmentDTO | null;
  onClose: () => void;
}

export function MediaLightbox({ attachment, onClose }: MediaLightboxProps) {
  if (!attachment) {
    return null;
  }

  const src = getAttachmentSrc(attachment);
  const isVideo =
    attachment.resourceType === "video" && attachment.mimeType.startsWith("video/");

  return (
    <Dialog open={Boolean(attachment)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-3xl bg-card p-4 sm:p-6">
        <DialogHeader>
          <DialogTitle className="truncate text-sm">{attachment.fileName}</DialogTitle>
          <DialogDescription className="sr-only">
            Xem tệp đa phương tiện
          </DialogDescription>
        </DialogHeader>

        <div className="flex max-h-[70dvh] items-center justify-center overflow-hidden rounded-xl bg-muted/40">
          {isVideo ? (
            <video
              src={src}
              controls
              autoPlay
              className="max-h-[70dvh] w-full rounded-xl"
            />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={src}
              alt={attachment.fileName}
              className="max-h-[70dvh] w-auto object-contain"
            />
          )}
        </div>

        <div className="flex justify-end">
          <Button variant="outline" size="sm" asChild>
            <a
              href={`/api/cloudinary/asset?attachmentId=${encodeURIComponent(attachment.id)}&redirect=1`}
              target="_blank"
              rel="noopener noreferrer"
            >
              <Download className="size-4" aria-hidden="true" />
              <span>Tải xuống</span>
            </a>
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
