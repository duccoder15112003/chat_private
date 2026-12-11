// SPDX-License-Identifier: MIT
"use client";

import * as React from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  getThreadDisplayName,
  isThreadMutedNow,
  playSubtleNotificationTone,
} from "@/features/chat/utils/format";
import { CONTACTS_OVERVIEW_QUERY_KEY } from "@/features/contacts/hooks/use-friends-overview";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import { useChatShell } from "./use-chat-shell";

export function useUserPingRealtime() {
  const supabase = React.useMemo(() => createBrowserSupabaseClient(), []);
  const queryClient = useQueryClient();
  const { currentUser, preferences, threads, activeThreadId } = useChatShell();

  const latestRef = React.useRef({
    preferences,
    threads,
    activeThreadId,
  });

  React.useEffect(() => {
    latestRef.current = { preferences, threads, activeThreadId };
  }, [preferences, threads, activeThreadId]);

  const sendHeartbeat = React.useCallback(async () => {
    if (!latestRef.current.preferences.activeStatusEnabled) {
      return;
    }
    await supabase.from("user_activity").upsert(
      {
        user_id: currentUser.id,
        last_active_at: new Date().toISOString(),
      },
      { onConflict: "user_id" },
    );
  }, [supabase, currentUser.id]);

  React.useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }

    const handleThreadPing = (event: Event) => {
      const detail = (event as CustomEvent<{ thread_id?: unknown }>).detail;
      const pingThreadId =
        typeof detail?.thread_id === "string" ? detail.thread_id : null;

      void queryClient.invalidateQueries({ queryKey: ["threads", currentUser.id] });
      if (pingThreadId) {
        void queryClient.invalidateQueries({
          queryKey: ["messages", pingThreadId],
        });
      }

      const state = latestRef.current;
      const targetThread = pingThreadId
        ? state.threads.find((t) => t.id === pingThreadId)
        : undefined;
      const isMuted = isThreadMutedNow(
        targetThread?.settings?.isMuted,
        targetThread?.settings?.muteUntil,
      );

      if (state.preferences.doNotDisturb || isMuted) {
        return;
      }

      const isPageHidden = typeof document !== "undefined" && document.hidden;
      const isDifferentThread = !pingThreadId || pingThreadId !== state.activeThreadId;

      if (state.preferences.soundEnabled && (isPageHidden || isDifferentThread)) {
        playSubtleNotificationTone();
      }

      if (
        isPageHidden &&
        state.preferences.browserNotifications &&
        typeof Notification !== "undefined" &&
        Notification.permission === "granted"
      ) {
        const title = targetThread
          ? getThreadDisplayName(targetThread, currentUser.id)
          : "Chat Private";
        try {
          const notification = new Notification(title, {
            body: "Bạn có tin nhắn mới",
            tag: pingThreadId ? `thread-${pingThreadId}` : "chat-private",
          });
          notification.onclick = () => {
            window.focus();
            notification.close();
          };
        } catch {
          // Service worker handles background push; ignore Notification ctor errors
        }
      }
    };

    const handleFriendChanged = (event: Event) => {
      const detail = (event as CustomEvent<{ status?: unknown }>).detail;
      void queryClient.invalidateQueries({
        queryKey: CONTACTS_OVERVIEW_QUERY_KEY(currentUser.id),
      });
      void queryClient.invalidateQueries({ queryKey: ["threads", currentUser.id] });

      const state = latestRef.current;
      if (
        !state.preferences.doNotDisturb &&
        state.preferences.soundEnabled &&
        (detail?.status === "pending" || detail?.status === "accepted")
      ) {
        playSubtleNotificationTone();
      }
    };

    const handleUserChannelSubscribed = () => {
      void queryClient.invalidateQueries({ queryKey: ["threads", currentUser.id] });
      void queryClient.invalidateQueries({
        queryKey: CONTACTS_OVERVIEW_QUERY_KEY(currentUser.id),
      });
      void sendHeartbeat();
    };

    window.addEventListener("chat-private:thread-ping", handleThreadPing);
    window.addEventListener("chat-private:friend-changed", handleFriendChanged);
    window.addEventListener(
      "chat-private:user-channel-subscribed",
      handleUserChannelSubscribed,
    );

    void sendHeartbeat();

    const intervalId = window.setInterval(() => {
      if (typeof document !== "undefined" && !document.hidden) {
        void sendHeartbeat();
      }
    }, 60_000);

    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener("chat-private:thread-ping", handleThreadPing);
      window.removeEventListener("chat-private:friend-changed", handleFriendChanged);
      window.removeEventListener(
        "chat-private:user-channel-subscribed",
        handleUserChannelSubscribed,
      );
    };
  }, [currentUser.id, queryClient, sendHeartbeat]);
}

export interface TypingUser {
  userId: string;
  displayName: string;
}

export function useThreadRealtime(params: {
  threadId: string;
  onInvalidateMessages: () => void;
  onInvalidatePins: () => void;
  onInvalidateThread: () => void;
}) {
  const supabase = React.useMemo(() => createBrowserSupabaseClient(), []);
  const { currentUser, preferences, setThreadOnlineUsers } = useChatShell();
  const [typingUsers, setTypingUsers] = React.useState<TypingUser[]>([]);
  const channelRef = React.useRef<ReturnType<typeof supabase.channel> | null>(null);
  const typingTimeoutsRef = React.useRef<Map<string, number>>(new Map());
  const callbacksRef = React.useRef(params);

  React.useEffect(() => {
    callbacksRef.current = params;
  }, [params]);

  const activeStatusEnabled = preferences.activeStatusEnabled;

  React.useEffect(() => {
    let active = true;
    const timeoutsMap = typingTimeoutsRef.current;

    const setup = async () => {
      try {
        await supabase.realtime.setAuth();
      } catch {
        // Realtime client will retry with existing session token if available.
      }
      if (!active) {
        return;
      }

      const channel = supabase.channel(`thread:${params.threadId}`, {
        config: {
          private: true,
          presence: { key: currentUser.id },
        },
      });

      channelRef.current = channel;

      const handleDbChange = () => {
        callbacksRef.current.onInvalidateMessages();
        callbacksRef.current.onInvalidateThread();
      };

      channel
        .on("broadcast", { event: "message:created" }, handleDbChange)
        .on("broadcast", { event: "message:updated" }, handleDbChange)
        .on("broadcast", { event: "reaction:changed" }, () => {
          callbacksRef.current.onInvalidateMessages();
        })
        .on("broadcast", { event: "poll:voted" }, () => {
          callbacksRef.current.onInvalidateMessages();
        })
        .on("broadcast", { event: "pin:changed" }, () => {
          callbacksRef.current.onInvalidatePins();
        })
        .on("broadcast", { event: "read_state:changed" }, () => {
          callbacksRef.current.onInvalidateThread();
        })
        .on("broadcast", { event: "thread:updated" }, () => {
          callbacksRef.current.onInvalidateThread();
        })
        .on("broadcast", { event: "member:changed" }, () => {
          callbacksRef.current.onInvalidateThread();
        })
        .on("broadcast", { event: "typing:start" }, (payload) => {
          const senderId =
            typeof payload.payload?.userId === "string" ? payload.payload.userId : null;
          const displayName =
            typeof payload.payload?.displayName === "string"
              ? payload.payload.displayName
              : "Ai đó";
          if (!senderId || senderId === currentUser.id) {
            return;
          }

          setTypingUsers((prev) => {
            if (prev.some((u) => u.userId === senderId)) {
              return prev;
            }
            return [...prev, { userId: senderId, displayName }];
          });

          const prevTimer = timeoutsMap.get(senderId);
          if (prevTimer) {
            window.clearTimeout(prevTimer);
          }
          const timer = window.setTimeout(() => {
            setTypingUsers((prev) => prev.filter((u) => u.userId !== senderId));
            timeoutsMap.delete(senderId);
          }, 4000);
          timeoutsMap.set(senderId, timer);
        })
        .on("broadcast", { event: "typing:stop" }, (payload) => {
          const senderId =
            typeof payload.payload?.userId === "string" ? payload.payload.userId : null;
          if (!senderId) {
            return;
          }
          const prevTimer = timeoutsMap.get(senderId);
          if (prevTimer) {
            window.clearTimeout(prevTimer);
            timeoutsMap.delete(senderId);
          }
          setTypingUsers((prev) => prev.filter((u) => u.userId !== senderId));
        })
        .on("presence", { event: "sync" }, () => {
          const state = channel.presenceState<{ userId?: string }>();
          const ids = Object.keys(state);
          setThreadOnlineUsers(params.threadId, ids);
        })
        .subscribe((status) => {
          if (status === "SUBSCRIBED") {
            callbacksRef.current.onInvalidateMessages();
            callbacksRef.current.onInvalidatePins();
            callbacksRef.current.onInvalidateThread();
            if (activeStatusEnabled) {
              void channel.track({
                userId: currentUser.id,
                onlineAt: new Date().toISOString(),
              });
            } else {
              void channel.untrack();
            }
          }
        });
    };

    void setup();

    const { data: authSubscription } = supabase.auth.onAuthStateChange(
      (_event, session) => {
        void supabase.realtime.setAuth(session?.access_token).catch(() => {
          // Ignore transient auth refresh errors on Realtime socket.
        });
      },
    );

    return () => {
      active = false;
      authSubscription.subscription.unsubscribe();
      for (const timer of timeoutsMap.values()) {
        window.clearTimeout(timer);
      }
      timeoutsMap.clear();
      setTypingUsers([]);
      setThreadOnlineUsers(params.threadId, []);
      if (channelRef.current) {
        void supabase.removeChannel(channelRef.current);
        channelRef.current = null;
      }
    };
  }, [
    supabase,
    params.threadId,
    currentUser.id,
    activeStatusEnabled,
    setThreadOnlineUsers,
  ]);

  React.useEffect(() => {
    const channel = channelRef.current;
    if (!channel) {
      return;
    }
    if (activeStatusEnabled) {
      void channel.track({
        userId: currentUser.id,
        onlineAt: new Date().toISOString(),
      });
    } else {
      void channel.untrack();
    }
  }, [activeStatusEnabled, currentUser.id]);

  const sendTypingEvent = React.useCallback(
    (isTyping: boolean) => {
      const channel = channelRef.current;
      if (!channel) {
        return;
      }
      void channel.send({
        type: "broadcast",
        event: isTyping ? "typing:start" : "typing:stop",
        payload: {
          userId: currentUser.id,
          displayName: currentUser.displayName,
        },
      });
    },
    [currentUser.id, currentUser.displayName],
  );

  return { typingUsers, sendTypingEvent };
}
