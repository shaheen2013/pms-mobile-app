/** `Notification.notification_type` — the full enum HR now publishes. */
export const NOTIFICATION_TYPES = [
  "task_created",
  "task_status_changed",
  "task_sprint_moved",
  "task_position_changed",
  "assignee_added",
  "assignee_removed",
  "watcher_added",
  "watcher_removed",
  "comment_added",
  "comment_edited",
  "comment_deleted",
  "attachment_added",
  "attachment_deleted",
  "task_deleted",
  "task_restored",
  "milestone_created",
  "milestone_updated",
  "sprint_created",
  "sprint_updated",
  "meeting_scheduled",
  "playbook_published",
  "playbook_updated",
  "guidance_published",
  "guidance_updated",
  "credential_created",
  "credential_updated",
  "blocker_assigned",
  "blocker_decision_requested",
  "blocker_decision_recorded",
  "blocker_resolved",
  "blocker_reopened",
  "custom",
] as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

/** `Notification.status` — delivery status, not read status; see `is_unread`/`read_at` for that. */
export const NOTIFICATION_STATUSES = [
  "pending",
  "sent",
  "failed",
  "read",
] as const;
export type NotificationStatus = (typeof NOTIFICATION_STATUSES)[number];

/** A person as `recipient_detail`/`assignee_detail` describe them. */
export interface NotificationPersonSummary {
  id: number;
  name: string;
  email: string;
  image: string | null;
}

/**
 * `content_object_summary` — what the notification is about. Only the "task"
 * shape is confirmed so far (the fields below), so everything past `id`/`type`
 * is optional: a future type (e.g. "milestone", "sprint", "comment") may not
 * carry sprint/milestone/project ids the same way.
 *
 * `id` mirrors `content_type`'s id, not the referenced object's - use the
 * notification's own `object_id` for the actual task/milestone/etc. id.
 */
export interface NotificationObjectSummary {
  id: number;
  type: string;
  title: string;
  parent_type?: string;
  task_id?: number;
  business_unit_name?: string;
  sprint_id?: number;
  milestone_id?: number;
  business_unit_id?: number;
  project_id?: number;
  /** Set when `type` is "task": its milestone, sprint and project names. */
  milestone_name?: string;
  sprint_name?: string;
  project_name?: string;
  /** Set when `type` is "boardtask". */
  board_id?: number;
  board_name?: string;
  column_id?: number;
  column_name?: string;
  /** Optional communication / Slack routing ids. */
  channel_id?: number;
  conversation_id?: number;
}

/** GET /pms/notifications/ — one row of the bell dropdown. */
export interface Notification {
  id: number;
  recipient: number;
  recipient_detail: NotificationPersonSummary;
  notification_type: NotificationType;
  title: string;
  message: string;
  display_message: string;
  channels: string[];
  status: NotificationStatus;
  read_at: string | null;
  content_type: number | string;
  object_id: number;
  content_object_summary: NotificationObjectSummary | null;
  payload: Record<string, unknown>;
  /** Present when `notification_type` is one of the assignee_* events; null otherwise. */
  assignee_detail: NotificationPersonSummary[] | null;
  is_unread: boolean;
  created_at: string;
  updated_at: string;
}

export interface NotificationPage {
  count: number;
  next: string | null;
  previous: string | null;
  results: Notification[];
}

/**
 * One row of GET /pms/notification-preferences/preferences/: whether the
 * signed-in user receives `event`. `event` is a string rather than
 * `NotificationType` because HR lists more events than that enum holds.
 */
export interface NotificationPreference {
  id: number;
  /** Display name, e.g. "Feature Updated". */
  event_label: string;
  event: string;
  /** The section it is listed under, e.g. "tasks". */
  group: string;
  /** The section's display name, e.g. "Tasks". */
  group_label: string;
  is_enabled: boolean;
  /** Delivery channels enabled for this event, e.g. ["websocket", "email"]. */
  channels?: string[];
  /** Channels offered by the server for this event. */
  available_channels?: string[];
}

/** Tri-state value computed by the server for a module or group switch. */
export type NotificationPreferenceTriState = "on" | "off" | "mixed" | null;

export interface NotificationPreferenceGroupState {
  is_enabled: NotificationPreferenceTriState;
  in_app: NotificationPreferenceTriState;
  push: NotificationPreferenceTriState;
}

/** One event row inside GET /pms/notification-preferences/modules/. */
export interface NotificationPreferenceEvent {
  /** Preference row id; null when the user has not saved a row yet. */
  id: number | null;
  /** Display identifier (some differ from the stored `event_key`). */
  event: string;
  /** Stored key; always send this one when saving. */
  event_key: string;
  event_label: string;
  is_enabled: boolean;
  channels: string[];
  uses_default_channels: boolean;
  in_app: boolean;
  push: boolean;
}

export interface NotificationPreferenceGroup {
  key: string;
  label: string;
  state: NotificationPreferenceGroupState;
  events: NotificationPreferenceEvent[];
}

export interface NotificationPreferenceModule {
  key: string;
  label: string;
  state: NotificationPreferenceGroupState;
  groups: NotificationPreferenceGroup[];
}

/** GET /pms/notification-preferences/modules/ */
export interface NotificationPreferenceModulesResponse {
  available_channels: string[];
  modules: NotificationPreferenceModule[];
}

/** Body for POST /pms/notification-preferences/ */
export interface SaveNotificationPreferenceInput {
  /** Always pass `event.event_key`. */
  event: string;
  is_enabled: boolean;
  channels: string[];
}
