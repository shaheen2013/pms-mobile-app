import type {
  MilestoneStatusCategoryGroup,
  MilestoneStatusSubtask,
  MilestoneStatusTaskItem,
  MilestoneTaskStatus,
  SprintStatus,
  SprintTask,
  SubtaskListTask,
} from "./api/types";

/**
 * Milestone status categories on the 4-lane task permission scale
 * (0 not started, 1 active, 2 done, 3 closed).
 *
 * Milestone categories: 0 To do, 1 In progress, 2 In review, 3 Done,
 * 4 Others, 5+ Payment / Billable / Non-billable / Invoiced / Paid.
 */
export const MILESTONE_TASK_CATEGORY: Record<number, 0 | 1 | 2 | 3> = {
  0: 0,
  1: 1,
  2: 1,
  3: 2,
  4: 0,
  5: 3,
};

/** To do (0), In progress (1), In review (2), Done (3), Others (4). Categories > 4 are billing stages. */
export const LAST_MAIN_MILESTONE_CATEGORY = 4;

export function mapMilestoneCategoryToTaskLane(
  category: number | undefined,
): 0 | 1 | 2 | 3 {
  if (category === undefined || !Number.isFinite(category)) return 0;
  if (category in MILESTONE_TASK_CATEGORY) {
    return MILESTONE_TASK_CATEGORY[category];
  }
  return category > LAST_MAIN_MILESTONE_CATEGORY ? 3 : 0;
}

export function getStatusDisplayName(
  status?: { label?: string | null; name?: string | null } | null,
): string {
  return status?.label?.trim() || status?.name?.trim() || "";
}

function isPositiveId(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value > 0;
}

function toPositiveId(value: unknown): number | undefined {
  if (typeof value === "number") {
    return Number.isFinite(value) && value > 0 ? value : undefined;
  }
  if (typeof value === "string" && value.trim()) {
    const parsed = Number(value);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : undefined;
  }
  return undefined;
}

/**
 * Unwraps the milestone-status endpoint payload, supporting:
 * - grouped responses (`StatusCategoryGroup<MilestoneTaskStatus>[]`)
 * - flat arrays (`MilestoneTaskStatus[]`)
 * - `{ data }` or `{ results }` envelopes
 */
export function flattenMilestoneTaskStatuses(raw: unknown): MilestoneTaskStatus[] {
  const unwrapped =
    raw && typeof raw === "object" && !Array.isArray(raw)
      ? Array.isArray((raw as { data?: unknown }).data)
        ? (raw as { data: unknown[] }).data
        : Array.isArray((raw as { results?: unknown }).results)
          ? (raw as { results: unknown[] }).results
          : []
      : Array.isArray(raw)
        ? raw
        : [];

  const out: MilestoneTaskStatus[] = [];
  const seen = new Set<number>();

  const pushStatus = (
    item: MilestoneTaskStatus,
    fallbackCategory?: number,
    fallbackCategoryLabel?: string,
  ) => {
    if (!item || typeof item !== "object" || !isPositiveId(item.id)) return;
    if (seen.has(item.id)) return;
    seen.add(item.id);
    out.push({
      ...item,
      category:
        typeof item.category === "number"
          ? item.category
          : (fallbackCategory ?? 0),
      category_label: item.category_label ?? fallbackCategoryLabel ?? "",
      label: item.label ?? null,
      color: item.color ?? "",
      position:
        typeof item.position === "number" && Number.isFinite(item.position)
          ? item.position
          : out.length,
    });
  };

  for (const entry of unwrapped) {
    if (!entry || typeof entry !== "object") continue;
    if (Array.isArray((entry as MilestoneStatusCategoryGroup).statuses)) {
      const group = entry as MilestoneStatusCategoryGroup;
      for (const st of group.statuses) {
        pushStatus(st, group.category, group.category_label);
      }
    } else {
      pushStatus(entry as MilestoneTaskStatus);
    }
  }

  return out;
}

/** Non-archived milestone statuses ordered by position (matching web `shownMilestoneStatuses`). */
export function shownMilestoneStatuses(
  statuses: MilestoneTaskStatus[],
): MilestoneTaskStatus[] {
  return statuses
    .filter((status) => !status.is_archived)
    .sort((a, b) => a.position - b.position);
}

/** Adapts a `MilestoneTaskStatus` to `SprintStatus` for shared pickers and views. */
export function toSprintStatus(
  status: MilestoneTaskStatus,
  tasks: SprintTask[] = [],
): SprintStatus {
  return {
    id: status.id,
    name: status.name,
    label: status.label ?? null,
    position: status.position,
    color: status.color ?? "",
    category: mapMilestoneCategoryToTaskLane(status.category),
    category_label: status.category_label ?? "",
    milestone_category: status.category,
    tasks,
  };
}

/**
 * Statuses offered in the mobile move-status picker.
 * For milestone statuses, hides billing-only stages (`category > 4`) unless
 * the task is already in that status or billing category.
 */
export function filterPickerStatuses(
  statuses: SprintStatus[],
  currentStatusId?: number | null,
  allStatuses?: SprintStatus[],
): SprintStatus[] {
  const current =
    statuses.find((s) => s.id === currentStatusId) ??
    allStatuses?.find((s) => s.id === currentStatusId);

  const result: SprintStatus[] = [];
  const seen = new Set<number>();

  for (const status of statuses) {
    if (seen.has(status.id)) continue;
    const mc = status.milestone_category;
    if (
      mc !== undefined &&
      mc > LAST_MAIN_MILESTONE_CATEGORY &&
      status.id !== currentStatusId &&
      mc !== current?.milestone_category
    ) {
      continue;
    }
    seen.add(status.id);
    result.push(status);
  }

  // Ensure the task's current status (e.g. an archived status) is still shown as selected.
  if (current && !seen.has(current.id)) {
    result.push(current);
  }

  return result;
}

export function isStatusNameCompleted(name?: string | null): boolean {
  const s = (name ?? "").trim().toLowerCase();
  if (!s) return false;
  return (
    s.includes("done") ||
    s.includes("complete") ||
    s.includes("closed") ||
    s.includes("approved") ||
    s.includes("invoiced") ||
    s.includes("paid")
  );
}

export function isResolvedStatusCompleted(resolved: {
  name?: string | null;
  category?: number;
  milestoneCategory?: number;
}): boolean {
  if (resolved.milestoneCategory !== undefined) {
    if (resolved.milestoneCategory === 3 || resolved.milestoneCategory >= 5) {
      return true;
    }
    if (resolved.milestoneCategory >= 0 && resolved.milestoneCategory <= 2) {
      return false;
    }
  } else if (resolved.category !== undefined) {
    if (resolved.category === 2 || resolved.category === 3) {
      return true;
    }
  }
  return isStatusNameCompleted(resolved.name);
}

export interface ResolvedTaskStatus {
  statusId: number | undefined;
  activeStatus: SprintStatus | undefined;
  label: string;
  color: string;
  category: 0 | 1 | 2 | 3 | undefined;
  milestoneCategory: number | undefined;
  isCompleted: boolean;
}

function findStatusByName(
  statuses: SprintStatus[],
  candidateName: string,
): SprintStatus | undefined {
  const normalized = candidateName.trim().toLowerCase();
  if (!normalized) return undefined;
  return statuses.find(
    (item) =>
      getStatusDisplayName(item).toLowerCase() === normalized ||
      item.name.trim().toLowerCase() === normalized,
  );
}

/**
 * Resolves a task's effective status, preferring milestone status when the
 * milestone has milestone statuses configured (matching PMS Web).
 */
export function resolveTaskStatus(
  task: Partial<SprintTask>,
  statuses: SprintStatus[],
  options?: {
    usesMilestoneStatuses?: boolean;
    allMilestoneStatuses?: SprintStatus[];
    milestoneStatusIdOverride?: number | null;
  },
): ResolvedTaskStatus {
  const usesMilestoneStatuses = Boolean(options?.usesMilestoneStatuses);
  const lookupStatuses =
    usesMilestoneStatuses && options?.allMilestoneStatuses?.length
      ? options.allMilestoneStatuses
      : statuses;

  if (usesMilestoneStatuses) {
    const milestoneStatusId =
      toPositiveId(options?.milestoneStatusIdOverride) ??
      toPositiveId(task.milestone_status) ??
      toPositiveId(task.milestone_status_detail?.id);

    const byId = milestoneStatusId
      ? lookupStatuses.find((item) => item.id === milestoneStatusId)
      : undefined;

    if (byId) {
      const label = getStatusDisplayName(byId);
      return {
        statusId: byId.id,
        activeStatus: byId,
        label,
        color: byId.color,
        category: byId.category,
        milestoneCategory: byId.milestone_category,
        isCompleted: isResolvedStatusCompleted({
          name: label,
          category: byId.category,
          milestoneCategory: byId.milestone_category,
        }),
      };
    }

    const detailName =
      task.milestone_status_detail?.label?.trim() ||
      task.milestone_status_detail?.name?.trim() ||
      task.milestone_status_name?.trim() ||
      "";
    if (detailName) {
      const byDetailName = findStatusByName(lookupStatuses, detailName);
      const label = byDetailName ? getStatusDisplayName(byDetailName) : detailName;
      const mc = byDetailName?.milestone_category ?? task.milestone_status_detail?.category;
      const cat =
        byDetailName?.category ??
        (mc !== undefined ? mapMilestoneCategoryToTaskLane(mc) : undefined);
      return {
        statusId: byDetailName?.id ?? milestoneStatusId,
        activeStatus: byDetailName,
        label,
        color:
          byDetailName?.color ??
          task.milestone_status_detail?.color ??
          task.milestone_status_color ??
          "",
        category: cat,
        milestoneCategory: mc,
        isCompleted: isResolvedStatusCompleted({
          name: label,
          category: cat,
          milestoneCategory: mc,
        }),
      };
    }

    // Fallback when a task has milestone_status === null: match legacy status name against milestone statuses.
    const legacyName =
      task.status_name?.trim() ||
      task.sprint_status_name?.trim() ||
      task.original_status_name?.trim() ||
      "";
    const byLegacyName = findStatusByName(lookupStatuses, legacyName);
    if (byLegacyName) {
      const label = getStatusDisplayName(byLegacyName);
      return {
        statusId: byLegacyName.id,
        activeStatus: byLegacyName,
        label,
        color: byLegacyName.color,
        category: byLegacyName.category,
        milestoneCategory: byLegacyName.milestone_category,
        isCompleted: isResolvedStatusCompleted({
          name: label,
          category: byLegacyName.category,
          milestoneCategory: byLegacyName.milestone_category,
        }),
      };
    }

    const fallbackLabel = legacyName || "";
    return {
      statusId: milestoneStatusId,
      activeStatus: undefined,
      label: fallbackLabel,
      color: task.status_color ?? "",
      category: undefined,
      milestoneCategory: undefined,
      isCompleted: isStatusNameCompleted(fallbackLabel),
    };
  }

  // Legacy sprint-status path (when milestone has no milestone statuses configured).
  const rawStatus = task.status as
    | number
    | string
    | { id?: number | string; name?: string | null; label?: string | null }
    | null
    | undefined;
  const rawStatusObj =
    rawStatus && typeof rawStatus === "object" ? rawStatus : null;
  const statusId = rawStatusObj
    ? toPositiveId(rawStatusObj.id)
    : toPositiveId(rawStatus);
  const byId = statusId
    ? lookupStatuses.find((item) => item.id === statusId)
    : undefined;
  const candidateName =
    task.status_name?.trim() ||
    task.sprint_status_name?.trim() ||
    rawStatusObj?.label?.trim() ||
    rawStatusObj?.name?.trim() ||
    task.original_status_name?.trim() ||
    "";
  const byName = !byId ? findStatusByName(lookupStatuses, candidateName) : undefined;
  const activeStatus = byId ?? byName;
  const label =
    candidateName ||
    getStatusDisplayName(activeStatus) ||
    "";

  return {
    statusId: statusId ?? activeStatus?.id,
    activeStatus,
    label,
    color: activeStatus?.color ?? task.status_color ?? "",
    category: activeStatus?.category,
    milestoneCategory: activeStatus?.milestone_category,
    isCompleted: isResolvedStatusCompleted({
      name: label,
      category: activeStatus?.category,
      milestoneCategory: activeStatus?.milestone_category,
    }),
  };
}

/** Resolves a subtask row's display status from `subtask-list-view/`, preferring milestone status. */
export function resolveSubtaskStatusLabel(
  subtask: SubtaskListTask,
  statuses: SprintStatus[],
  options?: {
    usesMilestoneStatuses?: boolean;
    allMilestoneStatuses?: SprintStatus[];
    fallbackMilestoneStatusId?: number | null;
  },
): string {
  const usesMilestoneStatuses = Boolean(options?.usesMilestoneStatuses);
  const lookup =
    usesMilestoneStatuses && options?.allMilestoneStatuses?.length
      ? options.allMilestoneStatuses
      : statuses;

  if (usesMilestoneStatuses) {
    const msId =
      toPositiveId(subtask.milestone_status) ??
      toPositiveId(subtask.milestone_status_detail?.id) ??
      toPositiveId(options?.fallbackMilestoneStatusId);
    const byId = msId ? lookup.find((st) => st.id === msId) : undefined;
    if (byId) return getStatusDisplayName(byId) || "Todo";
    const detailName =
      subtask.milestone_status_detail?.label?.trim() ||
      subtask.milestone_status_detail?.name?.trim();
    if (detailName) return detailName;
  }

  if (typeof subtask.status === "object" && subtask.status) {
    return subtask.status.name?.trim() || "Todo";
  }
  const matched = lookup.find((st) => st.id === Number(subtask.status));
  return (
    subtask.status_name?.trim() ||
    getStatusDisplayName(matched) ||
    "Todo"
  );
}

function toSubtask(
  child: MilestoneStatusSubtask,
  base: SprintTask,
): SprintTask {
  return {
    ...base,
    id: child.id,
    title: child.title,
    description: "",
    status: child.milestone_status ?? child.status?.id ?? 0,
    status_name:
      child.milestone_status_detail?.label?.trim() ||
      child.milestone_status_detail?.name?.trim() ||
      child.status?.label?.trim() ||
      child.status?.name?.trim() ||
      "",
    status_color:
      child.milestone_status_detail?.color ?? child.status?.color ?? "",
    original_status: child.status?.id ?? base.original_status,
    original_status_name: child.status?.label ?? child.status?.name ?? "",
    original_status_color: child.status?.color ?? "",
    milestone_status: child.milestone_status,
    milestone_status_detail: child.milestone_status_detail ?? null,
    parent: base.id,
    parent_name: base.title,
    priority: child.priority ?? "normal",
    estimated_time: child.estimated_time ?? null,
    subtasks_estimated_time: child.subtasks_estimated_time ?? null,
    total_working_time:
      child.total_working_time ?? child.cached_total_working_time ?? null,
    subtask_total_working_time: child.subtask_total_working_time ?? null,
    start_date: child.start_date ?? null,
    due_date: child.due_date ?? null,
    assignees: child.assignees ?? [],
    tags: [],
    subtasks: [],
    subtask_count: child.subtask?.length ?? 0,
  };
}

/** Converts a `milestone-status/{statusId}/tasks/` item into a `SprintTask`. */
export function milestoneStatusTaskItemToSprintTask(
  raw: MilestoneStatusTaskItem,
  status: SprintStatus,
  fallbackSprintId: number,
  fallbackSprintName = "",
): SprintTask {
  const statusName = getStatusDisplayName(status);
  const base: SprintTask = {
    id: raw.id,
    title: raw.title,
    description: raw.description ?? "",
    status: raw.status,
    status_name: statusName,
    status_color: status.color,
    sprint_status_name: "",
    sprint_status_color: "",
    original_status: raw.status,
    original_status_name: "",
    original_status_color: "",
    milestone_status: raw.milestone_status ?? status.id,
    sprint: raw.feature?.id ?? fallbackSprintId,
    sprint_name: raw.feature?.name ?? fallbackSprintName,
    parent: null,
    parent_name: null,
    priority: raw.priority ?? "normal",
    estimated_time: raw.estimated_time ?? null,
    subtasks_estimated_time: raw.subtasks_estimated_time ?? null,
    total_working_time: raw.total_working_time ?? null,
    subtask_total_working_time: raw.subtask_total_working_time ?? null,
    start_date: raw.start_date ?? null,
    due_date: raw.due_date ?? null,
    position: raw.position ?? 0,
    created_by: raw.created_by ?? null,
    assignees: raw.assignees ?? [],
    watchers: raw.watchers ?? [],
    tags: raw.tags ?? [],
    subtasks: [],
    subtask_count: raw.subtask?.length ?? raw.child_count ?? 0,
    comment_count: raw.comment_count,
  };

  if (Array.isArray(raw.subtask) && raw.subtask.length > 0) {
    base.subtasks = raw.subtask.map((child) => toSubtask(child, base));
  }

  return base;
}
