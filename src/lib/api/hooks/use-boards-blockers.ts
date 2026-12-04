import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import {
  createBlocker,
  deleteBlocker,
  fetchBlocker,
  fetchBlockerCounts,
  fetchBlockers,
  runBlockerAction,
} from "../blockers";
import {
  createBoard,
  createBoardColumn,
  createBoardTask,
  createBoardTaskComment,
  deleteBoard,
  deleteBoardColumn,
  deleteBoardTask,
  deleteBoardTaskComment,
  fetchAllBoards,
  fetchBoard,
  fetchBoardColumns,
  fetchBoardMembers,
  fetchBoardsOverviewStats,
  fetchBoardTask,
  fetchBoardTaskActivity,
  fetchBoardTaskComments,
  fetchBoardTasks,
  toggleBoardTaskCommentReaction,
  updateBoard,
  updateBoardColumn,
  updateBoardTask,
} from "../boards";
import { qk } from "../query-keys";
import type {
  BlockerAction,
  BlockerCreateInput,
  BlockerFilters,
  BlockerView,
  BoardColumnInput,
  BoardCommentReaction,
  BoardInput,
  BoardTaskInput,
  BoardTaskUpdateInput,
  SprintTaskCommentInput,
} from "../types";

function validId(id: number | undefined): id is number {
  return id !== undefined && Number.isFinite(id) && id > 0;
}

export function useBoards(unitId: number | undefined) {
  return useQuery({
    queryKey: qk.boards.all(unitId ?? 0),
    queryFn: ({ signal }) => fetchAllBoards(unitId!, undefined, signal),
    enabled: validId(unitId),
  });
}

export function useBoardDetail(
  unitId: number | undefined,
  boardId: number | undefined,
) {
  return useQuery({
    queryKey: qk.boards.detail(unitId ?? 0, boardId ?? 0),
    queryFn: ({ signal }) => fetchBoard(unitId!, boardId!, undefined, signal),
    enabled: validId(unitId) && validId(boardId),
  });
}

export function useBoardColumns(
  unitId: number | undefined,
  boardId: number | undefined,
) {
  return useQuery({
    queryKey: qk.boards.columns(unitId ?? 0, boardId ?? 0),
    queryFn: ({ signal }) =>
      fetchBoardColumns(unitId!, boardId!, undefined, signal),
    enabled: validId(unitId) && validId(boardId),
  });
}

export function useBoardTasks(
  unitId: number | undefined,
  boardId: number | undefined,
) {
  return useQuery({
    queryKey: qk.boards.tasks(unitId ?? 0, boardId ?? 0),
    queryFn: ({ signal }) =>
      fetchBoardTasks(unitId!, boardId!, undefined, signal),
    enabled: validId(unitId) && validId(boardId),
  });
}

export function useCreateBoard(unitId: number) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: BoardInput) => createBoard(unitId, input),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk.boards.all(unitId) });
    },
  });
}

export function useCreateBoardTask(unitId: number, boardId: number) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      columnId,
      input,
    }: {
      columnId: number;
      input: BoardTaskInput;
    }) => createBoardTask(unitId, boardId, columnId, input),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk.boards.tasks(unitId, boardId) });
    },
  });
}

export function useUpdateBoardTask(unitId: number, boardId: number) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      columnId,
      taskId,
      input,
    }: {
      columnId: number;
      taskId: number;
      input: BoardTaskUpdateInput;
    }) => updateBoardTask(unitId, boardId, columnId, taskId, input),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk.boards.tasks(unitId, boardId) });
    },
  });
}

export function useDeleteBoardTask(unitId: number, boardId: number) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ columnId, taskId }: { columnId: number; taskId: number }) =>
      deleteBoardTask(unitId, boardId, columnId, taskId),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk.boards.tasks(unitId, boardId) });
    },
  });
}

export function useBlockers(
  unitId: number | undefined,
  view: BlockerView = "all",
  filters: BlockerFilters = {},
) {
  return useQuery({
    queryKey: [...qk.blockers.all(unitId ?? 0), view, filters],
    queryFn: ({ signal }) =>
      fetchBlockers(unitId!, view, undefined, signal, filters),
    enabled: validId(unitId),
  });
}

export function useBlockerCounts(
  unitId: number | undefined,
  filters: BlockerFilters = {},
) {
  return useQuery({
    queryKey: [...qk.blockers.counts(unitId ?? 0), filters],
    queryFn: ({ signal }) =>
      fetchBlockerCounts(unitId!, undefined, signal, filters),
    enabled: validId(unitId),
  });
}

export function useBlockerDetail(
  unitId: number | undefined,
  blockerId: number | undefined,
) {
  return useQuery({
    queryKey: qk.blockers.detail(unitId ?? 0, blockerId ?? 0),
    queryFn: ({ signal }) =>
      fetchBlocker(unitId!, blockerId!, undefined, signal),
    enabled: validId(unitId) && validId(blockerId),
  });
}

export function useCreateBlocker(unitId: number) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: BlockerCreateInput) => createBlocker(unitId, input),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk.blockers.all(unitId) });
      void qc.invalidateQueries({ queryKey: qk.blockers.counts(unitId) });
    },
  });
}

export function useRunBlockerAction(unitId: number, blockerId: number) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (action: BlockerAction) =>
      runBlockerAction(unitId, blockerId, action),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk.blockers.all(unitId) });
      void qc.invalidateQueries({ queryKey: qk.blockers.counts(unitId) });
      void qc.invalidateQueries({
        queryKey: qk.blockers.detail(unitId, blockerId),
      });
    },
  });
}

export function useDeleteBlocker(unitId: number) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (blockerId: number) => deleteBlocker(unitId, blockerId),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk.blockers.all(unitId) });
      void qc.invalidateQueries({ queryKey: qk.blockers.counts(unitId) });
    },
  });
}

export function useBoardsOverviewStats(unitId: number | undefined) {
  return useQuery({
    queryKey: [...qk.boards.all(unitId ?? 0), "overview-stats"],
    queryFn: ({ signal }) =>
      fetchBoardsOverviewStats(unitId!, undefined, signal),
    enabled: validId(unitId),
  });
}

export function useUpdateBoard(unitId: number, boardId: number) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: Partial<BoardInput>) =>
      updateBoard(unitId, boardId, input),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk.boards.all(unitId) });
    },
  });
}

export function useDeleteBoard(unitId: number) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (boardId: number) => deleteBoard(unitId, boardId),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk.boards.all(unitId) });
    },
  });
}

export function useBoardMembers(
  unitId: number | undefined,
  boardId: number | undefined,
) {
  return useQuery({
    queryKey: [...qk.boards.detail(unitId ?? 0, boardId ?? 0), "members"],
    queryFn: ({ signal }) =>
      fetchBoardMembers(unitId!, boardId!, undefined, signal),
    enabled: validId(unitId) && validId(boardId),
  });
}

export function useCreateBoardColumn(unitId: number, boardId: number) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: BoardColumnInput) =>
      createBoardColumn(unitId, boardId, input),
    onSuccess: () => {
      void qc.invalidateQueries({
        queryKey: qk.boards.columns(unitId, boardId),
      });
      void qc.invalidateQueries({
        queryKey: qk.boards.detail(unitId, boardId),
      });
    },
  });
}

export function useUpdateBoardColumn(unitId: number, boardId: number) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      columnId,
      input,
    }: {
      columnId: number;
      input: Partial<BoardColumnInput>;
    }) => updateBoardColumn(unitId, boardId, columnId, input),
    onSuccess: () => {
      void qc.invalidateQueries({
        queryKey: qk.boards.columns(unitId, boardId),
      });
    },
  });
}

export function useDeleteBoardColumn(unitId: number, boardId: number) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (columnId: number) =>
      deleteBoardColumn(unitId, boardId, columnId),
    onSuccess: () => {
      void qc.invalidateQueries({
        queryKey: qk.boards.columns(unitId, boardId),
      });
      void qc.invalidateQueries({
        queryKey: qk.boards.tasks(unitId, boardId),
      });
    },
  });
}

export function useBoardTaskDetail(
  unitId: number | undefined,
  boardId: number | undefined,
  columnId: number | undefined,
  taskId: number | undefined,
) {
  return useQuery({
    queryKey: [
      ...qk.boards.tasks(unitId ?? 0, boardId ?? 0),
      "detail",
      columnId ?? 0,
      taskId ?? 0,
    ],
    queryFn: ({ signal }) =>
      fetchBoardTask(unitId!, boardId!, columnId!, taskId!, undefined, signal),
    enabled:
      validId(unitId) &&
      validId(boardId) &&
      validId(columnId) &&
      validId(taskId),
  });
}

export function useBoardTaskComments(
  unitId: number | undefined,
  boardId: number | undefined,
  columnId: number | undefined,
  taskId: number | undefined,
) {
  return useInfiniteQuery({
    initialPageParam: null as string | null,
    queryKey: [
      ...qk.boards.tasks(unitId ?? 0, boardId ?? 0),
      "comments",
      columnId ?? 0,
      taskId ?? 0,
    ],
    queryFn: ({ signal, pageParam }) =>
      fetchBoardTaskComments(
        unitId!,
        boardId!,
        columnId!,
        taskId!,
        undefined,
        signal,
        pageParam,
      ),
    getNextPageParam: (page) => page.next ?? undefined,
    enabled:
      validId(unitId) &&
      validId(boardId) &&
      validId(columnId) &&
      validId(taskId),
  });
}

export function useCreateBoardTaskComment(
  unitId: number,
  boardId: number,
  columnId: number,
  taskId: number,
) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: SprintTaskCommentInput) =>
      createBoardTaskComment(unitId, boardId, columnId, taskId, input),
    onSuccess: () => {
      void qc.invalidateQueries({
        queryKey: [...qk.boards.tasks(unitId, boardId), "comments"],
      });
    },
  });
}

export function useDeleteBoardTaskComment(
  unitId: number,
  boardId: number,
  columnId: number,
  taskId: number,
) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (commentId: number) =>
      deleteBoardTaskComment(unitId, boardId, columnId, taskId, commentId),
    onSuccess: () => {
      void qc.invalidateQueries({
        queryKey: [...qk.boards.tasks(unitId, boardId), "comments"],
      });
    },
  });
}

export function useToggleBoardTaskCommentReaction(
  unitId: number,
  boardId: number,
  taskId: number,
) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      commentId,
      reaction,
    }: {
      commentId: number;
      reaction: BoardCommentReaction;
    }) =>
      toggleBoardTaskCommentReaction(
        unitId,
        boardId,
        taskId,
        commentId,
        reaction,
      ),
    onSuccess: () => {
      void qc.invalidateQueries({
        queryKey: [...qk.boards.tasks(unitId, boardId), "comments"],
      });
    },
  });
}

export function useBoardTaskActivity(
  unitId: number | undefined,
  boardId: number | undefined,
  columnId: number | undefined,
  taskId: number | undefined,
) {
  return useInfiniteQuery({
    initialPageParam: null as string | null,
    queryKey: [
      ...qk.boards.tasks(unitId ?? 0, boardId ?? 0),
      "activity",
      columnId ?? 0,
      taskId ?? 0,
    ],
    queryFn: ({ signal, pageParam }) =>
      fetchBoardTaskActivity(
        unitId!,
        boardId!,
        columnId!,
        taskId!,
        undefined,
        signal,
        pageParam,
      ),
    getNextPageParam: (page) => page.next ?? undefined,
    enabled:
      validId(unitId) &&
      validId(boardId) &&
      validId(columnId) &&
      validId(taskId),
  });
}
