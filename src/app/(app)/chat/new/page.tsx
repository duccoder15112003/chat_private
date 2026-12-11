// SPDX-License-Identifier: MIT
import type { Metadata } from "next";
import { NewChatView } from "@/features/chat/components/new-chat-view";
import { getContactsOverviewAction } from "@/features/contacts/actions";

export const metadata: Metadata = {
  title: "Tin nhắn mới",
};

export const dynamic = "force-dynamic";

export default async function NewChatPage() {
  const overview = await getContactsOverviewAction();
  const contacts = overview.ok && overview.data ? overview.data.contacts : [];

  return <NewChatView initialContacts={contacts} />;
}
