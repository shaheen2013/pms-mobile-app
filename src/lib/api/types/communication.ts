/**
 * Product > Communication: Slack-style channels, messages and threads for one
 * Product, from the API and socket in `communication-live/`. Direct messages and
 * the parked unit Inbox are still demo data (`business-units/communication.ts`),
 * so their shapes are only planned.
 */
export type ChannelVisibility = "public" | "private";

/** The audience label shown next to an author's name. */
export type CommunicationRole =
  "product_manager" | "developer" | "designer" | "qa" | "client";

/** "Not available" is the absence of a status: the server hasn't reported one. */
export type PresenceStatus = "online" | "offline";

/** Which channel a hook is for. */
export interface ChannelRef {
  unitId: number;
  projectId: number;
  channelId: number;
}

export interface CommunicationMember {
  /** The user id, which is what the channel endpoints take. */
  id: number;
  /** What online status is keyed by. The demo people don't have one. */
  employee_id?: number;
  name: string;
  /** Only the mock has this; the channel member API doesn't send a role. */
  role?: CommunicationRole;
  avatar_url: string | null;
  /** True for the signed-in user. */
  is_me: boolean;
}

/** A member as listed on one channel. */
export interface ChannelMember extends CommunicationMember {
  /** What removing them takes; null for a public-channel member without a row. */
  membership_id: number | null;
}

export interface Channel {
  id: number;
  /** Whether the signed-in user starred it. */
  is_favorite?: boolean;
  name: string;
  description: string;
  visibility: ChannelVisibility;
  /** The Product's `general` channel: it can't be edited or deleted. */
  is_default: boolean;
  member_count: number;
  unread_count: number;
  /** True when the signed-in user can edit or delete it and manage its members. */
  can_manage: boolean;
  created_at: string;
}

export interface MessageAttachment {
  id: number;
  name: string;
  /** The real API doesn't send a size. */
  size?: number;
  /** Empty when the API doesn't send one. */
  content_type: string;
  url: string;
}

/** A link to a product entry (requirement, task, ...) posted with a message. */
export interface MessageEntryLink {
  id: number;
  code: string;
  title: string;
  url: string;
}

export interface MessageReaction {
  kind: "thumbs_up";
  count: number;
  reacted_by_me: boolean;
  /** Who reacted, earliest first. */
  reactors: Pick<CommunicationMember, "id" | "name" | "avatar_url" | "is_me">[];
}

export interface ChannelMessage {
  id: number;
  channel: number;
  /** The thread's root message; null for a top-level message. */
  parent: number | null;
  author: CommunicationMember;
  /** Plain text. `**bold**`, lines starting with `- `, and `@Name` mentions. */
  body: string;
  mentions: Pick<CommunicationMember, "id" | "name">[];
  attachments: MessageAttachment[];
  entry_links: MessageEntryLink[];
  reactions: MessageReaction[];
  reply_count: number;
  /** Everyone who replied, first reply first; empty without replies. */
  reply_authors: Pick<CommunicationMember, "id" | "name" | "avatar_url">[];
  last_reply_at: string | null;
  edited?: boolean;
  /** Kept in the list, with its body gone, so a thread under it stays reachable. */
  is_deleted?: boolean;
  created_at: string;
}

export interface MessageThread {
  root: ChannelMessage;
  replies: ChannelMessage[];
}

/** A search hit, with the channel it was posted in. */
export interface MessageSearchResult extends ChannelMessage {
  channel_name: string;
}

export interface CreateChannelInput {
  name: string;
  description: string;
  visibility: ChannelVisibility;
  /** Private channels only; the creator is added by the server. */
  member_ids: number[];
}

export interface UpdateChannelInput {
  name: string;
  description: string;
}
