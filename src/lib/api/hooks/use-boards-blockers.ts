import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import {
  createBlocker,
  fetchBlocker,
  fetchBlockerCounts,
  fetchBlockers,
  runBlockerAction,
} from "../blockers";
import {
  createBoard,
  createBoardTask,
  deleteBoardTask,
  fetchAllBoards,
  fetchBoard,
  fetchBoardColumns,
  fetchBoardTasks,
  updateBoardTask,
} from "../boards";
import { qk } from "../query-keys";
import type {
  BlockerAction,
  BlockerCreateInput,
  BlockerView,
  BoardInput,
  BoardTaskInput,
  BoardTaskUpdateInput,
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

export function useBlockers(unitId: number | undefined, view: BlockerView = "all") {
  return useQuery({
    queryKey: [...qk.blockers.all(unitId ?? 0), view],
    queryFn: ({ signal }) => fetchBlockers(unitId!, view, undefined, signal),
    enabled: validId(unitId),
  });
}

export function useBlockerCounts(unitId: number | undefined) {
  return useQuery({
    queryKey: qk.blockers.counts(unitId ?? 0),
    queryFn: ({ signal }) => fetchBlockerCounts(unitId!, undefined, signal),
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
