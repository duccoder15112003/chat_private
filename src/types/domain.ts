// SPDX-License-Identifier: MIT

export type ThemeId = "classic" | "ocean" | "emerald" | "sunset" | "violet" | "graphite";

export type DarkModePreference = "off" | "on" | "auto";

export type ThreadType = "direct" | "group";

export type ThreadMemberRole = "admin" | "member";

export type RequestStatus = "pending" | "accepted";

export type MessageType =
  | "text"
  | "image"
  | "video"
  | "file"
  | "audio"
  | "sticker"
  | "gif"
  | "emoji"
  | "poll"
  | "system";

export type AttachmentResourceType = "image" | "video" | "raw";

export type AttachmentDeliveryType = "authenticated" | "upload";

export type CallType = "audio" | "video";

export type CallStatus = "ringing" | "active" | "ended" | "missed" | "declined";

export type CallParticipantStatus = "invited" | "joined" | "declined" | "left" | "missed";

export type MessageDeliveryStatus = "sending" | "sent" | "delivered" | "read" | "failed";

export interface PublicProfile {
  id: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  bio?: string;
  lastActiveAt: string | null;
}

export interface NotificationPreferences {
  userId: string;
  soundEnabled: boolean;
  browserNotifications: boolean;
  doNotDisturb: boolean;
  darkMode: DarkModePreference;
  activeStatusEnabled: boolean;
  updatedAt: string;
}

export interface ThreadMemberDTO {
  threadId: string;
  userId: string;
  nickname: string | null;
  role: ThreadMemberRole;
  addedBy: string | null;
  joinedByInvite: boolean;
  joinedAt: string;
  leftAt: string | null;
  requestStatus: RequestStatus;
  profile: PublicProfile;
}

export interface ThreadMemberSettingsDTO {
  threadId: string;
  userId: string;
  isMuted: boolean;
  muteUntil: string | null;
  isArchived: boolean;
  markedUnread: boolean;
  clearedAt: string | null;
  readReceiptsEnabled: boolean;
}

export interface ThreadReadStateDTO {
  threadId: string;
  userId: string;
  lastDeliveredMessageId: string | null;
  lastDeliveredAt: string | null;
  lastReadMessageId: string | null;
  lastReadAt: string | null;
}

export interface AttachmentDTO {
  id: string;
  messageId: string;
  cloudinaryPublicId: string;
  resourceType: AttachmentResourceType;
  deliveryType: AttachmentDeliveryType;
  format: string | null;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  width: number | null;
  height: number | null;
  durationMs: number | null;
  signedUrl?: string | null;
  createdAt: string;
}

export interface ReactionSummary {
  emoji: string;
  count: number;
  reactedByMe: boolean;
  users: Pick<PublicProfile, "id" | "username" | "displayName" | "avatarUrl">[];
}

export interface PollOptionDTO {
  id: string;
  pollId: string;
  text: string;
  position: number;
  voteCount: number;
  votedByMe: boolean;
}

export interface PollDTO {
  id: string;
  messageId: string;
  question: string;
  allowsMultiple: boolean;
  totalVotes: number;
  options: PollOptionDTO[];
  createdAt: string;
}

export interface MessageReplyPreview {
  id: string;
  senderId: string;
  senderName: string;
  type: MessageType;
  content: string | null;
  isUnsent: boolean;
}

export interface MessageItem {
  id: string;
  clientMessageId: string;
  threadId: string;
  senderId: string;
  sender?: PublicProfile;
  type: MessageType;
  content: string | null;
  metadata: Record<string, unknown>;
  replyToMessageId: string | null;
  replyTo?: MessageReplyPreview | null;
  isUnsent: boolean;
  createdAt: string;
  updatedAt: string;
  deliveryStatus?: MessageDeliveryStatus;
  attachments: AttachmentDTO[];
  reactions: ReactionSummary[];
  poll: PollDTO | null;
}

export interface ThreadSummary {
  id: string;
  type: ThreadType;
  title: string | null;
  avatarUrl: string | null;
  themeId: ThemeId;
  customEmoji: string;
  inviteCode: string | null;
  createdBy: string;
  lastMessageAt: string;
  createdAt: string;
  updatedAt: string;
  members: ThreadMemberDTO[];
  settings: ThreadMemberSettingsDTO | null;
  readStates: ThreadReadStateDTO[];
  lastMessage: MessageItem | null;
  unreadCount: number;
}

export interface CallParticipantDTO {
  callId: string;
  userId: string;
  status: CallParticipantStatus;
  joinedAt: string | null;
  leftAt: string | null;
  profile?: PublicProfile;
}

export interface CallSessionDTO {
  id: string;
  threadId: string;
  initiatorId: string;
  callType: CallType;
  roomName: string;
  status: CallStatus;
  maxParticipants: number;
  startedAt: string;
  endedAt: string | null;
  participants: CallParticipantDTO[];
}

export interface GifItemDTO {
  id: string;
  title: string;
  previewUrl: string;
  gifUrl: string;
  width: number;
  height: number;
}

export interface UnsentAttachmentDescriptor {
  cloudinary_public_id: string;
  resource_type: AttachmentResourceType;
  delivery_type: AttachmentDeliveryType;
}

export type FriendRequestStatus = "pending" | "accepted" | "declined" | "canceled";

export type FriendshipRelation =
  "none" | "friends" | "outgoing_pending" | "incoming_pending" | "blocked";

export interface FriendRequestDTO {
  id: string;
  senderId: string;
  receiverId: string;
  status: FriendRequestStatus;
  message: string;
  createdAt: string;
  respondedAt: string | null;
  profile: PublicProfile;
}

export interface FriendRelationshipStatus {
  relation: FriendshipRelation;
  requestId: string | null;
}
