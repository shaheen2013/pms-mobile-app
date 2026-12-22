import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";

import {
  createMilestoneSprint,
  createProjectMilestone,
  deleteMilestoneSprint,
  deleteProjectMilestone,
  fetchProjectMilestones,
  fetchProjectMilestoneSprints,
  fetchSprintStatuses,
  updateMilestoneSprint,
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
  MyTask,
  SprintChecklistItemInput,
  SprintDependencyStatus,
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

export function useSprintStatuses(scope: Partial<TaskScope>) {
  const ready =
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

export function useUpdateTaskStatus(scope: TaskScope & { taskId: number }) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (statusId: number) => updateSprintTaskStatus(scope, statusId),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk.tasks.all });
      void qc.invalidateQueries({
        queryKey: qk.milestones.all(scope.unitId, scope.projectId),
      });
      void qc.invalidateQueries({
        queryKey: qk.sprints.all(
          scope.unitId,
          scope.projectId,
          scope.milestoneId,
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
    },
  });
}

export function useUpdateTask(scope: TaskScope & { taskId: number }) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: Partial<SprintTaskInput>) =>
      updateSprintTask(scope, input),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk.tasks.all });
      void qc.invalidateQueries({
        queryKey: qk.milestones.all(scope.unitId, scope.projectId),
      });
      void qc.invalidateQueries({
        queryKey: qk.sprints.all(
          scope.unitId,
          scope.projectId,
          scope.milestoneId,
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
    },
  });
}

export function useDeleteTask(scope: TaskScope & { taskId: number }) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => deleteSprintTask(scope),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk.tasks.all });
      void qc.invalidateQueries({
        queryKey: qk.milestones.all(scope.unitId, scope.projectId),
      });
      void qc.invalidateQueries({
        queryKey: qk.sprints.all(
          scope.unitId,
          scope.projectId,
          scope.milestoneId,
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
    },
  });
}

export function useCreateTask(scope: TaskScope) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: SprintTaskInput) => createSprintTask(scope, input),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk.tasks.all });
      void qc.invalidateQueries({
        queryKey: qk.milestones.all(scope.unitId, scope.projectId),
      });
      void qc.invalidateQueries({
        queryKey: qk.sprints.all(
          scope.unitId,
          scope.projectId,
          scope.milestoneId,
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
    },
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
