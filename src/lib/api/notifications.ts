import { apiClient } from "./authenticated-client";
import type { ApiRequestClient } from "./pagination";
import { requestPage } from "./pages";
import type { UserType } from "./auth";
import type {
  Notification,
  NotificationPreference,
  NotificationPreferenceModulesResponse,
  SaveNotificationPreferenceInput,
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

export async function fetchNotificationPreferenceModules(
  userType: UserType = "user",
  signal?: AbortSignal,
  client: ApiRequestClient = apiClient,
): Promise<NotificationPreferenceModulesResponse> {
  return (await client.request(
    { method: "GET", path: "/pms/notification-preferences/modules/" },
    { query: { user_type: userType }, signal },
  )) as NotificationPreferenceModulesResponse;
}

export async function saveNotificationPreference(
  input: SaveNotificationPreferenceInput,
  userType: UserType = "user",
  client: ApiRequestClient = apiClient,
): Promise<NotificationPreference> {
  return (await client.request(
    { method: "POST", path: "/pms/notification-preferences/" },
    { query: { user_type: userType }, body: input },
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
      pathname: "/projects/[projectId]";
      params: { projectId: string; unitId: string };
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
  const num = (v: unknown): number | undefined =>
    positive(v) ? v : undefined;
  const str = (v: unknown): string | undefined =>
    typeof v === "string" ? v : undefined;

  if (notification.notification_type === "meeting_scheduled") {
    const meeting = payload.meeting as
      | { id?: unknown; project_id?: unknown }
      | undefined;
    const meetingId = num(meeting?.id) ?? num(notification.object_id);
    const projectId = num(meeting?.project_id) ?? num(payload.project_id);
    if (meetingId && projectId) {
      return {
        pathname: "/meetings/[meetingId]",
        params: {
          meetingId: String(meetingId),
          projectId: String(projectId),
        },
      };
    }
    return projectId
      ? {
          pathname: "/meetings",
          params: { projectId: String(projectId) },
        }
      : { pathname: "/meetings" };
  }

  const summary = notification.content_object_summary;
  const payloadContentType = str(payload.content_type);

  if (
    summary?.type === "playbook" ||
    summary?.type === "guidance" ||
    payloadContentType === "playbook" ||
    payloadContentType === "guidance" ||
    /^(playbook|guidance)[._]/.test(notification.notification_type ?? "")
  ) {
    return { pathname: "/playbooks" };
  }

  const blockerObj = payload.blocker as { id?: unknown } | undefined;
  const blockerId = num(blockerObj?.id) ?? num(notification.object_id);
  if (
    (summary?.type === "blocker" ||
      notification.content_type === "blocker" ||
      payloadContentType === "blocker" ||
      /^blocker[._]/.test(notification.notification_type ?? "")) &&
    blockerId
  ) {
    return {
      pathname: "/blockers/[blockerId]",
      params: { blockerId: String(blockerId) },
    };
  }

  const channelId =
    summary?.channel_id ??
    payload.channel_id ??
    (summary?.type === "channel" ? notification.object_id : undefined);
  const channelProjectId = summary?.project_id ?? payload.project_id;
  if (positive(channelId) && positive(channelProjectId)) {
    const unitId =
      summary?.business_unit_id ??
      payload.business_unit_id ??
      payload.unit_id;
    return {
      pathname: "/channels/[channelId]",
      params: {
        channelId: String(channelId),
        projectId: String(channelProjectId),
        ...(positive(unitId) ? { unitId: String(unitId) } : {}),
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
    /^slack[._]/.test(notification.notification_type ?? "")
  ) {
    return { pathname: "/slack" };
  }

  // Fall back to WS payload fields when `content_object_summary` is missing.
  const targetType = summary?.type ?? payloadContentType ?? "";
  const unitId =
    num(summary?.business_unit_id) ??
    num(payload.business_unit_id) ??
    num(payload.unit_id);
  const projectId = num(summary?.project_id) ?? num(payload.project_id);
  const milestoneId = num(summary?.milestone_id) ?? num(payload.milestone_id);
  const sprintId = num(summary?.sprint_id) ?? num(payload.sprint_id);
  const boardId = num(summary?.board_id) ?? num(payload.board_id);
  const columnId = num(summary?.column_id) ?? num(payload.column_id);
  const taskId = num(summary?.task_id) ?? num(payload.task_id);
  const objectId = num(notification.object_id);
  const parentType = summary?.parent_type ?? str(payload.parent_type);

  if (!targetType && !unitId) return null;

  if (
    (targetType === "boardtask" ||
      targetType === "board" ||
      parentType === "board") &&
    unitId
  ) {
    const resolvedBoardId =
      boardId ?? (targetType === "board" ? objectId : undefined);
    if (!resolvedBoardId) return null;
    if (targetType === "boardtask" && columnId && objectId) {
      return {
        pathname: "/boards/[boardId]/tasks/[taskId]",
        params: {
          boardId: String(resolvedBoardId),
          taskId: String(objectId),
          columnId: String(columnId),
          unitId: String(unitId),
        },
      };
    }
    return {
      pathname: "/boards/[boardId]",
      params: {
        boardId: String(resolvedBoardId),
        unitId: String(unitId),
      },
    };
  }

  if (targetType === "task") {
    const resolvedTaskId = taskId ?? objectId;
    if (resolvedTaskId && unitId && projectId && milestoneId && sprintId) {
      return {
        pathname: "/tasks/[taskId]",
        params: {
          taskId: String(resolvedTaskId),
          unitId: String(unitId),
          projectId: String(projectId),
          milestoneId: String(milestoneId),
          sprintId: String(sprintId),
        },
      };
    }
    return null;
  }

  if (taskId && unitId && projectId && milestoneId && sprintId) {
    return {
      pathname: "/tasks/[taskId]",
      params: {
        taskId: String(taskId),
        unitId: String(unitId),
        projectId: String(projectId),
        milestoneId: String(milestoneId),
        sprintId: String(sprintId),
      },
    };
  }

  if (unitId && projectId) {
    const resolvedMilestoneId =
      milestoneId ?? (targetType === "milestone" ? objectId : undefined);
    if (resolvedMilestoneId) {
      return {
        pathname: "/milestones/[milestoneId]",
        params: {
          milestoneId: String(resolvedMilestoneId),
          projectId: String(projectId),
          unitId: String(unitId),
        },
      };
    }
    if (
      targetType === "project" ||
      targetType === "product" ||
      parentType === "product"
    ) {
      return {
        pathname: "/projects/[projectId]",
        params: {
          projectId: String(projectId),
          unitId: String(unitId),
        },
      };
    }
  }

  return null;
}
