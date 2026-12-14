import { router } from "expo-router";
import {
  Activity,
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Globe2,
  Kanban,
  Layers,
  LockKeyhole,
  Plus,
  Search,
  ShieldAlert,
  Star,
  X,
} from "lucide-react-native";
import { useEffect, useState } from "react";
import { FlatList, RefreshControl, ScrollView, View } from "react-native";
import { ApiFeedback, LoadMore } from "@/components/ui/api-feedback";
import { CardListSkeleton } from "@/components/ui/app-skeletons";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  FilterChipGroup,
  FilterSelect,
  FilterSheet,
  FilterTriggerButton,
} from "@/components/ui/filter-sheet";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Text } from "@/components/ui/text";
import { useInfiniteScroll } from "@/hooks/use-infinite-scroll";
import {
  useBoards,
  useBoardsOverviewStats,
} from "@/lib/api/hooks/use-boards-blockers";
import { useCurrentEmployee } from "@/lib/api/hooks/use-business-units";
import type {
  Board,
  BoardsOverviewTab,
  BoardsOverviewTask,
  BoardVisibility,
  BoardScope,
  BoardsOverviewQuery,
} from "@/lib/api/types";
import { resolveUserProfile } from "@/lib/user-profile";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/store/use-auth-store";
import { BoardForm } from "./board-form";
import { boardDescriptionPreview } from "./board-description";
import { BoardAvatars, BoardPriorityBadge, BoardTaskMeta } from "./board-ui";
import { BOARD_CATEGORIES, boardProgress } from "./permissions";
import {
  useBoardFavorite,
  useBoardOverviewBoards,
  useBoardOverviewTasks,
  useBoardPeople,
  useBoardPermissions,
} from "./queries";

const TASK_SECTION_LABELS: Record<BoardsOverviewTab, string> = {
  all_open: "Open tasks",
  overdue: "Overdue tasks",
  blocked: "Blocked tasks",
  assigned_to_me: "Assigned to me",
};

export function BoardsScreen() {
  const workspace = useAuthStore((state) => state.selectedWorkspace);
  return (
    <BoardsWorkspace
      key={workspace.id}
      unitId={Number(workspace.id)}
      workspaceName={workspace.name}
    />
  );
}

function BoardsWorkspace({
  unitId,
  workspaceName,
}: {
  unitId: number;
  workspaceName: string;
}) {
  const boards = useBoards(unitId);
  const stats = useBoardsOverviewStats(unitId);
  const permissions = useBoardPermissions(unitId);
  const favorite = useBoardFavorite(unitId);
  const access = useAuthStore((state) => state.access);
  const email = useAuthStore((state) => state.email);
  const storedUser = useAuthStore((state) => state.user);
  const { data: liveProfile } = useCurrentEmployee();
  const { displayName, initials, avatarUri } = resolveUserProfile(
    liveProfile ?? storedUser,
    access,
    email,
  );
  const [view, setView] = useState("overview");
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [tab, setTab] = useState<BoardsOverviewTab>("all_open");
  const [scope, setScope] = useState<BoardScope>("all");
  const [visibility, setVisibility] = useState<BoardVisibility | "all">("all");
  const [boardFilter, setBoardFilter] = useState<number>();
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [overviewFilters, setOverviewFilters] = useState<BoardsOverviewQuery>(
    {},
  );
  const [summaryOpen, setSummaryOpen] = useState(false);
  const people = useBoardPeople(unitId, filtersOpen && view === "overview");
  const overviewQuery = {
    ...overviewFilters,
    search: query || undefined,
    board: boardFilter,
  };
  const summary = useBoardOverviewBoards(
    unitId,
    overviewQuery,
    view === "overview" && summaryOpen,
  );
  useEffect(() => {
    const timer = setTimeout(() => setQuery(search.trim()), 300);
    return () => clearTimeout(timer);
  }, [search]);
  const tasks = useBoardOverviewTasks(
    unitId,
    tab,
    overviewQuery,
    view === "overview",
  );
  const taskRows = tasks.data?.pages.flatMap((page) => page.results) ?? [];
  const savedCount = (boards.data ?? []).filter(
    (board) => board.is_favorite,
  ).length;
  const boardSearch = search.trim().toLowerCase();
  const boardRows = (boards.data ?? [])
    .filter(
      (board) =>
        (view !== "saved" || Boolean(board.is_favorite)) &&
        (visibility === "all" || board.visibility === visibility) &&
        (scope === "all" ||
          (scope === "created"
            ? board.my_role === "owner"
            : board.my_role !== "owner")) &&
        (!boardSearch ||
          board.name.toLowerCase().includes(boardSearch) ||
          (board.description ?? "").toLowerCase().includes(boardSearch)),
    )
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
  const assignedToMe = tab === "assigned_to_me";
  const assignedCount = tasks.data?.pages[0]?.counts?.assigned_to_me;
  const myBoardsOnly = scope === "created";
  const myBoardsCount = (boards.data ?? []).filter(
    (board) => board.my_role === "owner",
  ).length;
  const overview = view === "overview";
  const tasksInfinite = useInfiniteScroll(tasks, { enabled: overview });
  const activeFilterCount = overview
    ? [
        boardFilter !== undefined,
        overviewFilters.assignee !== undefined,
        overviewFilters.category !== undefined,
        overviewFilters.priority !== undefined,
        overviewFilters.due !== undefined,
      ].filter(Boolean).length
    : [scope !== "all", visibility !== "all"].filter(Boolean).length;
  const loading = overview ? tasks.isLoading : boards.isLoading;
  const error = overview ? tasks.error : boards.error;
  const rows: (Board | BoardsOverviewTask)[] = overview ? taskRows : boardRows;
  const refreshing =
    boards.isRefetching || stats.isRefetching || tasks.isRefetching;
  function refresh() {
    void boards.refetch();
    void stats.refetch();
    if (overview) {
      void tasks.refetch();
      if (summaryOpen) void summary.refetch();
    }
  }
  function openBoard(board: Board) {
    router.push({
      pathname: "/boards/[boardId]",
      params: { boardId: String(board.id), unitId: String(unitId) },
    });
  }
  const activeFilterChips: { key: string; label: string; clear: () => void }[] =
    overview
      ? [
          ...(boardFilter !== undefined
            ? [
                {
                  key: "board",
                  label: `Board: ${boards.data?.find((b) => b.id === boardFilter)?.name ?? boardFilter}`,
                  clear: () => setBoardFilter(undefined),
                },
              ]
            : []),
          ...(overviewFilters.assignee !== undefined
            ? [
                {
                  key: "assignee",
                  label: `Assignee: ${
                    overviewFilters.assignee === "me"
                      ? "Me"
                      : overviewFilters.assignee === "unassigned"
                        ? "Unassigned"
                        : (people.data?.find(
                            (p) => String(p.id) === overviewFilters.assignee,
                          )?.full_name ?? overviewFilters.assignee)
                  }`,
                  clear: () =>
                    setOverviewFilters((old) => ({ ...old, assignee: undefined })),
                },
              ]
            : []),
          ...(overviewFilters.category !== undefined
            ? [
                {
                  key: "category",
                  label: `Status: ${BOARD_CATEGORIES[overviewFilters.category] ?? overviewFilters.category}`,
                  clear: () =>
                    setOverviewFilters((old) => ({ ...old, category: undefined })),
                },
              ]
            : []),
          ...(overviewFilters.priority !== undefined
            ? [
                {
                  key: "priority",
                  label: `Priority: ${overviewFilters.priority[0].toUpperCase() + overviewFilters.priority.slice(1)}`,
                  clear: () =>
                    setOverviewFilters((old) => ({ ...old, priority: undefined })),
                },
              ]
            : []),
          ...(overviewFilters.due !== undefined
            ? [
                {
                  key: "due",
                  label: `Due: ${overviewFilters.due.replace(/_/g, " ")}`,
                  clear: () =>
                    setOverviewFilters((old) => ({ ...old, due: undefined })),
                },
              ]
            : []),
        ]
      : [];

  return (
    <View nativeID="tab-panel-boards" className="flex-1 bg-background">
      <FlatList
        data={rows}
        keyExtractor={(item) => `${view}-${item.id}`}
        keyboardShouldPersistTaps="handled"
        contentContainerClassName="gap-3 px-5 pb-8 pt-5"
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={refresh} />
        }
        ListHeaderComponent={
          <View className="gap-4 pb-1">
            <View className="flex-row items-center justify-between gap-3">
              <View className="flex-1 gap-0.5">
                <Text
                  role="heading"
                  aria-level={1}
                  className="text-2xl font-bold tracking-tight text-foreground"
                >
                  Boards
                </Text>
                <Text className="text-xs text-muted-foreground">
                  {workspaceName} · {boards.data?.length ?? 0} active boards
                </Text>
              </View>
              {permissions.can("pms.add_board") ? (
                <Button
                  variant="navy"
                  size="icon"
                  className="size-11 rounded-2xl shadow-sm"
                  accessibilityLabel="Create board"
                  onPress={() => setCreateOpen(true)}
                >
                  <Icon as={Plus} size={21} className="text-white" />
                </Button>
              ) : null}
            </View>

            {/* KPI Summary Cards */}
            <View className="flex-row gap-2.5">
              {(
                [
                  {
                    label: "Open tasks",
                    value: stats.data?.open_tasks,
                    tab: "all_open" as const,
                    icon: Layers,
                    cardTone: "border-pastel-info-border bg-pastel-info/35",
                    iconBg: "bg-pastel-info",
                    iconColor: "text-primary",
                    valueColor: "text-foreground",
                    activeRing: "border-primary/60 bg-pastel-info/60",
                  },
                  {
                    label: "Overdue",
                    value: stats.data?.overdue ?? stats.data?.overdue_tasks,
                    tab: "overdue" as const,
                    icon: AlertCircle,
                    cardTone: "border-destructive/15 bg-destructive/5",
                    iconBg: "bg-destructive/12",
                    iconColor: "text-destructive",
                    valueColor: "text-destructive",
                    activeRing: "border-destructive/50 bg-destructive/10",
                  },
                  {
                    label: "Blocked",
                    value: stats.data?.blocked,
                    tab: "blocked" as const,
                    icon: ShieldAlert,
                    cardTone: "border-warning/25 bg-pastel-warning/55",
                    iconBg: "bg-pastel-warning",
                    iconColor: "text-warning",
                    valueColor: "text-foreground",
                    activeRing: "border-warning/60 bg-pastel-warning/80",
                  },
                ] as const
              ).map((metric) => {
                const selected = overview && tab === metric.tab;
                return (
                  <Button
                    key={metric.label}
                    variant="ghost"
                    className={cn(
                      "h-auto flex-1 flex-col items-stretch gap-2 rounded-2xl border p-3 shadow-xs",
                      metric.cardTone,
                      selected && metric.activeRing,
                    )}
                    onPress={() => {
                      setView("overview");
                      setTab(metric.tab);
                    }}
                  >
                    <View className="flex-row items-center justify-between">
                      <View
                        className={cn(
                          "size-8 items-center justify-center rounded-xl",
                          metric.iconBg,
                        )}
                      >
                        <Icon
                          as={metric.icon}
                          size={15}
                          className={metric.iconColor}
                        />
                      </View>
                    </View>
                    <View className="gap-0.5">
                      {metric.value == null && stats.isLoading ? (
                        <Skeleton className="my-0.5 h-6 w-12 rounded-md" />
                      ) : (
                        <Text
                          className={cn(
                            "text-xl font-bold tracking-tight",
                            metric.valueColor,
                          )}
                        >
                          {metric.value ?? "-"}
                        </Text>
                      )}
                      <Text
                        numberOfLines={1}
                        className="text-caption font-medium text-muted-foreground"
                      >
                        {metric.label}
                      </Text>
                    </View>
                  </Button>
                );
              })}
            </View>

            {/* Primary 3-Tab Pill Switcher */}
            <Tabs
              value={view}
              onValueChange={(value) => {
                setView(value);
                setSearch("");
              }}
            >
              <TabsList className="h-12 w-full rounded-3xl border border-border/70 bg-secondary p-1">
                <TabsTrigger
                  value="all"
                  className="relative flex-[1.2] overflow-hidden rounded-3xl border-0 bg-transparent px-2 shadow-none active:bg-transparent dark:border-transparent dark:bg-transparent"
                >
                  {view === "all" ? (
                    <View
                      pointerEvents="none"
                      style={{ borderRadius: 999 }}
                      className="absolute inset-0 rounded-3xl bg-brand-navy"
                    />
                  ) : null}
                  <Text
                    numberOfLines={1}
                    className={cn(
                      "text-xs",
                      view === "all"
                        ? "font-semibold text-primary-foreground"
                        : "font-medium text-foreground",
                    )}
                  >
                    All boards ({boards.data?.length ?? 0})
                  </Text>
                </TabsTrigger>
                <TabsTrigger
                  value="saved"
                  className="relative flex-1 overflow-hidden rounded-3xl border-0 bg-transparent px-2 shadow-none active:bg-transparent dark:border-transparent dark:bg-transparent"
                >
                  {view === "saved" ? (
                    <View
                      pointerEvents="none"
                      style={{ borderRadius: 999 }}
                      className="absolute inset-0 rounded-3xl bg-brand-navy"
                    />
                  ) : null}
                  <Text
                    numberOfLines={1}
                    className={cn(
                      "text-xs",
                      view === "saved"
                        ? "font-semibold text-primary-foreground"
                        : "font-medium text-foreground",
                    )}
                  >
                    Saved ({savedCount})
                  </Text>
                </TabsTrigger>
                <TabsTrigger
                  value="overview"
                  className="relative flex-1 overflow-hidden rounded-3xl border-0 bg-transparent px-2 shadow-none active:bg-transparent dark:border-transparent dark:bg-transparent"
                >
                  {overview ? (
                    <View
                      pointerEvents="none"
                      style={{ borderRadius: 999 }}
                      className="absolute inset-0 rounded-3xl bg-brand-navy"
                    />
                  ) : null}
                  <Text
                    numberOfLines={1}
                    className={cn(
                      "text-xs",
                      overview
                        ? "font-semibold text-primary-foreground"
                        : "font-medium text-foreground",
                    )}
                  >
                    Tasks ({stats.data?.open_tasks ?? taskRows.length})
                  </Text>
                </TabsTrigger>
              </TabsList>
            </Tabs>

            {/* Search & Filter Row */}
            <View className="flex-row items-center gap-2">
              <View className="h-11 flex-1 flex-row items-center gap-2 rounded-xl border border-input bg-card px-3">
                <Icon as={Search} size={17} className="text-muted-foreground" />
                <Input
                  accessibilityLabel={
                    overview ? "Search board tasks" : "Search boards"
                  }
                  value={search}
                  onChangeText={setSearch}
                  placeholder={
                    overview ? "Search tasks..." : "Search boards..."
                  }
                  className="h-full flex-1 border-0 bg-transparent px-0 text-sm shadow-none sm:h-full"
                />
                {search.length > 0 ? (
                  <Button
                    variant="ghost"
                    size="icon"
                    className="size-7 rounded-full"
                    accessibilityLabel="Clear search"
                    onPress={() => setSearch("")}
                  >
                    <Icon as={X} size={14} className="text-muted-foreground" />
                  </Button>
                ) : null}
              </View>
              {overview ? (
                <Button
                  variant="ghost"
                  size="icon"
                  role="switch"
                  accessibilityRole="switch"
                  accessibilityState={{ checked: assignedToMe }}
                  accessibilityLabel="Assigned to me"
                  className={cn(
                    "relative size-11 rounded-xl border p-0 shadow-xs",
                    assignedToMe
                      ? "border-brand-navy bg-brand-navy"
                      : "border-input bg-card",
                  )}
                  onPress={() =>
                    setTab(assignedToMe ? "all_open" : "assigned_to_me")
                  }
                >
                  <Avatar
                    alt={displayName}
                    className={cn(
                      "size-7 border",
                      assignedToMe
                        ? "border-white/50"
                        : "border-pastel-info-border",
                    )}
                  >
                    {avatarUri ? (
                      <AvatarImage source={{ uri: avatarUri }} />
                    ) : null}
                    <AvatarFallback
                      className={
                        assignedToMe ? "bg-white/20" : "bg-pastel-info"
                      }
                    >
                      <Text
                        className={cn(
                          "text-micro font-bold",
                          assignedToMe ? "text-white" : "text-primary",
                        )}
                      >
                        {initials}
                      </Text>
                    </AvatarFallback>
                  </Avatar>
                  {assignedCount !== undefined && assignedCount > 0 ? (
                    <View
                      key={
                        assignedToMe ? "assigned-badge-on" : "assigned-badge-off"
                      }
                      pointerEvents="none"
                      className={cn(
                        "absolute -right-1 -top-1 min-w-5 items-center justify-center rounded-xl border px-1 py-0.5",
                        assignedToMe
                          ? "border-brand-navy bg-primary"
                          : "border-background bg-brand-navy",
                      )}
                    >
                      <Text className="text-micro font-bold leading-none text-white">
                        {assignedCount > 99 ? "99+" : assignedCount}
                      </Text>
                    </View>
                  ) : null}
                </Button>
              ) : (
                <Button
                  variant="ghost"
                  size="icon"
                  role="switch"
                  accessibilityRole="switch"
                  accessibilityState={{ checked: myBoardsOnly }}
                  accessibilityLabel="Created by me"
                  className={cn(
                    "relative size-11 rounded-xl border p-0 shadow-xs",
                    myBoardsOnly
                      ? "border-brand-navy bg-brand-navy"
                      : "border-input bg-card",
                  )}
                  onPress={() => setScope(myBoardsOnly ? "all" : "created")}
                >
                  <Avatar
                    alt={displayName}
                    className={cn(
                      "size-7 border",
                      myBoardsOnly
                        ? "border-white/50"
                        : "border-pastel-info-border",
                    )}
                  >
                    {avatarUri ? (
                      <AvatarImage source={{ uri: avatarUri }} />
                    ) : null}
                    <AvatarFallback
                      className={
                        myBoardsOnly ? "bg-white/20" : "bg-pastel-info"
                      }
                    >
                      <Text
                        className={cn(
                          "text-micro font-bold",
                          myBoardsOnly ? "text-white" : "text-primary",
                        )}
                      >
                        {initials}
                      </Text>
                    </AvatarFallback>
                  </Avatar>
                  {myBoardsCount > 0 ? (
                    <View
                      key={
                        myBoardsOnly ? "my-boards-on" : "my-boards-off"
                      }
                      pointerEvents="none"
                      className={cn(
                        "absolute -right-1 -top-1 min-w-5 items-center justify-center rounded-xl border px-1 py-0.5",
                        myBoardsOnly
                          ? "border-brand-navy bg-primary"
                          : "border-background bg-brand-navy",
                      )}
                    >
                      <Text className="text-micro font-bold leading-none text-white">
                        {myBoardsCount > 99 ? "99+" : myBoardsCount}
                      </Text>
                    </View>
                  ) : null}
                </Button>
              )}
              <FilterTriggerButton
                activeCount={activeFilterCount}
                accessibilityLabel="Board filters"
                className="size-11 rounded-xl"
                onPress={() => setFiltersOpen(true)}
              />
            </View>

            {/* Active Filter Quick-Clear Chips */}
            {activeFilterChips.length > 0 ? (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerClassName="gap-2"
              >
                {activeFilterChips.map((chip) => (
                  <Button
                    key={chip.key}
                    variant="secondary"
                    size="sm"
                    className="h-8 gap-1.5 rounded-full border border-primary/25 bg-primary/8 px-3"
                    accessibilityLabel={`Remove ${chip.label}`}
                    onPress={chip.clear}
                  >
                    <Text className="text-xs font-medium text-primary">
                      {chip.label}
                    </Text>
                    <Icon as={X} size={12} className="text-primary" />
                  </Button>
                ))}
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-8 rounded-full px-2.5"
                  onPress={() => {
                    setBoardFilter(undefined);
                    setOverviewFilters({});
                  }}
                >
                  <Text className="text-xs font-semibold text-muted-foreground">
                    Clear all
                  </Text>
                </Button>
              </ScrollView>
            ) : null}

            {/* Collapsible Board Health Summary */}
            {overview ? (
              <Card className="gap-0 overflow-hidden rounded-2xl border-border/80 bg-card py-0 shadow-xs">
                <Button
                  variant="ghost"
                  className="h-auto w-full flex-row items-center justify-between gap-3 rounded-none px-3.5 py-3"
                  onPress={() => setSummaryOpen(!summaryOpen)}
                >
                  <View className="flex-1 flex-row items-center gap-3">
                    <View className="size-9 items-center justify-center rounded-xl border border-pastel-info-border bg-pastel-info/75">
                      <Icon as={Activity} size={17} className="text-primary" />
                    </View>
                    <View className="flex-1 gap-0.5">
                      <View className="flex-row items-center gap-2">
                        <Text className="text-sm font-semibold text-foreground">
                          Board health
                        </Text>
                        {boardFilter !== undefined ? (
                          <View className="rounded-xl bg-pastel-info px-1.5 py-0.5">
                            <Text className="text-micro font-semibold text-primary">
                              Filtered
                            </Text>
                          </View>
                        ) : null}
                      </View>
                      <Text
                        numberOfLines={1}
                        className="text-micro text-muted-foreground"
                      >
                        {boardFilter !== undefined
                          ? (boards.data?.find((b) => b.id === boardFilter)
                              ?.name ?? "Filtered board")
                          : `${boards.data?.length ?? 0} active boards · Tap to inspect`}
                      </Text>
                    </View>
                  </View>
                  <View
                    key={summaryOpen ? "summary-open" : "summary-closed"}
                    className={cn(
                      "flex-row items-center gap-1 rounded-xl border px-2.5 py-1.5",
                      summaryOpen
                        ? "border-border/80 bg-muted/70"
                        : "border-pastel-info-border bg-pastel-info/60",
                    )}
                  >
                    <Text
                      className={cn(
                        "text-xs font-semibold",
                        summaryOpen ? "text-foreground" : "text-primary",
                      )}
                    >
                      {summaryOpen ? "Hide" : "Show summary"}
                    </Text>
                    <Icon
                      as={summaryOpen ? ChevronUp : ChevronDown}
                      size={14}
                      className={
                        summaryOpen ? "text-foreground" : "text-primary"
                      }
                    />
                  </View>
                </Button>
                {summaryOpen ? (
                  <View className="gap-2.5 border-t border-border/60 bg-secondary/45 px-3.5 pb-3.5 pt-3">
                    <ApiFeedback
                      error={summary.error}
                      loading={summary.isLoading}
                      skeleton={
                        <View className="flex-row gap-2.5">
                          {[0, 1].map((idx) => (
                            <View
                              key={idx}
                              className="w-60 gap-3 rounded-2xl border border-border/70 bg-card p-3.5"
                            >
                              <View className="flex-row items-center justify-between gap-2">
                                <Skeleton className="h-4 w-28 rounded-md" />
                                <Skeleton className="h-5 w-14 rounded-xl" />
                              </View>
                              <View className="gap-1.5">
                                <Skeleton className="h-3 w-full rounded-md" />
                                <Skeleton className="h-1.5 w-full rounded-full" />
                              </View>
                              <View className="flex-row gap-1.5">
                                <Skeleton className="h-10 flex-1 rounded-xl" />
                                <Skeleton className="h-10 flex-1 rounded-xl" />
                                <Skeleton className="h-10 flex-1 rounded-xl" />
                              </View>
                            </View>
                          ))}
                        </View>
                      }
                    />
                    {summary.data?.length ? (
                      <ScrollView
                        horizontal
                        showsHorizontalScrollIndicator={false}
                        contentContainerClassName="gap-2.5 pr-1"
                      >
                        {[...summary.data]
                          .sort((a, b) => {
                            const urgencyA =
                              (a.overdue ?? 0) * 3 + (a.blocked ?? 0) * 2;
                            const urgencyB =
                              (b.overdue ?? 0) * 3 + (b.blocked ?? 0) * 2;
                            if (urgencyB !== urgencyA) {
                              return urgencyB - urgencyA;
                            }
                            return (b.open_tasks ?? 0) - (a.open_tasks ?? 0);
                          })
                          .map((row) => {
                            const openCount = row.open_tasks ?? 0;
                            const overdueCount = row.overdue ?? 0;
                            const blockedCount = row.blocked ?? 0;
                            const isSelected = boardFilter === row.board_id;
                            const healthPercent =
                              openCount > 0
                                ? Math.max(
                                    12,
                                    Math.round(
                                      ((openCount -
                                        Math.min(
                                          openCount,
                                          overdueCount + blockedCount,
                                        )) /
                                        openCount) *
                                        100,
                                    ),
                                  )
                                : 100;
                            const statusTone =
                              overdueCount > 0
                                ? {
                                    label: "At risk",
                                    badgeBg: "bg-destructive/10",
                                    badgeText: "text-destructive",
                                    bar: "bg-destructive",
                                  }
                                : blockedCount > 0
                                  ? {
                                      label: "Blocked",
                                      badgeBg: "bg-pastel-warning",
                                      badgeText: "text-warning",
                                      bar: "bg-warning",
                                    }
                                  : {
                                      label: "On track",
                                      badgeBg: "bg-pastel-success",
                                      badgeText: "text-success",
                                      bar: "bg-success",
                                    };

                            return (
                              <Button
                                key={row.board_id}
                                variant="ghost"
                                className={cn(
                                  "h-auto w-60 flex-col items-stretch gap-3 rounded-2xl border p-3.5 shadow-xs",
                                  isSelected
                                    ? "border-primary bg-selected-surface"
                                    : "border-border/80 bg-card",
                                )}
                                onPress={() => {
                                  setBoardFilter(
                                    isSelected ? undefined : row.board_id,
                                  );
                                  setTab("all_open");
                                }}
                              >
                                <View className="flex-row items-center justify-between gap-2">
                                  <Text
                                    numberOfLines={1}
                                    className="flex-1 text-sm font-semibold text-foreground"
                                  >
                                    {row.board_name}
                                  </Text>
                                  {isSelected ? (
                                    <Badge className="rounded-xl bg-brand-navy px-2 py-0.5">
                                      <Text className="text-micro font-bold text-white">
                                        Active
                                      </Text>
                                    </Badge>
                                  ) : (
                                    <View
                                      className={cn(
                                        "rounded-xl px-2 py-0.5",
                                        statusTone.badgeBg,
                                      )}
                                    >
                                      <Text
                                        className={cn(
                                          "text-micro font-semibold",
                                          statusTone.badgeText,
                                        )}
                                      >
                                        {statusTone.label}
                                      </Text>
                                    </View>
                                  )}
                                </View>

                                <View className="gap-1.5">
                                  <View className="flex-row items-center justify-between">
                                    <Text className="text-micro font-medium text-muted-foreground">
                                      Health score
                                    </Text>
                                    <Text
                                      className={cn(
                                        "text-micro font-bold",
                                        statusTone.badgeText,
                                      )}
                                    >
                                      {healthPercent}%
                                    </Text>
                                  </View>
                                  <Progress
                                    value={healthPercent}
                                    className="h-1.5 bg-muted"
                                    indicatorClassName={statusTone.bar}
                                  />
                                </View>

                                <View className="flex-row gap-1.5">
                                  <View className="flex-1 items-center rounded-xl bg-muted/60 py-1.5">
                                    <Text className="text-xs font-bold text-foreground">
                                      {openCount}
                                    </Text>
                                    <Text className="text-micro text-muted-foreground">
                                      Open
                                    </Text>
                                  </View>
                                  <View
                                    className={cn(
                                      "flex-1 items-center rounded-xl py-1.5",
                                      overdueCount > 0
                                        ? "bg-destructive/10"
                                        : "bg-muted/60",
                                    )}
                                  >
                                    <Text
                                      className={cn(
                                        "text-xs font-bold",
                                        overdueCount > 0
                                          ? "text-destructive"
                                          : "text-foreground",
                                      )}
                                    >
                                      {overdueCount}
                                    </Text>
                                    <Text className="text-micro text-muted-foreground">
                                      Overdue
                                    </Text>
                                  </View>
                                  <View
                                    className={cn(
                                      "flex-1 items-center rounded-xl py-1.5",
                                      blockedCount > 0
                                        ? "bg-pastel-warning/80"
                                        : "bg-muted/60",
                                    )}
                                  >
                                    <Text
                                      className={cn(
                                        "text-xs font-bold",
                                        blockedCount > 0
                                          ? "text-warning"
                                          : "text-foreground",
                                      )}
                                    >
                                      {blockedCount}
                                    </Text>
                                    <Text className="text-micro text-muted-foreground">
                                      Blocked
                                    </Text>
                                  </View>
                                </View>
                              </Button>
                            );
                          })}
                      </ScrollView>
                    ) : !summary.isLoading && !summary.error ? (
                      <Text className="py-2 text-center text-xs text-muted-foreground">
                        No board health data available.
                      </Text>
                    ) : null}
                  </View>
                ) : null}
              </Card>
            ) : null}

            <ApiFeedback
              loading={loading}
              skeleton={
                <CardListSkeleton
                  count={3}
                  showProgress={!overview}
                  showAvatars
                />
              }
              error={
                error ?? stats.error ?? favorite.error ?? permissions.error
              }
            />
            {error ? (
              <Button variant="outline" onPress={refresh}>
                <Text>Retry</Text>
              </Button>
            ) : null}

            {!loading && !error && rows.length > 0 ? (
              <View className="flex-row items-center justify-between pt-1">
                <Text className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  {overview ? TASK_SECTION_LABELS[tab] : "Boards"}
                </Text>
                <Text className="text-xs text-muted-foreground">
                  {rows.length} shown
                </Text>
              </View>
            ) : null}
          </View>
        }
        renderItem={({ item }) =>
          "board" in item ? (
            <OverviewTaskCard
              task={item}
              onPress={() =>
                router.push({
                  pathname: "/boards/[boardId]/tasks/[taskId]",
                  params: {
                    unitId: String(unitId),
                    boardId: String(item.board.id),
                    taskId: String(item.id),
                    columnId: String(item.column.id),
                  },
                })
              }
            />
          ) : (
            <BoardCard
              board={item}
              onOpen={() => openBoard(item)}
              onFavorite={() =>
                favorite.mutate({
                  content_type: "pms.board",
                  target_id: item.id,
                  name: item.name,
                })
              }
              favoritePending={favorite.isPending}
            />
          )
        }
        ListEmptyComponent={
          !loading && !error ? (
            <Card className="rounded-2xl border-dashed py-0 shadow-none">
              <CardContent className="items-center gap-2 p-8">
                <View className="mb-1 size-14 items-center justify-center rounded-2xl bg-primary/10">
                  <Icon as={Kanban} size={25} className="text-primary" />
                </View>
                <Text className="font-semibold">
                  {overview ? "You're all caught up" : "No boards found"}
                </Text>
                <Text className="text-center text-xs leading-5 text-muted-foreground">
                  {overview
                    ? "No tasks match this view. Try another filter or open a board."
                    : "Try changing your search or create a board for your team."}
                </Text>
              </CardContent>
            </Card>
          ) : undefined
        }
        ListFooterComponent={overview ? <LoadMore {...tasks} /> : undefined}
        {...tasksInfinite.flatListProps}
      />
      <FilterSheet
        open={filtersOpen}
        onOpenChange={setFiltersOpen}
        title="Filter boards"
        activeCount={activeFilterCount}
        onReset={() => {
          setScope("all");
          setVisibility("all");
          setBoardFilter(undefined);
          setOverviewFilters({});
        }}
        resetLabel="Reset filters"
        applyLabel="Apply filters"
      >
        {overview ? (
          <>
            <FilterSelect
              label="Board"
              accessibilityLabel="Filter by board"
              value={String(boardFilter ?? "all")}
              allLabel="All boards"
              options={(boards.data ?? []).map((board) => ({
                value: String(board.id),
                label: board.name,
              }))}
              onChange={(value) =>
                setBoardFilter(value === "all" ? undefined : Number(value))
              }
            />
            <FilterSelect
              label="Assignee"
              accessibilityLabel="Filter Assignee"
              value={String(overviewFilters.assignee ?? "all")}
              allLabel="All assignees"
              options={[
                { value: "me", label: "Me" },
                { value: "unassigned", label: "Unassigned" },
                ...(people.data ?? []).map((person) => ({
                  value: String(person.id),
                  label: person.full_name,
                })),
              ]}
              onChange={(value) =>
                setOverviewFilters((old) => ({
                  ...old,
                  assignee: value === "all" ? undefined : value,
                }))
              }
            />
            <FilterChipGroup
              label="Status"
              value={String(overviewFilters.category ?? "all")}
              options={BOARD_CATEGORIES.map((label, index) => ({
                value: String(index),
                label,
              }))}
              onChange={(value) =>
                setOverviewFilters((old) => ({
                  ...old,
                  category:
                    value === "all"
                      ? undefined
                      : (Number(value) as BoardsOverviewQuery["category"]),
                }))
              }
            />
            <FilterChipGroup
              label="Priority"
              value={String(overviewFilters.priority ?? "all")}
              options={[
                { value: "urgent", label: "Urgent" },
                { value: "high", label: "High" },
                { value: "low", label: "Low" },
              ]}
              onChange={(value) =>
                setOverviewFilters((old) => ({
                  ...old,
                  priority:
                    value === "all"
                      ? undefined
                      : (value as BoardsOverviewQuery["priority"]),
                }))
              }
            />
            <FilterChipGroup
              label="Due date"
              value={String(overviewFilters.due ?? "all")}
              options={[
                { value: "overdue", label: "Overdue" },
                { value: "today", label: "Today" },
                { value: "this_week", label: "This week" },
                { value: "next_7_days", label: "Next 7 days" },
                { value: "no_due_date", label: "No due date" },
              ]}
              onChange={(value) =>
                setOverviewFilters((old) => ({
                  ...old,
                  due:
                    value === "all"
                      ? undefined
                      : (value as BoardsOverviewQuery["due"]),
                }))
              }
            />
            <ApiFeedback error={people.error} />
          </>
        ) : (
          <>
            <FilterChipGroup
              label="Access"
              value={scope}
              allLabel={null}
              segmented
              options={[
                { value: "all", label: "All" },
                { value: "created", label: "Created by me" },
                { value: "shared", label: "Shared" },
              ]}
              onChange={(value) => setScope(value as BoardScope)}
            />
            <FilterChipGroup
              label="Visibility"
              value={visibility}
              allLabel={null}
              segmented
              options={[
                { value: "all", label: "All" },
                { value: "private", label: "Private" },
                { value: "sbu", label: "SBU" },
              ]}
              onChange={(value) =>
                setVisibility(value as BoardVisibility | "all")
              }
            />
          </>
        )}
      </FilterSheet>
      {createOpen ? (
        <BoardForm
          unitId={unitId}
          onClose={() => setCreateOpen(false)}
          onCreated={openBoard}
        />
      ) : null}
    </View>
  );
}

function OverviewTaskCard({
  task,
  onPress,
}: {
  task: BoardsOverviewTask;
  onPress: () => void;
}) {
  const priority = task.priority?.value;
  const accent =
    priority === "urgent"
      ? "bg-destructive"
      : priority === "high"
        ? "bg-warning"
        : "bg-primary/45";

  return (
    <Card className="overflow-hidden rounded-2xl border-border/80 bg-card py-0 shadow-sm shadow-black/5">
      <Button
        variant="ghost"
        className="h-auto flex-row items-stretch gap-0 rounded-none p-0"
        accessibilityLabel={`Open task ${task.title}`}
        onPress={onPress}
      >
        <View className={cn("w-1", accent)} />
        <View className="flex-1 gap-2.5 p-3.5">
          <View className="flex-row items-center gap-2">
            <View
              className="size-2 rounded-full"
              style={{ backgroundColor: task.column.color }}
            />
            <Text
              numberOfLines={1}
              className="flex-1 text-xs font-medium text-muted-foreground"
            >
              {task.board.name} · {task.column.name}
            </Text>
            <BoardPriorityBadge priority={priority} />
          </View>
          <Text className="text-subhead font-semibold leading-5 text-foreground">
            {task.title}
          </Text>
          <View className="flex-row items-center justify-between gap-2 pt-0.5">
            <BoardTaskMeta due={task.due_date} overdue={task.is_overdue} />
            <View className="flex-row items-center gap-2">
              {(task.assignees?.length ?? 0) > 0 ? (
                <BoardAvatars people={task.assignees ?? []} />
              ) : null}
              <Icon
                as={ChevronRight}
                size={15}
                className="text-muted-foreground"
              />
            </View>
          </View>
        </View>
      </Button>
    </Card>
  );
}

function BoardCard({
  board,
  onOpen,
  onFavorite,
  favoritePending,
}: {
  board: Board;
  onOpen: () => void;
  onFavorite: () => void;
  favoritePending: boolean;
}) {
  const progress = boardProgress(board.columns ?? []);
  return (
    <Card className="gap-0 overflow-hidden rounded-2xl border-border/80 bg-card py-0 shadow-sm shadow-black/5">
      <View className="flex-row items-center gap-3 px-4 pt-3.5">
        <View className="size-11 items-center justify-center rounded-xl bg-pastel-info">
          <Icon as={Kanban} size={20} className="text-primary" />
        </View>
        <Button
          variant="ghost"
          className="h-auto flex-1 flex-col items-start gap-0.5 px-0 py-1"
          onPress={onOpen}
        >
          <Text
            className="text-subhead font-bold text-foreground"
            numberOfLines={1}
          >
            {board.name}
          </Text>
          {board.description ? (
            <Text
              numberOfLines={1}
              className="text-xs text-muted-foreground"
            >
              {boardDescriptionPreview(board.description)}
            </Text>
          ) : null}
        </Button>
        <Button
          variant="ghost"
          size="icon"
          className={cn(
            "size-9 rounded-full",
            board.is_favorite ? "bg-pastel-info" : "bg-muted/60",
          )}
          accessibilityLabel={
            board.is_favorite ? `Unstar ${board.name}` : `Star ${board.name}`
          }
          disabled={favoritePending}
          onPress={onFavorite}
        >
          <Icon
            as={Star}
            size={17}
            className={
              board.is_favorite ? "text-primary" : "text-muted-foreground"
            }
            fill={board.is_favorite ? "currentColor" : "none"}
          />
        </Button>
      </View>
      <Button
        variant="ghost"
        className="h-auto flex-col items-stretch gap-3 px-4 pb-4 pt-3"
        onPress={onOpen}
        accessibilityLabel={`Open ${board.name}`}
      >
        <View className="flex-row items-center justify-between gap-2">
          <View className="flex-row items-center gap-1.5">
            <Icon
              as={CheckCircle2}
              size={14}
              className="text-muted-foreground"
            />
            <Text className="text-caption text-muted-foreground">
              {progress.done} of {progress.total} tasks completed
            </Text>
          </View>
          <Text className="text-xs font-bold text-primary">
            {progress.percent}%
          </Text>
        </View>
        <Progress value={progress.percent} className="h-2" />
        <View className="flex-row items-center justify-between gap-2">
          <View className="flex-row items-center gap-1.5">
            <Icon
              as={board.visibility === "private" ? LockKeyhole : Globe2}
              size={13}
              className="text-muted-foreground"
            />
            <Text className="text-caption text-muted-foreground">
              {board.visibility === "private" ? "Private" : "SBU"} ·{" "}
              {board.my_role}
            </Text>
          </View>
          <View className="flex-row items-center gap-2">
            <BoardAvatars
              people={(board.members ?? []).map((member) => member.user)}
            />
            <Icon as={ChevronRight} size={15} className="text-muted-foreground" />
          </View>
        </View>
      </Button>
    </Card>
  );
}
