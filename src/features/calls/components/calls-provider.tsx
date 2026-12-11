// SPDX-License-Identifier: MIT
"use client";

import * as React from "react";
import { toast } from "sonner";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import type {
  CallParticipantDTO,
  CallParticipantStatus,
  CallSessionDTO,
  CallStatus,
  CallType,
  ThreadType,
} from "@/types/domain";
import { useRingtone } from "../hooks/use-ringtone";
import type {
  ActiveCallSession,
  CallChangeBroadcastPayload,
  CallParticipantInfo,
  CallStartApiResponse,
  CallTokenApiResponse,
  CallUiStatus,
} from "../types";
import { CallRoomOverlay } from "./call-room-overlay";
import { IncomingCallModal } from "./incoming-call-modal";

const CALL_RING_TIMEOUT_MS = 30_000;

export interface CallActionsContextValue {
  startCall: (threadId: string, callType: "audio" | "video") => Promise<void>;
}

const CallActionsContext = React.createContext<CallActionsContextValue | null>(null);

export function useCallActions(): CallActionsContextValue {
  const ctx = React.useContext(CallActionsContext);
  if (!ctx) {
    throw new Error("useCallActions must be used within CallsProvider");
  }
  return ctx;
}

function isCallStatus(value: unknown): value is CallStatus {
  return (
    value === "ringing" ||
    value === "active" ||
    value === "ended" ||
    value === "missed" ||
    value === "declined"
  );
}

function parseCallChangePayload(raw: unknown): CallChangeBroadcastPayload {
  if (typeof raw !== "object" || raw === null) {
    return {};
  }
  const obj = raw as Record<string, unknown>;
  return {
    id: typeof obj.id === "string" ? obj.id : undefined,
    thread_id: typeof obj.thread_id === "string" ? obj.thread_id : undefined,
    status: isCallStatus(obj.status) ? obj.status : undefined,
  };
}

function isTerminalStatus(status: CallStatus): boolean {
  return status === "ended" || status === "missed" || status === "declined";
}

function getTerminalToastMessage(status: CallStatus): string {
  if (status === "missed") {
    return "Không có phản hồi.";
  }
  if (status === "declined") {
    return "Cuộc gọi bị từ chối.";
  }
  return "Cuộc gọi đã kết thúc.";
}

export interface CallsProviderProps {
  userId: string;
  children: React.ReactNode;
}

export function CallsProvider({ userId, children }: CallsProviderProps) {
  const supabase = React.useMemo(() => createBrowserSupabaseClient(), []);

  const [uiStatus, setUiStatus] = React.useState<CallUiStatus>("idle");
  const [activeSession, setActiveSession] = React.useState<ActiveCallSession | null>(
    null,
  );
  const [isResponding, setIsResponding] = React.useState(false);

  const uiStatusRef = React.useRef<CallUiStatus>(uiStatus);
  const activeSessionRef = React.useRef<ActiveCallSession | null>(activeSession);
  const startingRef = React.useRef(false);
  const localTerminatedCallIdRef = React.useRef<string | null>(null);

  React.useEffect(() => {
    uiStatusRef.current = uiStatus;
  }, [uiStatus]);

  React.useEffect(() => {
    activeSessionRef.current = activeSession;
  }, [activeSession]);

  const shouldPlayRingtone =
    uiStatus === "ringing-incoming" && Boolean(activeSession?.ringtoneAllowed);
  useRingtone(shouldPlayRingtone);

  const resetCallState = React.useCallback(() => {
    setUiStatus("idle");
    setActiveSession(null);
    setIsResponding(false);
  }, []);

  const fetchCallSessionMetadata = React.useCallback(
    async (
      callDto: CallSessionDTO,
      tokens?: { token: string | null; serverUrl: string | null },
    ): Promise<ActiveCallSession | null> => {
      const [
        { data: thread },
        { data: members },
        { data: callParticipants },
        { data: preferences },
        { data: memberSettings },
      ] = await Promise.all([
        supabase
          .from("threads")
          .select("id, type, title, avatar_url")
          .eq("id", callDto.threadId)
          .maybeSingle(),
        supabase
          .from("thread_members")
          .select("user_id, nickname")
          .eq("thread_id", callDto.threadId)
          .is("left_at", null),
        supabase.from("call_participants").select("*").eq("call_id", callDto.id),
        supabase
          .from("user_preferences")
          .select("sound_enabled, do_not_disturb")
          .eq("user_id", userId)
          .maybeSingle(),
        supabase
          .from("thread_member_settings")
          .select("is_muted, mute_until")
          .eq("thread_id", callDto.threadId)
          .eq("user_id", userId)
          .maybeSingle(),
      ]);

      if (!thread) {
        return null;
      }

      const memberIds = Array.from(
        new Set([
          ...(members ?? []).map((m) => m.user_id),
          callDto.initiatorId,
          ...(callParticipants ?? []).map((p) => p.user_id),
        ]),
      );

      const { data: profiles } =
        memberIds.length > 0
          ? await supabase
              .from("profiles")
              .select("id, display_name, avatar_url")
              .in("id", memberIds)
          : { data: [] };

      const nicknameByUserId = new Map<string, string>();
      for (const member of members ?? []) {
        if (member.nickname) {
          nicknameByUserId.set(member.user_id, member.nickname);
        }
      }

      const participantsById: Record<string, CallParticipantInfo> = {};
      for (const profile of profiles ?? []) {
        const nickname = nicknameByUserId.get(profile.id);
        participantsById[profile.id] = {
          userId: profile.id,
          displayName: nickname ?? profile.display_name,
          avatarUrl: profile.avatar_url,
        };
      }

      const mappedParticipants: CallParticipantDTO[] = (callParticipants ?? []).map(
        (p) => ({
          callId: p.call_id,
          userId: p.user_id,
          status: p.status as CallParticipantStatus,
          joinedAt: p.joined_at,
          leftAt: p.left_at,
        }),
      );

      const threadType = thread.type as ThreadType;
      const otherMember = (members ?? []).find((m) => m.user_id !== userId);
      const otherInfo = otherMember ? participantsById[otherMember.user_id] : undefined;
      const initiatorInfo = participantsById[callDto.initiatorId];

      const callerName =
        callDto.initiatorId === userId
          ? (otherInfo?.displayName ?? thread.title ?? "Thành viên")
          : (initiatorInfo?.displayName ?? "Thành viên");
      const callerAvatarUrl =
        callDto.initiatorId === userId
          ? (otherInfo?.avatarUrl ?? thread.avatar_url)
          : (initiatorInfo?.avatarUrl ?? null);

      const threadTitle =
        threadType === "group"
          ? (thread.title ?? "Nhóm trò chuyện")
          : (otherInfo?.displayName ?? callerName);

      const isThreadMuted = Boolean(
        memberSettings?.is_muted &&
        (memberSettings.mute_until === null ||
          new Date(memberSettings.mute_until).getTime() > Date.now()),
      );

      const ringtoneAllowed =
        (preferences?.sound_enabled ?? true) &&
        !(preferences?.do_not_disturb ?? false) &&
        !isThreadMuted;

      return {
        call: {
          ...callDto,
          participants:
            mappedParticipants.length > 0 ? mappedParticipants : callDto.participants,
        },
        threadTitle,
        threadAvatarUrl: thread.avatar_url,
        threadType,
        callerName,
        callerAvatarUrl,
        participantsById,
        token: tokens?.token ?? null,
        serverUrl: tokens?.serverUrl ?? null,
        ringtoneAllowed,
      };
    },
    [supabase, userId],
  );

  const syncIncomingCalls = React.useCallback(async () => {
    if (uiStatusRef.current !== "idle") {
      return;
    }

    const { data: activeCalls } = await supabase
      .from("calls")
      .select("*")
      .eq("status", "ringing")
      .order("started_at", { ascending: false })
      .limit(5);

    if (!activeCalls || activeCalls.length === 0) {
      return;
    }

    const nowMs = Date.now();
    for (const row of activeCalls) {
      if (row.initiator_id === userId) {
        continue;
      }
      const startedMs = new Date(row.started_at).getTime();
      if (Number.isNaN(startedMs) || nowMs - startedMs >= CALL_RING_TIMEOUT_MS) {
        continue;
      }

      const { data: myParticipant } = await supabase
        .from("call_participants")
        .select("status")
        .eq("call_id", row.id)
        .eq("user_id", userId)
        .maybeSingle();

      if (myParticipant && myParticipant.status !== "invited") {
        continue;
      }

      const callDto: CallSessionDTO = {
        id: row.id,
        threadId: row.thread_id,
        initiatorId: row.initiator_id,
        callType: row.call_type as CallType,
        roomName: row.room_name,
        status: row.status as CallStatus,
        maxParticipants: row.max_participants,
        startedAt: row.started_at,
        endedAt: row.ended_at,
        participants: [],
      };

      const session = await fetchCallSessionMetadata(callDto);
      if (!session || uiStatusRef.current !== "idle") {
        return;
      }

      setActiveSession(session);
      setUiStatus("ringing-incoming");
      return;
    }
  }, [fetchCallSessionMetadata, supabase, userId]);

  const handleCallChangedEvent = React.useCallback(
    async (rawPayload: unknown) => {
      const payload = parseCallChangePayload(rawPayload);
      const currentSession = activeSessionRef.current;
      const currentStatus = uiStatusRef.current;

      if (currentSession && payload.id === currentSession.call.id) {
        if (payload.status && isTerminalStatus(payload.status)) {
          const wasLocallyTerminated =
            localTerminatedCallIdRef.current === currentSession.call.id;
          localTerminatedCallIdRef.current = null;
          resetCallState();
          if (!wasLocallyTerminated) {
            toast.info(getTerminalToastMessage(payload.status));
          }
          return;
        }

        if (payload.status === "active") {
          setActiveSession((prev) =>
            prev ? { ...prev, call: { ...prev.call, status: "active" } } : prev,
          );
          if (currentStatus === "ringing-outgoing") {
            setUiStatus("in-call");
          }
          return;
        }
      }

      if (currentStatus === "idle" && (!payload.status || payload.status === "ringing")) {
        await syncIncomingCalls();
      }
    },
    [resetCallState, syncIncomingCalls],
  );

  // Subscribe to private user:{userId} Realtime channel and sync on mount
  React.useEffect(() => {
    let active = true;
    const topic = `user:${userId}`;
    const channel = supabase.channel(topic, {
      config: { private: true },
    });

    channel
      .on("broadcast", { event: "call:changed" }, (message) => {
        if (!active) {
          return;
        }
        void handleCallChangedEvent(message.payload);
      })
      .on("broadcast", { event: "thread:ping" }, (payload) => {
        if (!active || typeof window === "undefined") {
          return;
        }
        window.dispatchEvent(
          new CustomEvent("chat-private:thread-ping", { detail: payload.payload }),
        );
      })
      .on("broadcast", { event: "friend:changed" }, (payload) => {
        if (!active || typeof window === "undefined") {
          return;
        }
        window.dispatchEvent(
          new CustomEvent("chat-private:friend-changed", { detail: payload.payload }),
        );
      });

    const setupSubscription = async () => {
      try {
        await supabase.realtime.setAuth();
      } catch {
        // Realtime client will retry with existing session token if available.
      }
      if (!active) {
        return;
      }
      channel.subscribe((status) => {
        if (status === "SUBSCRIBED" && active) {
          void syncIncomingCalls();
          if (typeof window !== "undefined") {
            window.dispatchEvent(new CustomEvent("chat-private:user-channel-subscribed"));
          }
        }
      });
    };

    void setupSubscription();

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
      void supabase.removeChannel(channel);
    };
  }, [handleCallChangedEvent, supabase, syncIncomingCalls, userId]);

  const sendRespondAction = React.useCallback(
    async (callId: string, action: "decline" | "end" | "timeout") => {
      const response = await fetch("/api/calls/respond", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ callId, action }),
      });
      if (!response.ok) {
        const data = (await response.json().catch(() => null)) as {
          error?: string;
        } | null;
        throw new Error(data?.error ?? "Không thể cập nhật trạng thái cuộc gọi.");
      }
    },
    [],
  );

  // 30-second unanswered ring timeout
  React.useEffect(() => {
    if (
      (uiStatus !== "ringing-outgoing" && uiStatus !== "ringing-incoming") ||
      !activeSession ||
      activeSession.call.status !== "ringing"
    ) {
      return;
    }

    const callId = activeSession.call.id;
    const startedMs = new Date(activeSession.call.startedAt).getTime();
    const elapsedMs = Number.isNaN(startedMs) ? 0 : Math.max(0, Date.now() - startedMs);
    const remainingMs = Math.max(0, CALL_RING_TIMEOUT_MS - elapsedMs);

    const timerId = window.setTimeout(() => {
      const wasOutgoing = uiStatusRef.current === "ringing-outgoing";
      localTerminatedCallIdRef.current = callId;
      resetCallState();

      void sendRespondAction(callId, "timeout")
        .then(() => {
          if (wasOutgoing) {
            toast.info("Không có phản hồi.");
          }
        })
        .catch(() => {
          // Ignore timeout race if call was already answered or ended.
        });
    }, remainingMs);

    return () => {
      window.clearTimeout(timerId);
    };
  }, [activeSession, resetCallState, sendRespondAction, uiStatus]);

  const startCall = React.useCallback(
    async (threadId: string, callType: "audio" | "video") => {
      if (startingRef.current || uiStatusRef.current !== "idle") {
        toast.error("Bạn đang có một cuộc gọi khác.");
        return;
      }

      startingRef.current = true;
      try {
        const response = await fetch("/api/calls/start", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ threadId, callType }),
        });

        const data = (await response.json().catch(() => null)) as
          CallStartApiResponse | { error?: string } | null;

        if (!response.ok || !data || !("call" in data) || !data.call) {
          toast.error(data?.error ?? "Không thể bắt đầu cuộc gọi.");
          return;
        }

        const session = await fetchCallSessionMetadata(data.call, {
          token: data.token,
          serverUrl: data.serverUrl,
        });

        if (!session) {
          toast.error("Không thể tải thông tin cuộc gọi.");
          return;
        }

        localTerminatedCallIdRef.current = null;
        setActiveSession(session);
        if (data.call.status === "active" || data.call.initiatorId !== userId) {
          setUiStatus("in-call");
        } else {
          setUiStatus("ringing-outgoing");
        }
      } catch {
        toast.error("Không thể kết nối đến máy chủ cuộc gọi.");
      } finally {
        startingRef.current = false;
      }
    },
    [fetchCallSessionMetadata, userId],
  );

  const handleAcceptIncoming = React.useCallback(async () => {
    const current = activeSessionRef.current;
    if (!current || isResponding) {
      return;
    }

    setIsResponding(true);
    try {
      const response = await fetch("/api/calls/token", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ callId: current.call.id }),
      });

      const data = (await response.json().catch(() => null)) as
        CallTokenApiResponse | { error?: string } | null;

      if (!response.ok || !data || !("token" in data)) {
        resetCallState();
        toast.error(data?.error ?? "Không thể tham gia cuộc gọi.");
        return;
      }

      setActiveSession((prev) =>
        prev
          ? {
              ...prev,
              call: data.call,
              token: data.token,
              serverUrl: data.serverUrl,
            }
          : prev,
      );
      setUiStatus("in-call");
    } catch {
      resetCallState();
      toast.error("Không thể kết nối đến phòng gọi.");
    } finally {
      setIsResponding(false);
    }
  }, [isResponding, resetCallState]);

  const handleDeclineIncoming = React.useCallback(async () => {
    const current = activeSessionRef.current;
    if (!current || isResponding) {
      return;
    }

    const callId = current.call.id;
    localTerminatedCallIdRef.current = callId;
    resetCallState();

    try {
      await sendRespondAction(callId, "decline");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Không thể từ chối cuộc gọi.");
    }
  }, [isResponding, resetCallState, sendRespondAction]);

  const handleEndCall = React.useCallback(async () => {
    const current = activeSessionRef.current;
    if (!current || isResponding) {
      return;
    }

    const callId = current.call.id;
    localTerminatedCallIdRef.current = callId;
    setIsResponding(true);
    resetCallState();

    try {
      await sendRespondAction(callId, "end");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Không thể kết thúc cuộc gọi.",
      );
    }
  }, [isResponding, resetCallState, sendRespondAction]);

  const handleUnexpectedDisconnect = React.useCallback(() => {
    const current = activeSessionRef.current;
    if (!current) {
      return;
    }
    const callId = current.call.id;
    localTerminatedCallIdRef.current = callId;
    resetCallState();
    toast.info("Kết nối cuộc gọi đã bị ngắt.");
    void sendRespondAction(callId, "end").catch(() => {
      // Ignore cleanup failure if call already ended on server.
    });
  }, [resetCallState, sendRespondAction]);

  const contextValue = React.useMemo<CallActionsContextValue>(
    () => ({ startCall }),
    [startCall],
  );

  return (
    <CallActionsContext.Provider value={contextValue}>
      {children}

      <IncomingCallModal
        open={uiStatus === "ringing-incoming"}
        session={activeSession}
        isSubmitting={isResponding}
        onAccept={() => {
          void handleAcceptIncoming();
        }}
        onDecline={() => {
          void handleDeclineIncoming();
        }}
      />

      {(uiStatus === "ringing-outgoing" || uiStatus === "in-call") && activeSession ? (
        <CallRoomOverlay
          session={activeSession}
          uiStatus={uiStatus}
          isEnding={isResponding}
          onEndCall={() => {
            void handleEndCall();
          }}
          onUnexpectedDisconnect={handleUnexpectedDisconnect}
        />
      ) : null}
    </CallActionsContext.Provider>
  );
}
