import { router } from "expo-router";
import {
  ArrowDownWideNarrow,
  ChevronRight,
  Globe2,
  Kanban,
  LockKeyhole,
  Plus,
  Search,
  SlidersHorizontal,
  Star,
} from "lucide-react-native";
import { useEffect, useState } from "react";
import { FlatList, RefreshControl, View } from "react-native";
import { ApiFeedback, LoadMore } from "@/components/ui/api-feedback";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Text } from "@/components/ui/text";
import {
  useBoards,
  useBoardsOverviewStats,
} from "@/lib/api/hooks/use-boards-blockers";
import type {
  Board,
  BoardsOverviewTab,
  BoardsOverviewTask,
  BoardVisibility,
  BoardScope,
  BoardsOverviewQuery,
} from "@/lib/api/types";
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

const ATTENTION_TABS: { value: BoardsOverviewTab; label: string }[] = [
  { value: "all_open", label: "Open" },
  { value: "overdue", label: "Overdue" },
  { value: "blocked", label: "Blocked" },
  { value: "assigned_to_me", label: "Assigned to me" },
];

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
  const [view, setView] = useState("overview");
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [tab, setTab] = useState<BoardsOverviewTab>("all_open");
  const [scope, setScope] = useState<BoardScope>("all");
  const [visibility, setVisibility] = useState<BoardVisibility | "all">("all");
  const [newest, setNewest] = useState(true);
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
  const boardSearch = search.trim().toLowerCase();
  const boardRows = (boards.data ?? [])
    .filter(
      (board) =>
        (visibility === "all" || board.visibility === visibility) &&
        (scope === "all" ||
          (scope === "created"
            ? board.my_role === "owner"
            : board.my_role !== "owner")) &&
        (!boardSearch ||
          board.name.toLowerCase().includes(boardSearch) ||
          (board.description ?? "").toLowerCase().includes(boardSearch)),
    )
    .sort(
      (a, b) => (newest ? -1 : 1) * a.created_at.localeCompare(b.created_at),
    );
  const overview = view === "overview";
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
          <View className="gap-4 pb-2">
            <View className="flex-row items-center justify-between gap-3">
              <View className="flex-1 gap-1">
                <Text
                  role="heading"
                  aria-level={1}
                  className="text-2xl font-bold tracking-tight"
                >
                  Boards
                </Text>
                <Text className="text-xs text-muted-foreground">
                  {workspaceName} · Plan, collaborate, deliver
                </Text>
              </View>
              {permissions.can("pms.add_board") ? (
                <Button
                  variant="navy"
                  size="icon"
                  className="size-11 rounded-2xl"
                  accessibilityLabel="Create board"
                  onPress={() => setCreateOpen(true)}
                >
                  <Icon as={Plus} size={21} className="text-white" />
                </Button>
              ) : null}
            </View>
            <View className="flex-row gap-2">
              {[
                {
                  label: "Open tasks",
                  value: stats.data?.open_tasks,
                  tab: "all_open" as const,
                },
                {
                  label: "Overdue",
                  value: stats.data?.overdue ?? stats.data?.overdue_tasks,
                  tab: "overdue" as const,
                },
                {
                  label: "Blocked",
                  value: stats.data?.blocked,
                  tab: "blocked" as const,
                },
              ].map((metric) => (
                <Button
                  key={metric.label}
                  variant="ghost"
                  className="h-auto flex-1 flex-col items-start gap-1 rounded-2xl border border-border/60 bg-muted/40 p-3"
                  onPress={() => {
                    setView("overview");
                    setTab(metric.tab);
                  }}
                >
                  <Text
                    className={`text-xl font-bold ${metric.tab === "overdue" ? "text-destructive" : ""}`}
                  >
                    {metric.value ?? (stats.isLoading ? "..." : "-")}
                  </Text>
                  <Text className="text-[10px] text-muted-foreground">
                    {metric.label}
                  </Text>
                </Button>
              ))}
            </View>
            <Tabs
              value={view}
              onValueChange={(value) => {
                setView(value);
                setSearch("");
              }}
            >
              <TabsList className="h-11 w-full rounded-xl">
                <TabsTrigger value="overview" className="flex-1 rounded-lg">
                  <Text>Overview</Text>
                </TabsTrigger>
                <TabsTrigger value="all" className="flex-1 rounded-lg">
                  <Text>All boards ({boards.data?.length ?? 0})</Text>
                </TabsTrigger>
              </TabsList>
            </Tabs>
            <View className="flex-row items-center gap-2">
              <View className="h-12 flex-1 flex-row items-center gap-2 rounded-xl border border-input bg-card px-3">
                <Icon as={Search} size={18} className="text-muted-foreground" />
                <Input
                  accessibilityLabel={
                    overview ? "Search board tasks" : "Search boards"
                  }
                  value={search}
                  onChangeText={setSearch}
                  placeholder={
                    overview ? "Search tasks..." : "Search boards..."
                  }
                  className="h-full flex-1 border-0 bg-transparent px-0 shadow-none"
                />
              </View>
              <Button
                variant="outline"
                size="icon"
                className="size-12 rounded-xl"
                accessibilityLabel="Board filters"
                onPress={() => setFiltersOpen(true)}
              >
                <Icon as={SlidersHorizontal} size={18} />
              </Button>
              {!overview ? (
                <Button
                  variant="outline"
                  size="icon"
                  className="size-12 rounded-xl"
                  accessibilityLabel={
                    newest ? "Sort oldest first" : "Sort newest first"
                  }
                  onPress={() => setNewest(!newest)}
                >
                  <Icon as={ArrowDownWideNarrow} size={18} />
                </Button>
              ) : null}
            </View>
            {overview ? (
              <View className="flex-row flex-wrap gap-2">
                {ATTENTION_TABS.map((entry) => (
                  <Button
                    key={entry.value}
                    variant={tab === entry.value ? "navy" : "outline"}
                    size="sm"
                    className="rounded-full"
                    onPress={() => setTab(entry.value)}
                  >
                    <Text className="text-xs">
                      {entry.label}
                      {tasks.data?.pages[0]?.counts
                        ? ` ${tasks.data.pages[0].counts[entry.value]}`
                        : ""}
                    </Text>
                  </Button>
                ))}
              </View>
            ) : null}
            {overview ? (
              <View className="gap-2">
                <Button
                  variant="ghost"
                  className="justify-between px-0"
                  onPress={() => setSummaryOpen(!summaryOpen)}
                >
                  <Text className="text-sm font-semibold">Board health</Text>
                  <Text className="text-xs text-primary">
                    {summaryOpen ? "Hide" : "Show summary"}
                  </Text>
                </Button>
                {summaryOpen ? (
                  <>
                    <ApiFeedback
                      error={summary.error}
                      loading={summary.isLoading}
                    />
                    {summary.data?.map((row) => (
                      <Button
                        key={row.board_id}
                        variant="outline"
                        className="h-auto flex-col items-stretch gap-2 rounded-xl p-3"
                        onPress={() => {
                          setBoardFilter(row.board_id);
                          setTab("all_open");
                        }}
                      >
                        <Text className="text-sm font-semibold">
                          {row.board_name}
                        </Text>
                        <View className="flex-row justify-between">
                          <Text className="text-[11px] text-muted-foreground">
                            {row.open_tasks ?? 0} open
                          </Text>
                          <Text className="text-[11px] text-destructive">
                            {row.overdue ?? 0} overdue
                          </Text>
                          <Text className="text-[11px] text-muted-foreground">
                            {row.blocked ?? 0} blocked
                          </Text>
                        </View>
                      </Button>
                    ))}
                  </>
                ) : null}
              </View>
            ) : null}
            <ApiFeedback
              loading={loading}
              error={
                error ?? stats.error ?? favorite.error ?? permissions.error
              }
            />
            {error ? (
              <Button variant="outline" onPress={refresh}>
                <Text>Retry</Text>
              </Button>
            ) : null}
          </View>
        }
        renderItem={({ item }) =>
          "board" in item ? (
            <Button
              variant="ghost"
              className="h-auto flex-col items-stretch gap-3 rounded-2xl border border-border/70 bg-card p-4"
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
            >
              <View className="flex-row items-center gap-2">
                <View
                  className="size-2 rounded-full"
                  style={{ backgroundColor: item.column.color }}
                />
                <Text
                  numberOfLines={1}
                  className="flex-1 text-[11px] text-muted-foreground"
                >
                  {item.board.name} / {item.column.name}
                </Text>
                <BoardPriorityBadge priority={item.priority?.value} />
              </View>
              <Text className="text-sm font-semibold">{item.title}</Text>
              <View className="flex-row items-center justify-between">
                <BoardTaskMeta due={item.due_date} overdue={item.is_overdue} />
                <BoardAvatars people={item.assignees ?? []} />
              </View>
            </Button>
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
      />
      <Dialog open={filtersOpen} onOpenChange={setFiltersOpen}>
        <DialogContent className="rounded-3xl">
          <DialogHeader>
            <DialogTitle>Filter boards</DialogTitle>
          </DialogHeader>
          {overview ? (
            <>
              <Select
                value={{
                  value: String(boardFilter ?? "all"),
                  label:
                    boards.data?.find((board) => board.id === boardFilter)
                      ?.name ?? "All boards",
                }}
                onValueChange={(option) =>
                  setBoardFilter(
                    option?.value === "all" ? undefined : Number(option?.value),
                  )
                }
              >
                <SelectTrigger accessibilityLabel="Filter by board">
                  <SelectValue placeholder="All boards" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all" label="All boards" />
                  {boards.data?.map((board) => (
                    <SelectItem
                      key={board.id}
                      value={String(board.id)}
                      label={board.name}
                    />
                  ))}
                </SelectContent>
              </Select>
              {(
                [
                  {
                    key: "assignee",
                    label: "Assignee",
                    options: [
                      { value: "me", label: "Me" },
                      { value: "unassigned", label: "Unassigned" },
                      ...(people.data ?? []).map((person) => ({
                        value: String(person.id),
                        label: person.full_name,
                      })),
                    ],
                  },
                  {
                    key: "category",
                    label: "Status",
                    options: BOARD_CATEGORIES.map((label, index) => ({
                      value: String(index),
                      label,
                    })),
                  },
                  {
                    key: "priority",
                    label: "Priority",
                    options: ["urgent", "high", "low"].map((value) => ({
                      value,
                      label: value,
                    })),
                  },
                  {
                    key: "due",
                    label: "Due date",
                    options: [
                      { value: "overdue", label: "Overdue" },
                      { value: "today", label: "Today" },
                      { value: "this_week", label: "This week" },
                      { value: "next_7_days", label: "Next 7 days" },
                      { value: "no_due_date", label: "No due date" },
                    ],
                  },
                ] as const
              ).map((filter) => (
                <Select
                  key={filter.key}
                  value={{
                    value: String(overviewFilters[filter.key] ?? "all"),
                    label:
                      filter.options.find(
                        (option) =>
                          option.value === String(overviewFilters[filter.key]),
                      )?.label ?? `All: ${filter.label}`,
                  }}
                  onValueChange={(option) =>
                    setOverviewFilters((old) => ({
                      ...old,
                      [filter.key]:
                        option?.value === "all"
                          ? undefined
                          : filter.key === "category"
                            ? Number(option?.value)
                            : option?.value,
                    }))
                  }
                >
                  <SelectTrigger accessibilityLabel={`Filter ${filter.label}`}>
                    <SelectValue placeholder={filter.label} />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all" label={`All: ${filter.label}`} />
                    {filter.options.map((option) => (
                      <SelectItem key={option.value} {...option} />
                    ))}
                  </SelectContent>
                </Select>
              ))}
              <ApiFeedback error={people.error} />
            </>
          ) : (
            <>
              <Text className="text-sm font-semibold">Access</Text>
              <View className="flex-row gap-2">
                {(["all", "created", "shared"] as const).map((value) => (
                  <Button
                    key={value}
                    variant={scope === value ? "secondary" : "outline"}
                    className="flex-1"
                    onPress={() => setScope(value)}
                  >
                    <Text className="text-xs">
                      {value === "created"
                        ? "Created by me"
                        : value === "shared"
                          ? "Shared"
                          : "All"}
                    </Text>
                  </Button>
                ))}
              </View>
              <Text className="text-sm font-semibold">Visibility</Text>
              <View className="flex-row gap-2">
                {(["all", "private", "sbu"] as const).map((value) => (
                  <Button
                    key={value}
                    variant={visibility === value ? "secondary" : "outline"}
                    className="flex-1"
                    onPress={() => setVisibility(value)}
                  >
                    <Text className="text-xs">
                      {value === "all"
                        ? "All"
                        : value === "sbu"
                          ? "SBU"
                          : "Private"}
                    </Text>
                  </Button>
                ))}
              </View>
            </>
          )}
          <Button
            variant="outline"
            onPress={() => {
              setScope("all");
              setVisibility("all");
              setBoardFilter(undefined);
              setOverviewFilters({});
            }}
          >
            <Text>Reset filters</Text>
          </Button>
          <Button variant="navy" onPress={() => setFiltersOpen(false)}>
            <Text>Done</Text>
          </Button>
        </DialogContent>
      </Dialog>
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
    <Card className="gap-0 overflow-hidden rounded-2xl border-border/70 py-0 shadow-none">
      <View className="h-1 bg-primary/70" />
      <View className="flex-row items-center gap-2 px-4 pt-3">
        <View className="size-10 items-center justify-center rounded-xl bg-primary/10">
          <Icon as={Kanban} size={20} className="text-primary" />
        </View>
        <Button
          variant="ghost"
          className="h-auto flex-1 items-start px-1 py-2"
          onPress={onOpen}
        >
          <Text className="flex-1 text-base font-semibold" numberOfLines={2}>
            {board.name}
          </Text>
        </Button>
        <Button
          variant="ghost"
          size="icon"
          accessibilityLabel={
            board.is_favorite ? `Unstar ${board.name}` : `Star ${board.name}`
          }
          disabled={favoritePending}
          onPress={onFavorite}
        >
          <Icon
            as={Star}
            size={18}
            className={
              board.is_favorite ? "text-warning" : "text-muted-foreground"
            }
            fill={board.is_favorite ? "#f59e0b" : "none"}
          />
        </Button>
      </View>
      <Button
        variant="ghost"
        className="h-auto flex-col items-stretch gap-3 px-4 pb-4 pt-2"
        onPress={onOpen}
        accessibilityLabel={`Open ${board.name}`}
      >
        {board.description ? (
          <Text
            numberOfLines={2}
            className="text-xs leading-5 text-muted-foreground"
          >
            {boardDescriptionPreview(board.description)}
          </Text>
        ) : null}
        <View className="flex-row items-center justify-between">
          <Text className="text-[11px] text-muted-foreground">
            {progress.done} of {progress.total} tasks completed
          </Text>
          <Text className="text-xs font-semibold text-primary">
            {progress.percent}%
          </Text>
        </View>
        <Progress value={progress.percent} />
        <View className="flex-row items-center justify-between gap-2">
          <View className="flex-row items-center gap-1.5">
            <Icon
              as={board.visibility === "private" ? LockKeyhole : Globe2}
              size={13}
              className="text-muted-foreground"
            />
            <Text className="text-[11px] text-muted-foreground">
              {board.visibility === "private" ? "Private" : "SBU"} ·{" "}
              {board.my_role}
            </Text>
          </View>
          <BoardAvatars
            people={(board.members ?? []).map((member) => member.user)}
          />
          <Icon as={ChevronRight} size={15} className="text-muted-foreground" />
        </View>
      </Button>
    </Card>
  );
}
