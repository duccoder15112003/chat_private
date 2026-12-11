// SPDX-License-Identifier: MIT
"use client";

import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Download, ExternalLink, FileText, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { fetchThreadMediaAndLinks } from "@/features/chat/api/queries";
import { getAttachmentSrc } from "@/features/chat/utils/format";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import { formatFileSize, formatRelativeTimeVi } from "@/lib/utils";
import type { AttachmentDTO } from "@/types/domain";

interface MediaLinksPanelProps {
  threadId: string;
  onBack: () => void;
  onOpenLightbox: (attachment: AttachmentDTO) => void;
}

export function MediaLinksPanel({
  threadId,
  onBack,
  onOpenLightbox,
}: MediaLinksPanelProps) {
  const supabase = React.useMemo(() => createBrowserSupabaseClient(), []);
  const { data, isLoading } = useQuery({
    queryKey: ["thread-media-links", threadId],
    queryFn: () => fetchThreadMediaAndLinks(supabase, threadId),
    staleTime: 30_000,
  });

  const media = data?.media ?? [];
  const files = data?.files ?? [];
  const links = data?.links ?? [];

  return (
    <div className="flex h-full flex-col bg-card">
      <div className="flex items-center gap-2 border-b border-border px-3 py-3">
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label="Quay lại thông tin đoạn chat"
          onClick={onBack}
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
        </Button>
        <h2 className="truncate text-sm font-semibold text-foreground">
          File phương tiện, file và liên kết
        </h2>
      </div>

      <div className="flex-1 overflow-y-auto p-3">
        {isLoading ? (
          <div className="flex items-center justify-center gap-2 py-10 text-xs text-muted-foreground">
            <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            <span>Đang tải...</span>
          </div>
        ) : (
          <Tabs defaultValue="media" className="w-full">
            <TabsList className="grid w-full grid-cols-3">
              <TabsTrigger value="media" className="text-xs">
                Phương tiện
              </TabsTrigger>
              <TabsTrigger value="files" className="text-xs">
                File
              </TabsTrigger>
              <TabsTrigger value="links" className="text-xs">
                Liên kết
              </TabsTrigger>
            </TabsList>

            <TabsContent value="media">
              {media.length === 0 ? (
                <p className="py-8 text-center text-xs text-muted-foreground">
                  Chưa có ảnh hoặc video nào được chia sẻ.
                </p>
              ) : (
                <div className="grid grid-cols-3 gap-1.5">
                  {media.map((item) => {
                    const src = getAttachmentSrc(item);
                    const isVideo =
                      item.resourceType === "video" && item.mimeType.startsWith("video/");
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => onOpenLightbox(item)}
                        className="aspect-square overflow-hidden rounded-lg border border-border bg-muted"
                      >
                        {isVideo ? (
                          <video src={src} className="size-full object-cover" />
                        ) : (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={src}
                            alt={item.fileName}
                            className="size-full object-cover"
                            loading="lazy"
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </TabsContent>

            <TabsContent value="files">
              {files.length === 0 ? (
                <p className="py-8 text-center text-xs text-muted-foreground">
                  Chưa có tệp tài liệu nào được chia sẻ.
                </p>
              ) : (
                <ul className="space-y-2">
                  {files.map((file) => (
                    <li key={file.id}>
                      <a
                        href={`/api/cloudinary/asset?attachmentId=${encodeURIComponent(file.id)}&redirect=1`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-2.5 rounded-xl border border-border bg-background p-2.5 hover:bg-muted"
                      >
                        <FileText
                          className="size-4 shrink-0 text-primary"
                          aria-hidden="true"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-medium text-foreground">
                            {file.fileName}
                          </p>
                          <p className="text-[11px] text-muted-foreground">
                            {formatFileSize(file.sizeBytes)}
                          </p>
                        </div>
                        <Download
                          className="size-3.5 shrink-0 text-muted-foreground"
                          aria-hidden="true"
                        />
                      </a>
                    </li>
                  ))}
                </ul>
              )}
            </TabsContent>

            <TabsContent value="links">
              {links.length === 0 ? (
                <p className="py-8 text-center text-xs text-muted-foreground">
                  Chưa có liên kết nào được chia sẻ.
                </p>
              ) : (
                <ul className="space-y-2">
                  {links.map((item, idx) => (
                    <li key={`${item.messageId}-${idx}`}>
                      <a
                        href={item.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center justify-between gap-2 rounded-xl border border-border bg-background p-2.5 hover:bg-muted"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-medium text-primary">
                            {item.url}
                          </p>
                          <p className="text-[11px] text-muted-foreground">
                            {formatRelativeTimeVi(item.createdAt)}
                          </p>
                        </div>
                        <ExternalLink
                          className="size-3.5 shrink-0 text-muted-foreground"
                          aria-hidden="true"
                        />
                      </a>
                    </li>
                  ))}
                </ul>
              )}
            </TabsContent>
          </Tabs>
        )}
      </div>
    </div>
  );
}
