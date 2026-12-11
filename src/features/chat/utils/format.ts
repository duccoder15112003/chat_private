// SPDX-License-Identifier: MIT
import { formatRelativeTimeVi } from "@/lib/utils";
import type {
  AttachmentDTO,
  MessageItem,
  PublicProfile,
  ThemeId,
  ThreadMemberDTO,
  ThreadSummary,
} from "@/types/domain";

export interface ThreadThemeOption {
  id: ThemeId;
  label: string;
  swatchHex: string;
}

export const THREAD_THEMES: readonly ThreadThemeOption[] = [
  { id: "classic", label: "Cổ điển", swatchHex: "#2563EB" },
  { id: "ocean", label: "Đại dương", swatchHex: "#0369A1" },
  { id: "emerald", label: "Ngọc lục bảo", swatchHex: "#047857" },
  { id: "sunset", label: "Hoàng hôn", swatchHex: "#C2410C" },
  { id: "violet", label: "Tím oải hương", swatchHex: "#6D28D9" },
  { id: "graphite", label: "Than chì", swatchHex: "#334155" },
] as const;

export const QUICK_REACTION_EMOJIS = ["❤️", "😆", "😮", "😢", "😡", "👍"] as const;

export function isThreadMutedNow(
  isMuted: boolean | null | undefined,
  muteUntil: string | null | undefined,
  now: Date = new Date(),
): boolean {
  if (!isMuted) {
    return false;
  }
  if (!muteUntil) {
    return true;
  }
  const until = new Date(muteUntil);
  return Number.isNaN(until.getTime()) ? true : until > now;
}

export function getMemberDisplayName(member: ThreadMemberDTO | undefined): string {
  if (!member) {
    return "Người dùng";
  }
  return member.nickname?.trim() || member.profile.displayName;
}

export function getOtherDirectMember(
  thread: ThreadSummary,
  currentUserId: string,
): ThreadMemberDTO | undefined {
  if (thread.type !== "direct") {
    return undefined;
  }
  return thread.members.find((m) => m.userId !== currentUserId) ?? thread.members[0];
}

export function getThreadDisplayName(
  thread: ThreadSummary,
  currentUserId: string,
): string {
  if (thread.type === "direct") {
    const other = getOtherDirectMember(thread, currentUserId);
    return getMemberDisplayName(other);
  }
  if (thread.title?.trim()) {
    return thread.title.trim();
  }
  const activeMembers = thread.members.filter(
    (m) => m.leftAt === null && m.userId !== currentUserId,
  );
  if (activeMembers.length === 0) {
    return "Nhóm trò chuyện";
  }
  return activeMembers
    .slice(0, 3)
    .map((m) => getMemberDisplayName(m))
    .join(", ");
}

export function getThreadAvatarUrl(
  thread: ThreadSummary,
  currentUserId: string,
): string | null {
  if (thread.type === "direct") {
    return getOtherDirectMember(thread, currentUserId)?.profile.avatarUrl ?? null;
  }
  return thread.avatarUrl;
}

export function isUserRecentlyActive(
  lastActiveAt: string | null | undefined,
  onlineUserIds: Set<string>,
  userId: string,
): boolean {
  if (onlineUserIds.has(userId)) {
    return true;
  }
  if (!lastActiveAt) {
    return false;
  }
  const ts = new Date(lastActiveAt).getTime();
  if (Number.isNaN(ts)) {
    return false;
  }
  return Date.now() - ts <= 3 * 60 * 1000;
}

export function getActiveStatusLabel(
  profile: PublicProfile | undefined,
  onlineUserIds: Set<string>,
  viewerActiveStatusEnabled: boolean,
): string {
  if (!viewerActiveStatusEnabled || !profile) {
    return "";
  }
  if (onlineUserIds.has(profile.id)) {
    return "Đang hoạt động";
  }
  if (!profile.lastActiveAt) {
    return "";
  }
  const diffMs = Date.now() - new Date(profile.lastActiveAt).getTime();
  if (Number.isNaN(diffMs)) {
    return "";
  }
  if (diffMs <= 3 * 60 * 1000) {
    return "Đang hoạt động";
  }
  return `Hoạt động ${formatRelativeTimeVi(profile.lastActiveAt)} trước`;
}

export function formatMessagePreview(
  message: MessageItem | null,
  currentUserId: string,
  members: ThreadMemberDTO[],
): string {
  if (!message) {
    return "Hãy bắt đầu cuộc trò chuyện";
  }

  if (message.isUnsent) {
    return message.senderId === currentUserId
      ? "Bạn đã thu hồi một tin nhắn"
      : "Tin nhắn đã được thu hồi";
  }

  const isOwn = message.senderId === currentUserId;
  const senderMember = members.find((m) => m.userId === message.senderId);
  const senderPrefix = isOwn
    ? "Bạn: "
    : members.length > 2 && senderMember
      ? `${getMemberDisplayName(senderMember)}: `
      : "";

  switch (message.type) {
    case "system":
      return message.content ?? "Cập nhật cuộc trò chuyện";
    case "image":
      return `${senderPrefix}Đã gửi một hình ảnh`;
    case "video":
      return `${senderPrefix}Đã gửi một video`;
    case "audio":
      return `${senderPrefix}Đã gửi một clip âm thanh`;
    case "file":
      return `${senderPrefix}đã gửi một file đính kèm`;
    case "sticker":
      return `${senderPrefix}Đã gửi một nhãn dán`;
    case "gif":
      return `${senderPrefix}Đã gửi một ảnh GIF`;
    case "poll":
      return `${senderPrefix}Đã tạo thăm dò ý kiến`;
    case "emoji":
    case "text":
      return `${senderPrefix}${message.content?.trim() || ""}`;
    default:
      return `${senderPrefix}Tin nhắn mới`;
  }
}

export function getAttachmentSrc(attachment: AttachmentDTO): string {
  if (attachment.signedUrl && attachment.signedUrl.startsWith("https://")) {
    return attachment.signedUrl;
  }
  return `/api/cloudinary/asset?attachmentId=${encodeURIComponent(attachment.id)}&redirect=1`;
}

export function isSingleLargeEmoji(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed || trimmed.length > 16) {
    return false;
  }
  const hasAsciiOrWord = /[a-zA-Z0-9\p{L}]/u.test(trimmed);
  if (hasAsciiOrWord) {
    return false;
  }
  return /\p{Extended_Pictographic}/u.test(trimmed);
}

export interface TextSegment {
  type: "text" | "link";
  value: string;
}

const HTTPS_URL_REGEX = /(https:\/\/[^\s<>"'`]+)/g;

export function parseSafeTextSegments(content: string): TextSegment[] {
  const segments: TextSegment[] = [];
  let lastIndex = 0;

  for (const match of content.matchAll(HTTPS_URL_REGEX)) {
    const rawUrl = match[0];
    const startIndex = match.index ?? 0;

    if (startIndex > lastIndex) {
      segments.push({ type: "text", value: content.slice(lastIndex, startIndex) });
    }

    const cleanedUrl = rawUrl.replace(/[),.;!?]+$/, "");
    const trailingPunct = rawUrl.slice(cleanedUrl.length);

    let isValid = false;
    try {
      const parsed = new URL(cleanedUrl);
      isValid = parsed.protocol === "https:";
    } catch {
      isValid = false;
    }

    if (isValid) {
      segments.push({ type: "link", value: cleanedUrl });
      if (trailingPunct) {
        segments.push({ type: "text", value: trailingPunct });
      }
    } else {
      segments.push({ type: "text", value: rawUrl });
    }

    lastIndex = startIndex + rawUrl.length;
  }

  if (lastIndex < content.length) {
    segments.push({ type: "text", value: content.slice(lastIndex) });
  }

  return segments;
}

export function extractSafeUrls(content: string): string[] {
  return parseSafeTextSegments(content)
    .filter((segment) => segment.type === "link")
    .map((segment) => segment.value);
}

export function formatMessageTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return "";
  }
  return new Intl.DateTimeFormat("vi-VN", {
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

export function formatMessageDateDivider(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return "";
  }
  const now = new Date();
  const isToday =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();

  if (isToday) {
    return `Hôm nay, ${formatMessageTimestamp(iso)}`;
  }

  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const isYesterday =
    date.getFullYear() === yesterday.getFullYear() &&
    date.getMonth() === yesterday.getMonth() &&
    date.getDate() === yesterday.getDate();

  if (isYesterday) {
    return `Hôm qua, ${formatMessageTimestamp(iso)}`;
  }

  return new Intl.DateTimeFormat("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

export function playSubtleNotificationTone(): void {
  if (typeof window === "undefined") {
    return;
  }
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) {
      return;
    }
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(660, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.08);
    gain.gain.setValueAtTime(0.001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.06, ctx.currentTime + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.16);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.17);
    window.setTimeout(() => {
      void ctx.close().catch(() => undefined);
    }, 250);
  } catch {
    // Ignore audio context autoplay restrictions
  }
}
