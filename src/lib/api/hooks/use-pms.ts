import {
  useInfiniteQuery,
  useMutation,
  useQueries,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useMemo } from "react";

import {
  shownMilestoneStatuses,
  toSprintStatus,
} from "@/lib/milestone-status";
import { ApiError } from "../client";
import {
  createMilestoneSprint,
  createMilestoneStatusTask,
  createProjectMilestone,
  deleteMilestoneSprint,
  deleteProjectMilestone,
  fetchMilestoneSprintStatusTasks,
  fetchMilestoneTaskStatuses,
  fetchProjectMilestones,
  fetchProjectMilestoneSprints,
  fetchSprintStatuses,
  initializeMilestoneTaskStatuses,
  updateMilestoneSprint,
  updateMilestoneStatusTask,
  updateProjectMilestone,
  type MilestoneInput,
  type SprintInput,
} from "../milestones";
import { requestPage } from "../pages";
import { TASK_OPERATIONS } from "../tasks";
import { qk } from "../query-keys";
import {
  createSprintTask,
  createSprintTaskDependency,
  deleteSprintTaskChecklistItem,
  uploadTaskAttachments,
  fetchTaskMentionableUsers,
  updateTaskComment,
  createSprintTaskChecklistItem,
  createSprintTaskComment,
  deleteSprintTask,
  deleteSprintTaskAttachments,
  deleteSprintTaskComment,
  deleteSprintTaskDependency,
  fetchSprintTask,
  fetchSprintTaskActivities,
  fetchSprintTaskAttachments,
  fetchSprintTaskChecklist,
  fetchSprintTaskComments,
  fetchSprintTaskDependencies,
  fetchSprintTasks,
  fetchSprintTaskTimeEntries,
  fetchSubtaskListView,
  trackSprintTaskTime,
  updateSprintTask,
  updateSprintTaskChecklistItem,
  updateSprintTaskDependency,
  updateSprintTaskStatus,
  type TaskScope,
} from "../tasks";
import type {
  Milestone,
  MilestoneStatusTaskInput,
  MilestoneTaskStatus,
  MyTask,
  SprintChecklistItemInput,
  SprintDependencyStatus,
  SprintStatus,
  SprintTaskCommentInput,
  SprintTaskInput,
  TrackTimeInput,
} from "../types";

function isPositiveId(val: number | undefined): val is number {
  return val !== undefined && Number.isFinite(val) && val > 0;
}

export function useMyTasks(enabled = true) {
  return useInfiniteQuery({
    queryKey: qk.tasks.myTasks(),
    initialPageParam: null as string | null,
    queryFn: ({ pageParam, signal }) =>
      requestPage<MyTask>(
        TASK_OPERATIONS.myTasks,
        { query: { limit: 20 }, signal },
        pageParam,
      ),
    getNextPageParam: (lastPage) => lastPage.next ?? undefined,
    enabled,
    refetchOnMount: "always",
    refetchOnWindowFocus: "always",
  });
}

export function useProjectMilestones(
  unitId: number | undefined,
  projectId: number | undefined,
) {
  return useQuery({
    queryKey: qk.milestones.all(unitId ?? 0, projectId ?? 0),
    queryFn: ({ signal }) =>
      fetchProjectMilestones(unitId!, projectId!, undefined, signal),
    enabled: isPositiveId(unitId) && isPositiveId(projectId),
  });
}

export function useCreateMilestone(unitId: number, projectId: number) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: MilestoneInput) =>
      createProjectMilestone(unitId, projectId, input),
    onSuccess: () => {
      void qc.invalidateQueries({
        queryKey: qk.milestones.all(unitId, projectId),
      });
      void qc.invalidateQueries({
        queryKey: qk.projectDashboard(unitId, projectId),
      });
    },
  });
}

export function useUpdateMilestone(unitId: number, projectId: number) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      milestoneId,
      input,
    }: {
      milestoneId: number;
      input: Partial<MilestoneInput>;
    }) => updateProjectMilestone(unitId, projectId, milestoneId, input),
    onSuccess: () => {
      void qc.invalidateQueries({
        queryKey: qk.milestones.all(unitId, projectId),
      });
      void qc.invalidateQueries({
        queryKey: qk.projectDashboard(unitId, projectId),
      });
    },
  });
}

export function useDeleteMilestone(unitId: number, projectId: number) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (milestoneId: number) =>
      deleteProjectMilestone(unitId, projectId, milestoneId),
    onSuccess: () => {
      void qc.invalidateQueries({
        queryKey: qk.milestones.all(unitId, projectId),
      });
      void qc.invalidateQueries({
        queryKey: qk.projectDashboard(unitId, projectId),
      });
    },
  });
}

export function useMilestoneSprints(
  unitId: number | undefined,
  projectId: number | undefined,
  milestoneId: number | undefined,
) {
  return useQuery({
    queryKey: qk.sprints.all(unitId ?? 0, projectId ?? 0, milestoneId ?? 0),
    queryFn: ({ signal }) =>
      fetchProjectMilestoneSprints(
        unitId!,
        projectId!,
        milestoneId!,
        undefined,
        signal,
      ),
    enabled:
      isPositiveId(unitId) &&
      isPositiveId(projectId) &&
      isPositiveId(milestoneId),
  });
}

export function useCreateSprint(
  unitId: number,
  projectId: number,
  milestoneId: number,
) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: SprintInput) =>
      createMilestoneSprint(unitId, projectId, milestoneId, input),
    onSuccess: () => {
      void qc.invalidateQueries({
        queryKey: qk.sprints.all(unitId, projectId, milestoneId),
      });
      void qc.invalidateQueries({
        queryKey: qk.milestones.all(unitId, projectId),
      });
      void qc.invalidateQueries({
        queryKey: qk.projectDashboard(unitId, projectId),
      });
    },
  });
}

export function useUpdateSprint(
  unitId: number,
  projectId: number,
  milestoneId: number,
) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      sprintId,
      input,
    }: {
      sprintId: number;
      input: Partial<SprintInput>;
    }) => updateMilestoneSprint(unitId, projectId, milestoneId, sprintId, input),
    onSuccess: () => {
      void qc.invalidateQueries({
        queryKey: qk.sprints.all(unitId, projectId, milestoneId),
      });
      void qc.invalidateQueries({
        queryKey: qk.milestones.all(unitId, projectId),
      });
      void qc.invalidateQueries({
        queryKey: qk.projectDashboard(unitId, projectId),
      });
    },
  });
}

export function useDeleteSprint(
  unitId: number,
  projectId: number,
  milestoneId: number,
) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (sprintId: number) =>
      deleteMilestoneSprint(unitId, projectId, milestoneId, sprintId),
    onSuccess: () => {
      void qc.invalidateQueries({
        queryKey: qk.sprints.all(unitId, projectId, milestoneId),
      });
      void qc.invalidateQueries({
        queryKey: qk.milestones.all(unitId, projectId),
      });
      void qc.invalidateQueries({
        queryKey: qk.projectDashboard(unitId, projectId),
      });
    },
  });
}

export function useMilestoneTaskStatuses(
  unitId: number | undefined,
  projectId: number | undefined,
  milestoneId: number | undefined,
  options?: {
    isStatus?: boolean;
    canInitialize?: boolean;
    enabled?: boolean;
  },
) {
  const qc = useQueryClient();
  const ready =
    (options?.enabled ?? true) &&
    isPositiveId(unitId) &&
    isPositiveId(projectId) &&
    isPositiveId(milestoneId);
  const isStatus = options?.isStatus !== false;
  const canInitialize = Boolean(options?.canInitialize);
  const queryEnabled = ready && (isStatus || canInitialize);

  const query = useQuery({
    queryKey: qk.milestones.statuses(
      unitId ?? 0,
      projectId ?? 0,
      milestoneId ?? 0,
    ),
    queryFn: async ({ signal }) => {
      try {
        if (!isStatus && canInitialize) {
          const initialized = await initializeMilestoneTaskStatuses(
            unitId!,
            projectId!,
            milestoneId!,
            undefined,
            signal,
          );
          qc.setQueryData<Milestone[]>(
            qk.milestones.all(unitId!, projectId!),
            (current) =>
              current?.map((item) =>
                item.id === milestoneId ? { ...item, is_status: true } : item,
              ),
          );
          return initialized;
        }
        return await fetchMilestoneTaskStatuses(
          unitId!,
          projectId!,
          milestoneId!,
          undefined,
          signal,
        );
      } catch (err) {
        if (err instanceof ApiError && err.status === 404) {
          return [] as MilestoneTaskStatus[];
        }
        throw err;
      }
    },
    enabled: queryEnabled,
    retry: isStatus ? undefined : false,
    refetchOnMount: "always",
    refetchOnWindowFocus: "always",
  });

  const rawStatuses = useMemo(() => query.data ?? [], [query.data]);
  const allStatuses = useMemo<SprintStatus[]>(
    () => rawStatuses.map((status) => toSprintStatus(status)),
    [rawStatuses],
  );
  const statuses = useMemo<SprintStatus[]>(
    () =>
      shownMilestoneStatuses(rawStatuses).map((status) =>
        toSprintStatus(status),
      ),
    [rawStatuses],
  );
  const usesMilestoneStatuses = allStatuses.length > 0;
  // Settled with no milestone statuses available -> callers can fall back to sprint statuses.
  const shouldFallbackToSprintStatuses =
    ready &&
    (!queryEnabled ||
      (!query.isLoading &&
        (query.isError || (query.isFetched && !usesMilestoneStatuses))));

  return {
    ...query,
    rawStatuses,
    allStatuses,
    statuses,
    usesMilestoneStatuses,
    shouldFallbackToSprintStatuses,
  };
}

export function useMilestoneSprintStatusTasks(
  unitId: number | undefined,
  projectId: number | undefined,
  milestoneId: number | undefined,
  sprintId: number | undefined,
  rawStatuses: MilestoneTaskStatus[],
  enabled: boolean,
) {
  const statusSignature = useMemo(
    () =>
      rawStatuses
        .filter((st) => !st.is_archived)
        .map((st) => `${st.id}:${st.task_count ?? ""}`)
        .join(","),
    [rawStatuses],
  );

  const ready =
    enabled &&
    isPositiveId(unitId) &&
    isPositiveId(projectId) &&
    isPositiveId(milestoneId) &&
    rawStatuses.length > 0;

  return useQuery({
    queryKey: [
      ...qk.milestones.statusTasks(
        unitId ?? 0,
        projectId ?? 0,
        milestoneId ?? 0,
        sprintId ?? 0,
      ),
      statusSignature,
    ] as const,
    queryFn: ({ signal }) =>
      fetchMilestoneSprintStatusTasks(
        unitId!,
        projectId!,
        milestoneId!,
        sprintId,
        rawStatuses,
        undefined,
        signal,
      ),
    enabled: ready,
    refetchOnMount: "always",
    refetchOnWindowFocus: "always",
  });
}

/**
 * Fetches tasks across every sprint in a milestone via `/sprints/{id}/tasks/`
 * (used when viewing "All sprints" on a legacy milestone without milestone statuses).
 */
export function useAllMilestoneSprintTasks(
  unitId: number | undefined,
  projectId: number | undefined,
  milestoneId: number | undefined,
  sprints: { id: number; name?: string }[],
  enabled: boolean,
) {
  const ready =
    enabled &&
    isPositiveId(unitId) &&
    isPositiveId(projectId) &&
    isPositiveId(milestoneId) &&
    sprints.length > 0;

  const queries = useQueries({
    queries: sprints.map((sprint) => ({
      queryKey: qk.tasks.sprintList(
        unitId ?? 0,
        projectId ?? 0,
        milestoneId ?? 0,
        sprint.id,
      ),
      queryFn: ({ signal }: { signal: AbortSignal }) =>
        fetchSprintTasks(
          {
            unitId: unitId!,
            projectId: projectId!,
            milestoneId: milestoneId!,
            sprintId: sprint.id,
          },
          undefined,
          signal,
        ),
      enabled: ready,
      refetchOnMount: "always" as const,
      refetchOnWindowFocus: "always" as const,
    })),
  });

  const dataUpdatedAt = queries.map((q) => q.dataUpdatedAt).join(",");
  const tasks = useMemo(() => {
    const out = [];
    const seen = new Set<number>();
    for (let i = 0; i < queries.length; i += 1) {
      const list = queries[i]?.data;
      const fallbackSprint = sprints[i];
      if (!Array.isArray(list)) continue;
      for (const task of list) {
        if (seen.has(task.id)) continue;
        seen.add(task.id);
        out.push({
          ...task,
          sprint: task.sprint || fallbackSprint?.id || 0,
          sprint_name: task.sprint_name || fallbackSprint?.name || "",
        });
      }
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dataUpdatedAt, sprints.length]);

  const isLoading = ready && queries.some((q) => q.isLoading);
  const isRefetching = ready && queries.some((q) => q.isRefetching);
  const error = ready ? queries.find((q) => q.error)?.error : undefined;

  const refetch = async () => {
    await Promise.all(queries.map((q) => q.refetch()));
  };

  return { data: tasks, isLoading, isRefetching, error, refetch };
}

export { useMyTasksMilestoneStatusMap } from "./use-milestone-statuses";

export function useSprintStatuses(scope: Partial<TaskScope>, enabled = true) {
  const ready =
    enabled &&
    isPositiveId(scope.unitId) &&
    isPositiveId(scope.projectId) &&
    isPositiveId(scope.milestoneId) &&
    isPositiveId(scope.sprintId);

  return useQuery({
    queryKey: qk.sprints.boardView(
      scope.unitId ?? 0,
      scope.projectId ?? 0,
      scope.milestoneId ?? 0,
      scope.sprintId ?? 0,
    ),
    queryFn: ({ signal }) =>
      fetchSprintStatuses(
        scope.unitId!,
        scope.projectId!,
        scope.milestoneId!,
        scope.sprintId!,
        undefined,
        signal,
      ),
    enabled: ready,
    refetchOnMount: "always",
    refetchOnWindowFocus: "always",
  });
}

export function useSprintTasks(scope: Partial<TaskScope>) {
  const ready =
    isPositiveId(scope.unitId) &&
    isPositiveId(scope.projectId) &&
    isPositiveId(scope.milestoneId) &&
    isPositiveId(scope.sprintId);

  return useQuery({
    queryKey: qk.tasks.sprintList(
      scope.unitId ?? 0,
      scope.projectId ?? 0,
      scope.milestoneId ?? 0,
      scope.sprintId ?? 0,
    ),
    queryFn: ({ signal }) =>
      fetchSprintTasks(scope as TaskScope, undefined, signal),
    enabled: ready,
    refetchOnMount: "always",
    refetchOnWindowFocus: "always",
  });
}

export function useTaskDetail(scope: Partial<TaskScope> & { taskId?: number }) {
  const ready =
    isPositiveId(scope.unitId) &&
    isPositiveId(scope.projectId) &&
    isPositiveId(scope.milestoneId) &&
    isPositiveId(scope.sprintId) &&
    isPositiveId(scope.taskId);

  return useQuery({
    queryKey: qk.tasks.detail(scope.taskId ?? 0),
    queryFn: ({ signal }) =>
      fetchSprintTask(
        scope as TaskScope & { taskId: number },
        undefined,
        signal,
      ),
    enabled: ready,
    refetchOnMount: "always",
    refetchOnWindowFocus: "always",
  });
}

export function useTaskChecklist(
  scope: Partial<TaskScope> & { taskId?: number },
) {
  const ready =
    isPositiveId(scope.unitId) &&
    isPositiveId(scope.projectId) &&
    isPositiveId(scope.milestoneId) &&
    isPositiveId(scope.sprintId) &&
    isPositiveId(scope.taskId);

  return useQuery({
    queryKey: qk.tasks.checklist(scope.taskId ?? 0),
    queryFn: ({ signal }) =>
      fetchSprintTaskChecklist(
        scope as TaskScope & { taskId: number },
        undefined,
        signal,
      ),
    enabled: ready,
  });
}

export function useTaskComments(
  scope: Partial<TaskScope> & { taskId?: number },
) {
  const ready =
    isPositiveId(scope.unitId) &&
    isPositiveId(scope.projectId) &&
    isPositiveId(scope.milestoneId) &&
    isPositiveId(scope.sprintId) &&
    isPositiveId(scope.taskId);

  return useInfiniteQuery({
    initialPageParam: null as string | null,
    queryKey: qk.tasks.comments(scope.taskId ?? 0),
    queryFn: ({ signal, pageParam }) =>
      fetchSprintTaskComments(
        scope as TaskScope & { taskId: number },
        undefined,
        signal,
        pageParam,
      ),
    getNextPageParam: (page) => page.next ?? undefined,
    enabled: ready,
  });
}

export function useTaskTimeEntries(
  scope: Partial<TaskScope> & { taskId?: number },
) {
  const ready =
    isPositiveId(scope.unitId) &&
    isPositiveId(scope.projectId) &&
    isPositiveId(scope.milestoneId) &&
    isPositiveId(scope.sprintId) &&
    isPositiveId(scope.taskId);

  return useQuery({
    queryKey: qk.tasks.timeEntries(scope.taskId ?? 0),
    queryFn: ({ signal }) =>
      fetchSprintTaskTimeEntries(
        scope as TaskScope & { taskId: number },
        undefined,
        signal,
      ),
    enabled: ready,
  });
}

export function useTaskActivity(
  scope: Partial<TaskScope> & { taskId?: number },
) {
  const ready =
    isPositiveId(scope.unitId) &&
    isPositiveId(scope.projectId) &&
    isPositiveId(scope.milestoneId) &&
    isPositiveId(scope.sprintId) &&
    isPositiveId(scope.taskId);

  return useInfiniteQuery({
    initialPageParam: null as string | null,
    queryKey: qk.tasks.activity(scope.taskId ?? 0),
    queryFn: ({ signal, pageParam }) =>
      fetchSprintTaskActivities(
        scope as TaskScope & { taskId: number },
        undefined,
        signal,
        pageParam,
      ),
    getNextPageParam: (page) => page.next ?? undefined,
    enabled: ready,
  });
}

function invalidateTaskScopeQueries(
  qc: ReturnType<typeof useQueryClient>,
  scope: TaskScope,
) {
  void qc.invalidateQueries({ queryKey: qk.tasks.all });
  void qc.invalidateQueries({
    queryKey: qk.milestones.all(scope.unitId, scope.projectId),
  });
  void qc.invalidateQueries({
    queryKey: qk.milestones.statuses(
      scope.unitId,
      scope.projectId,
      scope.milestoneId,
    ),
  });
  void qc.invalidateQueries({
    queryKey: qk.milestones.statusTasks(
      scope.unitId,
      scope.projectId,
      scope.milestoneId,
    ),
  });
  void qc.invalidateQueries({
    queryKey: qk.sprints.all(scope.unitId, scope.projectId, scope.milestoneId),
  });
  void qc.invalidateQueries({
    queryKey: qk.sprints.boardView(
      scope.unitId,
      scope.projectId,
      scope.milestoneId,
      scope.sprintId,
    ),
  });
  void qc.invalidateQueries({
    queryKey: qk.projectDashboard(scope.unitId, scope.projectId),
  });
  void qc.invalidateQueries({
    queryKey: qk.businessUnitDashboard(scope.unitId),
  });
  void qc.invalidateQueries({
    queryKey: ["unit-overview", scope.unitId],
  });
}

export function useUpdateTaskStatus(scope: TaskScope & { taskId: number }) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (
      input: number | { statusId: number; useMilestoneStatus?: boolean },
    ) => {
      const statusId = typeof input === "number" ? input : input.statusId;
      const useMilestoneStatus =
        typeof input === "object" && Boolean(input.useMilestoneStatus);
      if (useMilestoneStatus) {
        return updateMilestoneStatusTask(
          {
            unitId: scope.unitId,
            projectId: scope.projectId,
            milestoneId: scope.milestoneId,
            taskId: scope.taskId,
          },
          { milestone_status: statusId },
        );
      }
      return updateSprintTaskStatus(scope, statusId);
    },
    onSuccess: () => invalidateTaskScopeQueries(qc, scope),
  });
}

export function useUpdateTask(scope: TaskScope & { taskId: number }) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: Partial<SprintTaskInput>) =>
      updateSprintTask(scope, input),
    onSuccess: () => invalidateTaskScopeQueries(qc, scope),
  });
}

export function useDeleteTask(scope: TaskScope & { taskId: number }) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => deleteSprintTask(scope),
    onSuccess: () => invalidateTaskScopeQueries(qc, scope),
  });
}

export function useCreateTask(scope: TaskScope) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: SprintTaskInput) => createSprintTask(scope, input),
    onSuccess: () => invalidateTaskScopeQueries(qc, scope),
  });
}

export function useCreateMilestoneTask(scope: TaskScope) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      statusId,
      input,
    }: {
      statusId: number;
      input: MilestoneStatusTaskInput;
    }) =>
      createMilestoneStatusTask(
        {
          unitId: scope.unitId,
          projectId: scope.projectId,
          milestoneId: scope.milestoneId,
        },
        statusId,
        input,
      ),
    onSuccess: () => invalidateTaskScopeQueries(qc, scope),
  });
}

export function useToggleChecklistItem(scope: TaskScope & { taskId: number }) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      itemId,
      is_checked,
    }: {
      itemId: number;
      is_checked: boolean;
    }) => updateSprintTaskChecklistItem({ ...scope, itemId }, { is_checked }),
    onSuccess: () => {
      void qc.invalidateQueries({
        queryKey: qk.tasks.checklist(scope.taskId),
      });
    },
  });
}

export function useAddChecklistItem(scope: TaskScope & { taskId: number }) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: SprintChecklistItemInput) =>
      createSprintTaskChecklistItem(scope, input),
    onSuccess: () => {
      void qc.invalidateQueries({
        queryKey: qk.tasks.checklist(scope.taskId),
      });
    },
  });
}

export function useAddTaskComment(scope: TaskScope & { taskId: number }) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: SprintTaskCommentInput) =>
      createSprintTaskComment(scope, input),
    onSuccess: () => {
      void qc.invalidateQueries({
        queryKey: qk.tasks.comments(scope.taskId),
      });
    },
  });
}

export function useTrackTaskTime(scope: TaskScope & { taskId: number }) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: TrackTimeInput) => trackSprintTaskTime(scope, input),
    onSuccess: () => {
      void qc.invalidateQueries({
        queryKey: qk.tasks.timeEntries(scope.taskId),
      });
      void qc.invalidateQueries({
        queryKey: qk.tasks.detail(scope.taskId),
      });
      void qc.invalidateQueries({
        queryKey: qk.tasks.all,
      });
      void qc.invalidateQueries({
        queryKey: qk.businessUnitDashboard(scope.unitId),
      });
      void qc.invalidateQueries({
        queryKey: ["unit-overview", scope.unitId],
      });
    },
  });
}

export function useTaskSubtasks(
  scope: Partial<TaskScope> & { taskId?: number },
) {
  const ready =
    isPositiveId(scope.unitId) &&
    isPositiveId(scope.projectId) &&
    isPositiveId(scope.milestoneId) &&
    isPositiveId(scope.sprintId) &&
    isPositiveId(scope.taskId);

  return useQuery({
    queryKey: qk.tasks.subtasks(scope.taskId ?? 0),
    queryFn: ({ signal }) =>
      fetchSubtaskListView(
        scope as TaskScope & { taskId: number },
        undefined,
        signal,
      ),
    enabled: ready,
  });
}

export function useTaskDependencies(
  scope: Partial<TaskScope> & { taskId?: number },
) {
  const ready =
    isPositiveId(scope.unitId) &&
    isPositiveId(scope.projectId) &&
    isPositiveId(scope.milestoneId) &&
    isPositiveId(scope.sprintId) &&
    isPositiveId(scope.taskId);

  return useQuery({
    queryKey: qk.tasks.dependencies(scope.taskId ?? 0),
    queryFn: ({ signal }) =>
      fetchSprintTaskDependencies(
        scope as TaskScope & { taskId: number },
        undefined,
        signal,
      ),
    enabled: ready,
  });
}

export function useUpdateDependencyStatus(
  scope: TaskScope & { taskId: number },
) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      dependencyId,
      status,
    }: {
      dependencyId: number;
      status: SprintDependencyStatus;
    }) => updateSprintTaskDependency({ ...scope, dependencyId }, { status }),
    onSuccess: () => {
      void qc.invalidateQueries({
        queryKey: qk.tasks.dependencies(scope.taskId),
      });
    },
  });
}

export function useDeleteDependency(scope: TaskScope & { taskId: number }) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (dependencyId: number) =>
      deleteSprintTaskDependency({ ...scope, dependencyId }),
    onSuccess: () => {
      void qc.invalidateQueries({
        queryKey: qk.tasks.dependencies(scope.taskId),
      });
    },
  });
}

export function useTaskAttachments(
  scope: Partial<TaskScope> & { taskId?: number },
) {
  const ready =
    isPositiveId(scope.unitId) &&
    isPositiveId(scope.projectId) &&
    isPositiveId(scope.milestoneId) &&
    isPositiveId(scope.sprintId) &&
    isPositiveId(scope.taskId);

  return useQuery({
    queryKey: qk.tasks.attachments(scope.taskId ?? 0),
    queryFn: ({ signal }) =>
      fetchSprintTaskAttachments(
        scope as TaskScope & { taskId: number },
        undefined,
        signal,
      ),
    enabled: ready,
  });
}

export function useDeleteTaskAttachment(scope: TaskScope & { taskId: number }) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (ids: number[]) => deleteSprintTaskAttachments(scope, ids),
    onSuccess: () => {
      void qc.invalidateQueries({
        queryKey: qk.tasks.attachments(scope.taskId),
      });
    },
  });
}

export function useDeleteTaskComment(scope: TaskScope & { taskId: number }) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (commentId: number) =>
      deleteSprintTaskComment({ ...scope, commentId }),
    onSuccess: () => {
      void qc.invalidateQueries({
        queryKey: qk.tasks.comments(scope.taskId),
      });
    },
  });
}

export function useTaskMentionableUsers(scope: TaskScope & { taskId: number }) {
  return useQuery({
    queryKey: [...qk.tasks.all, "mentionable", scope.taskId],
    queryFn: ({ signal }) => fetchTaskMentionableUsers(scope, signal),
    enabled:
      isPositiveId(scope.unitId) &&
      isPositiveId(scope.projectId) &&
      isPositiveId(scope.milestoneId) &&
      isPositiveId(scope.sprintId) &&
      isPositiveId(scope.taskId),
  });
}
export function useExtraTaskAction(scope: TaskScope & { taskId: number }) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (
      action:
        | { kind: "dependency"; taskId: number; reason: string }
        | { kind: "upload"; files: import("../uploads").UploadFile[] }
        | { kind: "delete-checklist"; itemId: number }
        | { kind: "edit-checklist"; itemId: number; title: string }
        | {
            kind: "edit-comment";
            commentId: number;
            input: SprintTaskCommentInput;
          }
        | {
            kind: "delete-comment-attachment";
            commentId: number;
            attachmentId: number;
          }
        | { kind: "delete-time"; entryId: number },
    ) => {
      switch (action.kind) {
        case "dependency":
          return await createSprintTaskDependency(scope, {
            task: scope.taskId,
            depend_on_task: action.taskId,
            reason: action.reason,
            status: "active",
          });
        case "upload":
          return await uploadTaskAttachments(scope, action.files);
        case "delete-checklist":
          return await deleteSprintTaskChecklistItem({
            ...scope,
            itemId: action.itemId,
          });
        case "edit-checklist":
          return await updateSprintTaskChecklistItem(
            { ...scope, itemId: action.itemId },
            { title: action.title },
          );
        case "edit-comment":
          return await updateTaskComment(
            { ...scope, commentId: action.commentId },
            action.input,
          );
        case "delete-comment-attachment":
          return await import("../tasks").then((api) =>
            api.deleteSprintTaskCommentAttachment({
              ...scope,
              commentId: action.commentId,
              attachmentId: action.attachmentId,
            }),
          );
        case "delete-time":
          return await import("../tasks").then((api) =>
            api.deleteSprintTaskTimeEntry({
              ...scope,
              entryId: action.entryId,
            }),
          );
      }
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk.tasks.all });
    },
  });
}
