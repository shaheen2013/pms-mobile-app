import { router, useLocalSearchParams } from "expo-router";
import {
  Calendar,
  ChevronDown,
  ChevronRight,
  CircleCheck,
  Clock3,
  Flag,
  Layers,
  ListChecks,
  MessageSquare,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react-native";
import { useMemo, useState } from "react";
import { Pressable, RefreshControl, ScrollView, View } from "react-native";

import { LoadMore } from "@/components/ui/api-feedback";
import { CardListSkeleton } from "@/components/ui/app-skeletons";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import {
  PRIORITY_META,
  StatusPill,
} from "@/components/ui/semantic-pills";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Text } from "@/components/ui/text";
import {
  CreateTaskDialog,
  type CreatedTaskContext,
} from "@/features/dashboard/components/create-task-dialog";
import { useInfiniteScroll } from "@/hooks/use-infinite-scroll";
import { getApiErrorMessage } from "@/lib/api/config";
import { useMyTasks } from "@/lib/api/hooks/use-pms";
import type { MyTask, TaskPriority } from "@/lib/api/types";
import { cn } from "@/lib/utils";

const PRIORITIES: { value: "all" | TaskPriority; label: string }[] = [
  { value: "all", label: "All" },
  { value: "urgent", label: "Urgent" },
  { value: "high", label: "High" },
  { value: "normal", label: "Normal" },
  { value: "low", label: "Low" },
];

function isCompletedTask(task: MyTask): boolean {
  const status = (task.status_name ?? "").toLowerCase();
  return (
    status.includes("done") ||
    status.includes("complete") ||
    status.includes("closed")
  );
}

function todayKey(): string {
  const today = new Date();
  const month = String(today.getMonth() + 1).padStart(2, "0");
  const day = String(today.getDate()).padStart(2, "0");
  return `${today.getFullYear()}-${month}-${day}`;
}

function loggedTimeLabel(minutes?: number | null): string {
  const total = Math.round(Number(minutes) || 0);
  if (total >= 60) {
    const hours = Math.floor(total / 60);
    const remaining = total % 60;
    return remaining ? `${hours}h ${remaining}m` : `${hours}h`;
  }
  return `${total}m`;
}

function dateOnly(raw?: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim().slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(trimmed) ? trimmed : null;
}

function taskDueLabel(dueDate: string, today: string): string {
  const normalized = dateOnly(dueDate) ?? dueDate;
  if (normalized === today) return "Today";
  const difference =
    (new Date(`${today}T00:00:00`).getTime() -
      new Date(`${normalized}T00:00:00`).getTime()) /
    86_400_000;
  if (difference > 0) return `${Math.round(difference)}d overdue`;
  const date = new Date(`${normalized}T00:00:00`);
  return Number.isNaN(date.getTime())
    ? normalized
    : date.toLocaleDateString([], { month: "short", day: "numeric" });
}

export default function MyWorkScreen() {
  const params = useLocalSearchParams<{ filter?: string }>();
  const filter =
    params.filter === "active" || params.filter === "completed"
      ? params.filter
      : "all";

  const [priorityFilter, setPriorityFilter] = useState<"all" | TaskPriority>(
    "all",
  );
  const [search, setSearch] = useState("");
  const [showPriorityFilter, setShowPriorityFilter] = useState(false);
  const [completedExpanded, setCompletedExpanded] = useState(false);
  const [latestDueFirst, setLatestDueFirst] = useState(false);
  const [createdBanner, setCreatedBanner] = useState<CreatedTaskContext | null>(
    null,
  );

  const query = useMyTasks();
  const tasksScroll = useInfiniteScroll(query);
  const allTasks = useMemo(() => {
    const flat = query.data?.pages.flatMap((page) => page.results) ?? [];
    const seen = new Set<number>();
    const deduped: MyTask[] = [];
    for (const task of flat) {
      if (seen.has(task.id)) continue;
      seen.add(task.id);
      deduped.push(task);
    }
    return deduped;
  }, [query.data?.pages]);
  const today = todayKey();

  const filtered = useMemo(() => {
    const normalizedSearch = search.trim().toLowerCase();
    return allTasks.filter((task) => {
      if (filter === "completed" && !isCompletedTask(task)) return false;
      if (filter === "active" && isCompletedTask(task)) return false;
      if (priorityFilter !== "all" && task.priority !== priorityFilter) {
        return false;
      }
      if (
        normalizedSearch &&
        ![
          task.title,
          task.sprint_name,
          task.status_name,
          task.due_date ?? "",
        ]
          .join(" ")
          .toLowerCase()
          .includes(normalizedSearch)
      ) {
        return false;
      }
      return true;
    });
  }, [allTasks, filter, priorityFilter, search]);

  const completedTasks = filtered
    .filter(isCompletedTask)
    .sort((a, b) => (a.due_date ?? "").localeCompare(b.due_date ?? ""));
  const activeTasks = filtered.filter((task) => !isCompletedTask(task));
  const compareDueDate = (a: MyTask, b: MyTask) => {
    const order = (dateOnly(a.due_date) ?? "9999-12-31").localeCompare(
      dateOnly(b.due_date) ?? "9999-12-31",
    );
    return latestDueFirst ? -order : order;
  };
  const overdueTasks = activeTasks
    .filter((task) => {
      const due = dateOnly(task.due_date);
      return Boolean(due && due < today);
    })
    .sort(compareDueDate);
  const dueTodayTasks = activeTasks
    .filter((task) => dateOnly(task.due_date) === today)
    .sort(compareDueDate);
  const upcomingTasks = activeTasks
    .filter((task) => {
      const due = dateOnly(task.due_date);
      return Boolean(due && due > today);
    })
    .sort(compareDueDate);
  const noDueDateTasks = activeTasks
    .filter((task) => !dateOnly(task.due_date))
    .sort(compareDueDate);

  function renderTask(task: MyTask, overdue = false) {
    const priority = PRIORITY_META[task.priority] ?? PRIORITY_META.normal;
    const checklist = task.checklist_progress;
    return (
      <Card
        key={task.id}
        className={cn(
          "rounded-xl border-border/70 py-0 shadow-none",
          overdue && "border-l-4 border-l-warning",
        )}
      >
        <Button
          variant="ghost"
          className="h-auto justify-start rounded-xl p-2.5"
          onPress={() =>
            router.push({
              pathname: "/tasks/[taskId]",
              params: {
                taskId: String(task.id),
                unitId: String(task.unit_id),
                projectId: String(task.project_id),
                milestoneId: String(task.milestone_id),
                sprintId: String(task.sprint),
              },
            })
          }
        >
          <View className="min-w-0 flex-1 gap-1.5">
            <Text
              className="text-sm font-bold leading-5 text-foreground"
              numberOfLines={1}
            >
              {task.title}
            </Text>

            <View className="flex-row items-center gap-1">
              <Icon as={Layers} size={11} className="text-muted-foreground" />
              <Text
                className="text-caption text-muted-foreground"
                numberOfLines={1}
              >
                {task.sprint_name}
              </Text>
            </View>

            <View className="flex-row flex-wrap items-center gap-x-2 gap-y-1">
              <StatusPill
                label={task.status_name}
                className="px-1.5 py-0"
              />
              {task.due_date ? (
                <View className="flex-row items-center gap-1">
                  <Icon
                    as={Calendar}
                    size={11}
                    className={overdue ? "text-warning" : "text-primary"}
                  />
                  <Text
                    className={cn(
                      "text-micro font-semibold",
                      overdue ? "text-warning" : "text-primary",
                    )}
                  >
                    {taskDueLabel(task.due_date, today)}
                  </Text>
                </View>
              ) : null}
              <View className="flex-row items-center gap-1">
                <Icon
                  as={Flag}
                  size={11}
                  className={priority.idleText}
                />
                <Text
                  className={cn(
                    "text-micro font-semibold capitalize",
                    priority.idleText,
                  )}
                >
                  {task.priority}
                </Text>
              </View>
              {task.total_working_time ? (
                <View className="flex-row items-center gap-1">
                  <Icon
                    as={Clock3}
                    size={11}
                    className="text-muted-foreground"
                  />
                  <Text className="text-micro text-muted-foreground">
                    {loggedTimeLabel(task.total_working_time)}
                  </Text>
                </View>
              ) : null}
              {checklist && checklist.total > 0 ? (
                <View className="flex-row items-center gap-1">
                  <Icon
                    as={ListChecks}
                    size={11}
                    className="text-muted-foreground"
                  />
                  <Text className="text-micro text-muted-foreground">
                    {checklist.completed}/{checklist.total}
                  </Text>
                </View>
              ) : null}
              {task.comment_count ? (
                <View className="flex-row items-center gap-1">
                  <Icon
                    as={MessageSquare}
                    size={11}
                    className="text-muted-foreground"
                  />
                  <Text className="text-micro text-muted-foreground">
                    {task.comment_count}
                  </Text>
                </View>
              ) : null}
            </View>
          </View>
        </Button>
      </Card>
    );
  }

  function renderGroup(title: string, tasks: MyTask[], overdue = false) {
    if (tasks.length === 0) return null;
    return (
      <View key={title} className="gap-2.5">
        <Text
          className={cn(
            "text-xs font-bold",
            overdue ? "text-warning" : "text-muted-foreground",
          )}
        >
          {title} · {tasks.length}
        </Text>
        <View className="gap-2.5">
          {tasks.map((task) => renderTask(task, overdue))}
        </View>
      </View>
    );
  }

  return (
    <View nativeID="tab-panel-my-work" className="flex-1 bg-background">
      <ScrollView
        className="flex-1 bg-background"
        keyboardShouldPersistTaps="handled"
        contentContainerClassName="gap-4 px-5 pb-24 pt-4"
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={query.isRefetching}
            onRefresh={() => void query.refetch()}
          />
        }
        {...tasksScroll.scrollViewProps}
      >
        <Tabs
          value={filter}
          onValueChange={(value) => router.setParams({ filter: value })}
        >
          <TabsList className="h-11 w-full rounded-full bg-secondary p-1">
            <TabsTrigger
              value="all"
              className={cn(
                "h-9 flex-1 rounded-full",
                filter === "all" && "bg-brand-navy",
              )}
            >
              <Text
                className={cn(
                  "text-xs font-semibold",
                  filter === "all" ? "text-white" : "text-muted-foreground",
                )}
              >
                All {allTasks.length}
              </Text>
            </TabsTrigger>
            <TabsTrigger
              value="active"
              className={cn(
                "h-9 flex-1 rounded-full",
                filter === "active" && "bg-brand-navy",
              )}
            >
              <Text
                className={cn(
                  "text-xs font-semibold",
                  filter === "active" ? "text-white" : "text-muted-foreground",
                )}
              >
                Active {allTasks.filter((task) => !isCompletedTask(task)).length}
              </Text>
            </TabsTrigger>
            <TabsTrigger
              value="completed"
              className={cn(
                "h-9 flex-1 rounded-full",
                filter === "completed" && "bg-brand-navy",
              )}
            >
              <Text
                className={cn(
                  "text-xs font-semibold",
                  filter === "completed"
                    ? "text-white"
                    : "text-muted-foreground",
                )}
              >
                Completed{" "}
                {allTasks.filter((task) => isCompletedTask(task)).length}
              </Text>
            </TabsTrigger>
          </TabsList>
        </Tabs>

        <View className="flex-row items-center gap-2">
          <View className="h-11 flex-1 flex-row items-center rounded-xl border border-border/70 bg-card px-3">
            <Icon as={Search} size={17} className="text-muted-foreground" />
            <Input
              value={search}
              onChangeText={setSearch}
              placeholder="Search my tasks"
              accessibilityLabel="Search my tasks"
              className="h-10 flex-1 border-0 bg-transparent px-2 shadow-none"
              returnKeyType="search"
            />
            {search.length > 0 ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Clear task search"
                onPress={() => setSearch("")}
                hitSlop={8}
              >
                <Icon
                  as={X}
                  size={16}
                  className="text-muted-foreground"
                />
              </Pressable>
            ) : null}
          </View>
          <Button
            variant={showPriorityFilter ? "secondary" : "outline"}
            size="icon"
            className="size-11 rounded-xl"
            accessibilityLabel="Toggle task filters"
            accessibilityState={{ selected: showPriorityFilter }}
            onPress={() => setShowPriorityFilter((visible) => !visible)}
          >
            <Icon
              as={SlidersHorizontal}
              size={17}
              className="text-foreground"
            />
          </Button>
        </View>

        {showPriorityFilter ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerClassName="gap-2"
          >
            {PRIORITIES.map((item) => {
              const active = priorityFilter === item.value;
              const meta =
                item.value === "all" ? null : PRIORITY_META[item.value];
              return (
                <Pressable
                  key={item.value}
                  accessibilityRole="button"
                  accessibilityLabel={`Filter priority ${item.label}`}
                  accessibilityState={{ selected: active }}
                  onPress={() => setPriorityFilter(item.value)}
                  className={cn(
                    "h-8 flex-row items-center gap-1.5 rounded-full border px-3",
                    active
                      ? meta
                        ? meta.activeClass
                        : "border-brand-navy bg-brand-navy"
                      : meta
                        ? meta.idleClass
                        : "border-border/80 bg-card",
                  )}
                >
                  {meta ? (
                    <View
                      className={cn(
                        "size-1.5 rounded-full",
                        active ? "bg-white" : meta.dot,
                      )}
                    />
                  ) : null}
                  <Text
                    className={cn(
                      "text-xs font-semibold",
                      active
                        ? "text-white"
                        : meta
                          ? meta.idleText
                          : "text-foreground",
                    )}
                  >
                    {item.label}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        ) : null}

        {createdBanner ? (
          <Card className="rounded-2xl border-success/30 bg-pastel-success/60 py-0 shadow-none">
            <CardContent className="flex-row items-center gap-3 p-3.5">
              <Icon as={CircleCheck} size={18} className="text-success" />
              <View className="min-w-0 flex-1 gap-0.5">
                <Text
                  className="text-xs font-bold text-foreground"
                  numberOfLines={1}
                >
                  {createdBanner.task?.title
                    ? `Created: ${createdBanner.task.title}`
                    : "Task created"}
                </Text>
                <Text
                  className="text-micro text-muted-foreground"
                  numberOfLines={1}
                >
                  {[createdBanner.projectTitle, createdBanner.sprintName]
                    .filter(Boolean)
                    .join(" · ") || "Saved to selected sprint"}
                </Text>
              </View>
              {createdBanner.task?.id ? (
                <Button
                  size="sm"
                  variant="outline"
                  className="h-8 rounded-full bg-card px-3"
                  onPress={() => {
                    const target = createdBanner;
                    setCreatedBanner(null);
                    router.push({
                      pathname: "/tasks/[taskId]",
                      params: {
                        taskId: String(target.task!.id),
                        unitId: String(target.unitId),
                        projectId: String(target.projectId),
                        milestoneId: String(target.milestoneId),
                        sprintId: String(target.sprintId),
                      },
                    });
                  }}
                >
                  <Text className="text-xs font-semibold text-primary">
                    Open
                  </Text>
                </Button>
              ) : null}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Dismiss created task notice"
                hitSlop={8}
                onPress={() => setCreatedBanner(null)}
              >
                <Icon as={X} size={15} className="text-muted-foreground" />
              </Pressable>
            </CardContent>
          </Card>
        ) : null}

        {query.isError ? (
          <Card className="rounded-2xl border-destructive/30 bg-destructive/5 py-0 shadow-none">
            <CardContent className="gap-3 p-4">
              <Text className="text-sm text-destructive">
                {getApiErrorMessage(query.error, "Unable to load your tasks.")}
              </Text>
              <Button
                variant="outline"
                size="sm"
                onPress={() => void query.refetch()}
              >
                <Text>Retry</Text>
              </Button>
            </CardContent>
          </Card>
        ) : null}

        {query.isLoading && allTasks.length === 0 ? (
          <CardListSkeleton count={3} />
        ) : null}

        {filter !== "completed" && activeTasks.length > 0 ? (
          <View className="flex-row items-center justify-between">
            <Text className="text-caption text-muted-foreground">
              {overdueTasks.length} overdue · {dueTodayTasks.length} due today
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Sort tasks by due date"
              onPress={() => setLatestDueFirst((latest) => !latest)}
              className="flex-row items-center gap-1"
            >
              <Text className="text-caption font-semibold text-primary">
                Sort: {latestDueFirst ? "Latest due" : "Due date"}
              </Text>
              <Icon
                as={ChevronDown}
                size={13}
                className="text-primary"
              />
            </Pressable>
          </View>
        ) : null}

        <View className="gap-4">
          {filter === "completed" ? (
            <View className="gap-2.5">
              {completedTasks.map((task) => renderTask(task))}
            </View>
          ) : (
            <>
              {renderGroup("Overdue", overdueTasks, true)}
              {renderGroup("Today", dueTodayTasks)}
              {renderGroup("Upcoming", upcomingTasks)}
              {renderGroup("No due date", noDueDateTasks)}

              {filter === "all" && completedTasks.length > 0 ? (
                <View className="overflow-hidden rounded-2xl border border-border/70 bg-card">
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ expanded: completedExpanded }}
                    onPress={() => setCompletedExpanded((expanded) => !expanded)}
                    className="h-12 flex-row items-center gap-2.5 px-4"
                  >
                    <Icon
                      as={CircleCheck}
                      size={17}
                      className="text-success"
                    />
                    <Text className="flex-1 text-sm font-semibold text-foreground">
                      Completed
                    </Text>
                    <Text className="rounded-full bg-secondary px-2 py-0.5 text-xs font-semibold text-muted-foreground">
                      {completedTasks.length}
                    </Text>
                    <Icon
                      as={completedExpanded ? ChevronDown : ChevronRight}
                      size={16}
                      className="text-muted-foreground"
                    />
                  </Pressable>
                  {completedExpanded ? (
                    <View className="gap-2.5 border-t border-border/60 p-3">
                      {completedTasks.map((task) => renderTask(task))}
                    </View>
                  ) : null}
                </View>
              ) : null}
            </>
          )}

          <LoadMore {...query} label="Load more tasks" />

          {!query.isLoading && !query.isError && filtered.length === 0 ? (
            <Card className="items-center gap-3 rounded-2xl px-6 py-12 shadow-none">
              <Icon as={CircleCheck} size={38} className="text-success" />
              <Text className="text-base font-semibold">All clear for now</Text>
              <Text className="text-center text-sm leading-6 text-muted-foreground">
                {filter === "completed"
                  ? "Complete a task and it will appear here."
                  : search.trim()
                    ? "No tasks match your search."
                    : "No assigned tasks found in this filter."}
              </Text>
            </Card>
          ) : null}
        </View>
      </ScrollView>
      <CreateTaskDialog
        floating
        defaultAssignSelf
        onCreated={(created) => {
          setCreatedBanner(created);
        }}
      />
    </View>
  );
}
