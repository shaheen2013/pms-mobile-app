import type { BoardColumn, BoardColumnCategory, BoardRole, BoardTask } from "@/lib/api/types";
export function canManageBoard(role?: BoardRole) {
  return role === "owner" || role === "admin";
}
export function canEditBoardTasks(role?: BoardRole) {
  return canManageBoard(role) || role === "editor";
}
export function isReviewColumn(
  column: { category: BoardColumnCategory; name?: string } | undefined,
): boolean {
  if (!column) return false;
  return (
    column.category === REVIEW_COLUMN_CATEGORY ||
    /^in[\s_-]*review$/i.test(column.name?.trim() ?? "")
  );
}
export function doneRuleProblem(
  column: { category: BoardColumnCategory; name?: string } | undefined,
  task: Pick<BoardTask, "assignee_ids" | "tracked_time">,
  action: "move" | "keep" = "move",
): string | null {
  const label = isReviewColumn(column)
    ? "In review"
    : column?.category === DONE_COLUMN_CATEGORY
      ? "Done"
      : null;
  if (!label) return null;
  const missing = [
    !task.assignee_ids?.length && "an assignee",
    !(Number(task.tracked_time) > 0) && "logged time",
  ].filter(Boolean);
  if (!missing.length) return null;
  return action === "move"
    ? `Add ${missing.join(" and ")} before moving this task to ${label}.`
    : `A task in ${label} needs ${missing.join(" and ")}.`;
}
export function doneAccessProblem(
  column: Pick<BoardColumn, "category"> | undefined,
  canUseDone: boolean,
): string | null {
  if (canUseDone || column?.category !== DONE_COLUMN_CATEGORY) return null;
  return "You don't have permission to move tasks to Done. Please contact the SBU head or the board owner.";
}

export const DEFAULT_BOARD_COLUMNS = [
  { name: "To do", color: "#6b7280", category: 0 as const },
  { name: "In progress", color: "#3b82f6", category: 1 as const },
  { name: "In review", color: "#f59e0b", category: 2 as const },
  { name: "Done", color: "#22c55e", category: 3 as const },
];

export const REVIEW_COLUMN_CATEGORY = 2;
export const DONE_COLUMN_CATEGORY = 3;
export const BOARD_CATEGORIES = [
  "To do",
  "In progress",
  "In review",
  "Done",
  "Others",
] as const;
export const BOARD_COLORS = [
  "#6b7280",
  "#3b82f6",
  "#f59e0b",
  "#22c55e",
  "#8b5cf6",
  "#ef4444",
  "#06b6d4",
  "#ec4899",
];

export function boardProgress(columns: BoardColumn[]) {
  const total = columns.reduce(
    (sum, column) => sum + (column.task_count ?? 0),
    0,
  );
  const done = columns
    .filter((column) => column.category === DONE_COLUMN_CATEGORY)
    .reduce((sum, column) => sum + (column.task_count ?? 0), 0);
  return { total, done, percent: total ? Math.round((done / total) * 100) : 0 };
}
