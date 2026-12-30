import { pageQuery, requestAll } from "./pages";
import { appendUpload, UPLOAD_TIMEOUT_MS } from "./uploads";
import { apiClient } from "./authenticated-client";
import type { ApiOperation } from "./client";
import { collectPages, type ApiRequestClient } from "./pagination";
import {
  BOARD_COMMENT_REACTIONS,
  type Board,
  type BoardColumn,
  type BoardColumnInput,
  type BoardCommentReaction,
  type BoardCommentReactionGroup,
  type BoardInput,
  type BoardMember,
  type BoardsOverviewStats,
  type BoardTask,
  type BoardTaskInput,
  type BoardTaskUpdateInput,
  type SprintTaskActivity,
  type SprintTaskActivityPage,
  type SprintTaskComment,
  type SprintTaskCommentInput,
  type SprintTaskCommentPage,
} from "./types";

export const BOARD_OPERATIONS = {
  list: {
    method: "GET",
    path: "/business-unit/{unitId}/sbu-boards/",
    parameters: [{ name: "unitId", in: "path", required: true }],
  },
  create: {
    method: "POST",
    path: "/business-unit/{unitId}/sbu-boards/",
    parameters: [
      { name: "unitId", in: "path", required: true },
      { name: "data", in: "body", required: true },
    ],
  },
  detail: {
    method: "GET",
    path: "/business-unit/{unitId}/sbu-boards/{boardId}/",
    parameters: [
      { name: "unitId", in: "path", required: true },
      { name: "boardId", in: "path", required: true },
    ],
  },
  columns: {
    method: "GET",
    path: "/business-unit/{unitId}/{boardId}/columns/",
    parameters: [
      { name: "unitId", in: "path", required: true },
      { name: "boardId", in: "path", required: true },
    ],
  },
  columnTasks: {
    method: "GET",
    path: "/business-unit/{unitId}/{boardId}/columns/{columnId}/tasks/",
    parameters: [
      { name: "unitId", in: "path", required: true },
      { name: "boardId", in: "path", required: true },
      { name: "columnId", in: "path", required: true },
    ],
  },
  createTask: {
    method: "POST",
    path: "/business-unit/{unitId}/{boardId}/columns/{columnId}/tasks/",
    parameters: [
      { name: "unitId", in: "path", required: true },
      { name: "boardId", in: "path", required: true },
      { name: "columnId", in: "path", required: true },
      { name: "data", in: "body", required: true },
    ],
  },
  updateTask: {
    method: "PATCH",
    path: "/business-unit/{unitId}/{boardId}/columns/{columnId}/tasks/{taskId}/update_task/",
    parameters: [
      { name: "unitId", in: "path", required: true },
      { name: "boardId", in: "path", required: true },
      { name: "columnId", in: "path", required: true },
      { name: "taskId", in: "path", required: true },
      { name: "data", in: "body", required: true },
    ],
  },
  deleteTask: {
    method: "DELETE",
    path: "/business-unit/{unitId}/{boardId}/columns/{columnId}/tasks/{taskId}/delete/",
    parameters: [
      { name: "unitId", in: "path", required: true },
      { name: "boardId", in: "path", required: true },
      { name: "columnId", in: "path", required: true },
      { name: "taskId", in: "path", required: true },
    ],
  },
  updateBoard: {
    method: "PATCH",
    path: "/business-unit/{unitId}/sbu-boards/{boardId}/",
    parameters: [
      { name: "unitId", in: "path", required: true },
      { name: "boardId", in: "path", required: true },
      { name: "data", in: "body", required: true },
    ],
  },
  deleteBoard: {
    method: "DELETE",
    path: "/business-unit/{unitId}/sbu-boards/{boardId}/",
    parameters: [
      { name: "unitId", in: "path", required: true },
      { name: "boardId", in: "path", required: true },
    ],
  },
  overviewStats: {
    method: "GET",
    path: "/business-unit/{unitId}/sbu-boards/overview/stats/",
    parameters: [{ name: "unitId", in: "path", required: true }],
  },
  members: {
    method: "GET",
    path: "/business-unit/{unitId}/sbu-boards/{boardId}/members/",
    parameters: [
      { name: "unitId", in: "path", required: true },
      { name: "boardId", in: "path", required: true },
    ],
  },
  createColumn: {
    method: "POST",
    path: "/business-unit/{unitId}/{boardId}/columns/",
    parameters: [
      { name: "unitId", in: "path", required: true },
      { name: "boardId", in: "path", required: true },
      { name: "data", in: "body", required: true },
    ],
  },
  updateColumn: {
    method: "PATCH",
    path: "/business-unit/{unitId}/{boardId}/columns/{columnId}/",
    parameters: [
      { name: "unitId", in: "path", required: true },
      { name: "boardId", in: "path", required: true },
      { name: "columnId", in: "path", required: true },
      { name: "data", in: "body", required: true },
    ],
  },
  deleteColumn: {
    method: "DELETE",
    path: "/business-unit/{unitId}/{boardId}/columns/{columnId}/",
    parameters: [
      { name: "unitId", in: "path", required: true },
      { name: "boardId", in: "path", required: true },
      { name: "columnId", in: "path", required: true },
    ],
  },
  taskDetail: {
    method: "GET",
    path: "/business-unit/{unitId}/{boardId}/columns/{columnId}/tasks/{taskId}/",
    parameters: [
      { name: "unitId", in: "path", required: true },
      { name: "boardId", in: "path", required: true },
      { name: "columnId", in: "path", required: true },
      { name: "taskId", in: "path", required: true },
    ],
  },
  taskComments: {
    method: "GET",
    path: "/business-unit/{unitId}/{boardId}/columns/{columnId}/tasks/{taskId}/comments/",
    parameters: [
      { name: "unitId", in: "path", required: true },
      { name: "boardId", in: "path", required: true },
      { name: "columnId", in: "path", required: true },
      { name: "taskId", in: "path", required: true },
    ],
  },
  createTaskComment: {
    method: "POST",
    path: "/business-unit/{unitId}/{boardId}/columns/{columnId}/tasks/{taskId}/comments/",
    consumes: ["multipart/form-data"],
    parameters: [
      { name: "unitId", in: "path", required: true },
      { name: "boardId", in: "path", required: true },
      { name: "columnId", in: "path", required: true },
      { name: "taskId", in: "path", required: true },
    ],
  },
  deleteTaskComment: {
    method: "DELETE",
    path: "/business-unit/{unitId}/{boardId}/columns/{columnId}/tasks/{taskId}/comments/{commentId}/delete/",
    parameters: [
      { name: "unitId", in: "path", required: true },
      { name: "boardId", in: "path", required: true },
      { name: "columnId", in: "path", required: true },
      { name: "taskId", in: "path", required: true },
      { name: "commentId", in: "path", required: true },
    ],
  },
  toggleCommentReaction: {
    method: "POST",
    path: "/pms/{unitId}/boards/{boardId}/tasks/{taskId}/comments/{commentId}/reactions/",
    parameters: [
      { name: "unitId", in: "path", required: true },
      { name: "boardId", in: "path", required: true },
      { name: "taskId", in: "path", required: true },
      { name: "commentId", in: "path", required: true },
      { name: "data", in: "body", required: true },
    ],
  },
  taskActivity: {
    method: "GET",
    path: "/business-unit/{unitId}/{boardId}/columns/{columnId}/tasks/{taskId}/activity/",
    parameters: [
      { name: "unitId", in: "path", required: true },
      { name: "boardId", in: "path", required: true },
      { name: "columnId", in: "path", required: true },
      { name: "taskId", in: "path", required: true },
    ],
  },
} as const satisfies Record<string, ApiOperation>;

function sanitizeTagPayload(rawTags: unknown): string[] | undefined {
  if (!Array.isArray(rawTags)) return undefined;
  const seen = new Set<string>();
  const clean: string[] = [];
  for (const item of rawTags) {
    const rawStr =
      typeof item === "string"
        ? item
        : item && typeof item === "object"
          ? ((item as { tag?: string; name?: string; label?: string }).tag ??
            (item as { name?: string }).name ??
            (item as { label?: string }).label ??
            "")
          : "";
    const trimmed = typeof rawStr === "string" ? rawStr.trim() : "";
    if (!trimmed || /^\d+$/.test(trimmed)) continue;
    const key = trimmed.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      clean.push(trimmed);
    }
  }
  return clean;
}

export async function fetchAllBoards(
  unitId: number,
  client: ApiRequestClient = apiClient,
  signal?: AbortSignal,
): Promise<Board[]> {
  return collectPages<Board>(client, BOARD_OPERATIONS.list, {
    path: { unitId },
    query: { page_size: 100 },
    signal,
  });
}

export async function createBoard(
  unitId: number,
  input: BoardInput,
  client: ApiRequestClient = apiClient,
  signal?: AbortSignal,
): Promise<Board> {
  const res = await client.request(BOARD_OPERATIONS.create, {
    path: { unitId },
    body: input,
    signal,
  });
  return res as Board;
}

export async function fetchBoard(
  unitId: number,
  boardId: number,
  client: ApiRequestClient = apiClient,
  signal?: AbortSignal,
): Promise<Board> {
  const res = await client.request(BOARD_OPERATIONS.detail, {
    path: { unitId, boardId },
    signal,
  });
  return res as Board;
}

export async function fetchBoardColumns(
  unitId: number,
  boardId: number,
  client: ApiRequestClient = apiClient,
  signal?: AbortSignal,
): Promise<BoardColumn[]> {
  return collectPages<BoardColumn>(client, BOARD_OPERATIONS.columns, {
    path: { unitId, boardId },
    signal,
  });
}

export async function fetchColumnTasks(
  unitId: number,
  boardId: number,
  columnId: number,
  client: ApiRequestClient = apiClient,
  signal?: AbortSignal,
): Promise<BoardTask[]> {
  return requestAll<BoardTask>(
    BOARD_OPERATIONS.columnTasks,
    { path: { unitId, boardId, columnId }, signal },
    client,
  );
}

export async function fetchBoardTasks(
  unitId: number,
  boardId: number,
  client: ApiRequestClient = apiClient,
  signal?: AbortSignal,
): Promise<BoardTask[]> {
  const columns = await fetchBoardColumns(unitId, boardId, client, signal);
  const perColumn = await Promise.all(
    columns.map((col) =>
      fetchColumnTasks(unitId, boardId, col.id, client, signal),
    ),
  );
  return perColumn.flat();
}

export async function createBoardTask(
  unitId: number,
  boardId: number,
  columnId: number,
  input: BoardTaskInput,
  client: ApiRequestClient = apiClient,
  signal?: AbortSignal,
): Promise<BoardTask> {
  const rawInput = input as BoardTaskInput & { tags?: unknown };
  const sanitizedTags = sanitizeTagPayload(rawInput.tags);
  const payload =
    rawInput.tags !== undefined
      ? {
          ...rawInput,
          ...(sanitizedTags && sanitizedTags.length > 0
            ? { tags: sanitizedTags }
            : { tags: undefined }),
        }
      : rawInput;

  const res = await client.request(BOARD_OPERATIONS.createTask, {
    path: { unitId, boardId, columnId },
    body: payload,
    signal,
  });
  return res as BoardTask;
}

export async function updateBoardTask(
  unitId: number,
  boardId: number,
  columnId: number,
  taskId: number,
  input: BoardTaskUpdateInput,
  client: ApiRequestClient = apiClient,
  signal?: AbortSignal,
): Promise<BoardTask> {
  const rawInput = input as BoardTaskUpdateInput & { tags?: unknown };
  const sanitizedTags = sanitizeTagPayload(rawInput.tags);
  const payload =
    rawInput.tags !== undefined
      ? { ...rawInput, tags: sanitizedTags ?? [] }
      : rawInput;

  const res = await client.request(BOARD_OPERATIONS.updateTask, {
    path: { unitId, boardId, columnId, taskId },
    body: payload,
    signal,
  });
  return res as BoardTask;
}

export async function deleteBoardTask(
  unitId: number,
  boardId: number,
  columnId: number,
  taskId: number,
  client: ApiRequestClient = apiClient,
  signal?: AbortSignal,
): Promise<void> {
  await client.request(BOARD_OPERATIONS.deleteTask, {
    path: { unitId, boardId, columnId, taskId },
    signal,
  });
}

export async function updateBoard(
  unitId: number,
  boardId: number,
  input: Partial<BoardInput>,
  client: ApiRequestClient = apiClient,
  signal?: AbortSignal,
): Promise<Board> {
  const res = await client.request(BOARD_OPERATIONS.updateBoard, {
    path: { unitId, boardId },
    body: input,
    signal,
  });
  return res as Board;
}

export async function deleteBoard(
  unitId: number,
  boardId: number,
  client: ApiRequestClient = apiClient,
  signal?: AbortSignal,
): Promise<void> {
  await client.request(BOARD_OPERATIONS.deleteBoard, {
    path: { unitId, boardId },
    signal,
  });
}

export async function fetchBoardsOverviewStats(
  unitId: number,
  client: ApiRequestClient = apiClient,
  signal?: AbortSignal,
): Promise<BoardsOverviewStats> {
  const res = await client.request(BOARD_OPERATIONS.overviewStats, {
    path: { unitId },
    signal,
  });
  return (res ?? {}) as BoardsOverviewStats;
}

export async function fetchBoardMembers(
  unitId: number,
  boardId: number,
  client: ApiRequestClient = apiClient,
  signal?: AbortSignal,
): Promise<BoardMember[]> {
  const res = await client.request(BOARD_OPERATIONS.members, {
    path: { unitId, boardId },
    signal,
  });
  return Array.isArray(res) ? (res as BoardMember[]) : [];
}

export async function createBoardColumn(
  unitId: number,
  boardId: number,
  input: BoardColumnInput,
  client: ApiRequestClient = apiClient,
  signal?: AbortSignal,
): Promise<BoardColumn> {
  const res = await client.request(BOARD_OPERATIONS.createColumn, {
    path: { unitId, boardId },
    body: input,
    signal,
  });
  return res as BoardColumn;
}

export async function updateBoardColumn(
  unitId: number,
  boardId: number,
  columnId: number,
  input: Partial<BoardColumnInput>,
  client: ApiRequestClient = apiClient,
  signal?: AbortSignal,
): Promise<BoardColumn> {
  const res = await client.request(BOARD_OPERATIONS.updateColumn, {
    path: { unitId, boardId, columnId },
    body: input,
    signal,
  });
  return res as BoardColumn;
}

export async function deleteBoardColumn(
  unitId: number,
  boardId: number,
  columnId: number,
  client: ApiRequestClient = apiClient,
  signal?: AbortSignal,
): Promise<void> {
  await client.request(BOARD_OPERATIONS.deleteColumn, {
    path: { unitId, boardId, columnId },
    signal,
  });
}

export async function fetchBoardTask(
  unitId: number,
  boardId: number,
  columnId: number,
  taskId: number,
  client: ApiRequestClient = apiClient,
  signal?: AbortSignal,
): Promise<BoardTask> {
  const res = await client.request(BOARD_OPERATIONS.taskDetail, {
    path: { unitId, boardId, columnId, taskId },
    signal,
  });
  return res as BoardTask;
}

export function normalizeBoardComment(
  raw: SprintTaskComment,
): SprintTaskComment {
  const comment = raw as SprintTaskComment & {
    file?: string | null;
    board_task_comment_attachments?: { id: number; file: string }[];
    reactions?: BoardCommentReactionGroup[];
    author_detail:
      | (NonNullable<SprintTaskComment["author_detail"]> & {
          full_name?: string;
        })
      | null;
  };
  const normalizedReactions = Array.isArray(comment.reactions)
    ? comment.reactions
        .filter(
          (group) =>
            BOARD_COMMENT_REACTIONS.includes(group.reaction) &&
            group.count > 0,
        )
        .sort(
          (a, b) =>
            BOARD_COMMENT_REACTIONS.indexOf(a.reaction) -
            BOARD_COMMENT_REACTIONS.indexOf(b.reaction),
        )
    : undefined;
  return {
    ...comment,
    author_detail: comment.author_detail
      ? {
          ...comment.author_detail,
          name: comment.author_detail.full_name ?? comment.author_detail.name,
        }
      : null,
    file_url: comment.file_url || comment.file || null,
    comment_attachments:
      comment.board_task_comment_attachments ??
      comment.comment_attachments ??
      [],
    ...(normalizedReactions !== undefined
      ? { reactions: normalizedReactions }
      : {}),
    replies: (comment.replies ?? []).map(normalizeBoardComment),
  };
}

export function normalizeBoardActivity(
  raw: SprintTaskActivity,
): SprintTaskActivity {
  const entry = raw as SprintTaskActivity & {
    display_text?: string;
    actor_detail?: SprintTaskActivity["actor"];
  };
  return {
    ...entry,
    actor: entry.actor_detail ?? entry.actor,
    description: entry.display_text ?? entry.description,
  };
}

export async function fetchBoardTaskComments(
  unitId: number,
  boardId: number,
  columnId: number,
  taskId: number,
  client: ApiRequestClient = apiClient,
  signal?: AbortSignal,
  next: string | null = null,
): Promise<SprintTaskCommentPage> {
  const res = await client.request(BOARD_OPERATIONS.taskComments, {
    path: { unitId, boardId, columnId, taskId },
    query: pageQuery(next),
    signal,
  });
  const page = Array.isArray(res)
    ? { next: null, previous: null, results: res as SprintTaskComment[] }
    : (res as SprintTaskCommentPage);
  return { ...page, results: page.results.map(normalizeBoardComment) };
}

export async function createBoardTaskComment(
  unitId: number,
  boardId: number,
  columnId: number,
  taskId: number,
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
  const res = await client.request(BOARD_OPERATIONS.createTaskComment, {
    path: { unitId, boardId, columnId, taskId },
    body: formData,
    signal,
    ...(input.files?.length ? { timeoutMs: UPLOAD_TIMEOUT_MS } : {}),
  });
  return normalizeBoardComment(res as SprintTaskComment);
}

export async function deleteBoardTaskComment(
  unitId: number,
  boardId: number,
  columnId: number,
  taskId: number,
  commentId: number,
  client: ApiRequestClient = apiClient,
  signal?: AbortSignal,
): Promise<void> {
  await client.request(BOARD_OPERATIONS.deleteTaskComment, {
    path: { unitId, boardId, columnId, taskId, commentId },
    signal,
  });
}

export async function toggleBoardTaskCommentReaction(
  unitId: number,
  boardId: number,
  taskId: number,
  commentId: number,
  reaction: BoardCommentReaction,
  client: ApiRequestClient = apiClient,
  signal?: AbortSignal,
): Promise<void> {
  await client.request(BOARD_OPERATIONS.toggleCommentReaction, {
    path: { unitId, boardId, taskId, commentId },
    body: { reaction },
    signal,
  });
}

export async function fetchBoardTaskActivity(
  unitId: number,
  boardId: number,
  columnId: number,
  taskId: number,
  client: ApiRequestClient = apiClient,
  signal?: AbortSignal,
  next: string | null = null,
): Promise<SprintTaskActivityPage> {
  const res = await client.request(BOARD_OPERATIONS.taskActivity, {
    path: { unitId, boardId, columnId, taskId },
    query: pageQuery(next),
    signal,
  });
  const page = Array.isArray(res)
    ? { next: null, previous: null, results: res as SprintTaskActivity[] }
    : (res as SprintTaskActivityPage);
  return { ...page, results: page.results.map(normalizeBoardActivity) };
}
