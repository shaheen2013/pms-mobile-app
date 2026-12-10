import type { BoardColumn, BoardTask } from "@/lib/api/types";

export interface CardLayoutRect {
  columnId: number;
  y: number;
  height: number;
}

export interface HorizontalRect {
  x: number;
  width: number;
}

export interface VerticalRect {
  y: number;
  height: number;
}

export interface DropTarget {
  columnId: number;
  slotIndex: number;
  viaBar: boolean;
}

/**
 * Computes the 0-based backend `position` inside `targetColumnId` (across all
 * top-level and subtask entries in `tasks`, excluding the moved task itself)
 * matching the web board's `moveTo` contract.
 */
export function computeBackendPosition(
  tasks: readonly BoardTask[],
  movedTaskId: number,
  targetColumnId: number,
  visibleColumnTasks: readonly BoardTask[],
  slotIndex: number,
): number {
  const visibleExcludingMoved = visibleColumnTasks.filter(
    (entry) => entry.id !== movedTaskId,
  );
  const fullExcludingMoved = tasks.filter(
    (entry) => entry.column === targetColumnId && entry.id !== movedTaskId,
  );

  if (slotIndex <= 0 || visibleExcludingMoved.length === 0) {
    return 0;
  }

  const clampedIndex = Math.min(slotIndex, visibleExcludingMoved.length);
  const afterTask = visibleExcludingMoved[clampedIndex - 1];
  if (!afterTask) return 0;

  const fullIndex = fullExcludingMoved.findIndex(
    (entry) => entry.id === afterTask.id,
  );
  return fullIndex >= 0 ? fullIndex + 1 : fullExcludingMoved.length;
}

/**
 * Applies an optimistic column + position move to the sorted task list so the
 * card lands immediately in its destination slot without snapping back while
 * the network PATCH is in flight.
 */
export function applyOptimisticMove(
  tasks: readonly BoardTask[],
  movedTaskId: number,
  targetColumnId: number,
  targetPosition: number,
): BoardTask[] {
  const moving = tasks.find((task) => task.id === movedTaskId);
  if (!moving) return [...tasks];

  const destination = tasks.filter(
    (task) => task.column === targetColumnId && task.id !== movedTaskId,
  );
  const clampedPosition = Math.max(
    0,
    Math.min(targetPosition, destination.length),
  );
  const updatedTask: BoardTask = {
    ...moving,
    column: targetColumnId,
    position: clampedPosition,
  };
  destination.splice(clampedPosition, 0, updatedTask);

  const reindexedTarget = new Map<number, BoardTask>();
  destination.forEach((task, index) => {
    reindexedTarget.set(task.id, { ...task, position: index });
  });

  const others = tasks.filter(
    (task) => task.column !== targetColumnId && task.id !== movedTaskId,
  );

  return [...others, ...destination.map((task) => reindexedTarget.get(task.id)!)];
}

/**
 * Maps a finger coordinate (relative to the Kanban board container) to either
 * a column quick-drop pill in the top bar or an exact card insertion slot
 * inside one of the board columns.
 */
export function computeDropTarget({
  localX,
  localY,
  draggedTaskId,
  columns,
  visibleByColumn,
  columnWidth,
  columnGap,
  horizontalPadding,
  horizontalScrollX,
  columnsAreaY,
  listTopByColumn,
  colScrollY,
  cardLayouts,
  barRect,
  barScrollX,
  barPillLayouts,
}: {
  localX: number;
  localY: number;
  draggedTaskId: number;
  columns: readonly BoardColumn[];
  visibleByColumn: Record<number, readonly BoardTask[]>;
  columnWidth: number;
  columnGap: number;
  horizontalPadding: number;
  horizontalScrollX: number;
  columnsAreaY: number;
  listTopByColumn: Record<number, number>;
  colScrollY: Record<number, number>;
  cardLayouts: Record<number, CardLayoutRect>;
  barRect: VerticalRect;
  barScrollX: number;
  barPillLayouts: Record<number, HorizontalRect>;
}): DropTarget | null {
  if (columns.length === 0) return null;

  // 1. Top quick-jump / drop bar hit test
  if (
    barRect.height > 0 &&
    localY >= barRect.y - 4 &&
    localY <= barRect.y + barRect.height + 6
  ) {
    let bestColumn = columns[0];
    let bestDistance = Number.POSITIVE_INFINITY;
    for (const column of columns) {
      const pill = barPillLayouts[column.id];
      if (!pill) continue;
      const start = pill.x - barScrollX;
      const end = start + pill.width;
      if (localX >= start && localX <= end) {
        bestColumn = column;
        bestDistance = 0;
        break;
      }
      const center = (start + end) / 2;
      const distance = Math.abs(localX - center);
      if (distance < bestDistance) {
        bestDistance = distance;
        bestColumn = column;
      }
    }
    const colTasks = (visibleByColumn[bestColumn.id] ?? []).filter(
      (task) => task.id !== draggedTaskId,
    );
    return {
      columnId: bestColumn.id,
      slotIndex: colTasks.length,
      viaBar: true,
    };
  }

  // 2. Column & exact slot hit test inside the horizontal board
  const step = Math.max(1, columnWidth + columnGap);
  const contentX = localX + horizontalScrollX - horizontalPadding;
  const colIndex = Math.max(
    0,
    Math.min(columns.length - 1, Math.floor(contentX / step)),
  );
  const targetColumn = columns[colIndex];
  const colTasks = (visibleByColumn[targetColumn.id] ?? []).filter(
    (task) => task.id !== draggedTaskId,
  );

  const listTop = listTopByColumn[targetColumn.id] ?? 52;
  const scrollOffset = colScrollY[targetColumn.id] ?? 0;
  const listContentY = localY - columnsAreaY - listTop + scrollOffset;

  let slotIndex = colTasks.length;
  for (let i = 0; i < colTasks.length; i += 1) {
    const rect = cardLayouts[colTasks[i].id];
    if (!rect || rect.columnId !== targetColumn.id) continue;
    const midpoint = rect.y + rect.height / 2;
    if (listContentY < midpoint) {
      slotIndex = i;
      break;
    }
  }

  return {
    columnId: targetColumn.id,
    slotIndex,
    viaBar: false,
  };
}
