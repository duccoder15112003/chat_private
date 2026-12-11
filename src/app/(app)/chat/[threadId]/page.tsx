// SPDX-License-Identifier: MIT
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import {
  fetchMessagesPage,
  fetchPinnedMessages,
  fetchThreadSummaries,
} from "@/features/chat/api/queries";
import { ConversationView } from "@/features/chat/components/conversation-view";
import { getOtherDirectMember } from "@/features/chat/utils/format";
import { UnauthorizedError } from "@/lib/security/errors";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { requireAuthenticatedUser } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Cuộc trò chuyện",
};

export const dynamic = "force-dynamic";

interface ThreadPageProps {
  params: Promise<{ threadId: string }>;
  searchParams: Promise<{ focus?: string }>;
}

const uuidSchema = z.string().uuid();

export default async function ChatThreadPage({ params, searchParams }: ThreadPageProps) {
  const { threadId } = await params;
  const { focus } = await searchParams;

  const parsedThreadId = uuidSchema.safeParse(threadId);
  if (!parsedThreadId.success) {
    notFound();
  }

  let authResult: Awaited<ReturnType<typeof requireAuthenticatedUser>>;
  try {
    authResult = await requireAuthenticatedUser();
  } catch (error) {
    if (error instanceof UnauthorizedError) {
      redirect("/login");
    }
    throw error;
  }

  const { supabase, user } = authResult;
  const threads = await fetchThreadSummaries(supabase, user.id);
  const thread = threads.find((t) => t.id === parsedThreadId.data);

  if (!thread) {
    notFound();
  }

  const [messagesPage, pinnedMessages] = await Promise.all([
    fetchMessagesPage({
      supabase,
      threadId: thread.id,
      currentUserId: user.id,
      members: thread.members,
      limit: 30,
    }),
    fetchPinnedMessages(supabase, thread.id, user.id, thread.members),
  ]);

  let isBlockedByMe = false;
  let isBlockedByOther = false;

  if (thread.type === "direct") {
    const other = getOtherDirectMember(thread, user.id);
    if (other) {
      const supabaseAdmin = createAdminSupabaseClient();
      const { data: blockRows } = await supabaseAdmin
        .from("blocks")
        .select("blocker_id, blocked_id")
        .or(
          `and(blocker_id.eq.${user.id},blocked_id.eq.${other.userId}),and(blocker_id.eq.${other.userId},blocked_id.eq.${user.id})`,
        );

      for (const row of blockRows ?? []) {
        if (row.blocker_id === user.id) isBlockedByMe = true;
        if (row.blocker_id === other.userId) isBlockedByOther = true;
      }
    }
  }

  const focusMessageId = focus && uuidSchema.safeParse(focus).success ? focus : null;

  return (
    <ConversationView
      initialThread={thread}
      initialMessages={messagesPage.messages}
      initialHasMore={messagesPage.hasMore}
      initialNextCursor={messagesPage.nextCursor}
      initialPinnedMessages={pinnedMessages}
      initialIsBlockedByMe={isBlockedByMe}
      initialIsBlockedByOther={isBlockedByOther}
      focusMessageId={focusMessageId}
    />
  );
}
