// SPDX-License-Identifier: MIT
import type { Metadata } from "next";
import Link from "next/link";
import { MessageSquarePlus, MessagesSquare, Users } from "lucide-react";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = {
  title: "Đoạn chat",
};

export default function ChatIndexPage() {
  return (
    <div className="flex h-full flex-col items-center justify-center bg-muted/20 px-6 text-center">
      <div className="mb-4 flex size-16 items-center justify-center rounded-2xl bg-primary/10 text-primary">
        <MessagesSquare className="size-8" aria-hidden="true" />
      </div>
      <h2 className="text-xl font-bold text-foreground">Chọn một cuộc trò chuyện</h2>
      <p className="mt-2 max-w-sm text-sm text-muted-foreground">
        Chọn hội thoại từ danh sách bên trái hoặc bắt đầu một cuộc trò chuyện riêng tư
        mới.
      </p>
      <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
        <Button asChild>
          <Link href="/chat/new">
            <MessageSquarePlus className="size-4" aria-hidden="true" />
            <span>Tin nhắn mới</span>
          </Link>
        </Button>
        <Button variant="outline" asChild>
          <Link href="/contacts">
            <Users className="size-4" aria-hidden="true" />
            <span>Mở danh bạ</span>
          </Link>
        </Button>
      </div>
    </div>
  );
}
