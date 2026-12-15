import { apiClient } from "./authenticated-client";
import type { ApiRequestClient } from "./pagination";
import { requestPage } from "./pages";
import type { UserType } from "./auth";
import type {
  Notification,
  NotificationPreference,
} from "./types/notifications";

export function fetchNotificationsPage(
  next: string | null = null,
  unreadOnly = false,
  signal?: AbortSignal,
  client: ApiRequestClient = apiClient,
) {
  return requestPage<Notification>(
    { method: "GET", path: "/pms/notifications/" },
    { signal, query: { limit: 20, ...(unreadOnly ? { is_read: false } : {}) } },
    next,
    client,
  );
}

export async function fetchUnseenCount(
  signal?: AbortSignal,
  client: ApiRequestClient = apiClient,
): Promise<number> {
  const result = await client.request(
    { method: "GET", path: "/pms/notifications/unseen_count/" },
    { signal },
  );
  return (result as { unseen_count: number }).unseen_count;
}

export async function markNotificationRead(
  id: number,
  client: ApiRequestClient = apiClient,
): Promise<Notification> {
  return (await client.request(
    { method: "POST", path: "/pms/notifications/{id}/mark_read/" },
    { path: { id }, body: {} },
  )) as Notification;
}

export async function markAllNotificationsRead(
  client: ApiRequestClient = apiClient,
): Promise<void> {
  await client.request(
    { method: "POST", path: "/pms/notifications/mark_all_read/" },
    { body: {} },
  );
}

export async function fetchNotificationPreferences(
  userType: UserType,
  signal?: AbortSignal,
  client: ApiRequestClient = apiClient,
): Promise<NotificationPreference[]> {
  const result = await client.request(
    { method: "GET", path: "/pms/notification-preferences/preferences/" },
    { query: { user_type: userType }, signal },
  );
  return result as NotificationPreference[];
}

export async function updateNotificationPreference(
  id: number,
  isEnabled: boolean,
  userType: UserType,
  client: ApiRequestClient = apiClient,
): Promise<NotificationPreference> {
  return (await client.request(
    { method: "PATCH", path: "/pms/notification-preferences/{id}/" },
    {
      path: { id },
      query: { user_type: userType },
      body: { is_enabled: isEnabled },
    },
  )) as NotificationPreference;
}

export async function bulkUpdateNotificationPreferences(
  ids: number[],
  isEnabled: boolean,
  userType: UserType,
  client: ApiRequestClient = apiClient,
): Promise<void> {
  await client.request(
    { method: "POST", path: "/pms/notification-preferences/bulk-update/" },
    { query: { user_type: userType }, body: { ids, is_enabled: isEnabled } },
  );
}

export async function updateNotificationPreferenceChannels(
  id: number,
  channels: string[],
  userType: UserType,
  client: ApiRequestClient = apiClient,
): Promise<NotificationPreference> {
  return (await client.request(
    { method: "PATCH", path: "/pms/notification-preferences/{id}/" },
    {
      path: { id },
      query: { user_type: userType },
      body: { channels },
    },
  )) as NotificationPreference;
}

export async function bulkUpdateNotificationPreferenceChannels(
  ids: number[],
  channels: string[],
  userType: UserType,
  client: ApiRequestClient = apiClient,
): Promise<void> {
  await client.request(
    { method: "POST", path: "/pms/notification-preferences/bulk-update/" },
    { query: { user_type: userType }, body: { ids, channels } },
  );
}

export type NotificationDestination =
  | {
      pathname: "/tasks/[taskId]";
      params: {
        taskId: string;
        unitId: string;
        projectId: string;
        milestoneId: string;
        sprintId: string;
      };
    }
  | {
      pathname: "/boards/[boardId]/tasks/[taskId]";
      params: {
        boardId: string;
        taskId: string;
        columnId: string;
        unitId: string;
      };
    }
  | {
      pathname: "/boards/[boardId]";
      params: { boardId: string; unitId: string };
    }
  | {
      pathname: "/milestones/[milestoneId]";
      params: { milestoneId: string; projectId: string; unitId: string };
    }
  | {
      pathname: "/meetings/[meetingId]";
      params: { meetingId: string; projectId: string };
    }
  | {
      pathname: "/meetings";
      params?: { projectId?: string };
    }
  | {
      pathname: "/channels/[channelId]";
      params: { channelId: string; projectId: string; unitId?: string };
    }
  | {
      pathname: "/slack/[conversationId]";
      params: {
        conversationId: string;
        connectionId?: string;
        projectId?: string;
      };
    }
  | {
      pathname: "/slack";
    }
  | {
      pathname: "/playbooks";
    }
  | {
      pathname: "/blockers/[blockerId]";
      params: { blockerId: string };
    };

const positive = (id: unknown): id is number =>
  typeof id === "number" && Number.isInteger(id) && id > 0;

export function notificationDestination(
  notification: Notification,
): NotificationDestination | null {
  const payload = (notification.payload ?? {}) as Record<string, unknown>;

  if (notification.notification_type === "meeting_scheduled") {
    const meeting = payload.meeting as
      | { id?: unknown; project_id?: unknown }
      | undefined;
    if (positive(meeting?.id) && positive(meeting?.project_id)) {
      return {
        pathname: "/meetings/[meetingId]",
        params: {
          meetingId: String(meeting.id),
          projectId: String(meeting.project_id),
        },
      };
    }
    return positive(meeting?.project_id)
      ? {
          pathname: "/meetings",
          params: { projectId: String(meeting.project_id) },
        }
      : { pathname: "/meetings" };
  }

  const summary = notification.content_object_summary;

  if (
    summary?.type === "playbook" ||
    summary?.type === "guidance" ||
    /^(playbook|guidance)[._]/.test(notification.notification_type)
  ) {
    return { pathname: "/playbooks" };
  }

  if (summary?.type === "blocker" && positive(notification.object_id)) {
    return {
      pathname: "/blockers/[blockerId]",
      params: { blockerId: String(notification.object_id) },
    };
  }

  const channelId =
    summary?.channel_id ??
    payload.channel_id ??
    (summary?.type === "channel" ? notification.object_id : undefined);
  const channelProjectId = summary?.project_id ?? payload.project_id;
  if (positive(channelId) && positive(channelProjectId)) {
    return {
      pathname: "/channels/[channelId]",
      params: {
        channelId: String(channelId),
        projectId: String(channelProjectId),
        ...(positive(summary?.business_unit_id ?? payload.business_unit_id)
          ? { unitId: String(summary?.business_unit_id ?? payload.business_unit_id) }
          : {}),
      },
    };
  }

  const conversationId = summary?.conversation_id ?? payload.conversation_id;
  if (positive(conversationId)) {
    return {
      pathname: "/slack/[conversationId]",
      params: {
        conversationId: String(conversationId),
        ...(positive(payload.connection_id)
          ? { connectionId: String(payload.connection_id) }
          : {}),
        ...(positive(channelProjectId)
          ? { projectId: String(channelProjectId) }
          : {}),
      },
    };
  }
  if (
    summary?.type === "slack" ||
    /^slack[._]/.test(notification.notification_type)
  ) {
    return { pathname: "/slack" };
  }

  if (!summary) return null;

  if (
    summary.type === "milestone" &&
    [
      notification.object_id,
      summary.business_unit_id,
      summary.project_id,
    ].every(positive)
  ) {
    return {
      pathname: "/milestones/[milestoneId]",
      params: {
        milestoneId: String(notification.object_id),
        projectId: String(summary.project_id),
        unitId: String(summary.business_unit_id),
      },
    };
  }

  if (
    summary.type === "task" &&
    [
      notification.object_id,
      summary.business_unit_id,
      summary.project_id,
      summary.milestone_id,
      summary.sprint_id,
    ].every(positive)
  ) {
    return {
      pathname: "/tasks/[taskId]",
      params: {
        taskId: String(notification.object_id),
        unitId: String(summary.business_unit_id),
        projectId: String(summary.project_id),
        milestoneId: String(summary.milestone_id),
        sprintId: String(summary.sprint_id),
      },
    };
  }

  if (
    summary.type === "boardtask" &&
    positive(summary.business_unit_id) &&
    positive(summary.board_id)
  ) {
    const columnId = summary.column_id ?? payload.column_id;
    if (positive(columnId) && positive(notification.object_id)) {
      return {
        pathname: "/boards/[boardId]/tasks/[taskId]",
        params: {
          boardId: String(summary.board_id),
          taskId: String(notification.object_id),
          columnId: String(columnId),
          unitId: String(summary.business_unit_id),
        },
      };
    }
    return {
      pathname: "/boards/[boardId]",
      params: {
        boardId: String(summary.board_id),
        unitId: String(summary.business_unit_id),
      },
    };
  }

  return null;
}
