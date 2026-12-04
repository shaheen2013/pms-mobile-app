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
  if (column?.category !== 2) return null;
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
  { name: "In review", color: "#f59e0b", category: 1 as const },
  { name: "Done", color: "#22c55e", category: 2 as const },
];
