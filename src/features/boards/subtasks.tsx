import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import {
  CalendarDays,
  Check,
  ChevronDown,
  ChevronRight,
  Clock3,
  ListChecks,
  Plus,
  Sparkles,
} from "lucide-react-native";
import { useMemo, useState } from "react";
import { LayoutAnimation, Pressable, View } from "react-native";

import { ApiFeedback } from "@/components/ui/api-feedback";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { Text } from "@/components/ui/text";
import { BoardPriorityBadge } from "@/features/boards/board-ui";
import { apiClient } from "@/lib/api/authenticated-client";
import { useUpdateBoardTask } from "@/lib/api/hooks/use-boards-blockers";
import { requestAll } from "@/lib/api/pages";
import { qk } from "@/lib/api/query-keys";
import type { BoardTask } from "@/lib/api/types";
import { cn } from "@/lib/utils";

type SubtaskFilter = "all" | "open" | "done";

const MONTHS_SHORT = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

function formatLocalYmd(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function formatShortDue(iso?: string | null): string | null {
  if (!iso) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso.trim());
  if (!match) return iso;
  const month = MONTHS_SHORT[Number(match[2]) - 1];
  const day = Number(match[3]);
  return month && Number.isFinite(day) ? `${month} ${day}` : iso;
}

function formatTrackedDuration(sub: BoardTask): string {
  const raw = sub as BoardTask & {
    tracked_time?: number | string | null;
    logged_minutes?: number | string | null;
    total_tracked_time?: number | string | null;
  };
  const minutes = Math.max(
    0,
    Math.round(
      Number(
        raw.tracked_time ??
          raw.total_tracked_time ??
          raw.logged_minutes ??
          0,
      ) || 0,
    ),
  );
  if (minutes >= 60) {
    const hours = Math.floor(minutes / 60);
    const rem = minutes % 60;
    return rem > 0 ? `${hours}h ${rem}m` : `${hours}h`;
  }
  return `${minutes}m`;
}

export function BoardSubtasks({
  unitId,
  boardId,
  task,
  canEdit,
  doneColumnIds = [],
}: {
  unitId: number;
  boardId: number;
  task: BoardTask;
  canEdit: boolean;
  doneColumnIds?: number[];
}) {
  const qc = useQueryClient();
  const updateTask = useUpdateBoardTask(unitId, boardId);
  const path = `/business-unit/${unitId}/${boardId}/columns/${task.column}/tasks/${task.id}/subtasks/`;
  const subtasksQueryKey = [
    ...qk.boards.tasks(unitId, boardId),
    "subtasks",
    task.column,
    task.id,
  ];

  const query = useQuery({
    queryKey: subtasksQueryKey,
    queryFn: ({ signal }) =>
      requestAll<BoardTask>({ method: "GET", path }, { signal }),
    enabled: task.parent == null,
  });

  const [expanded, setExpanded] = useState(
    () => Number(task.subtask_count ?? 0) > 0,
  );
  const [filter, setFilter] = useState<SubtaskFilter>("all");
  const [title, setTitle] = useState("");
  const [inputFocused, setInputFocused] = useState(false);
  const [optimisticDoneMap, setOptimisticDoneMap] = useState<
    Record<number, boolean>
  >({});
  const [toggleError, setToggleError] = useState<unknown>();

  const add = useMutation({
    mutationFn: async () => {
      if (!title.trim()) throw new Error("Enter a subtask title.");
      await apiClient.request(
        { method: "POST", path },
        {
          body: {
            title: title.trim(),
            description: "",
            priority: task.priority ?? "low",
            due_date: task.due_date ?? null,
            assignee_ids: task.assignee_ids ?? [],
          },
        },
      );
    },
    onSuccess: () => {
      LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
      setTitle("");
      void qc.invalidateQueries({ queryKey: qk.boards.all(unitId) });
    },
  });

  function handleToggleSubtask(subtask: BoardTask, nextDone: boolean) {
    const targetColumn = nextDone
      ? doneColumnIds[0]
      : doneColumnIds.includes(task.column)
        ? undefined
        : task.column;

    if (!targetColumn || targetColumn === subtask.column) {
      return;
    }

    setToggleError(undefined);
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setOptimisticDoneMap((prev) => ({ ...prev, [subtask.id]: nextDone }));

    updateTask.mutate(
      {
        columnId: subtask.column,
        taskId: subtask.id,
        input: { column: targetColumn },
      },
      {
        onError: (err) => {
          LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
          setToggleError(err);
          setOptimisticDoneMap((prev) => {
            const copy = { ...prev };
            delete copy[subtask.id];
            return copy;
          });
        },
        onSuccess: async () => {
          await qc.invalidateQueries({ queryKey: qk.boards.all(unitId) });
          setOptimisticDoneMap((prev) => {
            const copy = { ...prev };
            delete copy[subtask.id];
            return copy;
          });
        },
      },
    );
  }

  // Keep stable original order so unchecking restores exact original position
  const orderedRows = useMemo(() => {
    const raw = query.data ?? [];
    return [...raw].sort((a, b) => {
      const posDiff = (a.position ?? 0) - (b.position ?? 0);
      if (posDiff !== 0) return posDiff;
      return a.id - b.id;
    });
  }, [query.data]);

  const isSubtaskDone = (sub: BoardTask) =>
    sub.id in optimisticDoneMap
      ? optimisticDoneMap[sub.id]
      : doneColumnIds.includes(sub.column);

  // Move checked subtasks to the bottom; restore unchecked subtasks to original index
  const sortedAndFilteredRows = useMemo(() => {
    const checkDone = (sub: BoardTask) =>
      sub.id in optimisticDoneMap
        ? optimisticDoneMap[sub.id]
        : doneColumnIds.includes(sub.column);

    const indexed = orderedRows.map((sub, originalIndex) => ({
      sub,
      originalIndex,
      done: checkDone(sub),
    }));

    const filtered = indexed.filter((entry) => {
      if (filter === "open") return !entry.done;
      if (filter === "done") return entry.done;
      return true;
    });

    return filtered
      .sort((a, b) => {
        if (a.done !== b.done) return a.done ? 1 : -1;
        return a.originalIndex - b.originalIndex;
      })
      .map((entry) => entry.sub);
  }, [orderedRows, filter, optimisticDoneMap, doneColumnIds]);

  if (task.parent != null) return null;

  const totalCount =
    query.data !== undefined
      ? orderedRows.length
      : Number(task.subtask_count ?? 0);
  const doneCount = orderedRows.filter(isSubtaskDone).length;
  const openCount = Math.max(0, totalCount - doneCount);
  const progressPct =
    totalCount > 0 ? Math.round((doneCount / totalCount) * 100) : 0;
  const allComplete = totalCount > 0 && doneCount === totalCount;

  const canQuickToggle = canEdit && doneColumnIds.length > 0;
  const todayIso = formatLocalYmd(new Date());

  return (
    <View className="gap-3.5 pt-1">
      {/* Header Row with Live Completion Pill */}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={expanded ? "Collapse subtasks" : "Expand subtasks"}
        accessibilityState={{ expanded }}
        onPress={() => {
          LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
          setExpanded((prev) => !prev);
        }}
        className="flex-row items-center justify-between gap-2 py-1 active:opacity-75"
      >
        <View className="flex-row items-center gap-2">
          <View
            className={cn(
              "size-7 items-center justify-center rounded-lg",
              allComplete ? "bg-pastel-success" : "bg-pastel-info",
            )}
          >
            <Icon
              as={ListChecks}
              size={14}
              className={allComplete ? "text-success" : "text-primary"}
            />
          </View>
          <Text className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
            Subtasks
          </Text>
          {totalCount > 0 ? (
            <View
              className={cn(
                "flex-row items-center gap-1 rounded-full px-2.5 py-0.5",
                allComplete ? "bg-pastel-success" : "bg-secondary",
              )}
            >
              <Text
                className={cn(
                  "text-micro font-bold",
                  allComplete ? "text-success" : "text-foreground",
                )}
              >
                {doneCount}/{totalCount}
              </Text>
              <Text
                className={cn(
                  "text-micro font-semibold",
                  allComplete ? "text-success" : "text-muted-foreground",
                )}
              >
                · {progressPct}%
              </Text>
            </View>
          ) : null}
        </View>

        <View className="flex-row items-center gap-1.5">
          {!expanded && canEdit ? (
            <View className="flex-row items-center gap-1 rounded-full bg-pastel-info px-2.5 py-1">
              <Icon as={Plus} size={11} className="text-primary" />
              <Text className="text-micro font-bold text-primary">Add</Text>
            </View>
          ) : null}
          <Icon
            as={expanded ? ChevronDown : ChevronRight}
            size={16}
            className="text-muted-foreground"
          />
        </View>
      </Pressable>

      {/* Progress Bar */}
      {totalCount > 0 ? (
        <View className="h-2 w-full overflow-hidden rounded-full bg-secondary">
          <View
            className={cn(
              "h-full rounded-full",
              allComplete ? "bg-success" : "bg-primary",
            )}
            style={{ width: `${progressPct}%` }}
          />
        </View>
      ) : null}

      {expanded ? (
        <View className="gap-3">
          <ApiFeedback
            error={query.error ?? add.error ?? toggleError}
            loading={query.isLoading}
          />

          {/* Rapid Subtask Composer */}
          {canEdit ? (
            <View
              className={cn(
                "h-11 flex-row items-center gap-2 rounded-xl border bg-card pl-3.5 pr-1.5",
                inputFocused ? "border-primary" : "border-border/80",
              )}
            >
              <Icon
                as={Plus}
                size={15}
                className={
                  inputFocused ? "text-primary" : "text-muted-foreground"
                }
              />
              <Input
                accessibilityLabel="Board subtask title"
                value={title}
                onChangeText={setTitle}
                onFocus={() => setInputFocused(true)}
                onBlur={() => setInputFocused(false)}
                placeholder="Add a subtask step..."
                returnKeyType="done"
                onSubmitEditing={() => {
                  if (title.trim() && !add.isPending) add.mutate();
                }}
                className="h-full flex-1 border-0 bg-transparent px-0 text-sm shadow-none sm:h-full"
              />
              {title.trim().length > 0 ? (
                <Button
                  variant="navy"
                  size="sm"
                  className="h-8 gap-1 rounded-lg px-3 shadow-none"
                  disabled={add.isPending}
                  onPress={() => add.mutate()}
                >
                  <Text className="text-xs font-bold text-white">
                    {add.isPending ? "..." : "Add"}
                  </Text>
                </Button>
              ) : null}
            </View>
          ) : null}

          {/* Filter Pills when 2+ subtasks exist */}
          {orderedRows.length > 1 ? (
            <View className="flex-row items-center gap-1.5">
              {(
                [
                  { key: "all" as const, label: `All (${totalCount})` },
                  { key: "open" as const, label: `Open (${openCount})` },
                  { key: "done" as const, label: `Done (${doneCount})` },
                ] as const
              ).map((item) => {
                const active = filter === item.key;
                return (
                  <Pressable
                    key={item.key}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    onPress={() => setFilter(item.key)}
                    className={cn(
                      "rounded-full border px-2.5 py-1",
                      active
                        ? "border-brand-navy bg-brand-navy"
                        : "border-border/75 bg-secondary/40",
                    )}
                  >
                    <Text
                      className={cn(
                        "text-micro font-bold",
                        active ? "text-white" : "text-muted-foreground",
                      )}
                    >
                      {item.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          ) : null}

          {/* Empty State */}
          {orderedRows.length === 0 && !query.isLoading && !query.isError ? (
            <View className="flex-row items-center gap-2.5 rounded-2xl border border-dashed border-border/80 bg-secondary/25 px-3.5 py-3">
              <Icon as={Sparkles} size={15} className="text-primary" />
              <Text className="flex-1 text-xs leading-4 text-muted-foreground">
                {canEdit
                  ? "No subtasks yet. Add smaller steps above to track progress automatically."
                  : "No subtasks yet."}
              </Text>
            </View>
          ) : null}

          {/* Subtask Rows with Time Badge, Quick Toggle & Auto-Sort */}
          {sortedAndFilteredRows.length > 0 ? (
            <View className="gap-2">
              {sortedAndFilteredRows.map((sub) => {
                const subDone = isSubtaskDone(sub);
                const formattedDue = formatShortDue(sub.due_date);
                const trackedLabel = formatTrackedDuration(sub);
                const hasTrackedTime = trackedLabel !== "0m";
                const subOverdue = Boolean(
                  sub.due_date &&
                    sub.due_date.trim().slice(0, 10) < todayIso &&
                    !subDone,
                );

                return (
                  <View
                    key={sub.id}
                    className={cn(
                      "flex-row items-center gap-2.5 rounded-xl border px-3 py-2.5",
                      subDone
                        ? "border-border/50 bg-secondary/25"
                        : "border-border/80 bg-card",
                    )}
                  >
                    {/* Left: Interactive Completion Toggle */}
                    <Pressable
                      accessibilityRole="checkbox"
                      accessibilityLabel={
                        subDone
                          ? `Mark ${sub.title} incomplete`
                          : `Complete ${sub.title}`
                      }
                      accessibilityState={{ checked: subDone }}
                      disabled={!canQuickToggle || updateTask.isPending}
                      hitSlop={8}
                      onPress={() => handleToggleSubtask(sub, !subDone)}
                      className={cn(
                        "size-5.5 shrink-0 items-center justify-center rounded-full border",
                        subDone
                          ? "border-success bg-success"
                          : "border-muted-foreground/45 bg-background",
                        !canQuickToggle && "opacity-60",
                      )}
                    >
                      {subDone ? (
                        <Icon as={Check} size={12} className="text-white" />
                      ) : null}
                    </Pressable>

                    {/* Right: Open Subtask Detail */}
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Open subtask ${sub.title}`}
                      onPress={() =>
                        router.push({
                          pathname: "/boards/[boardId]/tasks/[taskId]",
                          params: {
                            boardId: String(boardId),
                            unitId: String(unitId),
                            taskId: String(sub.id),
                            columnId: String(sub.column),
                          },
                        })
                      }
                      className="min-w-0 flex-1 flex-row items-center justify-between gap-2 active:opacity-75"
                    >
                      <View className="min-w-0 flex-1 gap-1">
                        <Text
                          numberOfLines={2}
                          className={cn(
                            "text-sm font-semibold",
                            subDone
                              ? "text-muted-foreground line-through"
                              : "text-foreground",
                          )}
                        >
                          {sub.title}
                        </Text>

                        <View className="flex-row flex-wrap items-center gap-1.5">
                          {/* Tracked Time Badge */}
                          <View
                            className={cn(
                              "flex-row items-center gap-1 rounded-full px-2 py-0.5",
                              hasTrackedTime
                                ? "bg-pastel-info"
                                : "bg-secondary/70",
                            )}
                          >
                            <Icon
                              as={Clock3}
                              size={10}
                              className={
                                hasTrackedTime
                                  ? "text-primary"
                                  : "text-muted-foreground"
                              }
                            />
                            <Text
                              className={cn(
                                "text-micro font-semibold",
                                hasTrackedTime
                                  ? "text-primary"
                                  : "text-muted-foreground",
                              )}
                            >
                              {trackedLabel}
                            </Text>
                          </View>

                          {formattedDue ? (
                            <View className="flex-row items-center gap-1">
                              <Icon
                                as={CalendarDays}
                                size={11}
                                className={
                                  subOverdue
                                    ? "text-destructive"
                                    : "text-muted-foreground"
                                }
                              />
                              <Text
                                className={cn(
                                  "text-micro font-medium",
                                  subOverdue
                                    ? "text-destructive"
                                    : "text-muted-foreground",
                                )}
                              >
                                {formattedDue}
                              </Text>
                            </View>
                          ) : null}
                        </View>
                      </View>

                      <View className="flex-row items-center gap-1.5">
                        <BoardPriorityBadge priority={sub.priority} />
                        <Icon
                          as={ChevronRight}
                          size={15}
                          className="text-muted-foreground"
                        />
                      </View>
                    </Pressable>
                  </View>
                );
              })}
            </View>
          ) : orderedRows.length > 0 ? (
            <Text className="py-2 text-center text-xs text-muted-foreground">
              No {filter} subtasks.
            </Text>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}
