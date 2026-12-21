import type { UploadFile } from "../uploads";

/**
 * The JSON of the group messaging API (`/group-messaging/`), for the Slack
 * page of a Product. Types only, no logic.
 */

export interface SlackPage<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

/** An ERP user, as the API describes the person behind a Slack account. */
export interface SlackErpUser {
  id: number;
  name: string;
  email: string;
  avatar_url: string;
}

/** A project in the API's own list: `id` is the Product id, as a string. */
export interface SlackProject {
  id: string;
  name: string;
  can_manage: boolean;
  workspace_count: number;
  /** Connected channels of this Product the user is invited to. */
  invited_channel_count: number;
}

export type SlackWorkspaceStatus =
  "active" | "revoked" | "error" | "disconnected";

export interface SlackWorkspace {
  id: number;
  provider: "slack" | "whatsapp";
  project_ref: string;
  external_account_id: string;
  display_name: string;
  status: SlackWorkspaceStatus;
  scopes: string[];
  missing_scopes: string[];
  last_error: string;
  created_at: string;
  can_manage: boolean;
}

export interface SlackChannel {
  id: number;
  connection: number;
  connection_name: string;
  provider?: "slack" | "whatsapp";
  project_ref?: string;
  external_id: string;
  name: string;
  kind: "public" | "private" | "group";
  is_member: boolean;
  is_archived: boolean;
  is_connected: boolean;
  needs_invite: boolean;
  /** The signed-in user is invited, so can open the channel. */
  is_invited: boolean;
  invited_count: number;
  unread_count?: number;
}

/** A Product member who can be invited to a channel. */
export interface SlackInvitee {
  /** The ERP user id, as a string. */
  id: string;
  name: string;
  email: string;
  avatar_url: string;
  invited: boolean;
}

export interface SlackMention {
  external_id: string;
  name: string;
  /** The exact piece of the message text to highlight, e.g. `@Jane Doe`. */
  text: string;
  user_ref: string;
  erp_user: SlackErpUser | null;
}

export interface SlackSender {
  id: number;
  external_id: string;
  display_name: string;
  real_name: string;
  alias?: string;
  avatar_url: string;
  erp_user: SlackErpUser | null;
}

export interface SlackAttachment {
  id: number;
  filename: string;
  mime_type: string;
  size: number;
  status: "pending" | "stored" | "failed" | "expired";
}

export type SlackMessageStatus =
  | "queued"
  | "sending"
  | "sent"
  | "delivered"
  | "read"
  | "failed"
  | "dead"
  | "received"
  | "deleted";

export interface SlackMessage {
  id: number;
  conversation: number;
  direction: "in" | "out";
  text: string;
  mentions: SlackMention[];
  sender: SlackSender | null;
  sender_name: string;
  sender_avatar_url: string;
  author: SlackErpUser | null;
  parent: number | null;
  reply_count: number;
  status: SlackMessageStatus;
  error_detail: string;
  version: number;
  created_at: string;
  edited_at: string | null;
  deleted_at: string | null;
  attachments: SlackAttachment[];
}

export interface SlackPerson {
  id: number;
  connection: number;
  connection_name?: string;
  external_id: string;
  username: string;
  display_name: string;
  real_name: string;
  alias?: string;
  is_bot?: boolean;
  is_deleted?: boolean;
  connected?: boolean;
  linked_user_refs?: string[];
  erp_users?: SlackErpUser[];
  email: string;
  avatar_url: string;
  linked_user_ref: string;
  link_source: "auto" | "manual" | "";
  erp_user: SlackErpUser | null;
}

/** Someone to offer while a user types `@`. */
export interface SlackMentionOption {
  handle: string;
  /** The ERP name for an ERP user, the Slack name for a Slack-only person. */
  name: string;
  avatar_url: string;
  external_id: string;
  linked_user_ref: string;
  erp_user: SlackErpUser | null;
}

/** The user's own Slack account in one workspace. */
export interface SlackAccountStatus {
  connection_id: number;
  workspace: string;
  required: boolean;
  linked: boolean;
  connected?: boolean;
  slack_user: {
    id: string;
    name: string;
    email: string;
    avatar_url: string;
  } | null;
}

/** Starting a Slack authorization: open `authorize_url`, then poll `state_id`. */
export interface SlackAuthStart {
  state_id: string;
  authorize_url: string;
  expires_at: string;
}

export interface SlackInstallStatus {
  status: "pending" | "completed" | "failed";
  error: string;
}

export interface SlackChannelConnectResult {
  results: {
    ref: string;
    id: number | null;
    name: string;
    status:
      | "connected"
      | "needs_invite"
      | "not_found"
      | "ambiguous"
      | "archived"
      | "failed";
    detail: string;
  }[];
}

export interface SlackOutboxEvent {
  id: number;
  message: number;
  event_type: "send" | "update" | "delete";
  status: "pending" | "claimed" | "sent" | "dead";
  attempts: number;
  next_attempt_at: string;
  last_error: string;
  created_at: string;
}

/** A person picked in the message box: the `@Name` shown and who it is. */
export interface SlackMentionPick {
  text: string;
  handle: string;
}

export interface SlackSendInput {
  conversationId: number;
  text: string;
  mentions?: SlackMentionPick[];
  files: UploadFile[];
  replyTo?: number;
}
