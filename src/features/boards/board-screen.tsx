import { useQuery } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { StatusBar } from "expo-status-bar";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRightLeft,
  ArrowUp,
  ChevronDown,
  ChevronRight,
  Crown,
  Eye,
  Globe,
  History,
  Kanban,
  List,
  Lock,
  Pencil,
  Plus,
  Search,
  ShieldCheck,
  Star,
  Trash2,
  Users,
  X,
} from "lucide-react-native";
import { useMemo, useState } from "react";
import {
  LayoutAnimation,
  Pressable,
  RefreshControl,
  SectionList,
  View,
} from "react-native";
import {
  SafeAreaView,
  useSafeAreaInsets,
} from "react-native-safe-area-context";

import { ActivityGroupList } from "@/components/ui/activity-groups";
import { ApiFeedback, LoadMore } from "@/components/ui/api-feedback";
import {
  CardListSkeleton,
  KanbanBoardSkeleton,
} from "@/components/ui/app-skeletons";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { ConfirmAction } from "@/components/ui/confirm-action";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  SheetScrollView,
} from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import {
  FilterChipGroup,
  FilterSelect,
  FilterSheet,
  FilterTriggerButton,
} from "@/components/ui/filter-sheet";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Text } from "@/components/ui/text";
import {
  BoardKanban,
  BoardTaskCardView,
} from "@/features/boards/board-kanban";
import { BoardSettings } from "@/features/boards/board-settings";
import { BoardAvatars } from "@/features/boards/board-ui";
import { applyOptimisticMove } from "@/features/boards/kanban-dnd";
import {
  BOARD_CATEGORIES,
  DONE_COLUMN_CATEGORY,
  canEditBoardTasks,
  canManageBoard,
  doneAccessProblem,
  doneRuleProblem,
} from "@/features/boards/permissions";
import {
  useBoardActivity,
  useBoardFavorite,
  useBoardPermissions,
  useTransferBoard,
} from "@/features/boards/queries";
import { BoardTaskForm } from "@/features/boards/task-form";
import { useInfiniteScroll } from "@/hooks/use-infinite-scroll";
import { apiClient } from "@/lib/api/authenticated-client";
import {
  useBoardColumns,
  useBoardDetail,
  useBoardTasks,
  useDeleteBoard,
  useDeleteBoardTask,
  useUpdateBoardTask,
} from "@/lib/api/hooks/use-boards-blockers";
import { useCurrentEmployee } from "@/lib/api/hooks/use-business-units";
import { useUnitPermissions } from "@/lib/api/hooks/use-permissions";
import { qk } from "@/lib/api/query-keys";
import type { BoardMember, BoardRole, BoardTask } from "@/lib/api/types";
import { resolveUserProfile } from "@/lib/user-profile";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/store/use-auth-store";

function extractTaskTags(task: BoardTask): { key: string; label: string }[] {
  const raw = (
    task as BoardTask & {
      tags?: Array<
        | string
        | {
            id?: number | string;
            tag?: string;
            name?: string;
            title?: string;
            label?: string;
          }
      >;
    }
  ).tags;
  if (!Array.isArray(raw)) return [];
  const results: { key: string; label: string }[] = [];
  for (const item of raw) {
    if (!item) continue;
    if (typeof item === "string") {
      const label = item.trim();
      if (label) results.push({ key: label.toLowerCase(), label });
      continue;
    }
    if (typeof item === "object") {
      const label = (
        item.tag ??
        item.name ??
        item.title ??
        item.label ??
        ""
      ).trim();
      if (label) {
        results.push({ key: label.toLowerCase(), label });
      }
    }
  }
  return results;
}

export default function BoardKanbanScreen() {
  const { boardId, unitId } = useLocalSearchParams<{
    boardId?: string;
    unitId?: string;
  }>();
  const workspace = useAuthStore((state) => state.selectedWorkspace);
  const resolvedUnit = Number(unitId ?? workspace.id);
  return (
    <BoardWorkspace
      key={`${resolvedUnit}:${boardId}`}
      unitId={resolvedUnit}
      boardId={Number(boardId)}
    />
  );
}

function BoardWorkspace({
  unitId,
  boardId,
}: {
  unitId: number;
  boardId: number;
}) {
  const insets = useSafeAreaInsets();
  const boardQuery = useBoardDetail(unitId, boardId);
  const columnsQuery = useBoardColumns(unitId, boardId);
  const tasksQuery = useBoardTasks(unitId, boardId);
  const permissions = useBoardPermissions(unitId);
  const unitPermissions = useUnitPermissions(unitId);
  const me = useCurrentEmployee();
  const access = useAuthStore((state) => state.access);
  const authEmail = useAuthStore((state) => state.email);
  const storedUser = useAuthStore((state) => state.user);
  const {
    displayName: myName,
    initials: myInitials,
    avatarUri: myAvatarUri,
  } = resolveUserProfile(me.data ?? storedUser, access, authEmail);
  const update = useUpdateBoardTask(unitId, boardId);
  const deleteTask = useDeleteBoardTask(unitId, boardId);
  const deleteBoard = useDeleteBoard(unitId);
  const favorite = useBoardFavorite(unitId);
  const transfer = useTransferBoard(unitId, boardId);
  const [view, setView] = useState<"board" | "list">("board");
  const [collapsedColumns, setCollapsedColumns] = useState<
    Record<number, boolean>
  >({});
  const [search, setSearch] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [meOnly, setMeOnly] = useState(false);
  const [priority, setPriority] = useState("all");
  const [category, setCategory] = useState("all");
  const [assignee, setAssignee] = useState("all");
  const [selectedTag, setSelectedTag] = useState("all");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [activityOpen, setActivityOpen] = useState(false);
  const [membersOpen, setMembersOpen] = useState(false);
  const [createColumn, setCreateColumn] = useState<number | null>();
  const [transferTo, setTransferTo] = useState<number>();
  const [transferMode, setTransferMode] = useState<"stay_admin" | "leave">(
    "stay_admin",
  );
  const [actionError, setActionError] = useState<unknown>();
  const [taskActionsId, setTaskActionsId] = useState<number>();
  const [optimisticMove, setOptimisticMove] = useState<{
    taskId: number;
    columnId: number;
    position: number;
    baselineUpdatedAt: number;
  } | null>(null);
  const [width, setWidth] = useState(360);
  const activity = useBoardActivity(unitId, boardId, activityOpen);
  const activityScroll = useInfiniteScroll(activity, { enabled: activityOpen });
  const board = boardQuery.data;
  const columns = [...(columnsQuery.data ?? board?.columns ?? [])].sort(
    (a, b) => a.position - b.position,
  );
  const rawTasks = [...(tasksQuery.data ?? [])].sort(
    (a, b) => a.position - b.position,
  );
  const useOptimistic =
    optimisticMove !== null &&
    (update.isPending ||
      tasksQuery.dataUpdatedAt === optimisticMove.baselineUpdatedAt);
  const tasks = useMemo(() => {
    if (!useOptimistic || !optimisticMove) return rawTasks;
    return applyOptimisticMove(
      rawTasks,
      optimisticMove.taskId,
      optimisticMove.columnId,
      optimisticMove.position,
    ).sort((a, b) => a.position - b.position);
  }, [optimisticMove, rawTasks, useOptimistic]);

  // Fetch tags strictly scoped to THIS board
  const boardTagsQuery = useQuery({
    queryKey: [...qk.boards.detail(unitId, boardId), "board-scoped-tags"],
    enabled:
      Number.isFinite(unitId) &&
      unitId > 0 &&
      Number.isFinite(boardId) &&
      boardId > 0,
    queryFn: async ({ signal }) => {
      const paths = [
        `/business-unit/${unitId}/sbu-boards/${boardId}/tags/`,
        `/business-unit/${unitId}/${boardId}/tags/`,
      ];
      for (const path of paths) {
        try {
          const res = await apiClient.request(
            { method: "GET", path },
            { signal },
          );
          const list = Array.isArray(res)
            ? res
            : ((res as { results?: unknown[]; tags?: unknown[] })?.results ??
              (res as { tags?: unknown[] })?.tags ??
              []);
          const parsed: { value: string; label: string }[] = [];
          const seen = new Set<string>();
          for (const item of list) {
            if (!item || typeof item !== "object") continue;
            const obj = item as { tag?: string; name?: string; label?: string };
            const label = (obj.tag ?? obj.name ?? obj.label ?? "").trim();
            if (label && !seen.has(label.toLowerCase())) {
              seen.add(label.toLowerCase());
              parsed.push({ value: label.toLowerCase(), label });
            }
          }
          if (parsed.length > 0) return parsed;
        } catch {
          // Try next endpoint
        }
      }

      // Fallback: collect tags ONLY from tasks belonging to this specific board
      try {
        const overviewRes = await apiClient.request(
          {
            method: "GET",
            path: `/business-unit/${unitId}/sbu-boards/overview/tasks/?board=${boardId}&include_done=true`,
          },
          { signal },
        );
        const taskList = Array.isArray(overviewRes)
          ? overviewRes
          : ((overviewRes as { results?: unknown[] })?.results ?? []);
        const parsed: { value: string; label: string }[] = [];
        const seen = new Set<string>();
        for (const t of taskList) {
          if (!t || typeof t !== "object") continue;
          const taskObj = t as {
            board?: number | { id?: number };
            board_id?: number;
            tags?: unknown;
          };
          const taskBoardId =
            typeof taskObj.board === "object"
              ? Number(taskObj.board?.id)
              : Number(taskObj.board ?? taskObj.board_id);
          if (Number.isFinite(taskBoardId) && taskBoardId !== boardId) continue;
          const rawTags = Array.isArray(taskObj.tags) ? taskObj.tags : [];
          for (const item of rawTags) {
            const label =
              typeof item === "string"
                ? item.trim()
                : item && typeof item === "object"
                  ? (
                      (item as { tag?: string; name?: string; label?: string })
                        .tag ??
                      (item as { name?: string }).name ??
                      (item as { label?: string }).label ??
                      ""
                    ).trim()
                  : "";
            if (label && !seen.has(label.toLowerCase())) {
              seen.add(label.toLowerCase());
              parsed.push({ value: label.toLowerCase(), label });
            }
          }
        }
        return parsed;
      } catch {
        return [];
      }
    },
  });

  // Unique tags scoped strictly to THIS board
  const boardTagOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const opt of boardTagsQuery.data ?? []) {
      map.set(opt.value, opt.label);
    }
    const rawBoardTags = (
      board as
        | (typeof board & { tags?: unknown[]; available_tags?: unknown[] })
        | undefined
    )?.tags;
    if (Array.isArray(rawBoardTags)) {
      for (const item of rawBoardTags) {
        if (typeof item === "string" && item.trim()) {
          map.set(item.trim().toLowerCase(), item.trim());
        } else if (item && typeof item === "object") {
          const obj = item as { tag?: string; name?: string; label?: string };
          const label = (obj.tag ?? obj.name ?? obj.label ?? "").trim();
          if (label) map.set(label.toLowerCase(), label);
        }
      }
    }
    for (const task of tasks) {
      for (const tag of extractTaskTags(task)) {
        if (!map.has(tag.key)) {
          map.set(tag.key, tag.label);
        }
      }
    }
    return [...map.entries()].map(([value, label]) => ({ value, label }));
  }, [boardTagsQuery.data, board, tasks]);

  const members = board?.members ?? [];
  const canEdit = canEditBoardTasks(board?.my_role);
  const canManage = canManageBoard(board?.my_role);
  const canUseDone =
    unitPermissions.isSuperuser ||
    unitPermissions.hasOwnership ||
    board?.my_role === "owner";
  const myEmail = me.data?.email?.trim().toLowerCase();
  const myMembership = myEmail
    ? members.find(
        (member) => member.user.email?.trim().toLowerCase() === myEmail,
      )?.id
    : undefined;

  const visible = tasks.filter((task) => {
    if (task.parent) return false;
    if (!task.title.toLowerCase().includes(search.trim().toLowerCase())) {
      return false;
    }
    if (
      priority !== "all" &&
      (task.priority === "normal" ? "low" : task.priority) !== priority
    ) {
      return false;
    }
    if (
      category !== "all" &&
      columns.find((column) => column.id === task.column)?.category !==
        Number(category)
    ) {
      return false;
    }
    if (
      meOnly &&
      (myMembership === undefined || !task.assignee_ids.includes(myMembership))
    ) {
      return false;
    }
    if (
      !meOnly &&
      assignee !== "all" &&
      !task.assignee_ids.includes(Number(assignee))
    ) {
      return false;
    }
    if (selectedTag !== "all") {
      const taskTags = extractTaskTags(task);
      if (!taskTags.some((t) => t.key === selectedTag)) {
        return false;
      }
    }
    return true;
  });

  const hasActiveFilters = Boolean(
    search ||
      category !== "all" ||
      priority !== "all" ||
      meOnly ||
      assignee !== "all" ||
      selectedTag !== "all",
  );

  const listSections = useMemo(() => {
    const built = columns.map((column) => {
      const matchingTasks = visible.filter((task) => task.column === column.id);
      const isCollapsed = Boolean(collapsedColumns[column.id]);
      return {
        ...column,
        totalMatching: matchingTasks.length,
        isCollapsed,
        data: isCollapsed ? [] : matchingTasks,
      };
    });
    return hasActiveFilters
      ? built.filter((sec) => sec.totalMatching > 0)
      : built;
  }, [columns, visible, collapsedColumns, hasActiveFilters]);

  function toggleColumnCollapsed(columnId: number) {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setCollapsedColumns((prev) => ({
      ...prev,
      [columnId]: !prev[columnId],
    }));
  }

  const done = tasks.filter(
    (task) =>
      !task.parent &&
      columns.find((column) => column.id === task.column)?.category ===
        DONE_COLUMN_CATEGORY,
  ).length;
  const columnWidth = Math.min(324, Math.max(272, width - 52));
  const activeFilterCount = [
    category !== "all",
    priority !== "all",
    assignee !== "all",
    selectedTag !== "all",
  ].filter(Boolean).length;
  const pending = update.isPending || deleteTask.isPending;
  const actionTask = tasks.find((task) => task.id === taskActionsId);
  const actionColumnTasks = actionTask
    ? tasks.filter((task) => task.column === actionTask.column)
    : [];
  const actionIndex = actionColumnTasks.findIndex(
    (task) => task.id === taskActionsId,
  );
  function refresh() {
    void boardQuery.refetch();
    void columnsQuery.refetch();
    void tasksQuery.refetch();
    void boardTagsQuery.refetch();
  }
  function openTask(task: BoardTask) {
    router.push({
      pathname: "/boards/[boardId]/tasks/[taskId]",
      params: {
        unitId: String(unitId),
        boardId: String(boardId),
        taskId: String(task.id),
        columnId: String(task.column),
      },
    });
  }
  function move(task: BoardTask, target: number, position = 0) {
    if (!canEdit || pending) return;
    const targetCol = columns.find((column) => column.id === target);
    const problem =
      task.column !== target
        ? (doneAccessProblem(targetCol, canUseDone) ??
          doneRuleProblem(targetCol, task))
        : null;
    if (problem) {
      setActionError(new Error(problem));
      return;
    }
    setActionError(undefined);
    setOptimisticMove({
      taskId: task.id,
      columnId: target,
      position,
      baselineUpdatedAt: tasksQuery.dataUpdatedAt,
    });
    update.mutate(
      {
        columnId: task.column,
        taskId: task.id,
        input: { column: target, position },
      },
      {
        onError: (err) => {
          setOptimisticMove(null);
          setActionError(err);
        },
      },
    );
  }
  return (
    <View className="flex-1 bg-muted dark:bg-background">
      <StatusBar style="light" />
      <View className="mx-auto w-full max-w-2xl flex-1 bg-header-surface">
        <SafeAreaView
          edges={["top"]}
          className="flex-row items-center gap-2 px-4 py-2.5"
        >
          <Button
            variant="navyGhost"
            size="icon"
            className="size-10"
            accessibilityLabel="Go back"
            onPress={() => router.back()}
          >
            <Icon as={ArrowLeft} size={20} className="text-white" />
          </Button>
          <View className="flex-1 gap-0.5">
            <Text numberOfLines={1} className="text-base font-bold text-white">
              {board?.name ?? "Board"}
            </Text>
            <Text className="text-caption text-blue-200">
              {done} completed · {tasks.filter((task) => !task.parent).length}{" "}
              tasks
            </Text>
          </View>
          {board ? (
            <Button
              variant="navyGhost"
              size="icon"
              className="size-9"
              accessibilityLabel={
                board.is_favorite ? "Unstar board" : "Star board"
              }
              disabled={favorite.isPending}
              onPress={() =>
                favorite.mutate({
                  content_type: "pms.board",
                  target_id: boardId,
                  name: board.name,
                })
              }
            >
              <Icon
                as={Star}
                size={17}
                className={board.is_favorite ? "text-amber-400" : "text-white"}
                fill={board.is_favorite ? "#fbbf24" : "none"}
              />
            </Button>
          ) : null}
          <Button
            variant="navyGhost"
            size="icon"
            className="size-9"
            accessibilityLabel="Board members"
            onPress={() => setMembersOpen(true)}
          >
            <Icon as={Users} size={17} className="text-white" />
          </Button>
          <Button
            variant="navyGhost"
            size="icon"
            className="size-9"
            accessibilityLabel="Board activity"
            onPress={() => setActivityOpen(true)}
          >
            <Icon as={History} size={17} className="text-white" />
          </Button>
          {board && canManage && permissions.can("pms.change_board") ? (
            <BoardSettings unitId={unitId} board={board} />
          ) : null}
        </SafeAreaView>
        <View
          className="flex-1 overflow-hidden rounded-t-3xl bg-background"
          onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
        >
          <View
            className={cn(
              "gap-2 border-b border-border/60 py-2.5",
              width > 0 && width < 380 ? "px-3" : "px-4",
            )}
          >
            <View
              className={cn(
                "flex-row items-center",
                width > 0 && width < 380 ? "gap-1" : "gap-1.5",
              )}
            >
              <View className="h-9 shrink-0 flex-row items-center gap-0.5 rounded-xl border border-border/70 bg-secondary p-0.5">
                {(
                  [
                    { value: "board", icon: Kanban, label: "Board" },
                    { value: "list", icon: List, label: "List" },
                  ] as const
                ).map((entry) => {
                  const active = view === entry.value;
                  return (
                    <Button
                      key={`${entry.value}-${active ? "on" : "off"}`}
                      variant={active ? "navy" : "ghost"}
                      size="sm"
                      className={cn(
                        "h-full rounded-lg py-0 shadow-none",
                        width > 0 && width < 380
                          ? "gap-1 px-2"
                          : "gap-1.5 px-3",
                        !active && "bg-transparent",
                      )}
                      accessibilityState={{ selected: active }}
                      onPress={() => setView(entry.value)}
                    >
                      <Icon
                        as={entry.icon}
                        size={13}
                        className={
                          active ? "text-white" : "text-muted-foreground"
                        }
                      />
                      <Text
                        numberOfLines={1}
                        className={cn(
                          "text-xs",
                          active
                            ? "font-semibold text-white"
                            : "font-medium text-foreground",
                        )}
                      >
                        {entry.label}
                      </Text>
                    </Button>
                  );
                })}
              </View>
              <View className="flex-1" />
              <Button
                variant="outline"
                size="icon"
                className={cn(
                  "size-9 rounded-xl border-input bg-card shadow-none",
                  (searchOpen || search.length > 0) &&
                    "border-primary bg-pastel-info",
                )}
                accessibilityLabel="Toggle task search"
                onPress={() => {
                  if (searchOpen && search.length > 0) {
                    setSearch("");
                  }
                  setSearchOpen((prev) => !prev);
                }}
              >
                <Icon
                  as={Search}
                  size={15}
                  className={
                    searchOpen || search.length > 0
                      ? "text-primary"
                      : "text-muted-foreground"
                  }
                />
              </Button>
              <Button
                key={meOnly ? "me-on" : "me-off"}
                variant="ghost"
                size="sm"
                className={cn(
                  "h-9 flex-row items-center rounded-xl border py-0 shadow-none",
                  width > 0 && width < 380
                    ? "gap-1 px-1.5"
                    : "gap-1.5 px-2",
                  meOnly
                    ? "border-brand-navy bg-brand-navy"
                    : "border-input bg-card",
                )}
                disabled={me.isLoading}
                accessibilityState={{ selected: meOnly }}
                onPress={() => setMeOnly(!meOnly)}
              >
                <Avatar
                  alt={myName}
                  className={cn(
                    "size-5 border",
                    meOnly ? "border-white/50" : "border-pastel-info-border",
                  )}
                >
                  {myAvatarUri ? (
                    <AvatarImage source={{ uri: myAvatarUri }} />
                  ) : null}
                  <AvatarFallback
                    className={meOnly ? "bg-white/20" : "bg-pastel-info"}
                  >
                    <Text
                      className={cn(
                        "text-micro font-bold",
                        meOnly ? "text-white" : "text-primary",
                      )}
                    >
                      {myInitials}
                    </Text>
                  </AvatarFallback>
                </Avatar>
                <Text
                  numberOfLines={1}
                  className={cn(
                    "text-xs",
                    meOnly
                      ? "font-semibold text-white"
                      : "font-medium text-foreground",
                  )}
                >
                  Me
                </Text>
              </Button>
              <FilterTriggerButton
                activeCount={activeFilterCount}
                accessibilityLabel="Task filters"
                className="size-9 rounded-xl"
                onPress={() => setFiltersOpen(true)}
              />
              {canEdit ? (
                <Button
                  variant="navy"
                  size="icon"
                  className="size-9 rounded-xl shadow-xs"
                  accessibilityLabel="Add board task"
                  onPress={() => setCreateColumn(null)}
                >
                  <Icon as={Plus} size={17} className="text-white" />
                </Button>
              ) : null}
            </View>
            {searchOpen || search.length > 0 ? (
              <View className="h-10 flex-row items-center gap-2 rounded-xl border border-pastel-info-border bg-pastel-info/20 px-3">
                <Icon as={Search} size={15} className="text-primary" />
                <Input
                  accessibilityLabel="Search tasks"
                  placeholder="Search tasks..."
                  value={search}
                  onChangeText={setSearch}
                  autoFocus
                  className="h-full flex-1 border-0 bg-transparent px-0 text-sm shadow-none"
                />
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-7 rounded-full"
                  accessibilityLabel="Clear search"
                  onPress={() => {
                    setSearch("");
                    setSearchOpen(false);
                  }}
                >
                  <Icon as={X} size={14} className="text-muted-foreground" />
                </Button>
              </View>
            ) : null}
            <ApiFeedback
              loading={boardQuery.isLoading || tasksQuery.isLoading}
              skeleton={
                view === "board" ? (
                  <KanbanBoardSkeleton />
                ) : (
                  <CardListSkeleton count={3} showAvatars />
                )
              }
              error={
                actionError ??
                boardQuery.error ??
                tasksQuery.error ??
                columnsQuery.error ??
                favorite.error ??
                permissions.error
              }
            />
            {boardQuery.isError || tasksQuery.isError ? (
              <Button variant="outline" onPress={refresh}>
                <Text>Retry</Text>
              </Button>
            ) : null}
          </View>

          {boardQuery.isLoading || tasksQuery.isLoading ? null : view === "board" ? (
            <BoardKanban
              columns={columns}
              tasks={tasks}
              visibleTasks={visible}
              members={members}
              columnWidth={columnWidth}
              canEdit={canEdit}
              pending={pending}
              refreshing={tasksQuery.isRefetching}
              hasActiveFilters={hasActiveFilters}
              onRefresh={refresh}
              onOpenTask={openTask}
              onTaskActions={(item) => {
                setTaskActionsId(item.id);
                setActionError(undefined);
              }}
              onCreateTask={(columnId) => setCreateColumn(columnId)}
              onMoveTask={move}
            />
          ) : (
            <SectionList
              sections={listSections}
              keyExtractor={(task) => String(task.id)}
              contentContainerClassName="gap-2.5 px-4 pt-3.5"
              contentContainerStyle={{
                paddingBottom: Math.max(insets.bottom, 16) + 28,
              }}
              stickySectionHeadersEnabled={false}
              showsVerticalScrollIndicator={false}
              refreshControl={
                <RefreshControl
                  refreshing={tasksQuery.isRefetching}
                  onRefresh={refresh}
                />
              }
              ListEmptyComponent={
                <EmptyState
                  icon={List}
                  title="No matching tasks"
                  description={
                    hasActiveFilters
                      ? "Try clearing your search or filters to see all tasks."
                      : "Create a column or add a task to get started."
                  }
                />
              }
              renderItem={({ item, section }) => (
                <BoardTaskCardView
                  task={item}
                  columnCategory={section.category}
                  members={members}
                  canEdit={canEdit}
                  onOpenTask={openTask}
                  onTaskActions={(entry) => {
                    setTaskActionsId(entry.id);
                    setActionError(undefined);
                  }}
                />
              )}
              renderSectionHeader={({ section: column }) => (
                <View className="mt-1 flex-row items-center justify-between gap-2 rounded-2xl border border-border/80 bg-card px-3.5 py-2.5 shadow-xs shadow-black/5">
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`${column.isCollapsed ? "Expand" : "Collapse"} ${column.name}`}
                    onPress={() => toggleColumnCollapsed(column.id)}
                    className="min-w-0 flex-1 flex-row items-center gap-2.5 active:opacity-75"
                  >
                    <View className="size-6 items-center justify-center rounded-full bg-secondary">
                      <Icon
                        as={column.isCollapsed ? ChevronRight : ChevronDown}
                        size={14}
                        className="text-muted-foreground"
                      />
                    </View>
                    <View
                      style={{ backgroundColor: column.color ?? "#94a3b8" }}
                      className="size-2.5 shrink-0 rounded-full"
                    />
                    <Text
                      numberOfLines={1}
                      className="shrink text-sm font-bold text-foreground"
                    >
                      {column.name}
                    </Text>
                    <View className="min-w-5 items-center justify-center overflow-hidden rounded-[999px] bg-muted px-2 py-0.5">
                      <Text className="text-micro font-bold text-muted-foreground">
                        {column.totalMatching}
                      </Text>
                    </View>
                  </Pressable>

                  {canEdit ? (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Add task to ${column.name}`}
                      onPress={() => setCreateColumn(column.id)}
                      className="h-7 flex-row items-center gap-1 overflow-hidden rounded-full bg-pastel-info px-2.5 active:opacity-80"
                    >
                      <Icon as={Plus} size={12} className="text-primary" />
                      <Text className="text-micro font-bold text-primary">
                        Add
                      </Text>
                    </Pressable>
                  ) : null}
                </View>
              )}
              renderSectionFooter={({ section }) =>
                !section.isCollapsed && section.totalMatching === 0 ? (
                  <Pressable
                    disabled={!canEdit}
                    onPress={() => canEdit && setCreateColumn(section.id)}
                    className="items-center justify-center rounded-2xl border border-dashed border-border/80 bg-card/50 px-4 py-3.5 active:bg-secondary/40"
                  >
                    <Text className="text-xs font-medium text-muted-foreground">
                      {canEdit
                        ? `No tasks in ${section.name} · Tap + Add`
                        : `No tasks in ${section.name}`}
                    </Text>
                  </Pressable>
                ) : null
              }
            />
          )}
        </View>
      </View>

      <Dialog
        open={!!actionTask}
        onOpenChange={(open) => {
          if (!open && !pending) setTaskActionsId(undefined);
        }}
      >
        <DialogContent className="rounded-3xl">
          <DialogHeader>
            <DialogTitle>Task actions</DialogTitle>
          </DialogHeader>
          {actionTask ? (
            <>
              <Text className="text-sm font-semibold">{actionTask.title}</Text>
              <ApiFeedback error={actionError ?? deleteTask.error} />
              <Select
                disabled={pending}
                value={{
                  value: String(actionTask.column),
                  label:
                    columns.find((column) => column.id === actionTask.column)
                      ?.name ?? "Status",
                }}
                onValueChange={(option) => {
                  if (option && Number(option.value) !== actionTask.column)
                    move(
                      actionTask,
                      Number(option.value),
                      tasks.filter(
                        (task) => task.column === Number(option.value),
                      ).length,
                    );
                }}
              >
                <SelectTrigger accessibilityLabel="Move task to column">
                  <SelectValue placeholder="Move task" />
                </SelectTrigger>
                <SelectContent>
                  {columns.map((column) => (
                    <SelectItem
                      key={column.id}
                      value={String(column.id)}
                      label={column.name}
                    />
                  ))}
                </SelectContent>
              </Select>
              <View className="flex-row gap-2">
                <Button
                  variant="outline"
                  className="flex-1"
                  disabled={pending || actionIndex === 0}
                  onPress={() =>
                    move(actionTask, actionTask.column, actionIndex - 1)
                  }
                >
                  <Icon as={ArrowUp} size={16} />
                  <Text>Move up</Text>
                </Button>
                <Button
                  variant="outline"
                  className="flex-1"
                  disabled={
                    pending || actionIndex === actionColumnTasks.length - 1
                  }
                  onPress={() =>
                    move(actionTask, actionTask.column, actionIndex + 1)
                  }
                >
                  <Icon as={ArrowDown} size={16} />
                  <Text>Move down</Text>
                </Button>
              </View>
              <Button
                variant="navy"
                onPress={() => {
                  setTaskActionsId(undefined);
                  openTask(actionTask);
                }}
              >
                <Text>Open details</Text>
              </Button>
              <ConfirmAction
                title="Delete task?"
                description={`Delete "${actionTask.title}" and its subtasks?`}
                onConfirm={async () => {
                  await deleteTask.mutateAsync({
                    columnId: actionTask.column,
                    taskId: actionTask.id,
                  });
                  setTaskActionsId(undefined);
                }}
              >
                Delete task
              </ConfirmAction>
            </>
          ) : null}
        </DialogContent>
      </Dialog>

      <FilterSheet
        open={filtersOpen}
        onOpenChange={setFiltersOpen}
        title="Filter tasks"
        activeCount={activeFilterCount}
        onReset={() => {
          setCategory("all");
          setPriority("all");
          setAssignee("all");
          setSelectedTag("all");
          setMeOnly(false);
          setSearch("");
        }}
        resetLabel="Clear filters"
        applyLabel="Apply filters"
      >
        <FilterChipGroup
          label="Status category"
          value={category}
          options={BOARD_CATEGORIES.map((label, index) => ({
            value: String(index),
            label,
          }))}
          onChange={setCategory}
        />
        <FilterChipGroup
          label="Priority"
          value={priority}
          options={[
            { value: "urgent", label: "Urgent" },
            { value: "high", label: "High" },
            { value: "low", label: "Low" },
          ]}
          onChange={setPriority}
        />
        {boardTagOptions.length > 0 ? (
          <FilterChipGroup
            label="Tag"
            value={selectedTag}
            options={boardTagOptions}
            onChange={setSelectedTag}
          />
        ) : (
          <View className="gap-1.5">
            <Text className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              Tag
            </Text>
            <Text className="text-xs text-muted-foreground">
              {boardTagsQuery.isLoading
                ? "Loading board tags..."
                : "No tags added to this board yet."}
            </Text>
          </View>
        )}
        <FilterSelect
          label="Assignee"
          accessibilityLabel="Assignee"
          value={assignee}
          options={members.map((member) => ({
            value: String(member.id),
            label: member.user.full_name,
          }))}
          onChange={(value) => {
            setAssignee(value);
            setMeOnly(false);
          }}
        />
      </FilterSheet>

      <Dialog open={activityOpen} onOpenChange={setActivityOpen}>
        <DialogContent variant="sheet" className="gap-3 px-5 pb-5 pt-2.5">
          <View className="mx-auto h-1 w-10 rounded-full bg-border" />
          <DialogHeader className="pr-10 text-left">
            <DialogTitle className="text-lg font-bold tracking-tight">
              Board activity
            </DialogTitle>
          </DialogHeader>
          <SheetScrollView
            nestedScrollEnabled
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            contentContainerClassName="gap-3 py-1"
            {...activityScroll.scrollViewProps}
          >
            <View onStartShouldSetResponder={() => true} className="gap-3">
              <ApiFeedback
                error={activity.error}
                loading={activity.isLoading}
                skeletonVariant="compact"
              />
              <ActivityGroupList
                items={
                  activity.data?.pages.flatMap((page) => page.results) ?? []
                }
                showEmpty={!activity.isLoading && !activity.isError}
              />
              <LoadMore {...activity} />
            </View>
          </SheetScrollView>
        </DialogContent>
      </Dialog>

      <Dialog open={membersOpen} onOpenChange={setMembersOpen}>
        <DialogContent variant="sheet" className="gap-0 px-5 pb-5 pt-2.5">
          <View className="mx-auto mb-3 h-1 w-10 rounded-full bg-border" />
          <DialogHeader className="border-b border-border/70 pb-3.5 pr-10 text-left">
            <View className="flex-row items-center gap-3">
              <View className="size-10 items-center justify-center rounded-2xl bg-brand-navy">
                <Icon as={Users} size={18} className="text-white" />
              </View>
              <View className="flex-1 gap-1">
                <DialogTitle className="text-lg font-bold tracking-tight text-foreground">
                  Members & access
                </DialogTitle>
                <View className="flex-row flex-wrap items-center gap-1.5">
                  <View
                    className={cn(
                      "flex-row items-center gap-1 rounded-full border px-2 py-0.5",
                      board?.visibility === "sbu"
                        ? "border-pastel-info-border bg-pastel-info"
                        : "border-planning/30 bg-pastel-planning",
                    )}
                  >
                    <Icon
                      as={board?.visibility === "sbu" ? Globe : Lock}
                      size={11}
                      className={
                        board?.visibility === "sbu"
                          ? "text-primary"
                          : "text-planning"
                      }
                    />
                    <Text
                      className={cn(
                        "text-xs font-semibold",
                        board?.visibility === "sbu"
                          ? "text-primary"
                          : "text-planning",
                      )}
                    >
                      {board?.visibility === "sbu"
                        ? "Public within SBU"
                        : "Private board"}
                    </Text>
                  </View>
                  <View className="rounded-full bg-secondary px-2 py-0.5">
                    <Text className="text-xs font-semibold text-muted-foreground">
                      {members.length}{" "}
                      {members.length === 1 ? "member" : "members"}
                    </Text>
                  </View>
                </View>
              </View>
            </View>
          </DialogHeader>
          <SheetScrollView
            nestedScrollEnabled
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            contentContainerClassName="gap-3.5 py-3.5"
          >
            <View
              onStartShouldSetResponder={() => true}
              className="gap-3.5"
            >
              <View className="overflow-hidden rounded-2xl border border-border/70 bg-card">
                <View className="flex-row items-center justify-between border-b border-border/60 bg-secondary/45 px-3.5 py-2.5">
                  <Text className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    Team members
                  </Text>
                  <Text className="text-xs font-semibold text-muted-foreground">
                    {members.length} total
                  </Text>
                </View>
                {members.map((member, index) => (
                  <MemberAccessRow
                    key={member.id}
                    member={member}
                    isCurrentUser={
                      Boolean(authEmail) &&
                      member.user.email?.toLowerCase() ===
                        authEmail.toLowerCase()
                    }
                    showDivider={index > 0}
                  />
                ))}
              </View>

              {board?.my_role === "owner" ? (
                <View className="gap-3 rounded-2xl border border-warning/30 bg-pastel-warning/40 p-3.5">
                  <View className="flex-row items-center gap-2.5">
                    <View className="size-8 items-center justify-center rounded-xl bg-pastel-warning">
                      <Icon
                        as={ArrowRightLeft}
                        size={15}
                        className="text-warning"
                      />
                    </View>
                    <View className="flex-1">
                      <Text className="text-sm font-bold text-foreground">
                        Transfer ownership
                      </Text>
                      <Text className="text-xs text-muted-foreground">
                        Hand over full board control to another member
                      </Text>
                    </View>
                  </View>

                  {members.some((member) => member.role !== "owner") ? (
                    <>
                      <Select
                        onValueChange={(option) =>
                          setTransferTo(Number(option?.value))
                        }
                      >
                        <SelectTrigger className="h-11 rounded-xl border-border/80 bg-background">
                          <SelectValue placeholder="Choose new owner" />
                        </SelectTrigger>
                        <SelectContent>
                          {members
                            .filter((member) => member.role !== "owner")
                            .map((member) => (
                              <SelectItem
                                key={member.id}
                                value={String(member.user.id)}
                                label={member.user.full_name}
                              />
                            ))}
                        </SelectContent>
                      </Select>

                      <View className="gap-1.5">
                        <Text className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                          After transfer
                        </Text>
                        <View className="flex-row gap-1 rounded-xl border border-border/70 bg-background/90 p-1">
                          <Button
                            key={`stay-${transferMode === "stay_admin" ? "on" : "off"}`}
                            variant="ghost"
                            size="sm"
                            className={cn(
                              "h-9 flex-1 rounded-lg",
                              transferMode === "stay_admin" && "bg-brand-navy",
                            )}
                            onPress={() => setTransferMode("stay_admin")}
                          >
                            <Text
                              className={cn(
                                "text-xs font-semibold",
                                transferMode === "stay_admin"
                                  ? "text-white"
                                  : "text-muted-foreground",
                              )}
                            >
                              Stay as admin
                            </Text>
                          </Button>
                          <Button
                            key={`leave-${transferMode === "leave" ? "on" : "off"}`}
                            variant="ghost"
                            size="sm"
                            className={cn(
                              "h-9 flex-1 rounded-lg",
                              transferMode === "leave" && "bg-destructive",
                            )}
                            onPress={() => setTransferMode("leave")}
                          >
                            <Text
                              className={cn(
                                "text-xs font-semibold",
                                transferMode === "leave"
                                  ? "text-destructive-foreground"
                                  : "text-muted-foreground",
                              )}
                            >
                              Leave board
                            </Text>
                          </Button>
                        </View>
                      </View>

                      {transferTo ? (
                        <ConfirmAction
                          title="Transfer board ownership?"
                          description="The selected member will become the owner."
                          triggerVariant="outline"
                          triggerSize="default"
                          triggerClassName="h-11 rounded-xl border-0 bg-brand-navy"
                          triggerTextClassName="font-semibold text-white"
                          onConfirm={async () => {
                            await transfer.mutateAsync({
                              new_owner: transferTo,
                              mode: transferMode,
                            });
                            setMembersOpen(false);
                            if (transferMode === "leave") router.back();
                          }}
                        >
                          Transfer ownership
                        </ConfirmAction>
                      ) : null}
                    </>
                  ) : (
                    <View className="rounded-xl border border-border/60 bg-background/80 px-3 py-2.5">
                      <Text className="text-xs text-muted-foreground">
                        Add another member to this board before transferring
                        ownership.
                      </Text>
                    </View>
                  )}
                </View>
              ) : null}

              {canManage && permissions.can("pms.delete_board") ? (
                <View className="gap-3 rounded-2xl border border-destructive/25 bg-destructive/10 p-3.5">
                  <View className="flex-row items-center gap-2.5">
                    <View className="size-8 items-center justify-center rounded-xl bg-destructive/15">
                      <Icon
                        as={Trash2}
                        size={15}
                        className="text-destructive"
                      />
                    </View>
                    <View className="flex-1">
                      <Text className="text-sm font-bold text-destructive">
                        Danger zone
                      </Text>
                      <Text className="text-xs text-muted-foreground">
                        Permanently deletes this board, its columns, and all
                        tasks
                      </Text>
                    </View>
                  </View>
                  <ConfirmAction
                    title="Delete board?"
                    description="This permanently deletes the board, its columns and tasks."
                    triggerVariant="destructive"
                    triggerSize="default"
                    triggerClassName="h-11 rounded-xl"
                    triggerTextClassName="font-semibold text-destructive-foreground"
                    onConfirm={async () => {
                      await deleteBoard.mutateAsync(boardId);
                      setMembersOpen(false);
                      router.back();
                    }}
                  >
                    Delete board
                  </ConfirmAction>
                </View>
              ) : null}
            </View>
          </SheetScrollView>
        </DialogContent>
      </Dialog>

      {createColumn !== undefined ? (
        <BoardTaskForm
          unitId={unitId}
          boardId={boardId}
          columns={columns}
          members={members}
          initialColumn={createColumn ?? undefined}
          onClose={() => setCreateColumn(undefined)}
        />
      ) : null}
    </View>
  );
}

function roleBadgeMeta(role: BoardRole) {
  switch (role) {
    case "owner":
      return {
        label: "Owner",
        icon: Crown,
        badge: "border-warning/35 bg-pastel-warning",
        text: "text-warning",
      };
    case "admin":
      return {
        label: "Admin",
        icon: ShieldCheck,
        badge: "border-pastel-info-border bg-pastel-info",
        text: "text-primary",
      };
    case "editor":
      return {
        label: "Editor",
        icon: Pencil,
        badge: "border-success/30 bg-pastel-success",
        text: "text-success",
      };
    default:
      return {
        label: "Viewer",
        icon: Eye,
        badge: "border-border bg-secondary",
        text: "text-muted-foreground",
      };
  }
}

function MemberAccessRow({
  member,
  isCurrentUser,
  showDivider,
}: {
  member: BoardMember;
  isCurrentUser: boolean;
  showDivider: boolean;
}) {
  const roleMeta = roleBadgeMeta(member.role);
  return (
    <View
      className={cn(
        "flex-row items-center gap-3 px-3.5 py-3",
        showDivider && "border-t border-border/60",
      )}
    >
      <BoardAvatars people={[member.user]} />
      <View className="min-w-0 flex-1 gap-0.5">
        <View className="flex-row items-center gap-1.5">
          <Text
            numberOfLines={1}
            className="shrink text-sm font-semibold text-foreground"
          >
            {member.user.full_name}
          </Text>
          {isCurrentUser ? (
            <View className="rounded-md bg-pastel-info px-1.5 py-0.5">
              <Text className="text-xs font-bold text-primary">
                You
              </Text>
            </View>
          ) : null}
        </View>
        {member.user.email ? (
          <Text
            numberOfLines={1}
            className="text-xs text-muted-foreground"
          >
            {member.user.email}
          </Text>
        ) : null}
      </View>
      <View
        className={cn(
          "flex-row items-center gap-1 rounded-full border px-2.5 py-1",
          roleMeta.badge,
        )}
      >
        <Icon as={roleMeta.icon} size={11} className={roleMeta.text} />
        <Text className={cn("text-xs font-semibold", roleMeta.text)}>
          {roleMeta.label}
        </Text>
      </View>
    </View>
  );
}
