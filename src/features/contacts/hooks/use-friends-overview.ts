// SPDX-License-Identifier: MIT
"use client";

import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  type ContactsOverviewData,
  getContactsOverviewAction,
} from "@/features/contacts/actions";
import {
  buildFriendStateIndex,
  resolveFriendRelationship,
} from "@/features/contacts/utils/relationship";
import type { FriendRelationshipStatus } from "@/types/domain";

export const CONTACTS_OVERVIEW_QUERY_KEY = (userId: string) =>
  ["contacts-overview", userId] as const;

const EMPTY_OVERVIEW: ContactsOverviewData = {
  contacts: [],
  incomingRequests: [],
  outgoingRequests: [],
  blockedUsers: [],
};

export function useFriendsOverview(userId: string, initialData?: ContactsOverviewData) {
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: CONTACTS_OVERVIEW_QUERY_KEY(userId),
    queryFn: async () => {
      const res = await getContactsOverviewAction();
      if (!res.ok || !res.data) {
        throw new Error(res.error ?? "Không thể tải danh sách bạn bè.");
      }
      return res.data;
    },
    initialData,
    staleTime: 15_000,
  });

  const overview = query.data ?? initialData ?? EMPTY_OVERVIEW;

  const index = React.useMemo(() => buildFriendStateIndex(overview), [overview]);

  const getRelationship = React.useCallback(
    (targetUserId: string): FriendRelationshipStatus =>
      resolveFriendRelationship(targetUserId, index),
    [index],
  );

  const refetchOverview = React.useCallback(async () => {
    await queryClient.invalidateQueries({
      queryKey: CONTACTS_OVERVIEW_QUERY_KEY(userId),
    });
  }, [queryClient, userId]);

  return {
    overview,
    contacts: overview.contacts,
    incomingRequests: overview.incomingRequests,
    outgoingRequests: overview.outgoingRequests,
    blockedUsers: overview.blockedUsers,
    incomingCount: overview.incomingRequests.length,
    isLoading: query.isLoading,
    getRelationship,
    refetchOverview,
  };
}
