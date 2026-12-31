import { router, useLocalSearchParams } from "expo-router";
import {
  ArrowDownAZ,
  ArrowDownWideNarrow,
  ArrowUpNarrowWide,
  Calendar,
  CalendarArrowDown,
  CalendarArrowUp,
  Check,
  ChevronDown,
  CircleCheck,
  FolderKanban,
  ListFilter,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react-native";
import { useMemo, useState } from "react";
import {
  LayoutAnimation,
  Pressable,
  RefreshControl,
  ScrollView,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { FeatureScreen } from "@/components/layout/feature-screen";
import { ApiFeedback, LoadMore } from "@/components/ui/api-feedback";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  SheetScrollView,
} from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Text } from "@/components/ui/text";
import { BoardAvatars } from "@/features/boards/board-ui";
import { useInfiniteScroll } from "@/hooks/use-infinite-scroll";
import { useBusinessUnitDashboard } from "@/lib/api/hooks/use-business-units";
import { useUnitOverviewTasks } from "@/lib/api/hooks/use-unit-overview";
import type { TaskPriority, UnitOverviewTaskRow } from "@/lib/api/types";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/store/use-auth-store";

type WorkspaceTaskTab = "in_progress" | "all";

/**
 * `/overview/tasks/` filters by milestone status category (1 In progress,
 * 2 In review, 3 Done), while the dashboard's `tasks.in_progress` has no
 * review bucket and counts both as in progress. Ask for both so the list
 * covers what the Home card counts.
 */
const IN_PROGRESS_PARAMS = { category: "1,2", include_completed: "true" };
const ALL_PARAMS = { include_completed: "true" };

type TaskSortKey =
  | "default"
  | "earliest_due"
  | "latest_due"
  | "highest_priority"
  | "lowest_priority"
  | "title_asc";

const SORT_OPTIONS: {
  key: TaskSortKey;
  label: string;
  description: string;
  icon: typeof CalendarArrowUp;
}[] = [
  {
    key: "default",
    label: "Default order",
    description: "Workspace priority & schedule order",
    icon: ListFilter,
  },
  {
    key: "earliest_due",
    label: "Earliest due",
    description: "Tasks due soonest appear first",
    icon: CalendarArrowUp,
  },
  {
    key: "latest_due",
    label: "Latest due",
    description: "Tasks due furthest out appear first",
    icon: CalendarArrowDown,
  },
  {
    key: "highest_priority",
    label: "Highest priority",
    description: "Urgent → High → Normal → Low",
    icon: ArrowDownWideNarrow,
  },
  {
    key: "lowest_priority",
    label: "Lowest priority",
    description: "Low → Normal → High → Urgent",
    icon: ArrowUpNarrowWide,
  },
  {
    key: "title_asc",
    label: "Title (A → Z)",
    description: "Alphabetical order by task name",
    icon: ArrowDownAZ,
  },
];

const PRIORITY_RANK: Record<string, number> = {
  urgent: 4,
  high: 3,
  normal: 2,
  low: 1,
};

const PRIORITIES: { value: "all" | TaskPriority; label: string }[] = [
  { value: "all", label: "All" },
  { value: "urgent", label: "Urgent" },
  { value: "high", label: "High" },
  { value: "normal", label: "Normal" },
  { value: "low", label: "Low" },
];

function resolveTaskTab(raw?: string): WorkspaceTaskTab {
  return raw === "all" ? "all" : "in_progress";
}

function formatShortDate(raw?: string | null): string {
  if (!raw) return "";
  const trimmed = raw.trim().slice(0, 10);
  const parsed = new Date(`${trimmed}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return trimmed;
  return parsed.toLocaleDateString([], { month: "short", day: "numeric" });
}

function priorityPillStyle(priority?: string | null) {
  const val = (priority ?? "normal").toLowerCase();
  if (val === "urgent") {
    return {
      label: "Urgent",
      bg: "bg-destructive/12",
      text: "text-destructive",
    };
  }
  if (val === "high") {
    return {
      label: "High",
      bg: "bg-pastel-warning",
      text: "text-warning",
    };
  }
  if (val === "low") {
    return {
      label: "Low",
      bg: "bg-muted",
      text: "text-muted-foreground",
    };
  }
  return {
    label: "Normal",
    bg: "bg-pastel-info",
    text: "text-primary",
  };
}

function dedupeTasks(
  pages?: { results: UnitOverviewTaskRow[] }[],
): UnitOverviewTaskRow[] {
  if (!pages) return [];
  const seen = new Set<number>();
  const out: UnitOverviewTaskRow[] = [];
  for (const page of pages) {
    for (const row of page.results ?? []) {
      if (seen.has(row.id)) continue;
      seen.add(row.id);
      out.push(row);
    }
  }
  return out;
}

export default function WorkspaceTasksScreen() {
  const params = useLocalSearchParams<{ tab?: string }>();
  const [tab, setTab] = useState<WorkspaceTaskTab>(() =>
    resolveTaskTab(params.tab),
  );
  const insets = useSafeAreaInsets();

  const [search, setSearch] = useState("");
  const [priorityFilter, setPriorityFilter] = useState<"all" | TaskPriority>(
    "all",
  );
  const [showPriorityFilter, setShowPriorityFilter] = useState(false);
  const [sortBy, setSortBy] = useState<TaskSortKey>("default");
  const [sortSheetOpen, setSortSheetOpen] = useState(false);

  const selectedWorkspace = useAuthStore((s) => s.selectedWorkspace);
  const parsedUnitId = Number(selectedWorkspace.id);
  const unitId =
    Number.isFinite(parsedUnitId) && parsedUnitId > 0 ? parsedUnitId : undefined;

  const dashboardQuery = useBusinessUnitDashboard(unitId);
  const inProgressQuery = useUnitOverviewTasks(unitId, IN_PROGRESS_PARAMS, true);
  const allQuery = useUnitOverviewTasks(unitId, ALL_PARAMS, true);

  const inProgressTasks = useMemo(
    () => dedupeTasks(inProgressQuery.data?.pages),
    [inProgressQuery.data?.pages],
  );
  const allTasks = useMemo(
    () => dedupeTasks(allQuery.data?.pages),
    [allQuery.data?.pages],
  );

  const inProgressCount =
    inProgressQuery.data?.pages[0]?.count ??
    dashboardQuery.data?.tasks?.in_progress;
  const allCount =
    allQuery.data?.pages[0]?.count ?? dashboardQuery.data?.tasks?.total;

  const activeQuery = tab === "in_progress" ? inProgressQuery : allQuery;
  const baseTasks = tab === "in_progress" ? inProgressTasks : allTasks;
  const scrollController = useInfiniteScroll(activeQuery);

  const visibleTasks = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = baseTasks.filter((task) => {
      if (priorityFilter !== "all" && task.priority !== priorityFilter) {
        return false;
      }
      if (q) {
        const haystack = [
          task.title,
          task.product.title,
          task.milestone.name,
          task.milestone.serial_number ?? "",
          task.feature?.name ?? "",
          task.status?.label ?? task.status?.name ?? "",
          ...task.assignees.map((a) => a.name),
        ]
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });

    if (sortBy === "default") return filtered;

    return [...filtered].sort((a, b) => {
      const dueA = a.due_date ? a.due_date.slice(0, 10) : "9999-12-31";
      const dueB = b.due_date ? b.due_date.slice(0, 10) : "9999-12-31";
      const rankA = PRIORITY_RANK[(a.priority ?? "normal").toLowerCase()] ?? 2;
      const rankB = PRIORITY_RANK[(b.priority ?? "normal").toLowerCase()] ?? 2;

      switch (sortBy) {
        case "earliest_due":
          return dueA.localeCompare(dueB);
        case "latest_due":
          return dueB.localeCompare(dueA);
        case "highest_priority":
          return rankB !== rankA ? rankB - rankA : dueA.localeCompare(dueB);
        case "lowest_priority":
          return rankA !== rankB ? rankA - rankB : dueA.localeCompare(dueB);
        case "title_asc":
          return (a.title ?? "").localeCompare(b.title ?? "");
        default:
          return 0;
      }
    });
  }, [baseTasks, priorityFilter, search, sortBy]);

  const activeSortOption =
    SORT_OPTIONS.find((opt) => opt.key === sortBy) ?? SORT_OPTIONS[0];

  const isRefreshing =
    dashboardQuery.isRefetching ||
    inProgressQuery.isRefetching ||
    allQuery.isRefetching;

  function handleRefresh() {
    void dashboardQuery.refetch();
    void inProgressQuery.refetch();
    void allQuery.refetch();
  }

  function handleOpenTask(task: UnitOverviewTaskRow) {
    if (!unitId) return;
    if (task.feature?.id) {
      router.push({
        pathname: "/tasks/[taskId]",
        params: {
          taskId: String(task.id),
          unitId: String(unitId),
          projectId: String(task.product.id),
          milestoneId: String(task.milestone.id),
          sprintId: String(task.feature.id),
        },
      });
      return;
    }
    router.push({
      pathname: "/milestones/[milestoneId]",
      params: {
        milestoneId: String(task.milestone.id),
        unitId: String(unitId),
        projectId: String(task.product.id),
        title: task.milestone.name,
      },
    });
  }

  function renderTaskCard(task: UnitOverviewTaskRow) {
    const pStyle = priorityPillStyle(task.priority);
    const contextLabel = [
      task.product.title,
      task.milestone.serial_number
        ? `${task.milestone.serial_number} · ${task.milestone.name}`
        : task.milestone.name,
      task.feature?.name,
    ]
      .filter(Boolean)
      .join(" · ");
    const statusLabel = task.status?.label || task.status?.name;

    return (
      <Pressable
        key={task.id}
        accessibilityRole="button"
        accessibilityLabel={`Open task ${task.title}`}
        onPress={() => handleOpenTask(task)}
        className="overflow-hidden rounded-2xl border border-border/80 bg-card shadow-xs shadow-black/5 active:opacity-90"
      >
        {/* Top Band: Title First + Single-Layer Priority Pill + Project/Milestone/Sprint Context */}
        <View className="gap-2 px-4 pb-3 pt-3.5">
          <View className="flex-row items-start justify-between gap-3">
            <Text
              className="flex-1 text-subhead font-bold leading-5 text-foreground"
              numberOfLines={2}
            >
              {task.title}
            </Text>

            <View
              className={cn(
                "overflow-hidden rounded-[999px] px-2.5 py-0.5",
                pStyle.bg,
              )}
            >
              <Text
                className={cn(
                  "bg-transparent text-micro font-semibold",
                  pStyle.text,
                )}
              >
                {pStyle.label}
              </Text>
            </View>
          </View>

          <View className="flex-row items-center gap-1.5">
            <Icon
              as={FolderKanban}
              size={12}
              className="text-muted-foreground"
            />
            <Text
              className="flex-1 text-xs text-muted-foreground"
              numberOfLines={1}
            >
              {contextLabel}
            </Text>
          </View>
        </View>

        {/* Tinted Footer Strip: Status & Overdue/Due Date on Left, Overlapping Avatars on Right */}
        <View className="flex-row items-center justify-between gap-2 border-t border-border/50 bg-muted/35 px-4 py-2">
          <View className="min-w-0 flex-1 flex-row items-center gap-2">
            {statusLabel ? (
              <View
                className={cn(
                  "overflow-hidden rounded-[999px] px-2 py-0.5",
                  task.is_completed ? "bg-pastel-success" : "bg-pastel-info",
                )}
              >
                <Text
                  numberOfLines={1}
                  className={cn(
                    "bg-transparent text-micro font-semibold",
                    task.is_completed ? "text-success" : "text-primary",
                  )}
                >
                  {statusLabel}
                </Text>
              </View>
            ) : null}

            {task.days_overdue > 0 && !task.is_completed ? (
              <View className="overflow-hidden rounded-[999px] bg-destructive/12 px-2 py-0.5">
                <Text className="bg-transparent text-micro font-semibold text-destructive">
                  {task.days_overdue}d overdue
                </Text>
              </View>
            ) : task.due_date ? (
              <View className="flex-row items-center gap-1">
                <Icon
                  as={Calendar}
                  size={11}
                  className="text-muted-foreground"
                />
                <Text className="text-micro font-medium text-muted-foreground">
                  {formatShortDate(task.due_date)}
                </Text>
              </View>
            ) : (
              <Text className="text-micro font-medium text-muted-foreground">
                No due date
              </Text>
            )}
          </View>

          {task.assignees.length > 0 ? (
            <BoardAvatars people={task.assignees} max={3} />
          ) : (
            <Text className="text-micro font-medium text-muted-foreground">
              Unassigned
            </Text>
          )}
        </View>
      </Pressable>
    );
  }

  return (
    <FeatureScreen
      title="Workspace Tasks"
      subtitle={`${selectedWorkspace.name} · All team tasks`}
    >
      <View className="flex-1 bg-background">
        {/* Sticky Flush Underline Mother Tab Bar */}
        <Tabs
          value={tab}
          onValueChange={(value) => {
            if (value === "in_progress" || value === "all") setTab(value);
          }}
        >
          <TabsList className="h-12 w-full flex-row rounded-none border-b border-border bg-card px-2 py-0">
            {(
              [
                {
                  key: "in_progress" as const,
                  label: "In Progress",
                  count: inProgressCount,
                },
                { key: "all" as const, label: "All", count: allCount },
              ] as const
            ).map((item) => {
              const active = tab === item.key;
              return (
                <TabsTrigger
                  key={item.key}
                  value={item.key}
                  className="relative h-full flex-1 rounded-none border-0 bg-transparent px-1 shadow-none dark:border-transparent dark:bg-transparent"
                >
                  <View className="flex-row items-center justify-center gap-1.5">
                    <Text
                      numberOfLines={1}
                      className={
                        active
                          ? "text-sm font-bold text-foreground"
                          : "text-sm font-medium text-muted-foreground"
                      }
                    >
                      {item.label}
                    </Text>
                    {item.count !== undefined ? (
                      <View
                        className={cn(
                          "min-w-5 items-center justify-center overflow-hidden rounded-[999px] px-1.5 py-0.5",
                          active ? "bg-pastel-info" : "bg-muted",
                        )}
                      >
                        <Text
                          className={cn(
                            "text-micro font-bold leading-none",
                            active ? "text-primary" : "text-muted-foreground",
                          )}
                        >
                          {item.count > 99 ? "99+" : item.count}
                        </Text>
                      </View>
                    ) : null}
                  </View>
                  {active ? (
                    <View
                      pointerEvents="none"
                      className="absolute inset-x-0 bottom-0 h-[2.5px] bg-primary"
                    />
                  ) : null}
                </TabsTrigger>
              );
            })}
          </TabsList>
        </Tabs>

        <ScrollView
          className="flex-1"
          contentContainerClassName="gap-3 px-4 pt-3.5"
          contentContainerStyle={{
            paddingBottom: Math.max(insets.bottom, 16) + 24,
          }}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          {...scrollController.scrollViewProps}
          refreshControl={
            <RefreshControl
              refreshing={isRefreshing}
              onRefresh={handleRefresh}
            />
          }
        >
          {/* Search Bar & Priority Filter Toggle */}
          <View className="flex-row items-center gap-2">
            <View className="h-11 flex-1 flex-row items-center gap-2 rounded-2xl border border-border/80 bg-card px-3.5">
              <Icon as={Search} size={15} className="text-muted-foreground" />
              <Input
                value={search}
                onChangeText={setSearch}
                placeholder="Search workspace tasks..."
                accessibilityLabel="Search workspace tasks"
                className="h-full flex-1 border-0 bg-transparent px-0 py-0 text-sm shadow-none sm:h-full"
                returnKeyType="search"
              />
              {search.length > 0 ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Clear search"
                  onPress={() => setSearch("")}
                  className="size-6 items-center justify-center rounded-full bg-secondary"
                >
                  <Icon as={X} size={12} className="text-muted-foreground" />
                </Pressable>
              ) : null}
            </View>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Toggle priority filters"
              accessibilityState={{ selected: showPriorityFilter }}
              onPress={() => {
                LayoutAnimation.configureNext(
                  LayoutAnimation.Presets.easeInEaseOut,
                );
                setShowPriorityFilter((visible) => !visible);
              }}
              className={cn(
                "relative size-11 items-center justify-center rounded-2xl border",
                showPriorityFilter || priorityFilter !== "all"
                  ? "border-brand-navy bg-brand-navy"
                  : "border-border/80 bg-card",
              )}
            >
              <Icon
                as={SlidersHorizontal}
                size={16}
                className={
                  showPriorityFilter || priorityFilter !== "all"
                    ? "text-white"
                    : "text-foreground"
                }
              />
              {priorityFilter !== "all" ? (
                <View className="absolute right-2 top-2 size-2 rounded-full bg-primary" />
              ) : null}
            </Pressable>
          </View>

          {/* Clean Capsule Priority Filter Pills */}
          {showPriorityFilter ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerClassName="flex-row items-center gap-2 pr-1"
            >
              {PRIORITIES.map((item) => {
                const active = priorityFilter === item.value;
                return (
                  <Pressable
                    key={item.value}
                    accessibilityRole="button"
                    accessibilityLabel={`Filter priority ${item.label}`}
                    accessibilityState={{ selected: active }}
                    onPress={() => setPriorityFilter(item.value)}
                    className={cn(
                      "rounded-full border px-3.5 py-1.5",
                      active
                        ? "border-brand-navy bg-brand-navy"
                        : "border-border/80 bg-card",
                    )}
                  >
                    <Text
                      className={cn(
                        "text-xs font-semibold",
                        active ? "text-white" : "text-foreground",
                      )}
                    >
                      {item.label}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          ) : null}

          {/* Result Summary & Sort Trigger Row */}
          {baseTasks.length > 0 ? (
            <View className="flex-row items-center justify-between px-0.5">
              <Text className="text-xs font-medium text-muted-foreground">
                Showing {visibleTasks.length}
                {typeof (tab === "in_progress" ? inProgressCount : allCount) ===
                "number"
                  ? ` of ${tab === "in_progress" ? inProgressCount : allCount}`
                  : ""}{" "}
                tasks
              </Text>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Open sort options"
                onPress={() => setSortSheetOpen(true)}
                className="flex-row items-center gap-1.5 rounded-full border border-border/80 bg-card px-3 py-1 active:bg-secondary/50"
              >
                <Icon
                  as={activeSortOption.icon}
                  size={12}
                  className="text-primary"
                />
                <Text className="text-micro font-semibold text-foreground">
                  {activeSortOption.label}
                </Text>
                <Icon
                  as={ChevronDown}
                  size={12}
                  className="text-muted-foreground"
                />
              </Pressable>
            </View>
          ) : null}

          {activeQuery.isLoading || activeQuery.isError ? (
            <ApiFeedback
              loading={activeQuery.isLoading}
              error={activeQuery.error}
              skeletonVariant="cards"
              onRetry={() => void activeQuery.refetch()}
            />
          ) : visibleTasks.length > 0 ? (
            <>
              {visibleTasks.map(renderTaskCard)}
              <LoadMore
                hasNextPage={Boolean(activeQuery.hasNextPage)}
                isFetchingNextPage={activeQuery.isFetchingNextPage}
                fetchNextPage={activeQuery.fetchNextPage}
              />
            </>
          ) : (
            <EmptyState
              icon={CircleCheck}
              title={
                search.trim() || priorityFilter !== "all"
                  ? "No matching tasks"
                  : tab === "in_progress"
                    ? "No tasks in progress"
                    : "No workspace tasks"
              }
              description={
                search.trim() || priorityFilter !== "all"
                  ? "Try clearing your search or switching priority filters."
                  : tab === "in_progress"
                    ? "No tasks are currently marked as in progress in this workspace."
                    : "No tasks were found in this workspace."
              }
            />
          )}
        </ScrollView>
      </View>

      {/* Bottom Sheet for Task Sorting Options */}
      <Dialog open={sortSheetOpen} onOpenChange={setSortSheetOpen}>
        <DialogContent variant="sheet" className="gap-3 px-5 pt-3">
          <View className="mx-auto h-1 w-10 rounded-full bg-border" />
          <DialogHeader className="border-b border-border/70 pb-3 pr-10 text-left">
            <DialogTitle className="text-lg font-bold tracking-tight text-foreground">
              Sort workspace tasks
            </DialogTitle>
            <Text className="text-xs text-muted-foreground">
              Choose how loaded tasks are ordered
            </Text>
          </DialogHeader>

          <SheetScrollView
            showsVerticalScrollIndicator={false}
            contentContainerClassName="gap-1.5 pb-2"
          >
            {SORT_OPTIONS.map((option) => {
              const selected = sortBy === option.key;
              return (
                <Pressable
                  key={option.key}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  onPress={() => {
                    LayoutAnimation.configureNext(
                      LayoutAnimation.Presets.easeInEaseOut,
                    );
                    setSortBy(option.key);
                    setSortSheetOpen(false);
                  }}
                  className={cn(
                    "flex-row items-center gap-3 rounded-2xl border px-3.5 py-3 active:bg-secondary/40",
                    selected
                      ? "border-primary/45 bg-pastel-info/45"
                      : "border-border/75 bg-card",
                  )}
                >
                  <View
                    className={cn(
                      "size-9 items-center justify-center rounded-xl",
                      selected ? "bg-brand-navy" : "bg-muted/70",
                    )}
                  >
                    <Icon
                      as={option.icon}
                      size={16}
                      className={
                        selected ? "text-white" : "text-muted-foreground"
                      }
                    />
                  </View>

                  <View className="min-w-0 flex-1 gap-0.5">
                    <Text
                      className={cn(
                        "text-sm",
                        selected
                          ? "font-bold text-primary"
                          : "font-semibold text-foreground",
                      )}
                    >
                      {option.label}
                    </Text>
                    <Text
                      numberOfLines={1}
                      className="text-micro text-muted-foreground"
                    >
                      {option.description}
                    </Text>
                  </View>

                  {selected ? (
                    <View className="size-6 items-center justify-center rounded-full bg-pastel-info">
                      <Icon as={Check} size={13} className="text-primary" />
                    </View>
                  ) : null}
                </Pressable>
              );
            })}
          </SheetScrollView>
        </DialogContent>
      </Dialog>
    </FeatureScreen>
  );
}
 