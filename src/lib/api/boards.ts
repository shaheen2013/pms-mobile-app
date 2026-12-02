import { apiClient } from "./authenticated-client";
import type { ApiOperation } from "./client";
import { collectPages, type ApiRequestClient } from "./pagination";
import type {
  Board,
  BoardColumn,
  BoardInput,
  BoardTask,
  BoardTaskInput,
  BoardTaskUpdateInput,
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
} as const satisfies Record<string, ApiOperation>;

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
  const res = await client.request(BOARD_OPERATIONS.columnTasks, {
    path: { unitId, boardId, columnId },
    signal,
  });
  return Array.isArray(res) ? (res as BoardTask[]) : [];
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
  const res = await client.request(BOARD_OPERATIONS.createTask, {
    path: { unitId, boardId, columnId },
    body: input,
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
  const res = await client.request(BOARD_OPERATIONS.updateTask, {
    path: { unitId, boardId, columnId, taskId },
    body: input,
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
