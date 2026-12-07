import { router, useLocalSearchParams } from "expo-router";
import { StatusBar } from "expo-status-bar";
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  History,
  Ellipsis,
  Kanban,
  List,
  Plus,
  Search,
  SlidersHorizontal,
  Star,
  Users,
} from "lucide-react-native";
import { useState } from "react";
import {
  FlatList,
  RefreshControl,
  ScrollView,
  SectionList,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ApiFeedback, LoadMore } from "@/components/ui/api-feedback";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmAction } from "@/components/ui/confirm-action";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
import { BoardSettings } from "@/features/boards/board-settings";
import {
  BoardAvatars,
  BoardPriorityBadge,
  BoardTaskMeta,
} from "@/features/boards/board-ui";
import {
  canEditBoardTasks,
  canManageBoard,
  doneRuleProblem,
  BOARD_CATEGORIES,
  DONE_COLUMN_CATEGORY,
} from "@/features/boards/permissions";
import {
  useBoardActivity,
  useBoardFavorite,
  useBoardPermissions,
  useTransferBoard,
} from "@/features/boards/queries";
import { BoardTaskForm } from "@/features/boards/task-form";
import {
  useBoardColumns,
  useBoardDetail,
  useBoardTasks,
  useDeleteBoard,
  useDeleteBoardTask,
  useUpdateBoardTask,
} from "@/lib/api/hooks/use-boards-blockers";
import { useCurrentEmployee } from "@/lib/api/hooks/use-business-units";
import type { BoardTask } from "@/lib/api/types";
import { useAuthStore } from "@/store/use-auth-store";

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
  const boardQuery = useBoardDetail(unitId, boardId);
  const columnsQuery = useBoardColumns(unitId, boardId);
  const tasksQuery = useBoardTasks(unitId, boardId);
  const permissions = useBoardPermissions(unitId);
  const me = useCurrentEmployee();
  const update = useUpdateBoardTask(unitId, boardId);
  const deleteTask = useDeleteBoardTask(unitId, boardId);
  const deleteBoard = useDeleteBoard(unitId);
  const favorite = useBoardFavorite(unitId);
  const transfer = useTransferBoard(unitId, boardId);
  const [view, setView] = useState<"board" | "list">("board");
  const [search, setSearch] = useState("");
  const [meOnly, setMeOnly] = useState(false);
  const [priority, setPriority] = useState("all");
  const [category, setCategory] = useState("all");
  const [assignee, setAssignee] = useState("all");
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
  const [width, setWidth] = useState(360);
  const activity = useBoardActivity(unitId, boardId, activityOpen);
  const board = boardQuery.data;
  const columns = [...(columnsQuery.data ?? board?.columns ?? [])].sort(
    (a, b) => a.position - b.position,
  );
  const tasks = [...(tasksQuery.data ?? [])].sort(
    (a, b) => a.position - b.position,
  );
  const members = board?.members ?? [];
  const canEdit = canEditBoardTasks(board?.my_role);
  const canManage = canManageBoard(board?.my_role);
  const myEmail = me.data?.email?.trim().toLowerCase();
  const myMembership = myEmail
    ? members.find(
        (member) => member.user.email?.trim().toLowerCase() === myEmail,
      )?.id
    : undefined;
  const visible = tasks.filter(
    (task) =>
      !task.parent &&
      task.title.toLowerCase().includes(search.trim().toLowerCase()) &&
      (priority === "all" ||
        (task.priority === "normal" ? "low" : task.priority) === priority) &&
      (category === "all" ||
        columns.find((column) => column.id === task.column)?.category ===
          Number(category)) &&
      (!meOnly ||
        (myMembership !== undefined &&
          task.assignee_ids.includes(myMembership))) &&
      (meOnly ||
        assignee === "all" ||
        task.assignee_ids.includes(Number(assignee))),
  );
  const done = tasks.filter(
    (task) =>
      !task.parent &&
      columns.find((column) => column.id === task.column)?.category ===
        DONE_COLUMN_CATEGORY,
  ).length;
  const columnWidth = Math.min(320, Math.max(250, width - 48));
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
    const problem =
      task.column !== target
        ? doneRuleProblem(
            columns.find((column) => column.id === target),
            task,
          )
        : null;
    if (problem) {
      setActionError(new Error(problem));
      return;
    }
    setActionError(undefined);
    update.mutate(
      {
        columnId: task.column,
        taskId: task.id,
        input: { column: target, position },
      },
      { onError: setActionError },
    );
  }
  function taskCard(task: BoardTask) {
    const column = columns.find((column) => column.id === task.column);
    const overdue = Boolean(
      task.due_date &&
      task.due_date < new Date().toLocaleDateString("en-CA") &&
      column?.category !== DONE_COLUMN_CATEGORY,
    );
    return (
      <Card
        key={task.id}
        className="gap-0 rounded-2xl border-border/70 py-0 shadow-none"
      >
        <View className="flex-row items-center gap-2 pl-3.5 pr-1 pt-1.5">
          <Text className="flex-1 text-[10px] font-medium text-muted-foreground">
            #{task.id}
          </Text>
          <BoardPriorityBadge priority={task.priority} />
          {canEdit ? (
            <Button
              variant="ghost"
              size="icon"
              className="size-10"
              accessibilityLabel={`Actions for ${task.title}`}
              onPress={() => {
                setTaskActionsId(task.id);
                setActionError(undefined);
              }}
            >
              <Icon as={Ellipsis} size={18} />
            </Button>
          ) : null}
        </View>
        <Button
          variant="ghost"
          className="h-auto flex-col items-stretch gap-3 rounded-2xl p-3.5"
          onPress={() => openTask(task)}
          accessibilityLabel={`Open task ${task.title}`}
        >
          <Text className="text-sm font-semibold leading-5">{task.title}</Text>
          <BoardTaskMeta
            due={task.due_date}
            overdue={overdue}
            minutes={task.tracked_time}
            subtasks={task.subtask_count}
          />
          <BoardAvatars
            people={members
              .filter((member) => task.assignee_ids.includes(member.id))
              .map((member) => ({ ...member.user, id: member.id }))}
          />
        </Button>
      </Card>
    );
  }
  return (
    <View className="flex-1 bg-muted">
      <StatusBar style="light" />
      <View className="mx-auto w-full max-w-2xl flex-1 bg-brand-navy">
        <SafeAreaView
          edges={["top"]}
          className="flex-row items-center gap-2 px-4 py-3"
        >
          <Button
            variant="ghost"
            size="icon"
            className="size-10 rounded-full bg-white/10"
            accessibilityLabel="Go back"
            onPress={() => router.back()}
          >
            <Icon as={ArrowLeft} size={20} className="text-white" />
          </Button>
          <View className="flex-1 gap-0.5">
            <Text numberOfLines={1} className="text-base font-bold text-white">
              {board?.name ?? "Board"}
            </Text>
            <Text className="text-[11px] text-blue-200">
              {done} completed · {tasks.filter((task) => !task.parent).length}{" "}
              tasks
            </Text>
          </View>
          <Button
            variant="ghost"
            size="icon"
            className="size-10 rounded-full bg-white/10"
            accessibilityLabel="Board activity"
            onPress={() => setActivityOpen(true)}
          >
            <Icon as={History} size={18} className="text-white" />
          </Button>
          {board && canManage && permissions.can("pms.change_board") ? (
            <BoardSettings unitId={unitId} board={board} />
          ) : null}
        </SafeAreaView>
        <View
          className="flex-1 overflow-hidden rounded-t-3xl bg-background"
          onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
        >
          <View className="gap-3 border-b border-border/60 px-4 py-4">
            <View className="flex-row items-center gap-2">
              <View className="flex-row rounded-xl bg-muted p-1">
                {(
                  [
                    { value: "board", icon: Kanban, label: "Board" },
                    { value: "list", icon: List, label: "List" },
                  ] as const
                ).map((entry) => (
                  <Button
                    key={entry.value}
                    variant={view === entry.value ? "outline" : "ghost"}
                    className="h-9 gap-1.5 rounded-lg px-3"
                    accessibilityState={{ selected: view === entry.value }}
                    onPress={() => setView(entry.value)}
                  >
                    <Icon as={entry.icon} size={15} />
                    <Text className="text-xs">{entry.label}</Text>
                  </Button>
                ))}
              </View>
              <View className="flex-1" />
              <Button
                variant={meOnly ? "secondary" : "ghost"}
                size="sm"
                className="h-11 rounded-xl"
                disabled={me.isLoading}
                accessibilityState={{ selected: meOnly }}
                onPress={() => setMeOnly(!meOnly)}
              >
                <Text>Me</Text>
              </Button>
              <Button
                variant="ghost"
                size="icon"
                className="size-11"
                accessibilityLabel="Board members"
                onPress={() => setMembersOpen(true)}
              >
                <Icon as={Users} size={18} />
              </Button>
              {board ? (
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-11"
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
                    size={18}
                    className={
                      board.is_favorite
                        ? "text-warning"
                        : "text-muted-foreground"
                    }
                    fill={board.is_favorite ? "#f59e0b" : "none"}
                  />
                </Button>
              ) : null}
            </View>
            <View className="flex-row items-center gap-2">
              <View className="h-11 flex-1 flex-row items-center gap-2 rounded-xl border border-input px-3">
                <Icon as={Search} size={16} className="text-muted-foreground" />
                <Input
                  accessibilityLabel="Search tasks"
                  placeholder="Search tasks..."
                  value={search}
                  onChangeText={setSearch}
                  className="h-full flex-1 border-0 bg-transparent px-0 shadow-none"
                />
              </View>
              <Button
                variant="outline"
                size="icon"
                className="size-11 rounded-xl"
                accessibilityLabel="Task filters"
                onPress={() => setFiltersOpen(true)}
              >
                <Icon as={SlidersHorizontal} size={17} />
              </Button>
              {canEdit ? (
                <Button
                  variant="navy"
                  size="icon"
                  className="size-11 rounded-xl"
                  accessibilityLabel="Add board task"
                  onPress={() => setCreateColumn(null)}
                >
                  <Icon as={Plus} size={20} className="text-white" />
                </Button>
              ) : null}
            </View>
            <ApiFeedback
              loading={boardQuery.isLoading || tasksQuery.isLoading}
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
          {view === "board" ? (
            <FlatList
              horizontal
              data={columns}
              keyExtractor={(column) => String(column.id)}
              snapToInterval={columnWidth + 12}
              decelerationRate="fast"
              contentContainerClassName="gap-3 px-4 py-4"
              showsHorizontalScrollIndicator={false}
              renderItem={({ item: column }) => (
                <View
                  style={{ width: columnWidth }}
                  className="flex-1 rounded-2xl border border-border/50 bg-muted/50"
                >
                  <View className="flex-row items-center gap-2 border-b border-border/40 p-3">
                    <View
                      className="size-2.5 rounded-full"
                      style={{ backgroundColor: column.color }}
                    />
                    <Text
                      className="flex-1 text-sm font-semibold"
                      numberOfLines={1}
                    >
                      {column.name}
                    </Text>
                    <Text className="text-xs text-muted-foreground">
                      {
                        visible.filter((task) => task.column === column.id)
                          .length
                      }
                    </Text>
                    {canEdit ? (
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-10"
                        accessibilityLabel={`Add task to ${column.name}`}
                        onPress={() => setCreateColumn(column.id)}
                      >
                        <Icon as={Plus} size={17} />
                      </Button>
                    ) : null}
                  </View>
                  <FlatList
                    data={visible.filter((task) => task.column === column.id)}
                    keyExtractor={(task) => String(task.id)}
                    contentContainerClassName="gap-3 p-3 pb-6"
                    renderItem={({ item }) => taskCard(item)}
                    refreshControl={
                      <RefreshControl
                        refreshing={tasksQuery.isRefetching}
                        onRefresh={refresh}
                      />
                    }
                    ListEmptyComponent={
                      <Text className="px-2 py-8 text-center text-xs leading-5 text-muted-foreground">
                        No tasks here
                        {search ||
                        category !== "all" ||
                        priority !== "all" ||
                        meOnly ||
                        assignee !== "all"
                          ? " match your filters."
                          : ". Add a task to get started."}
                      </Text>
                    }
                  />
                </View>
              )}
            />
          ) : (
            <SectionList
              sections={columns.map((column) => ({
                ...column,
                data: visible.filter((task) => task.column === column.id),
              }))}
              keyExtractor={(task) => String(task.id)}
              contentContainerClassName="gap-3 p-4 pb-8"
              stickySectionHeadersEnabled={false}
              refreshControl={
                <RefreshControl
                  refreshing={tasksQuery.isRefetching}
                  onRefresh={refresh}
                />
              }
              renderItem={({ item }) => taskCard(item)}
              renderSectionHeader={({ section: column }) => (
                <View className="flex-row items-center gap-2 py-2">
                  <View
                    style={{ backgroundColor: column.color }}
                    className="size-2.5 rounded-full"
                  />
                  <Text className="flex-1 font-semibold">{column.name}</Text>
                  <Text className="text-xs text-muted-foreground">
                    {column.data.length}
                  </Text>
                  {canEdit ? (
                    <Button
                      variant="ghost"
                      size="icon"
                      accessibilityLabel={`Add task to ${column.name}`}
                      onPress={() => setCreateColumn(column.id)}
                    >
                      <Icon as={Plus} size={17} />
                    </Button>
                  ) : null}
                </View>
              )}
              renderSectionFooter={({ section }) =>
                !section.data.length ? (
                  <Text className="p-3 text-xs text-muted-foreground">
                    No matching tasks
                  </Text>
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
      <Dialog open={filtersOpen} onOpenChange={setFiltersOpen}>
        <DialogContent className="rounded-3xl">
          <DialogHeader>
            <DialogTitle>Filter tasks</DialogTitle>
          </DialogHeader>
          {[
            {
              label: "Status category",
              value: category,
              set: setCategory,
              options: BOARD_CATEGORIES.map((label, index) => ({
                value: String(index),
                label,
              })),
            },
            {
              label: "Priority",
              value: priority,
              set: setPriority,
              options: ["urgent", "high", "low"].map((value) => ({
                value,
                label: value,
              })),
            },
            {
              label: "Assignee",
              value: assignee,
              set: setAssignee,
              options: members.map((member) => ({
                value: String(member.id),
                label: member.user.full_name,
              })),
            },
          ].map((filter) => (
            <View key={filter.label} className="gap-1.5">
              <Text className="text-xs font-semibold">{filter.label}</Text>
              <Select
                value={{
                  value: filter.value,
                  label:
                    filter.options.find(
                      (option) => option.value === filter.value,
                    )?.label ?? "All",
                }}
                onValueChange={(option) => {
                  if (option) {
                    filter.set(option.value);
                    if (filter.label === "Assignee") setMeOnly(false);
                  }
                }}
              >
                <SelectTrigger accessibilityLabel={filter.label}>
                  <SelectValue placeholder="All" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all" label="All" />
                  {filter.options.map((option) => (
                    <SelectItem key={option.value} {...option} />
                  ))}
                </SelectContent>
              </Select>
            </View>
          ))}
          <Button
            variant="outline"
            onPress={() => {
              setCategory("all");
              setPriority("all");
              setAssignee("all");
              setMeOnly(false);
              setSearch("");
            }}
          >
            <Text>Clear filters</Text>
          </Button>
          <Button variant="navy" onPress={() => setFiltersOpen(false)}>
            <Text>Apply filters</Text>
          </Button>
        </DialogContent>
      </Dialog>
      <Dialog open={activityOpen} onOpenChange={setActivityOpen}>
        <DialogContent className="max-h-[85%] rounded-3xl">
          <DialogHeader>
            <DialogTitle>Board activity</DialogTitle>
          </DialogHeader>
          <ScrollView contentContainerClassName="gap-3">
            <ApiFeedback error={activity.error} loading={activity.isLoading} />
            {activity.data?.pages
              .flatMap((page) => page.results)
              .map((entry) => (
                <View
                  key={entry.id}
                  className="gap-1 rounded-xl bg-muted/50 p-3"
                >
                  <Text className="text-xs font-semibold">
                    {entry.actor?.full_name ?? entry.actor?.name ?? "Member"}
                  </Text>
                  <Text className="text-sm">
                    {entry.description ??
                      entry.message ??
                      entry.action ??
                      "Updated"}
                  </Text>
                </View>
              ))}
            <LoadMore {...activity} />
          </ScrollView>
        </DialogContent>
      </Dialog>
      <Dialog open={membersOpen} onOpenChange={setMembersOpen}>
        <DialogContent className="max-h-[85%] rounded-3xl">
          <DialogHeader>
            <DialogTitle>Members & access</DialogTitle>
          </DialogHeader>
          <ScrollView contentContainerClassName="gap-3">
            <Text className="text-xs text-muted-foreground">
              {board?.visibility === "sbu"
                ? "Public within SBU"
                : "Private board"}
            </Text>
            {members.map((member) => (
              <View
                key={member.id}
                className="flex-row items-center gap-3 rounded-xl bg-muted/40 p-3"
              >
                <BoardAvatars people={[member.user]} />
                <Text className="flex-1 text-sm font-medium">
                  {member.user.full_name}
                </Text>
                <Text className="text-xs capitalize text-muted-foreground">
                  {member.role}
                </Text>
              </View>
            ))}
            {board?.my_role === "owner" ? (
              <View className="gap-3 border-t border-border pt-4">
                <Text className="font-semibold">Transfer ownership</Text>
                <Select
                  onValueChange={(option) =>
                    setTransferTo(Number(option?.value))
                  }
                >
                  <SelectTrigger>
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
                <Button
                  variant="outline"
                  onPress={() =>
                    setTransferMode(
                      transferMode === "stay_admin" ? "leave" : "stay_admin",
                    )
                  }
                >
                  <Text>
                    {transferMode === "stay_admin"
                      ? "Stay as admin"
                      : "Leave board after transfer"}
                  </Text>
                </Button>
                {transferTo ? (
                  <ConfirmAction
                    title="Transfer board ownership?"
                    description="The selected member will become the owner."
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
              </View>
            ) : null}
            {canManage && permissions.can("pms.delete_board") ? (
              <ConfirmAction
                title="Delete board?"
                description="This permanently deletes the board, its columns and tasks."
                onConfirm={async () => {
                  await deleteBoard.mutateAsync(boardId);
                  setMembersOpen(false);
                  router.back();
                }}
              >
                Delete board
              </ConfirmAction>
            ) : null}
          </ScrollView>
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
