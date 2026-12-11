// SPDX-License-Identifier: MIT
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AlertCircle, ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AuthCard } from "@/features/auth/components/auth-card";
import { sanitizeNextPath } from "@/lib/security/redirect";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Tham gia nhóm",
};

export const dynamic = "force-dynamic";

interface JoinInvitePageProps {
  params: Promise<{ inviteCode: string }>;
}

function safeDecodeInviteCode(raw: string): string {
  try {
    return decodeURIComponent(raw).trim();
  } catch {
    return "";
  }
}

export default async function JoinInvitePage({ params }: JoinInvitePageProps) {
  const { inviteCode } = await params;
  const decodedInviteCode = safeDecodeInviteCode(inviteCode);

  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    const safeNext = decodedInviteCode
      ? sanitizeNextPath(`/join/${encodeURIComponent(decodedInviteCode)}`, "/chat")
      : "/chat";
    redirect(`/login?next=${encodeURIComponent(safeNext)}`);
  }

  let joinedThreadId: string | null = null;
  if (decodedInviteCode.length > 0) {
    const { data, error } = await supabase.rpc("join_thread_by_invite", {
      p_invite_code: decodedInviteCode,
    });
    if (!error && typeof data === "string" && data.length > 0) {
      joinedThreadId = data;
    }
  }

  if (joinedThreadId) {
    redirect(`/chat/${joinedThreadId}`);
  }

  return (
    <main className="flex min-h-dvh w-full flex-col items-center justify-center bg-muted/40 px-4 py-8 sm:px-6">
      <AuthCard
        title="Không thể tham gia nhóm"
        description="Liên kết mời không hợp lệ, đã bị thu hồi hoặc bạn không thể tham gia nhóm này."
      >
        <div className="space-y-4">
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-lg border border-destructive/30 bg-destructive/10 px-3.5 py-3 text-sm text-destructive"
          >
            <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <span>
              Vui lòng kiểm tra lại liên kết mời hoặc yêu cầu quản trị viên nhóm cấp liên
              kết mới.
            </span>
          </div>
          <Button asChild className="w-full">
            <Link href="/chat">
              <ArrowLeft className="size-4" aria-hidden="true" />
              <span>Quay lại đoạn chat</span>
            </Link>
          </Button>
        </div>
      </AuthCard>
    </main>
  );
}
