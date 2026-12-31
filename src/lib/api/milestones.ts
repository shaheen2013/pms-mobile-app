import {
  flattenMilestoneTaskStatuses,
  milestoneStatusTaskItemToSprintTask,
  toSprintStatus,
} from "../milestone-status";
import { apiClient } from "./authenticated-client";
import type { ApiOperation } from "./client";
import { collectPages, type ApiRequestClient } from "./pagination";
import type {
  Milestone,
  MilestoneStatusTaskInput,
  MilestoneStatusTaskPage,
  MilestoneStatusTaskUpdate,
  MilestoneTaskStatus,
  SprintListItem,
  SprintStatus,
  SprintTask,
} from "./types";

export interface MilestoneInput {
  name: string;
  description: string;
  start_date: string | null;
  end_date: string | null;
  is_active: boolean;
  order: number;
  /** Estimate in minutes. */
  estimated_hours: number;
  status?: string;
}

export interface SprintInput {
  project: number;
  milestone: number;
  name: string;
  start_date: string;
  end_date: string;
  is_active: boolean;
  order: number;
  /** Estimate in minutes. */
  estimated_hours: number;
  status?: string;
  priority?: "urgent" | "high" | "normal" | "low";
}

export const MILESTONE_OPERATIONS = {
  list: {
    method: "GET",
    path: "/pms/{unitId}/projects/{projectId}/milestones/",
    parameters: [
      { name: "unitId", in: "path", required: true },
      { name: "projectId", in: "path", required: true },
    ],
  },
  create: {
    method: "POST",
    path: "/pms/{unitId}/projects/{projectId}/milestones/",
    parameters: [
      { name: "unitId", in: "path", required: true },
      { name: "projectId", in: "path", required: true },
    ],
  },
  update: {
    method: "PATCH",
    path: "/pms/{unitId}/projects/{projectId}/milestones/{milestoneId}/",
    parameters: [
      { name: "unitId", in: "path", required: true },
      { name: "projectId", in: "path", required: true },
      { name: "milestoneId", in: "path", required: true },
    ],
  },
  delete: {
    method: "DELETE",
    path: "/pms/{unitId}/projects/{projectId}/milestones/{milestoneId}/",
    parameters: [
      { name: "unitId", in: "path", required: true },
      { name: "projectId", in: "path", required: true },
      { name: "milestoneId", in: "path", required: true },
    ],
  },
  sprints: {
    method: "GET",
    path: "/pms/{unitId}/projects/{projectId}/milestones/{milestoneId}/sprints/",
    parameters: [
      { name: "unitId", in: "path", required: true },
      { name: "projectId", in: "path", required: true },
      { name: "milestoneId", in: "path", required: true },
    ],
  },
  createSprint: {
    method: "POST",
    path: "/pms/{unitId}/projects/{projectId}/milestones/{milestoneId}/sprints/",
    parameters: [
      { name: "unitId", in: "path", required: true },
      { name: "projectId", in: "path", required: true },
      { name: "milestoneId", in: "path", required: true },
    ],
  },
  updateSprint: {
    method: "PATCH",
    path: "/pms/{unitId}/projects/{projectId}/milestones/{milestoneId}/sprints/{sprintId}/",
    parameters: [
      { name: "unitId", in: "path", required: true },
      { name: "projectId", in: "path", required: true },
      { name: "milestoneId", in: "path", required: true },
      { name: "sprintId", in: "path", required: true },
    ],
  },
  deleteSprint: {
    method: "DELETE",
    path: "/pms/{unitId}/projects/{projectId}/milestones/{milestoneId}/sprints/{sprintId}/",
    parameters: [
      { name: "unitId", in: "path", required: true },
      { name: "projectId", in: "path", required: true },
      { name: "milestoneId", in: "path", required: true },
      { name: "sprintId", in: "path", required: true },
    ],
  },
  sprintStatuses: {
    method: "GET",
    path: "/pms/{unitId}/projects/{projectId}/milestones/{milestoneId}/sprints/{sprintId}/statuses/",
    parameters: [
      { name: "unitId", in: "path", required: true },
      { name: "projectId", in: "path", required: true },
      { name: "milestoneId", in: "path", required: true },
      { name: "sprintId", in: "path", required: true },
    ],
  },
  milestoneStatuses: {
    method: "GET",
    path: "/pms/{unitId}/projects/{projectId}/milestones/{milestoneId}/milestone-status/",
    parameters: [
      { name: "unitId", in: "path", required: true },
      { name: "projectId", in: "path", required: true },
      { name: "milestoneId", in: "path", required: true },
    ],
  },
  initializeMilestoneStatuses: {
    method: "POST",
    path: "/pms/{unitId}/projects/{projectId}/milestones/{milestoneId}/statuses/initialize/",
    parameters: [
      { name: "unitId", in: "path", required: true },
      { name: "projectId", in: "path", required: true },
      { name: "milestoneId", in: "path", required: true },
    ],
  },
  milestoneStatusTasks: {
    method: "GET",
    path: "/pms/{unitId}/projects/{projectId}/milestones/{milestoneId}/milestone-status/{statusId}/tasks/",
    parameters: [
      { name: "unitId", in: "path", required: true },
      { name: "projectId", in: "path", required: true },
      { name: "milestoneId", in: "path", required: true },
      { name: "statusId", in: "path", required: true },
    ],
  },
  createMilestoneStatusTasks: {
    method: "POST",
    path: "/pms/{unitId}/projects/{projectId}/milestones/{milestoneId}/milestone-status/{statusId}/bulk-create-tasks/",
    parameters: [
      { name: "unitId", in: "path", required: true },
      { name: "projectId", in: "path", required: true },
      { name: "milestoneId", in: "path", required: true },
      { name: "statusId", in: "path", required: true },
    ],
  },
  updateMilestoneStatusTask: {
    method: "PATCH",
    path: "/pms/{unitId}/projects/{projectId}/milestones/{milestoneId}/milestone-status/tasks/{taskId}/",
    parameters: [
      { name: "unitId", in: "path", required: true },
      { name: "projectId", in: "path", required: true },
      { name: "milestoneId", in: "path", required: true },
      { name: "taskId", in: "path", required: true },
    ],
  },
} as const satisfies Record<string, ApiOperation>;

export async function fetchProjectMilestones(
  unitId: number,
  projectId: number,
  client: ApiRequestClient = apiClient,
  signal?: AbortSignal,
): Promise<Milestone[]> {
  return collectPages<Milestone>(client, MILESTONE_OPERATIONS.list, {
    path: { unitId, projectId },
    query: { page_size: 100 },
    signal,
  });
}

export async function createProjectMilestone(
  unitId: number,
  projectId: number,
  input: MilestoneInput,
  client: ApiRequestClient = apiClient,
): Promise<Milestone> {
  return (await client.request(MILESTONE_OPERATIONS.create, {
    path: { unitId, projectId },
    body: input,
  })) as Milestone;
}

export async function updateProjectMilestone(
  unitId: number,
  projectId: number,
  milestoneId: number,
  input: Partial<MilestoneInput>,
  client: ApiRequestClient = apiClient,
): Promise<Milestone> {
  return (await client.request(MILESTONE_OPERATIONS.update, {
    path: { unitId, projectId, milestoneId },
    body: input,
  })) as Milestone;
}

export async function deleteProjectMilestone(
  unitId: number,
  projectId: number,
  milestoneId: number,
  client: ApiRequestClient = apiClient,
): Promise<void> {
  await client.request(MILESTONE_OPERATIONS.delete, {
    path: { unitId, projectId, milestoneId },
  });
}

export async function fetchProjectMilestoneSprints(
  unitId: number,
  projectId: number,
  milestoneId: number,
  client: ApiRequestClient = apiClient,
  signal?: AbortSignal,
): Promise<SprintListItem[]> {
  return collectPages<SprintListItem>(client, MILESTONE_OPERATIONS.sprints, {
    path: { unitId, projectId, milestoneId },
    query: { page_size: 100 },
    signal,
  });
}

export async function createMilestoneSprint(
  unitId: number,
  projectId: number,
  milestoneId: number,
  input: SprintInput,
  client: ApiRequestClient = apiClient,
): Promise<SprintListItem> {
  return (await client.request(MILESTONE_OPERATIONS.createSprint, {
    path: { unitId, projectId, milestoneId },
    body: input,
  })) as SprintListItem;
}

export async function updateMilestoneSprint(
  unitId: number,
  projectId: number,
  milestoneId: number,
  sprintId: number,
  input: Partial<SprintInput>,
  client: ApiRequestClient = apiClient,
): Promise<SprintListItem> {
  return (await client.request(MILESTONE_OPERATIONS.updateSprint, {
    path: { unitId, projectId, milestoneId, sprintId },
    body: input,
  })) as SprintListItem;
}

export async function deleteMilestoneSprint(
  unitId: number,
  projectId: number,
  milestoneId: number,
  sprintId: number,
  client: ApiRequestClient = apiClient,
): Promise<void> {
  await client.request(MILESTONE_OPERATIONS.deleteSprint, {
    path: { unitId, projectId, milestoneId, sprintId },
  });
}

export async function fetchSprintStatuses(
  unitId: number,
  projectId: number,
  milestoneId: number,
  sprintId: number,
  client: ApiRequestClient = apiClient,
  signal?: AbortSignal,
): Promise<SprintStatus[]> {
  const res = await client.request(MILESTONE_OPERATIONS.sprintStatuses, {
    path: { unitId, projectId, milestoneId, sprintId },
    signal,
  });
  return Array.isArray(res) ? (res as SprintStatus[]) : [];
}

/**
 * GET .../milestones/{milestoneId}/milestone-status/ — the milestone's own task
 * statuses shared across all sprints/features (matches PMS Web).
 */
export async function fetchMilestoneTaskStatuses(
  unitId: number,
  projectId: number,
  milestoneId: number,
  client: ApiRequestClient = apiClient,
  signal?: AbortSignal,
): Promise<MilestoneTaskStatus[]> {
  const res = await client.request(MILESTONE_OPERATIONS.milestoneStatuses, {
    path: { unitId, projectId, milestoneId },
    signal,
  });
  return flattenMilestoneTaskStatuses(res);
}

/**
 * POST .../milestones/{milestoneId}/statuses/initialize/ — initializes milestone
 * statuses for older milestones (`is_status === false`).
 */
export async function initializeMilestoneTaskStatuses(
  unitId: number,
  projectId: number,
  milestoneId: number,
  client: ApiRequestClient = apiClient,
  signal?: AbortSignal,
): Promise<MilestoneTaskStatus[]> {
  const res = await client.request(
    MILESTONE_OPERATIONS.initializeMilestoneStatuses,
    {
      path: { unitId, projectId, milestoneId },
      body: {},
      signal,
    },
  );
  return flattenMilestoneTaskStatuses(res);
}

function cursorFromNextUrl(next: string | null | undefined): string | null {
  if (!next) return null;
  try {
    return new URL(next, "https://placeholder.local").searchParams.get(
      "cursor",
    );
  } catch {
    return null;
  }
}

export async function fetchMilestoneStatusTasksPage(
  unitId: number,
  projectId: number,
  milestoneId: number,
  statusId: number,
  options?: {
    cursor?: string | null;
    featureId?: number;
    client?: ApiRequestClient;
    signal?: AbortSignal;
  },
): Promise<MilestoneStatusTaskPage> {
  const client = options?.client ?? apiClient;
  const query: Record<string, string | number> = {};
  if (options?.featureId && options.featureId > 0) {
    query.feature = options.featureId;
  }
  if (options?.cursor) {
    query.cursor = options.cursor;
  }
  const res = await client.request(MILESTONE_OPERATIONS.milestoneStatusTasks, {
    path: { unitId, projectId, milestoneId, statusId },
    query: Object.keys(query).length > 0 ? query : undefined,
    signal: options?.signal,
  });
  if (Array.isArray(res)) {
    return {
      next: null,
      previous: null,
      results: res as MilestoneStatusTaskPage["results"],
    };
  }
  if (res && typeof res === "object") {
    const page = res as Partial<MilestoneStatusTaskPage>;
    return {
      next: page.next ?? null,
      previous: page.previous ?? null,
      results: Array.isArray(page.results) ? page.results : [],
    };
  }
  return { next: null, previous: null, results: [] };
}

const MAX_MILESTONE_STATUS_PAGES = 25;

/**
 * Fetches tasks across the milestone's non-empty milestone statuses via
 * `milestone-status/{statusId}/tasks/`. Pass `sprintId` to filter to one
 * sprint/feature, or omit it to fetch all tasks in the milestone.
 */
export async function fetchMilestoneSprintStatusTasks(
  unitId: number,
  projectId: number,
  milestoneId: number,
  sprintId: number | undefined,
  statuses: MilestoneTaskStatus[],
  client: ApiRequestClient = apiClient,
  signal?: AbortSignal,
): Promise<{ statusByTaskId: Record<number, number>; tasks: SprintTask[] }> {
  const candidates = statuses.filter(
    (st) => !st.is_archived && (st.task_count === undefined || st.task_count > 0),
  );
  const featureId = sprintId && sprintId > 0 ? sprintId : undefined;

  const perStatus = await Promise.all(
    candidates.map(async (st) => {
      const adapted = toSprintStatus(st);
      const seenCursors = new Set<string>();
      const items: { id: number; statusId: number; task: SprintTask }[] = [];
      let cursor: string | null = null;
      for (let pageIndex = 0; pageIndex < MAX_MILESTONE_STATUS_PAGES; pageIndex += 1) {
        const page = await fetchMilestoneStatusTasksPage(
          unitId,
          projectId,
          milestoneId,
          st.id,
          { cursor, featureId, client, signal },
        );
        for (const item of page.results) {
          items.push({
            id: item.id,
            statusId: item.milestone_status ?? st.id,
            task: milestoneStatusTaskItemToSprintTask(
              item,
              adapted,
              item.feature?.id ?? featureId ?? 0,
              item.feature?.name ?? "",
            ),
          });
        }
        const nextCursor = cursorFromNextUrl(page.next);
        if (!nextCursor || seenCursors.has(nextCursor)) break;
        seenCursors.add(nextCursor);
        cursor = nextCursor;
      }
      return items;
    }),
  );

  const statusByTaskId: Record<number, number> = {};
  const tasks: SprintTask[] = [];
  const seen = new Set<number>();
  for (const items of perStatus) {
    for (const entry of items) {
      if (seen.has(entry.id)) continue;
      seen.add(entry.id);
      statusByTaskId[entry.id] = entry.statusId;
      tasks.push(entry.task);
    }
  }

  return { statusByTaskId, tasks };
}

/**
 * POST .../milestone-status/{statusId}/bulk-create-tasks/ — creates a task (or
 * subtask) directly in the given milestone status (matches PMS Web).
 */
export async function createMilestoneStatusTask(
  scope: { unitId: number; projectId: number; milestoneId: number },
  statusId: number,
  input: MilestoneStatusTaskInput,
  client: ApiRequestClient = apiClient,
  signal?: AbortSignal,
): Promise<SprintTask | undefined> {
  const res = await client.request(
    MILESTONE_OPERATIONS.createMilestoneStatusTasks,
    {
      path: {
        unitId: scope.unitId,
        projectId: scope.projectId,
        milestoneId: scope.milestoneId,
        statusId,
      },
      body: { tasks: [input] },
      signal,
    },
  );
  if (Array.isArray(res)) {
    return res[0] as SprintTask | undefined;
  }
  if (res && typeof res === "object") {
    const obj = res as {
      id?: unknown;
      tasks?: unknown[];
      results?: unknown[];
      data?: unknown;
    };
    if (Array.isArray(obj.tasks)) return obj.tasks[0] as SprintTask | undefined;
    if (Array.isArray(obj.results)) return obj.results[0] as SprintTask | undefined;
    if (Array.isArray(obj.data)) return obj.data[0] as SprintTask | undefined;
    if (typeof obj.id === "number") return res as SprintTask;
  }
  return undefined;
}

/**
 * PATCH .../milestone-status/tasks/{taskId}/ — updates a task's milestone status
 * (or fields). Works for both top-level tasks and subtasks (matches PMS Web).
 */
export async function updateMilestoneStatusTask(
  scope: {
    unitId: number;
    projectId: number;
    milestoneId: number;
    taskId: number;
  },
  input: MilestoneStatusTaskUpdate,
  client: ApiRequestClient = apiClient,
  signal?: AbortSignal,
): Promise<SprintTask> {
  const raw = (await client.request(
    MILESTONE_OPERATIONS.updateMilestoneStatusTask,
    {
      path: scope,
      body: input,
      signal,
    },
  )) as (SprintTask & { assignee_details?: SprintTask["assignees"] }) | undefined;
  if (raw && raw.assignee_details !== undefined) {
    raw.assignees = raw.assignee_details;
  }
  return raw as SprintTask;
}
