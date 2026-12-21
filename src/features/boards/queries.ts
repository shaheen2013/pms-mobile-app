import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { normalizeBoardActivity } from "@/lib/api/boards";
import { apiClient } from "@/lib/api/authenticated-client";
import { grantedPermission } from "@/lib/api/hooks/use-permissions";
import { pageQuery, requestAll, requestPage } from "@/lib/api/pages";
import { qk } from "@/lib/api/query-keys";
import { appendUpload, UPLOAD_TIMEOUT_MS } from "@/lib/api/uploads";
import type {
  Board,
  BoardPerson,
  BoardsOverviewQuery,
  BoardsOverviewTab,
  BoardsOverviewTasksPage,
  SprintTaskActivity,
} from "@/lib/api/types";

export function useBoardPermissions(unitId: number) {
  const query = useQuery({
    queryKey: qk.myUnitPermissions(unitId),
    queryFn: async ({ signal }) =>
      (await apiClient.request(
        {
          method: "GET",
          path: "/business-unit/{unitId}/memberships/permission/",
        },
        { path: { unitId }, signal },
      )) as Parameters<typeof grantedPermission>[0],
    enabled: unitId > 0,
    staleTime: 300_000,
  });
  return {
    can: (condition: string) =>
      grantedPermission(query.data, undefined, condition, false),
    error: query.error,
  };
}

export function useBoardPeople(unitId: number, enabled = true) {
  return useQuery({
    queryKey: ["board-people", unitId],
    queryFn: ({ signal }) =>
      requestAll<BoardPerson>(
        { method: "GET", path: "/pms/{unitId}/members/" },
        { path: { unitId }, signal },
      ),
    enabled: unitId > 0 && enabled,
  });
}

export function useBoardOverviewBoards(
  unitId: number,
  filters: BoardsOverviewQuery,
  enabled: boolean,
) {
  return useQuery({
    queryKey: [...qk.boards.all(unitId), "overview-boards", filters],
    queryFn: ({ signal }) =>
      requestAll<
        import("@/lib/api/types").BoardsOverviewStats & {
          board_id: number;
          board_name: string;
        }
      >(
        {
          method: "GET",
          path: "/business-unit/{unitId}/sbu-boards/overview/boards/",
        },
        { path: { unitId }, query: { ...filters }, signal },
      ),
    enabled: unitId > 0 && enabled,
  });
}

export function useBoardOverviewTasks(
  unitId: number,
  tab: BoardsOverviewTab,
  filters: BoardsOverviewQuery,
  enabled: boolean,
) {
  return useInfiniteQuery({
    queryKey: [...qk.boards.all(unitId), "overview-tasks", tab, filters],
    initialPageParam: null as string | null,
    queryFn: async ({ signal, pageParam }) =>
      (await apiClient.request(
        {
          method: "GET",
          path: "/business-unit/{unitId}/sbu-boards/overview/tasks/",
        },
        {
          path: { unitId },
          query: {
            ...filters,
            tab,
            ordering: "due_in_days",
            page: 1,
            page_size: 20,
            ...pageQuery(pageParam),
          },
          signal,
        },
      )) as BoardsOverviewTasksPage,
    getNextPageParam: (page) => page.next ?? undefined,
    enabled: unitId > 0 && enabled,
  });
}

export function useBoardActivity(
  unitId: number,
  boardId: number,
  enabled: boolean,
) {
  return useInfiniteQuery({
    queryKey: [...qk.boards.detail(unitId, boardId), "activity"],
    initialPageParam: null as string | null,
    queryFn: async ({ signal, pageParam }) => {
      const page = await requestPage<SprintTaskActivity>(
        {
          method: "GET",
          path: "/business-unit/{unitId}/sbu-boards/{boardId}/activity/",
        },
        { path: { unitId, boardId }, signal },
        pageParam,
      );
      return { ...page, results: page.results.map(normalizeBoardActivity) };
    },
    getNextPageParam: (page) => page.next ?? undefined,
    enabled: unitId > 0 && boardId > 0 && enabled,
  });
}

export function useTransferBoard(unitId: number, boardId: number) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { new_owner: number; mode: "stay_admin" | "leave" }) =>
      apiClient.request(
        {
          method: "POST",
          path: "/business-unit/{unitId}/sbu-boards/{boardId}/transfer-ownership/",
        },
        { path: { unitId, boardId }, body },
      ),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk.boards.all(unitId) });
    },
  });
}

export function useBoardFavorite(unitId: number) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: {
      content_type: "pms.board" | "pms.boardtask";
      target_id: number;
      name: string;
    }) =>
      apiClient.request(
        { method: "POST", path: "/pms/favorites/toggle/" },
        { body },
      ),
    onMutate: async (body) => {
      if (body.content_type !== "pms.board") return;

      await qc.cancelQueries({ queryKey: qk.boards.all(unitId) });

      const previousQueries = qc.getQueriesData<Board[]>({
        queryKey: qk.boards.all(unitId),
      });

      qc.setQueriesData<Board[]>(
        { queryKey: qk.boards.all(unitId) },
        (old) => {
          if (!Array.isArray(old)) return old;
          return old.map((board) =>
            board.id === body.target_id
              ? { ...board, is_favorite: !board.is_favorite }
              : board,
          );
        },
      );

      return { previousQueries };
    },
    onError: (_err, _body, context) => {
      context?.previousQueries?.forEach(([queryKey, data]) => {
        qc.setQueryData(queryKey, data);
      });
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk.favorites });
    },
  });
}

export function useBoardCommentAction(
  unitId: number,
  boardId: number,
  columnId: number,
  taskId: number,
) {
  const qc = useQueryClient();
  const path = `/business-unit/${unitId}/${boardId}/columns/${columnId}/tasks/${taskId}/comments/`;
  return useMutation({
    mutationFn: async (
      action:
        | {
            kind: "edit";
            commentId: number;
            input: import("@/lib/api/types").SprintTaskCommentInput;
          }
        | { kind: "attachment"; commentId: number; attachmentId: number },
    ) => {
      if (action.kind === "attachment")
        return apiClient.request({
          method: "DELETE",
          path: `${path}${action.commentId}/attachments/${action.attachmentId}/`,
        });
      if (action.input.removedAttachmentIds?.length) {
        for (const attachmentId of action.input.removedAttachmentIds) {
          await apiClient.request({
            method: "DELETE",
            path: `${path}${action.commentId}/attachments/${attachmentId}/`,
          });
        }
      }
      if (!action.input.files?.length) {
        return apiClient.request(
          {
            method: "PATCH",
            path: `${path}${action.commentId}/update/`,
          },
          {
            body: {
              body: action.input.body,
              mentioned_ids: action.input.mentioned_ids ?? [],
              mention_everyone: Boolean(action.input.mention_everyone),
            },
          },
        );
      }
      const form = new FormData();
      form.append("body", action.input.body);
      (action.input.mentioned_ids ?? []).forEach((id) =>
        form.append("mentioned_ids", String(id)),
      );
      form.append(
        "mention_everyone",
        String(Boolean(action.input.mention_everyone)),
      );
      action.input.files?.forEach((file) =>
        appendUpload(form, "attachments", file),
      );
      return apiClient.request(
        {
          method: "PATCH",
          path: `${path}${action.commentId}/update/`,
          consumes: ["multipart/form-data"],
        },
        {
          body: form,
          ...(action.input.files?.length
            ? { timeoutMs: UPLOAD_TIMEOUT_MS }
            : {}),
        },
      );
    },
    onSuccess: () => {
      void qc.invalidateQueries({
        queryKey: qk.boards.detail(unitId, boardId),
      });
    },
  });
}

export function useBoardMentionableUsers(
  unitId: number,
  boardId: number,
  columnId: number,
  taskId: number,
) {
  return useQuery({
    queryKey: [
      ...qk.boards.tasks(unitId, boardId),
      "mentionable",
      columnId,
      taskId,
    ],
    queryFn: ({ signal }) =>
      requestAll<BoardPerson & { name?: string }>(
        {
          method: "GET",
          path: "/business-unit/{unitId}/{boardId}/columns/{columnId}/tasks/{taskId}/mentionable-users/",
        },
        { path: { unitId, boardId, columnId, taskId }, signal },
      ),
    enabled: unitId > 0 && boardId > 0 && columnId > 0 && taskId > 0,
  });
}
