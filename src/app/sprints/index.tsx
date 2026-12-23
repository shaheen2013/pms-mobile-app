import { router, useLocalSearchParams } from "expo-router";
import {
  ArrowDownAZ,
  ArrowDownWideNarrow,
  ArrowUpNarrowWide,
  Calendar,
  CalendarArrowUp,
  Check,
  ChevronDown,
  FolderKanban,
  Layers,
  ListFilter,
  Search,
  SlidersHorizontal,
  X,
  Zap,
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
import { ApiFeedback } from "@/components/ui/api-feedback";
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
import {
  formatDateRange,
  getSprintCategoryLabel,
  getSprintCategoryTone,
  getToneClasses,
} from "@/features/milestones/project-ui-helpers";
import { useBusinessUnitDashboard } from "@/lib/api/hooks/use-business-units";
import {
  useWorkspaceSprints,
  type WorkspaceSprintItem,
} from "@/lib/api/hooks/use-workspace-sprints";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/store/use-auth-store";

type SprintTab = "running" | "all";
type SprintSortKey =
  | "default"
  | "ending_soon"
  | "highest_progress"
  | "lowest_progress"
  | "most_tasks"
  | "title_asc";

const SORT_OPTIONS: {
  key: SprintSortKey;
  label: string;
  description: string;
  icon: typeof CalendarArrowUp;
}[] = [
  {
    key: "default",
    label: "Default order",
    description: "Workspace sprint sequence",
    icon: ListFilter,
  },
  {
    key: "ending_soon",
    label: "Ending soonest",
    description: "Sprints with earliest end dates first",
    icon: CalendarArrowUp,
  },
  {
    key: "highest_progress",
    label: "Highest progress",
    description: "Closest to 100% completion first",
    icon: ArrowDownWideNarrow,
  },
  {
    key: "lowest_progress",
    label: "Lowest progress",
    description: "Least completed sprints first",
    icon: ArrowUpNarrowWide,
  },
  {
    key: "most_tasks",
    label: "Most tasks",
    description: "Highest total task count first",
    icon: Layers,
  },
  {
    key: "title_asc",
    label: "Title (A → Z)",
    description: "Alphabetical order by sprint name",
    icon: ArrowDownAZ,
  },
];

function resolveSprintTab(raw?: string): SprintTab {
  return raw === "all" ? "all" : "running";
}

export default function WorkspaceSprintsScreen() {
  const params = useLocalSearchParams<{ tab?: string }>();
  const [tab, setTab] = useState<SprintTab>(() => resolveSprintTab(params.tab));
  const insets = useSafeAreaInsets();

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [showFilters, setShowFilters] = useState(false);
  const [sortBy, setSortBy] = useState<SprintSortKey>("default");
  const [sortSheetOpen, setSortSheetOpen] = useState(false);

  const selectedWorkspace = useAuthStore((s) => s.selectedWorkspace);
  const parsedUnitId = Number(selectedWorkspace.id);
  const unitId =
    Number.isFinite(parsedUnitId) && parsedUnitId > 0 ? parsedUnitId : undefined;

  const dashboardQuery = useBusinessUnitDashboard(unitId);
  const sprintsQuery = useWorkspaceSprints(unitId);

  const allSprints = useMemo(
    () => sprintsQuery.data ?? [],
    [sprintsQuery.data],
  );
  const runningSprints = useMemo(
    () => allSprints.filter((item) => item.isRunning),
    [allSprints],
  );

  const baseSprints = tab === "running" ? runningSprints : allSprints;
  const runningCount = sprintsQuery.data
    ? runningSprints.length
    : dashboardQuery.data?.total_running_sprints;
  const allCount = sprintsQuery.data
    ? allSprints.length
    : dashboardQuery.data?.total_sprints;

  const availableCategories = useMemo(() => {
    const map = new Map<string, string>();
    for (const item of baseSprints) {
      if (!map.has(item.category)) {
        map.set(item.category, getSprintCategoryLabel(item.category));
      }
    }
    return Array.from(map.entries()).map(([key, label]) => ({ key, label }));
  }, [baseSprints]);

  const visibleSprints = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = baseSprints.filter((item) => {
      if (statusFilter !== "all" && item.category !== statusFilter) {
        return false;
      }
      if (q) {
        const haystack = [
          item.sprint.name,
          item.project.title,
          item.milestone.name,
          item.milestone.serial_number ?? "",
          getSprintCategoryLabel(item.category),
        ]
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });

    if (sortBy === "default") return filtered;

    return [...filtered].sort((a, b) => {
      const endA = a.sprint.end_date
        ? a.sprint.end_date.slice(0, 10)
        : "9999-12-31";
      const endB = b.sprint.end_date
        ? b.sprint.end_date.slice(0, 10)
        : "9999-12-31";
      const pctA = a.sprint.progress_percent ?? 0;
      const pctB = b.sprint.progress_percent ?? 0;
      const tasksA = a.sprint.total_task_count ?? 0;
      const tasksB = b.sprint.total_task_count ?? 0;

      switch (sortBy) {
        case "ending_soon":
          return endA.localeCompare(endB);
        case "highest_progress":
          return pctB - pctA;
        case "lowest_progress":
          return pctA - pctB;
        case "most_tasks":
          return tasksB - tasksA;
        case "title_asc":
          return a.sprint.name.localeCompare(b.sprint.name);
        default:
          return 0;
      }
    });
  }, [baseSprints, search, sortBy, statusFilter]);

  const activeSortOption =
    SORT_OPTIONS.find((opt) => opt.key === sortBy) ?? SORT_OPTIONS[0];

  function handleRefresh() {
    void dashboardQuery.refetch();
    void sprintsQuery.refetch();
  }

  function renderSprintCard(item: WorkspaceSprintItem) {
    const tone = getToneClasses(getSprintCategoryTone(item.category));
    const categoryLabel = getSprintCategoryLabel(item.category);
    const pct = Math.min(
      100,
      Math.max(0, Math.round(item.sprint.progress_percent ?? 0)),
    );
    const dateRange = formatDateRange(
      item.sprint.start_date,
      item.sprint.end_date,
    );
    const context = [
      item.project.title,
      item.milestone.serial_number
        ? `${item.milestone.serial_number} · ${item.milestone.name}`
        : item.milestone.name,
    ].join(" · ");

    const rawSprint = item.sprint as typeof item.sprint & {
      assignees?: Array<{
        id: number;
        full_name?: string;
        name?: string;
        image?: string | null;
        avatar_url?: string | null;
      }>;
      members?: Array<{
        id: number;
        full_name?: string;
        name?: string;
        image?: string | null;
        avatar_url?: string | null;
      }>;
    };
    const sprintAssignees = rawSprint.assignees ?? rawSprint.members ?? [];

    return (
      <Pressable
        key={`${item.project.id}-${item.milestone.id}-${item.sprint.id}`}
        accessibilityRole="button"
        accessibilityLabel={`Open sprint ${item.sprint.name}`}
        onPress={() => {
          if (!unitId) return;
          router.push({
            pathname: "/milestones/[milestoneId]",
            params: {
              milestoneId: String(item.milestone.id),
              unitId: String(unitId),
              projectId: String(item.project.id),
              sprintId: String(item.sprint.id),
              title: item.milestone.name,
            },
          });
        }}
        className="overflow-hidden rounded-2xl border border-border/80 bg-card shadow-xs shadow-black/5 active:opacity-90"
      >
        {/* Top Band: Title First + Pill Status Badge + Breadcrumb + Clean Progress Bar */}
        <View className="gap-2.5 px-4 pb-3 pt-3.5">
          <View className="flex-row items-start justify-between gap-3">
            <Text
              className="flex-1 text-subhead font-bold leading-5 text-foreground"
              numberOfLines={2}
            >
              {item.sprint.name}
            </Text>

            <View
              className={cn(
                "overflow-hidden rounded-[999px] px-2.5 py-0.5",
                tone.pillBg,
              )}
            >
              <Text
                className={cn(
                  "bg-transparent text-micro font-bold",
                  tone.pillText,
                )}
              >
                {categoryLabel}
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
              {context}
            </Text>
          </View>

          {/* Clean Progress Bar Row (No 0% Dot Artifact) */}
          <View className="flex-row items-center gap-2.5 pt-0.5">
            <View className="h-1.5 flex-1 overflow-hidden rounded-full bg-secondary">
              {pct > 0 ? (
                <View
                  style={{ width: `${pct}%` }}
                  className={cn(
                    "h-full rounded-full",
                    pct >= 100 ? "bg-success" : "bg-primary",
                  )}
                />
              ) : null}
            </View>
            <Text className="w-9 text-right text-micro font-bold text-foreground">
              {pct}%
            </Text>
          </View>
        </View>

        {/* Tinted Footer Strip: Tasks + Date Range on Left, Overlapping Assignee Avatars on Right */}
        <View className="flex-row items-center justify-between gap-2 border-t border-border/50 bg-muted/35 px-4 py-2">
          <View className="min-w-0 flex-1 flex-row flex-wrap items-center gap-2.5">
            <View className="flex-row items-center gap-1">
              <Icon as={Layers} size={11} className="text-muted-foreground" />
              <Text className="text-micro font-medium text-muted-foreground">
                {item.sprint.complete_task_count ?? 0}/
                {item.sprint.total_task_count ?? 0} tasks
              </Text>
            </View>

            {dateRange ? (
              <View className="flex-row items-center gap-1">
                <Icon
                  as={Calendar}
                  size={11}
                  className="text-muted-foreground"
                />
                <Text className="text-micro font-medium text-muted-foreground">
                  {dateRange}
                </Text>
              </View>
            ) : null}
          </View>

          {sprintAssignees.length > 0 ? (
            <BoardAvatars people={sprintAssignees} max={3} />
          ) : null}
        </View>
      </Pressable>
    );
  }

  return (
    <FeatureScreen
      title="Sprints"
      subtitle={`${selectedWorkspace.name} · Cross-project sprint tracker`}
    >
      <View className="flex-1 bg-background">
        {/* Sticky Flush Underline Mother Tab Bar */}
        <Tabs
          value={tab}
          onValueChange={(value) => {
            if (value === "running" || value === "all") {
              setTab(value);
              setStatusFilter("all");
            }
          }}
        >
          <TabsList className="h-12 w-full flex-row rounded-none border-b border-border bg-card px-2 py-0">
            {(
              [
                {
                  key: "running" as const,
                  label: "Running",
                  count: runningCount,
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
          className="flex-1 overflow-hidden"
          contentContainerClassName="gap-3 px-4 pt-3.5"
          contentContainerStyle={{
            paddingBottom: Math.max(insets.bottom, 16) + 24,
          }}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          refreshControl={
            <RefreshControl
              refreshing={
                sprintsQuery.isRefetching || dashboardQuery.isRefetching
              }
              onRefresh={handleRefresh}
            />
          }
        >
          {/* Search Bar + Filter Toggle */}
          <View className="flex-row items-center gap-2">
            <View className="h-11 flex-1 flex-row items-center gap-2 rounded-2xl border border-border/80 bg-card px-3.5">
              <Icon as={Search} size={15} className="text-muted-foreground" />
              <Input
                value={search}
                onChangeText={setSearch}
                placeholder="Search sprints, projects, or milestones..."
                accessibilityLabel="Search sprints"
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

            {availableCategories.length > 1 ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Toggle sprint status filters"
                accessibilityState={{ selected: showFilters }}
                onPress={() => {
                  LayoutAnimation.configureNext(
                    LayoutAnimation.Presets.easeInEaseOut,
                  );
                  setShowFilters((prev) => !prev);
                }}
                className={cn(
                  "relative size-11 items-center justify-center rounded-2xl border",
                  showFilters || statusFilter !== "all"
                    ? "border-brand-navy bg-brand-navy"
                    : "border-border/80 bg-card",
                )}
              >
                <Icon
                  as={SlidersHorizontal}
                  size={16}
                  className={
                    showFilters || statusFilter !== "all"
                      ? "text-white"
                      : "text-foreground"
                  }
                />
                {statusFilter !== "all" ? (
                  <View className="absolute right-2 top-2 size-2 rounded-full bg-primary" />
                ) : null}
              </Pressable>
            ) : null}
          </View>

          {/* Clean Capsule Status Filter Pills */}
          {showFilters && availableCategories.length > 1 ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerClassName="flex-row items-center gap-2 pr-1"
            >
              {[
                { key: "all", label: "All" },
                ...availableCategories,
              ].map((cat) => {
                const active = statusFilter === cat.key;
                return (
                  <Pressable
                    key={cat.key}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    onPress={() => setStatusFilter(cat.key)}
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
                      {cat.label}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          ) : null}

          {/* Summary Count & Sort Trigger Row */}
          {baseSprints.length > 0 ? (
            <View className="flex-row items-center justify-between px-0.5">
              <Text className="text-xs font-medium text-muted-foreground">
                Showing {visibleSprints.length} of {baseSprints.length} sprints
              </Text>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Open sprint sort options"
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

          {sprintsQuery.isLoading || sprintsQuery.isError ? (
            <ApiFeedback
              loading={sprintsQuery.isLoading}
              error={sprintsQuery.error}
              skeletonVariant="cards"
              onRetry={() => void sprintsQuery.refetch()}
            />
          ) : visibleSprints.length > 0 ? (
            visibleSprints.map(renderSprintCard)
          ) : (
            <EmptyState
              icon={Zap}
              title={
                search.trim() || statusFilter !== "all"
                  ? "No matching sprints"
                  : tab === "running"
                    ? "No running sprints"
                    : "No sprints found"
              }
              description={
                search.trim() || statusFilter !== "all"
                  ? "Try clearing your search or switching status filters."
                  : tab === "running"
                    ? "There are no active running sprints in this workspace right now."
                    : "No sprints have been created across this workspace's projects yet."
              }
            />
          )}
        </ScrollView>
      </View>

      {/* Bottom Sheet for Sprint Sorting Options */}
      <Dialog open={sortSheetOpen} onOpenChange={setSortSheetOpen}>
        <DialogContent variant="sheet" className="gap-3 px-5 pt-3">
          <View className="mx-auto h-1 w-10 rounded-full bg-border" />
          <DialogHeader className="border-b border-border/70 pb-3 pr-10 text-left">
            <DialogTitle className="text-lg font-bold tracking-tight text-foreground">
              Sort sprints
            </DialogTitle>
            <Text className="text-xs text-muted-foreground">
              Choose how sprints are ordered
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
