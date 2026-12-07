import type { BoardColumn, BoardRole, BoardTask } from "@/lib/api/types";
export function canManageBoard(role?: BoardRole) {
  return role === "owner" || role === "admin";
}
export function canEditBoardTasks(role?: BoardRole) {
  return canManageBoard(role) || role === "editor";
}
export function doneRuleProblem(
  column: Pick<BoardColumn, "category"> | undefined,
  task: Pick<BoardTask, "assignee_ids" | "tracked_time">,
): string | null {
  if (column?.category !== DONE_COLUMN_CATEGORY) return null;
  const missing = [
    !task.assignee_ids?.length && "an assignee",
    !(Number(task.tracked_time) > 0) && "tracked time",
  ].filter(Boolean);
  return missing.length
    ? `Add ${missing.join(" and ")} before moving this task to Done.`
    : null;
}

export const DEFAULT_BOARD_COLUMNS = [
  { name: "To do", color: "#6b7280", category: 0 as const },
  { name: "In progress", color: "#3b82f6", category: 1 as const },
  { name: "In review", color: "#f59e0b", category: 2 as const },
  { name: "Done", color: "#22c55e", category: 3 as const },
];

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
