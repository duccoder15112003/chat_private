// SPDX-License-Identifier: MIT
import type { Metadata } from "next";
import { getContactsOverviewAction } from "@/features/contacts/actions";
import { ContactsView } from "@/features/contacts/components/contacts-view";

export const metadata: Metadata = {
  title: "Bạn bè",
};

export const dynamic = "force-dynamic";

export default async function ContactsPage() {
  const overview = await getContactsOverviewAction();
  const initialData =
    overview.ok && overview.data
      ? overview.data
      : {
          contacts: [],
          incomingRequests: [],
          outgoingRequests: [],
          blockedUsers: [],
        };

  return <ContactsView initialOverview={initialData} />;
}
