import { apiClient } from "./authenticated-client";
import { ApiError, type ApiOperation } from "./client";
import { HR_PAGE_SIZE, type ApiRequestClient } from "./pagination";
import { pageQuery } from "./pages";
import { appendUpload, UPLOAD_TIMEOUT_MS, type UploadFile } from "./uploads";
import type {
  AttachmentItem,
  MyTaskPage,
  SprintChecklistItem,
  SprintChecklistItemInput,
  SprintTask,
  SprintTaskActivity,
  SprintTaskActivityPage,
  SprintTaskComment,
  SprintTaskCommentInput,
  SprintTaskCommentPage,
  SprintTaskDependency,
  SprintTaskDependencyInput,
  SprintTaskInput,
  SubtaskListTask,
  TrackTimeEntry,
  TrackTimeInput,
} from "./types";

const TASK_BASE =
  "/pms/{unitId}/projects/{projectId}/milestones/{milestoneId}/sprints/{sprintId}/tasks";

const TASK_PATH_PARAMS = [
  { name: "unitId", in: "path", required: true },
  { name: "projectId", in: "path", required: true },
  { name: "milestoneId", in: "path", required: true },
  { name: "sprintId", in: "path", required: true },
] as const;

const TASK_ITEM_PATH_PARAMS = [
  ...TASK_PATH_PARAMS,
  { name: "taskId", in: "path", required: true },
] as const;

export const TASK_OPERATIONS = {
  myTasks: {
    method: "GET",
    path: "/pms/my-tasks/",
  },
  sprintTasks: {
    method: "GET",
    path: `${TASK_BASE}/`,
    parameters: TASK_PATH_PARAMS,
  },
  createBulk: {
    method: "POST",
    path: `${TASK_BASE}/bulk-create/`,
    parameters: [
      ...TASK_PATH_PARAMS,
      { name: "data", in: "body", required: true },
    ],
  },
  taskDetail: {
    method: "GET",
    path: `${TASK_BASE}/{taskId}/`,
    parameters: TASK_ITEM_PATH_PARAMS,
  },
  updateTask: {
    method: "PATCH",
    path: `${TASK_BASE}/{taskId}/`,
    parameters: [
      ...TASK_ITEM_PATH_PARAMS,
      { name: "data", in: "body", required: true },
    ],
  },
  deleteTask: {
    method: "DELETE",
    path: `${TASK_BASE}/{taskId}/`,
    parameters: TASK_ITEM_PATH_PARAMS,
  },
  checklistList: {
    method: "GET",
    path: `${TASK_BASE}/{taskId}/checklist/`,
    parameters: TASK_ITEM_PATH_PARAMS,
  },
  checklistCreate: {
    method: "POST",
    path: `${TASK_BASE}/{taskId}/checklist/`,
    parameters: [
      ...TASK_ITEM_PATH_PARAMS,
      { name: "data", in: "body", required: true },
    ],
  },
  checklistUpdate: {
    method: "PATCH",
    path: `${TASK_BASE}/{taskId}/checklist/{itemId}/`,
    parameters: [
      ...TASK_ITEM_PATH_PARAMS,
      { name: "itemId", in: "path", required: true },
      { name: "data", in: "body", required: true },
    ],
  },
  checklistDelete: {
    method: "DELETE",
    path: `${TASK_BASE}/{taskId}/checklist/{itemId}/`,
    parameters: [
      ...TASK_ITEM_PATH_PARAMS,
      { name: "itemId", in: "path", required: true },
    ],
  },
  commentsList: {
    method: "GET",
    path: `${TASK_BASE}/{taskId}/comments/`,
    parameters: TASK_ITEM_PATH_PARAMS,
  },
  commentsCreate: {
    method: "POST",
    path: `${TASK_BASE}/{taskId}/comments/`,
    consumes: ["multipart/form-data"],
    parameters: TASK_ITEM_PATH_PARAMS,
  },
  trackTimeList: {
    method: "GET",
    path: `${TASK_BASE}/{taskId}/tracktime/`,
    parameters: TASK_ITEM_PATH_PARAMS,
  },
  trackTimeCreate: {
    method: "POST",
    path: `${TASK_BASE}/{taskId}/tracktime/`,
    parameters: [
      ...TASK_ITEM_PATH_PARAMS,
      { name: "data", in: "body", required: true },
    ],
  },
  trackTimeDelete: {
    method: "DELETE",
    path: `${TASK_BASE}/{taskId}/tracktime/{entryId}/`,
    parameters: [
      ...TASK_ITEM_PATH_PARAMS,
      { name: "entryId", in: "path", required: true },
    ],
  },
  activityList: {
    method: "GET",
    path: `${TASK_BASE}/{taskId}/activity/`,
    parameters: TASK_ITEM_PATH_PARAMS,
  },
  subtaskListView: {
    method: "GET",
    path: `${TASK_BASE}/{taskId}/subtask-list-view/`,
    parameters: TASK_ITEM_PATH_PARAMS,
  },
  dependenciesList: {
    method: "GET",
    path: `${TASK_BASE}/{taskId}/dependencies/`,
    parameters: TASK_ITEM_PATH_PARAMS,
  },
  dependenciesCreate: {
    method: "POST",
    path: `${TASK_BASE}/{taskId}/dependencies/`,
    parameters: [
      ...TASK_ITEM_PATH_PARAMS,
      { name: "data", in: "body", required: true },
    ],
  },
  dependenciesUpdate: {
    method: "PATCH",
    path: `${TASK_BASE}/{taskId}/dependencies/{dependencyId}/`,
    parameters: [
      ...TASK_ITEM_PATH_PARAMS,
      { name: "dependencyId", in: "path", required: true },
      { name: "data", in: "body", required: true },
    ],
  },
  dependenciesDelete: {
    method: "DELETE",
    path: `${TASK_BASE}/{taskId}/dependencies/{dependencyId}/`,
    parameters: [
      ...TASK_ITEM_PATH_PARAMS,
      { name: "dependencyId", in: "path", required: true },
    ],
  },
  attachmentsList: {
    method: "GET",
    path: `${TASK_BASE}/{taskId}/attachments/`,
    parameters: TASK_ITEM_PATH_PARAMS,
  },
  attachmentsBulkDelete: {
    method: "DELETE",
    path: `${TASK_BASE}/{taskId}/attachments/bulk/`,
    parameters: [
      ...TASK_ITEM_PATH_PARAMS,
      { name: "data", in: "body", required: true },
    ],
  },
  commentDelete: {
    method: "DELETE",
    path: `${TASK_BASE}/{taskId}/comments/{commentId}/`,
    parameters: [
      ...TASK_ITEM_PATH_PARAMS,
      { name: "commentId", in: "path", required: true },
    ],
  },
} as const satisfies Record<string, ApiOperation>;

export type TaskScope = {
  unitId: number;
  projectId: number;
  milestoneId: number;
  sprintId: number;
};

export async function fetchMyTasksPage(
  offset = 0,
  limit = HR_PAGE_SIZE,
  client: ApiRequestClient = apiClient,
  signal?: AbortSignal,
): Promise<MyTaskPage> {
  const res = await client.request(TASK_OPERATIONS.myTasks, {
    query: { limit, offset },
    signal,
  });
  if (Array.isArray(res)) {
    return {
      count: res.length,
      next: null,
      previous: null,
      results: res as MyTaskPage["results"],
    };
  }
  return res as MyTaskPage;
}

export async function fetchSprintTasks(
  scope: TaskScope,
  client: ApiRequestClient = apiClient,
  signal?: AbortSignal,
): Promise<SprintTask[]> {
  const res = await client.request(TASK_OPERATIONS.sprintTasks, {
    path: scope,
    signal,
  });
  if (Array.isArray(res)) return res as SprintTask[];
  if (
    res &&
    typeof res === "object" &&
    Array.isArray((res as { results?: unknown }).results)
  ) {
    return (res as { results: SprintTask[] }).results;
  }
  return [];
}

export async function fetchSprintTask(
  scope: TaskScope & { taskId: number },
  client: ApiRequestClient = apiClient,
  signal?: AbortSignal,
): Promise<SprintTask> {
  const res = await client.request(TASK_OPERATIONS.taskDetail, {
    path: scope,
    signal,
  });
  return res as SprintTask;
}

export async function createSprintTask(
  scope: TaskScope,
  input: SprintTaskInput,
  client: ApiRequestClient = apiClient,
  signal?: AbortSignal,
): Promise<SprintTask> {
  const res = await client.request(TASK_OPERATIONS.createBulk, {
    path: scope,
    body: [input],
    signal,
  });
  const created = Array.isArray(res)
    ? (res[0] as SprintTask | undefined)
    : res && typeof res === "object" && !Array.isArray(res)
      ? (res as SprintTask)
      : undefined;
  if (
    !created ||
    typeof created !== "object" ||
    typeof created.id !== "number"
  ) {
    throw new ApiError("response");
  }
  return created;
}

export async function updateSprintTask(
  scope: TaskScope & { taskId: number },
  input: Partial<SprintTaskInput>,
  client: ApiRequestClient = apiClient,
  signal?: AbortSignal,
): Promise<SprintTask> {
  const raw = (await client.request(TASK_OPERATIONS.updateTask, {
    path: scope,
    body: input,
    signal,
  })) as SprintTask & { assignee_details?: SprintTask["assignees"] };
  if (raw.assignee_details !== undefined) {
    raw.assignees = raw.assignee_details;
  }
  return raw;
}

export async function updateSprintTaskStatus(
  scope: TaskScope & { taskId: number },
  statusId: number,
  client: ApiRequestClient = apiClient,
  signal?: AbortSignal,
): Promise<SprintTask> {
  return updateSprintTask(scope, { status: statusId }, client, signal);
}

export async function deleteSprintTask(
  scope: TaskScope & { taskId: number },
  client: ApiRequestClient = apiClient,
  signal?: AbortSignal,
): Promise<void> {
  await client.request(TASK_OPERATIONS.deleteTask, {
    path: scope,
    signal,
  });
}

export async function fetchSprintTaskChecklist(
  scope: TaskScope & { taskId: number },
  client: ApiRequestClient = apiClient,
  signal?: AbortSignal,
): Promise<SprintChecklistItem[]> {
  const res = await client.request(TASK_OPERATIONS.checklistList, {
    path: scope,
    signal,
  });
  return Array.isArray(res) ? (res as SprintChecklistItem[]) : [];
}

export async function createSprintTaskChecklistItem(
  scope: TaskScope & { taskId: number },
  input: SprintChecklistItemInput,
  client: ApiRequestClient = apiClient,
  signal?: AbortSignal,
): Promise<SprintChecklistItem> {
  const res = await client.request(TASK_OPERATIONS.checklistCreate, {
    path: scope,
    body: input,
    signal,
  });
  return res as SprintChecklistItem;
}

export async function updateSprintTaskChecklistItem(
  scope: TaskScope & { taskId: number; itemId: number },
  input: Partial<SprintChecklistItemInput>,
  client: ApiRequestClient = apiClient,
  signal?: AbortSignal,
): Promise<SprintChecklistItem> {
  const res = await client.request(TASK_OPERATIONS.checklistUpdate, {
    path: scope,
    body: input,
    signal,
  });
  return res as SprintChecklistItem;
}

export async function deleteSprintTaskChecklistItem(
  scope: TaskScope & { taskId: number; itemId: number },
  client: ApiRequestClient = apiClient,
  signal?: AbortSignal,
): Promise<void> {
  await client.request(TASK_OPERATIONS.checklistDelete, {
    path: scope,
    signal,
  });
}

export async function fetchSprintTaskComments(
  scope: TaskScope & { taskId: number },
  client: ApiRequestClient = apiClient,
  signal?: AbortSignal,
  next: string | null = null,
): Promise<SprintTaskCommentPage> {
  const res = await client.request(TASK_OPERATIONS.commentsList, {
    path: scope,
    query: pageQuery(next),
    signal,
  });
  return Array.isArray(res)
    ? { next: null, previous: null, results: res as SprintTaskComment[] }
    : (res as SprintTaskCommentPage);
}

export async function createSprintTaskComment(
  scope: TaskScope & { taskId: number },
  input: SprintTaskCommentInput,
  client: ApiRequestClient = apiClient,
  signal?: AbortSignal,
): Promise<SprintTaskComment> {
  const formData = new FormData();
  formData.append("body", input.body);
  if (input.parent_id != null) {
    formData.append("parent_id", String(input.parent_id));
  }
  (input.mentioned_ids ?? []).forEach((id) => {
    formData.append("mentioned_ids", String(id));
  });
  formData.append("mention_everyone", String(Boolean(input.mention_everyone)));
  input.files?.forEach((file) => appendUpload(formData, "attachments", file));
  const res = await client.request(TASK_OPERATIONS.commentsCreate, {
    path: scope,
    body: formData,
    signal,
    ...(input.files?.length ? { timeoutMs: UPLOAD_TIMEOUT_MS } : {}),
  });
  return res as SprintTaskComment;
}

export async function fetchSprintTaskTimeEntries(
  scope: TaskScope & { taskId: number },
  client: ApiRequestClient = apiClient,
  signal?: AbortSignal,
): Promise<TrackTimeEntry[]> {
  const res = await client.request(TASK_OPERATIONS.trackTimeList, {
    path: scope,
    query: { limit: 100, offset: 0 },
    signal,
  });
  if (Array.isArray(res)) return res as TrackTimeEntry[];
  const results = (res as { results?: unknown } | null)?.results;
  return Array.isArray(results) ? (results as TrackTimeEntry[]) : [];
}

export async function trackSprintTaskTime(
  scope: TaskScope & { taskId: number },
  input: TrackTimeInput,
  client: ApiRequestClient = apiClient,
  signal?: AbortSignal,
): Promise<void> {
  await client.request(TASK_OPERATIONS.trackTimeCreate, {
    path: scope,
    body: input,
    signal,
  });
}

export async function deleteSprintTaskTimeEntry(
  scope: TaskScope & { taskId: number; entryId: number },
  client: ApiRequestClient = apiClient,
  signal?: AbortSignal,
): Promise<void> {
  await client.request(TASK_OPERATIONS.trackTimeDelete, {
    path: scope,
    signal,
  });
}

function normalizeSprintTaskActivity(
  raw: SprintTaskActivity,
): SprintTaskActivity {
  const actorObj =
    raw.actor_detail ??
    (raw.actor && typeof raw.actor === "object" ? raw.actor : null) ??
    raw.user ??
    null;
  return {
    ...raw,
    actor: actorObj,
    description: raw.description ?? raw.display_text ?? raw.message,
  };
}

export async function fetchSprintTaskActivities(
  scope: TaskScope & { taskId: number },
  client: ApiRequestClient = apiClient,
  signal?: AbortSignal,
  next: string | null = null,
): Promise<SprintTaskActivityPage> {
  const res = await client.request(TASK_OPERATIONS.activityList, {
    path: scope,
    query: pageQuery(next),
    signal,
  });
  if (Array.isArray(res)) {
    return {
      next: null,
      previous: null,
      results: (res as SprintTaskActivity[]).map(normalizeSprintTaskActivity),
    };
  }
  const page = res as SprintTaskActivityPage;
  return {
    ...page,
    results: Array.isArray(page.results)
      ? page.results.map(normalizeSprintTaskActivity)
      : [],
  };
}

export async function uploadTaskAttachments(
  scope: TaskScope & { taskId: number },
  files: UploadFile[],
  client: ApiRequestClient = apiClient,
): Promise<AttachmentItem[]> {
  const body = new FormData();
  files.forEach((file, index) => {
    body.append(`items[${index}][index]`, String(index));
    appendUpload(body, `items[${index}][file]`, file);
    body.append(`items[${index}][label]`, file.name);
  });
  return (await client.request(
    { method: "POST", path: `${TASK_BASE}/{taskId}/attachments/` },
    { path: scope, body, timeoutMs: 120_000 },
  )) as AttachmentItem[];
}

export async function fetchTaskMentionableUsers(
  scope: TaskScope & { taskId: number },
  signal?: AbortSignal,
  client: ApiRequestClient = apiClient,
) {
  return (await client.request(
    { method: "GET", path: `${TASK_BASE}/{taskId}/mentionable-users/` },
    { path: scope, signal },
  )) as import("./types").MentionableUser[];
}

export async function updateTaskComment(
  scope: TaskScope & { taskId: number; commentId: number },
  input: SprintTaskCommentInput,
  client: ApiRequestClient = apiClient,
): Promise<SprintTaskComment> {
  if (input.removedAttachmentIds?.length) {
    for (const attachmentId of input.removedAttachmentIds) {
      await deleteSprintTaskCommentAttachment(
        { ...scope, attachmentId },
        client,
      );
    }
  }
  const hasFiles = Boolean(input.files?.length);
  if (!hasFiles) {
    return (await client.request(
      { method: "PATCH", path: `${TASK_BASE}/{taskId}/comments/{commentId}/` },
      {
        path: scope,
        body: {
          body: input.body,
          ...(input.parent_id != null ? { parent_id: input.parent_id } : {}),
          mentioned_ids: input.mentioned_ids ?? [],
          mention_everyone: Boolean(input.mention_everyone),
        },
      },
    )) as SprintTaskComment;
  }
  const body = new FormData();
  body.append("body", input.body);
  if (input.parent_id != null)
    body.append("parent_id", String(input.parent_id));
  (input.mentioned_ids ?? []).forEach((id) =>
    body.append("mentioned_ids", String(id)),
  );
  body.append("mention_everyone", String(Boolean(input.mention_everyone)));
  input.files?.forEach((file) => appendUpload(body, "attachments", file));
  return (await client.request(
    { method: "PATCH", path: `${TASK_BASE}/{taskId}/comments/{commentId}/` },
    {
      path: scope,
      body,
      timeoutMs: UPLOAD_TIMEOUT_MS,
    },
  )) as SprintTaskComment;
}

export async function deleteSprintTaskCommentAttachment(
  scope: TaskScope & {
    taskId: number;
    commentId: number;
    attachmentId: number;
  },
  client: ApiRequestClient = apiClient,
  signal?: AbortSignal,
): Promise<void> {
  await client.request(
    {
      method: "DELETE",
      path: "/pms/{unitId}/projects/{projectId}/milestones/{milestoneId}/features/{sprintId}/tasks/{taskId}/comments/{commentId}/attachments/{attachmentId}/",
    },
    { path: scope, signal },
  );
}

export async function fetchSubtaskListView(
  scope: TaskScope & { taskId: number },
  client: ApiRequestClient = apiClient,
  signal?: AbortSignal,
): Promise<SubtaskListTask[]> {
  const res = await client.request(TASK_OPERATIONS.subtaskListView, {
    path: scope,
    signal,
  });
  return Array.isArray(res) ? (res as SubtaskListTask[]) : [];
}

export async function fetchSprintTaskDependencies(
  scope: TaskScope & { taskId: number },
  client: ApiRequestClient = apiClient,
  signal?: AbortSignal,
): Promise<SprintTaskDependency[]> {
  const res = await client.request(TASK_OPERATIONS.dependenciesList, {
    path: scope,
    signal,
  });
  return Array.isArray(res) ? (res as SprintTaskDependency[]) : [];
}

export async function createSprintTaskDependency(
  scope: TaskScope & { taskId: number },
  input: SprintTaskDependencyInput,
  client: ApiRequestClient = apiClient,
  signal?: AbortSignal,
): Promise<SprintTaskDependency> {
  const res = await client.request(TASK_OPERATIONS.dependenciesCreate, {
    path: scope,
    body: input,
    signal,
  });
  return res as SprintTaskDependency;
}

export async function updateSprintTaskDependency(
  scope: TaskScope & { taskId: number; dependencyId: number },
  input: Partial<SprintTaskDependencyInput>,
  client: ApiRequestClient = apiClient,
  signal?: AbortSignal,
): Promise<SprintTaskDependency> {
  const res = await client.request(TASK_OPERATIONS.dependenciesUpdate, {
    path: scope,
    body: input,
    signal,
  });
  return res as SprintTaskDependency;
}

export async function deleteSprintTaskDependency(
  scope: TaskScope & { taskId: number; dependencyId: number },
  client: ApiRequestClient = apiClient,
  signal?: AbortSignal,
): Promise<void> {
  await client.request(TASK_OPERATIONS.dependenciesDelete, {
    path: scope,
    signal,
  });
}

export async function fetchSprintTaskAttachments(
  scope: TaskScope & { taskId: number },
  client: ApiRequestClient = apiClient,
  signal?: AbortSignal,
): Promise<AttachmentItem[]> {
  const res = await client.request(TASK_OPERATIONS.attachmentsList, {
    path: scope,
    signal,
  });
  return Array.isArray(res) ? (res as AttachmentItem[]) : [];
}

export async function deleteSprintTaskAttachments(
  scope: TaskScope & { taskId: number },
  ids: number[],
  client: ApiRequestClient = apiClient,
  signal?: AbortSignal,
): Promise<void> {
  await client.request(TASK_OPERATIONS.attachmentsBulkDelete, {
    path: scope,
    body: { ids },
    signal,
  });
}

export async function deleteSprintTaskComment(
  scope: TaskScope & { taskId: number; commentId: number },
  client: ApiRequestClient = apiClient,
  signal?: AbortSignal,
): Promise<void> {
  await client.request(TASK_OPERATIONS.commentDelete, {
    path: scope,
    signal,
  });
}
