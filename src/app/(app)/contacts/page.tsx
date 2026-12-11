// SPDX-License-Identifier: MIT
import type { Metadata } from "next";
import { getContactsOverviewAction } from "@/features/contacts/actions";
import { ContactsView } from "@/features/contacts/components/contacts-view";

export const metadata: Metadata = {
  title: "Danh bạ",
};

export const dynamic = "force-dynamic";

export default async function ContactsPage() {
  const overview = await getContactsOverviewAction();
  const contacts = overview.ok && overview.data ? overview.data.contacts : [];
  const blockedUsers = overview.ok && overview.data ? overview.data.blockedUsers : [];

  return <ContactsView initialContacts={contacts} initialBlockedUsers={blockedUsers} />;
}
