import { GripVertical, Ellipsis, Plus } from "lucide-react-native";
import { type ComponentRef, useCallback, useMemo, useRef, useState } from "react";
import { RefreshControl, ScrollView, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";
import { Text } from "@/components/ui/text";
import {
  BoardAvatars,
  BoardPriorityBadge,
  BoardTaskMeta,
} from "@/features/boards/board-ui";
import {
  computeBackendPosition,
  computeDropTarget,
  type CardLayoutRect,
  type DropTarget,
  type HorizontalRect,
  type VerticalRect,
} from "@/features/boards/kanban-dnd";
import {
  DONE_COLUMN_CATEGORY,
  doneRuleProblem,
} from "@/features/boards/permissions";
import type { BoardColumn, BoardMember, BoardTask } from "@/lib/api/types";
import { cn } from "@/lib/utils";

const COLUMN_GAP = 12;
const HORIZONTAL_PADDING = 16;
const COLUMNS_TOP_PADDING = 14;
const EDGE_SCROLL_ZONE = 42;
const EDGE_SCROLL_COOLDOWN_MS = 450;

function priorityAccentClass(priority?: BoardTask["priority"]) {
  if (priority === "urgent") return "bg-destructive";
  if (priority === "high") return "bg-warning";
  return "bg-primary/45";
}

function DropIndicatorLine() {
  return (
    <View className="flex-row items-center px-1 py-0.5">
      <View className="size-2 rounded-full bg-primary" />
      <View className="h-0.5 flex-1 rounded-full bg-primary" />
      <View className="size-2 rounded-full bg-primary" />
    </View>
  );
}

/**
 * Shared modern task card presentation used in both Kanban columns and List view.
 * When drag callbacks are supplied, supports both instant drag from the grip
 * handle and long-press drag from the card body.
 */
export function BoardTaskCardView({
  task,
  columnCategory,
  members,
  canEdit,
  isDragging = false,
  dragDisabled = false,
  onOpenTask,
  onTaskActions,
  onDragStart,
  onDragUpdate,
  onDragEnd,
}: {
  task: BoardTask;
  columnCategory?: number;
  members: readonly BoardMember[];
  canEdit: boolean;
  isDragging?: boolean;
  dragDisabled?: boolean;
  onOpenTask: (task: BoardTask) => void;
  onTaskActions?: (task: BoardTask) => void;
  onDragStart?: (task: BoardTask, absX: number, absY: number) => void;
  onDragUpdate?: (absX: number, absY: number) => void;
  onDragEnd?: (cancelled: boolean) => void;
}) {
  const overdue = Boolean(
    task.due_date &&
      task.due_date < new Date().toLocaleDateString("en-CA") &&
      columnCategory !== DONE_COLUMN_CATEGORY,
  );
  const assignees = useMemo(
    () =>
      members
        .filter((member) => task.assignee_ids.includes(member.id))
        .map((member) => ({ ...member.user, id: member.id })),
    [members, task.assignee_ids],
  );

  const canDrag = canEdit && !dragDisabled && !!onDragStart;

  const gripPan = useMemo(
    () =>
      Gesture.Pan()
        .enabled(canDrag)
        .minDistance(4)
        .runOnJS(true)
        .onStart((event) => {
          onDragStart?.(task, event.absoluteX, event.absoluteY);
        })
        .onUpdate((event) => {
          onDragUpdate?.(event.absoluteX, event.absoluteY);
        })
        .onEnd(() => {
          onDragEnd?.(false);
        })
        .onFinalize((_, success) => {
          if (!success) onDragEnd?.(true);
        }),
    [canDrag, onDragEnd, onDragStart, onDragUpdate, task],
  );

  const bodyPan = useMemo(
    () =>
      Gesture.Pan()
        .enabled(canDrag)
        .activateAfterLongPress(210)
        .runOnJS(true)
        .onStart((event) => {
          onDragStart?.(task, event.absoluteX, event.absoluteY);
        })
        .onUpdate((event) => {
          onDragUpdate?.(event.absoluteX, event.absoluteY);
        })
        .onEnd(() => {
          onDragEnd?.(false);
        })
        .onFinalize((_, success) => {
          if (!success) onDragEnd?.(true);
        }),
    [canDrag, onDragEnd, onDragStart, onDragUpdate, task],
  );

  const hasMeta = Boolean(
    task.due_date ||
      Number(task.tracked_time ?? 0) > 0 ||
      Number(task.subtask_count ?? 0) > 0,
  );
  const bodyContent = (
    <Button
      variant="ghost"
      className="h-auto flex-col items-stretch gap-3 rounded-none px-3.5 pb-3.5 pt-1.5"
      onPress={() => onOpenTask(task)}
      accessibilityLabel={`Open task ${task.title}`}
    >
      <Text
        numberOfLines={2}
        className="text-subhead font-semibold leading-5 text-foreground"
      >
        {task.title}
      </Text>
      {hasMeta || assignees.length > 0 ? (
        <View className="flex-row items-center justify-between gap-2 border-t border-border/45 pt-2.5">
          <View className="min-w-0 flex-1">
            {hasMeta ? (
              <BoardTaskMeta
                due={task.due_date}
                overdue={overdue}
                minutes={task.tracked_time}
                subtasks={task.subtask_count}
              />
            ) : null}
          </View>
          {assignees.length > 0 ? <BoardAvatars people={assignees} /> : null}
        </View>
      ) : null}
    </Button>
  );

  return (
    <Card
      className={cn(
        "gap-0 overflow-hidden rounded-2xl border-border/75 bg-card py-0 shadow-sm shadow-black/5",
        isDragging && "border-dashed border-primary/50 bg-primary/5 opacity-35",
      )}
    >
      <View className="flex-row">
        <View className={cn("w-1.5", priorityAccentClass(task.priority))} />
        <View className="flex-1">
          <View className="flex-row items-center gap-1.5 pl-2.5 pr-2 pt-2.5">
            {canDrag ? (
              <GestureDetector gesture={gripPan}>
                <View
                  accessibilityLabel={`Drag ${task.title}`}
                  className="size-7 items-center justify-center rounded-lg bg-muted/40"
                >
                  <Icon
                    as={GripVertical}
                    size={14}
                    className="text-muted-foreground/75"
                  />
                </View>
              </GestureDetector>
            ) : null}
            <View className="rounded-lg border border-border/60 bg-secondary px-2 py-0.5">
              <Text className="text-micro font-bold text-muted-foreground">
                #{task.id}
              </Text>
            </View>
            <View className="flex-1" />
            <BoardPriorityBadge priority={task.priority} />
            {canEdit && onTaskActions ? (
              <Button
                variant="ghost"
                size="icon"
                className="size-7 rounded-lg bg-muted/40"
                accessibilityLabel={`Actions for ${task.title}`}
                onPress={() => onTaskActions(task)}
              >
                <Icon
                  as={Ellipsis}
                  size={15}
                  className="text-muted-foreground"
                />
              </Button>
            ) : null}
          </View>
          {canDrag ? (
            <GestureDetector gesture={bodyPan}>{bodyContent}</GestureDetector>
          ) : (
            bodyContent
          )}
        </View>
      </View>
    </Card>
  );
}

/**
 * Interactive mobile Kanban board with a column quick-jump / drop bar,
 * long-press + grip-handle drag and drop across columns and slots,
 * edge auto-scrolling, and live insertion previews.
 */
export function BoardKanban({
  columns,
  tasks,
  visibleTasks,
  members,
  columnWidth,
  canEdit,
  pending,
  dragDisabled = false,
  refreshing,
  hasActiveFilters,
  onRefresh,
  onOpenTask,
  onTaskActions,
  onCreateTask,
  onMoveTask,
}: {
  columns: readonly BoardColumn[];
  tasks: readonly BoardTask[];
  visibleTasks: readonly BoardTask[];
  members: readonly BoardMember[];
  columnWidth: number;
  canEdit: boolean;
  pending: boolean;
  dragDisabled?: boolean;
  refreshing: boolean;
  hasActiveFilters: boolean;
  onRefresh: () => void;
  onOpenTask: (task: BoardTask) => void;
  onTaskActions: (task: BoardTask) => void;
  onCreateTask: (columnId: number) => void;
  onMoveTask: (
    task: BoardTask,
    targetColumnId: number,
    targetPosition: number,
  ) => void;
}) {
  const boardRef = useRef<ComponentRef<typeof View>>(null);
  const hScrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const barScrollRef = useRef<ComponentRef<typeof ScrollView>>(null);

  const boardOriginRef = useRef({ x: 0, y: 0 });
  const boardWidthRef = useRef(360);
  const horizontalScrollXRef = useRef(0);
  const barRectRef = useRef<VerticalRect>({ y: 0, height: 0 });
  const barScrollXRef = useRef(0);
  const barPillLayoutsRef = useRef<Record<number, HorizontalRect>>({});
  const columnsAreaYRef = useRef(0);
  const listTopByColumnRef = useRef<Record<number, number>>({});
  const colScrollYRef = useRef<Record<number, number>>({});
  const cardLayoutsRef = useRef<Record<number, CardLayoutRect>>({});
  const lastAutoScrollRef = useRef(0);

  const [activeColumnIndex, setActiveColumnIndex] = useState(0);
  const [dragging, setDragging] = useState<BoardTask | null>(null);
  const [dropTarget, setDropTarget] = useState<DropTarget | null>(null);
  const draggingRef = useRef<BoardTask | null>(null);
  const dropTargetRef = useRef<DropTarget | null>(null);

  const overlayX = useSharedValue(0);
  const overlayY = useSharedValue(0);
  const overlayScale = useSharedValue(1);

  const overlayWidth = Math.min(280, Math.max(220, columnWidth - 24));
  const columnStep = columnWidth + COLUMN_GAP;

  const visibleByColumn = useMemo(() => {
    const map: Record<number, BoardTask[]> = {};
    for (const column of columns) {
      map[column.id] = visibleTasks.filter((task) => task.column === column.id);
    }
    return map;
  }, [columns, visibleTasks]);

  const overlayStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: overlayX.get() },
      { translateY: overlayY.get() },
      { scale: overlayScale.get() },
      { rotate: "-1.5deg" },
    ],
  }));

  const scrollToColumn = useCallback(
    (index: number) => {
      const clamped = Math.max(0, Math.min(columns.length - 1, index));
      setActiveColumnIndex(clamped);
      hScrollRef.current?.scrollTo({
        x: clamped * columnStep,
        animated: true,
      });
    },
    [columnStep, columns.length],
  );

  const setTarget = useCallback((next: DropTarget | null) => {
    const prev = dropTargetRef.current;
    if (
      prev?.columnId === next?.columnId &&
      prev?.slotIndex === next?.slotIndex &&
      prev?.viaBar === next?.viaBar
    ) {
      return;
    }
    dropTargetRef.current = next;
    setDropTarget(next);
  }, []);

  const updateDrag = useCallback(
    (absX: number, absY: number) => {
      const active = draggingRef.current;
      if (!active) return;

      const localX = absX - boardOriginRef.current.x;
      const localY = absY - boardOriginRef.current.y;
      overlayX.set(localX - overlayWidth / 2);
      overlayY.set(localY - 38);

      const inColumnsArea =
        localY > barRectRef.current.y + barRectRef.current.height;
      if (inColumnsArea && columns.length > 1) {
        const now = Date.now();
        if (now - lastAutoScrollRef.current > EDGE_SCROLL_COOLDOWN_MS) {
          const currentIndex = Math.round(
            horizontalScrollXRef.current / columnStep,
          );
          if (localX < EDGE_SCROLL_ZONE && currentIndex > 0) {
            lastAutoScrollRef.current = now;
            scrollToColumn(currentIndex - 1);
          } else if (
            localX > boardWidthRef.current - EDGE_SCROLL_ZONE &&
            currentIndex < columns.length - 1
          ) {
            lastAutoScrollRef.current = now;
            scrollToColumn(currentIndex + 1);
          }
        }
      }

      const next = computeDropTarget({
        localX,
        localY,
        draggedTaskId: active.id,
        columns,
        visibleByColumn,
        columnWidth,
        columnGap: COLUMN_GAP,
        horizontalPadding: HORIZONTAL_PADDING,
        horizontalScrollX: horizontalScrollXRef.current,
        columnsAreaY: columnsAreaYRef.current + COLUMNS_TOP_PADDING,
        listTopByColumn: listTopByColumnRef.current,
        colScrollY: colScrollYRef.current,
        cardLayouts: cardLayoutsRef.current,
        barRect: barRectRef.current,
        barScrollX: barScrollXRef.current,
        barPillLayouts: barPillLayoutsRef.current,
      });
      setTarget(next);
    },
    [
      columnStep,
      columnWidth,
      columns,
      overlayWidth,
      overlayX,
      overlayY,
      scrollToColumn,
      setTarget,
      visibleByColumn,
    ],
  );

  const startDrag = useCallback(
    (task: BoardTask, absX: number, absY: number) => {
      if (!canEdit || pending || draggingRef.current) return;
      draggingRef.current = task;
      setDragging(task);

      const localX = absX - boardOriginRef.current.x;
      const localY = absY - boardOriginRef.current.y;
      overlayX.set(localX - overlayWidth / 2);
      overlayY.set(localY - 38);
      overlayScale.set(withSpring(1.03));

      boardRef.current?.measureInWindow((bx, by, bw) => {
        if (Number.isFinite(bx) && Number.isFinite(by)) {
          boardOriginRef.current = { x: bx, y: by };
          if (bw > 0) boardWidthRef.current = bw;
          updateDrag(absX, absY);
        }
      });

      updateDrag(absX, absY);
    },
    [canEdit, overlayScale, overlayWidth, overlayX, overlayY, pending, updateDrag],
  );

  const endDrag = useCallback(
    (cancelled: boolean) => {
      const active = draggingRef.current;
      const finalTarget = dropTargetRef.current;
      draggingRef.current = null;
      dropTargetRef.current = null;
      setDragging(null);
      setDropTarget(null);
      overlayScale.set(1);

      if (cancelled || !active || !finalTarget) return;

      const targetColTasks = visibleByColumn[finalTarget.columnId] ?? [];
      const targetPosition = computeBackendPosition(
        tasks,
        active.id,
        finalTarget.columnId,
        targetColTasks,
        finalTarget.slotIndex,
      );
      const currentIndex = tasks
        .filter((entry) => entry.column === active.column)
        .findIndex((entry) => entry.id === active.id);
      if (
        finalTarget.columnId === active.column &&
        targetPosition === currentIndex
      ) {
        return;
      }

      onMoveTask(active, finalTarget.columnId, targetPosition);
    },
    [onMoveTask, overlayScale, tasks, visibleByColumn],
  );

  const hoveredColumn = dropTarget
    ? columns.find((col) => col.id === dropTarget.columnId)
    : undefined;
  const hoveredProblem =
    dragging && hoveredColumn && hoveredColumn.id !== dragging.column
      ? doneRuleProblem(hoveredColumn, dragging)
      : null;

  return (
    <View
      ref={boardRef}
      className="relative flex-1"
      onLayout={(event) => {
        boardWidthRef.current = event.nativeEvent.layout.width;
      }}
    >
      {/* Column Quick-Jump Bar / Drag Drop Target Pills */}
      <View
        className="border-b border-border/50 bg-background/95 py-2.5"
        onLayout={(event) => {
          barRectRef.current = {
            y: event.nativeEvent.layout.y,
            height: event.nativeEvent.layout.height,
          };
        }}
      >
        <ScrollView
          ref={barScrollRef}
          horizontal
          showsHorizontalScrollIndicator={false}
          scrollEnabled={!dragging}
          contentContainerClassName="gap-2 px-4"
          onScroll={(event) => {
            barScrollXRef.current = event.nativeEvent.contentOffset.x;
          }}
          scrollEventThrottle={16}
        >
          {columns.map((column, index) => {
            const count = (visibleByColumn[column.id] ?? []).length;
            const isActive = !dragging && index === activeColumnIndex;
            const isDropTarget =
              dragging !== null && dropTarget?.columnId === column.id;
            const blocked =
              isDropTarget &&
              column.id !== dragging?.column &&
              !!doneRuleProblem(column, dragging);

            return (
              <Button
                key={column.id}
                variant={isDropTarget ? "navy" : isActive ? "secondary" : "outline"}
                size="sm"
                className={cn(
                  "h-9 gap-2 rounded-full px-3",
                  isActive && "border-primary/40 bg-primary/10",
                  isDropTarget &&
                    !blocked &&
                    "border-primary bg-primary shadow-sm",
                  blocked && "border-destructive bg-destructive",
                )}
                accessibilityLabel={`Jump to ${column.name}`}
                onLayout={(event) => {
                  barPillLayoutsRef.current[column.id] = {
                    x: event.nativeEvent.layout.x,
                    width: event.nativeEvent.layout.width,
                  };
                }}
                onPress={() => scrollToColumn(index)}
              >
                <View
                  className="size-2 rounded-full"
                  style={{
                    backgroundColor: isDropTarget ? "#ffffff" : column.color,
                  }}
                />
                <Text
                  className={cn(
                    "text-xs font-semibold",
                    isDropTarget && "text-white",
                  )}
                >
                  {column.name}
                </Text>
                <View
                  className={cn(
                    "rounded-full px-1.5 py-0.5",
                    isDropTarget ? "bg-white/20" : "bg-muted",
                  )}
                >
                  <Text
                    className={cn(
                      "text-micro font-bold",
                      isDropTarget ? "text-white" : "text-muted-foreground",
                    )}
                  >
                    {count}
                  </Text>
                </View>
              </Button>
            );
          })}
        </ScrollView>
      </View>

      {/* Horizontal Kanban Columns */}
      <View
        className="flex-1"
        onLayout={(event) => {
          columnsAreaYRef.current = event.nativeEvent.layout.y;
        }}
      >
        <ScrollView
          ref={hScrollRef}
          horizontal
          scrollEnabled={!dragging}
          snapToInterval={columnStep}
          decelerationRate="fast"
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{
            paddingHorizontal: HORIZONTAL_PADDING,
            paddingVertical: COLUMNS_TOP_PADDING,
            gap: COLUMN_GAP,
          }}
          onScroll={(event) => {
            const x = event.nativeEvent.contentOffset.x;
            horizontalScrollXRef.current = x;
            const nextIndex = Math.max(
              0,
              Math.min(columns.length - 1, Math.round(x / columnStep)),
            );
            setActiveColumnIndex(nextIndex);
          }}
          scrollEventThrottle={16}
        >
          {columns.map((column) => {
            const colTasks = visibleByColumn[column.id] ?? [];
            const isTargetCol =
              dragging !== null && dropTarget?.columnId === column.id;
            const colBlocked =
              isTargetCol &&
              column.id !== dragging?.column &&
              !!doneRuleProblem(column, dragging);
            const nonDraggedTasks = dragging
              ? colTasks.filter((task) => task.id !== dragging.id)
              : colTasks;

            return (
              <View
                key={column.id}
                style={{ width: columnWidth }}
                className={cn(
                  "flex-1 overflow-hidden rounded-3xl border border-border/70 bg-secondary/50",
                  isTargetCol &&
                    !colBlocked &&
                    "border-primary/70 bg-primary/5",
                  colBlocked && "border-destructive/70 bg-destructive/5",
                )}
              >
                <View
                  className="h-1 w-full"
                  style={{ backgroundColor: column.color }}
                />
                <View className="flex-row items-center gap-2 border-b border-border/50 bg-card/90 px-3.5 py-2.5">
                  <View
                    className="size-2.5 rounded-full"
                    style={{ backgroundColor: column.color }}
                  />
                  <Text
                    className="flex-1 text-sm font-bold text-foreground"
                    numberOfLines={1}
                  >
                    {column.name}
                  </Text>
                  <View className="rounded-xl bg-muted px-2 py-0.5">
                    <Text className="text-micro font-bold text-muted-foreground">
                      {colTasks.length}
                    </Text>
                  </View>
                  {canEdit ? (
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-8 rounded-xl bg-pastel-info/70"
                      accessibilityLabel={`Add task to ${column.name}`}
                      onPress={() => onCreateTask(column.id)}
                    >
                      <Icon as={Plus} size={15} className="text-primary" />
                    </Button>
                  ) : null}
                </View>

                <ScrollView
                  className="flex-1"
                  scrollEnabled={!dragging}
                  showsVerticalScrollIndicator={false}
                  contentContainerClassName="gap-2.5 p-3 pb-8"
                  onLayout={(event) => {
                    listTopByColumnRef.current[column.id] =
                      event.nativeEvent.layout.y;
                  }}
                  onScroll={(event) => {
                    colScrollYRef.current[column.id] =
                      event.nativeEvent.contentOffset.y;
                  }}
                  scrollEventThrottle={16}
                  refreshControl={
                    <RefreshControl
                      refreshing={refreshing}
                      onRefresh={onRefresh}
                    />
                  }
                >
                  {isTargetCol &&
                  !dropTarget?.viaBar &&
                  dropTarget?.slotIndex === 0 ? (
                    <DropIndicatorLine />
                  ) : null}

                  {colTasks.length === 0 ? (
                    <View
                      className={cn(
                        "items-center justify-center rounded-2xl border border-dashed px-4 py-8",
                        isTargetCol && !colBlocked
                          ? "border-primary bg-primary/10"
                          : "border-border/70 bg-background/40",
                      )}
                    >
                      <Text className="text-center text-xs leading-5 text-muted-foreground">
                        {isTargetCol
                          ? colBlocked
                            ? "Needs assignee and tracked time"
                            : "Drop task here"
                          : hasActiveFilters
                            ? "No tasks here match your filters."
                            : "No tasks here. Add a task to get started."}
                      </Text>
                    </View>
                  ) : (
                    colTasks.map((task) => {
                      const isSelf = dragging?.id === task.id;
                      const slotPos = nonDraggedTasks.findIndex(
                        (entry) => entry.id === task.id,
                      );
                      const showIndicatorAfter =
                        isTargetCol &&
                        !dropTarget?.viaBar &&
                        !isSelf &&
                        slotPos >= 0 &&
                        dropTarget?.slotIndex === slotPos + 1;

                      return (
                        <View
                          key={task.id}
                          className="gap-2.5"
                          onLayout={(event) => {
                            if (isSelf) return;
                            cardLayoutsRef.current[task.id] = {
                              columnId: column.id,
                              y: event.nativeEvent.layout.y,
                              height: event.nativeEvent.layout.height,
                            };
                          }}
                        >
                          <BoardTaskCardView
                            task={task}
                            columnCategory={column.category}
                            members={members}
                            canEdit={canEdit}
                            isDragging={isSelf}
                            dragDisabled={pending || dragDisabled}
                            onOpenTask={onOpenTask}
                            onTaskActions={onTaskActions}
                            onDragStart={startDrag}
                            onDragUpdate={updateDrag}
                            onDragEnd={endDrag}
                          />
                          {showIndicatorAfter ? <DropIndicatorLine /> : null}
                        </View>
                      );
                    })
                  )}
                </ScrollView>
              </View>
            );
          })}
        </ScrollView>
      </View>

      {/* Floating Drag Overlay */}
      {dragging ? (
        <Animated.View
          pointerEvents="none"
          style={[{ width: overlayWidth }, overlayStyle]}
          className="absolute left-0 top-0 z-50 gap-1.5"
        >
          {hoveredColumn ? (
            <View
              className={cn(
                "self-center rounded-full px-3 py-1 shadow-md",
                hoveredProblem ? "bg-destructive" : "bg-brand-navy",
              )}
            >
              <Text className="text-caption font-semibold text-white">
                {hoveredProblem
                  ? "Needs assignee & tracked time"
                  : hoveredColumn.id === dragging.column
                    ? `Reorder in ${hoveredColumn.name}`
                    : `Move to ${hoveredColumn.name}`}
              </Text>
            </View>
          ) : null}
          <Card className="rounded-2xl border-primary/50 bg-card p-3.5 shadow-xl shadow-black/20">
            <View className="flex-row items-center justify-between gap-2 pb-1.5">
              <Text className="text-micro font-semibold text-muted-foreground">
                #{dragging.id}
              </Text>
              <BoardPriorityBadge priority={dragging.priority} />
            </View>
            <Text
              numberOfLines={2}
              className="text-subhead font-semibold leading-5 text-foreground"
            >
              {dragging.title}
            </Text>
          </Card>
        </Animated.View>
      ) : null}
    </View>
  );
}
