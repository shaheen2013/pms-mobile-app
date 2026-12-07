import { router, useLocalSearchParams } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { ArrowLeft, FileText, PencilLine, Star } from "lucide-react-native";
import { useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ApiFeedback, LoadMore } from "@/components/ui/api-feedback";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmAction } from "@/components/ui/confirm-action";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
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
  BoardPriorityBadge,
  BoardTaskMeta,
} from "@/features/boards/board-ui";
import {
  canEditBoardTasks,
  canManageBoard,
  DONE_COLUMN_CATEGORY,
  doneRuleProblem,
} from "@/features/boards/permissions";
import { useBoardFavorite } from "@/features/boards/queries";
import {
  ScrollLoadMoreProvider,
  useInfiniteScroll,
  useScrollLoadMoreContainer,
} from "@/hooks/use-infinite-scroll";
import { BoardSubtasks } from "@/features/boards/subtasks";
import { BoardTaskComments } from "@/features/boards/task-comments";
import { BoardTaskProperties } from "@/features/boards/task-properties";
import { messageText } from "@/lib/api/communication";
import {
  useBoardColumns,
  useBoardDetail,
  useBoardTaskActivity,
  useBoardTaskDetail,
  useDeleteBoardTask,
  useUpdateBoardTask,
} from "@/lib/api/hooks/use-boards-blockers";
import { useAuthStore } from "@/store/use-auth-store";

export default function BoardTaskDetailScreen() {
  const params = useLocalSearchParams<{
    boardId?: string;
    taskId?: string;
    columnId?: string;
    unitId?: string;
  }>();
  const workspace = useAuthStore((state) => state.selectedWorkspace);
  const unitId = Number(params.unitId ?? workspace.id);
  return (
    <BoardTaskContent
      key={`${unitId}:${params.boardId}:${params.taskId}`}
      unitId={unitId}
      boardId={Number(params.boardId)}
      taskId={Number(params.taskId)}
      columnId={Number(params.columnId)}
    />
  );
}

function BoardTaskContent({
  unitId,
  boardId,
  columnId,
  taskId,
}: {
  unitId: number;
  boardId: number;
  columnId: number;
  taskId: number;
}) {
  const board = useBoardDetail(unitId, boardId);
  const query = useBoardTaskDetail(unitId, boardId, columnId, taskId);
  const columnsQuery = useBoardColumns(unitId, boardId);
  const activity = useBoardTaskActivity(unitId, boardId, columnId, taskId);
  const update = useUpdateBoardTask(unitId, boardId);
  const remove = useDeleteBoardTask(unitId, boardId);
  const favorite = useBoardFavorite(unitId);
  const [tab, setTab] = useState("details");
  const [editingDetails, setEditingDetails] = useState(false);
  const [title, setTitle] = useState<string>();
  const [description, setDescription] = useState<string>();
  const [error, setError] = useState<unknown>();
  const scrollContainer = useScrollLoadMoreContainer();
  const activityInfinite = useInfiniteScroll(activity, {
    enabled: tab === "activity",
  });
  const task = query.data;
  const canEdit = canEditBoardTasks(board.data?.my_role);
  const canManage = canManageBoard(board.data?.my_role);
  const columns = columnsQuery.data ?? board.data?.columns ?? [];
  async function save() {
    if (!task) return;
    const value = title?.trim() ?? task.title;
    if (!value) {
      setError(new Error("Enter a task title."));
      return;
    }
    setError(undefined);
    try {
      await update.mutateAsync({
        columnId: task.column,
        taskId: task.id,
        input: { title: value, description: description ?? task.description },
      });
      setTitle(undefined);
      setDescription(undefined);
      setEditingDetails(false);
    } catch (err) {
      setError(err);
    }
  }
  const activeColumn = columns.find((column) => column.id === task?.column);
  const taskOverdue = Boolean(
    task?.due_date &&
      task.due_date < new Date().toLocaleDateString("en-CA") &&
      activeColumn?.category !== DONE_COLUMN_CATEGORY,
  );
  function refresh() {
    void query.refetch();
    void board.refetch();
    void activity.refetch();
  }
  return (
    <View className="flex-1 bg-muted">
      <StatusBar style="light" />
      <View className="mx-auto w-full max-w-2xl flex-1 bg-brand-navy">
        <SafeAreaView
          edges={["top"]}
          className="flex-row items-center gap-3 px-4 py-3"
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
            <Text className="text-base font-bold text-white" numberOfLines={1}>
              {task?.title ?? "Task"}
            </Text>
            <Text className="text-xs text-blue-200">
              {board.data?.name ?? "Board"}
              {task ? ` / #${task.id}` : ""}
            </Text>
          </View>
          {task ? (
            <Button
              variant="navyGhost"
              size="icon"
              className="size-10"
              accessibilityLabel={
                task.is_favorite ? "Unstar task" : "Star task"
              }
              disabled={favorite.isPending}
              onPress={() =>
                favorite.mutate({
                  content_type: "pms.boardtask",
                  target_id: task.id,
                  name: task.title,
                })
              }
            >
              <Icon
                as={Star}
                size={18}
                className="text-white"
                fill={task.is_favorite ? "#f59e0b" : "none"}
              />
            </Button>
          ) : null}
        </SafeAreaView>
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : "height"}
          className="flex-1 overflow-hidden rounded-t-3xl bg-background"
        >
          <ScrollLoadMoreProvider register={scrollContainer.register}>
            <ScrollView
              className="flex-1"
              keyboardShouldPersistTaps="handled"
              contentContainerClassName="gap-4 px-5 pb-12 pt-5"
              scrollEventThrottle={32}
              onScroll={(event) => {
                scrollContainer.handleScroll(event);
                activityInfinite.handleScroll(event);
              }}
              refreshControl={
                <RefreshControl
                  refreshing={query.isRefetching}
                  onRefresh={refresh}
                />
              }
            >
            <ApiFeedback
              error={
                error ??
                query.error ??
                board.error ??
                columnsQuery.error ??
                update.error ??
                favorite.error
              }
              loading={query.isLoading}
              skeletonVariant="detail"
              onRetry={refresh}
            />
            {task ? (
              <>
                <View className="gap-3">
                  <View className="flex-row items-start justify-between gap-2.5">
                    <Text
                      role="heading"
                      aria-level={1}
                      className="flex-1 text-xl font-bold leading-7 text-foreground"
                    >
                      {task.title}
                    </Text>
                    <BoardPriorityBadge priority={task.priority} />
                  </View>
                  <BoardTaskMeta
                    due={task.due_date}
                    overdue={taskOverdue}
                    minutes={task.tracked_time}
                    subtasks={task.subtask_count}
                  />
                  <Select
                    disabled={!canEdit || update.isPending}
                    value={{
                      value: String(task.column),
                      label: activeColumn?.name ?? "Status",
                    }}
                    onValueChange={(option) => {
                      if (!option || Number(option.value) === task.column)
                        return;
                      const target = Number(option.value);
                      const problem = doneRuleProblem(
                        columns.find((column) => column.id === target),
                        task,
                      );
                      if (problem) {
                        setError(new Error(problem));
                        return;
                      }
                      setError(undefined);
                      update.mutate(
                        {
                          columnId: task.column,
                          taskId: task.id,
                          input: { column: target },
                        },
                        {
                          onSuccess: () =>
                            router.setParams({ columnId: String(target) }),
                          onError: setError,
                        },
                      );
                    }}
                  >
                    <SelectTrigger
                      accessibilityLabel="Move card to column"
                      className="h-13 w-full rounded-xl border-border/80 bg-card px-3.5 shadow-none"
                    >
                      <View className="flex-row items-center gap-2.5">
                        <View
                          className="size-2.5 rounded-full"
                          style={{
                            backgroundColor: activeColumn?.color ?? "#64748b",
                          }}
                        />
                        <View className="gap-0.5">
                          <Text className="text-micro text-muted-foreground">
                            Status
                          </Text>
                          <SelectValue
                            placeholder="Status"
                            className="text-sm font-semibold"
                          />
                        </View>
                      </View>
                    </SelectTrigger>
                    <SelectContent className="rounded-xl">
                      {columns.map((column) => (
                        <SelectItem
                          key={column.id}
                          value={String(column.id)}
                          label={column.name}
                        />
                      ))}
                    </SelectContent>
                  </Select>
                </View>
                <Tabs value={tab} onValueChange={setTab}>
                  <TabsList className="h-11 w-full rounded-xl">
                    {["details", "comments", "activity"].map((value) => (
                      <TabsTrigger
                        key={value}
                        value={value}
                        className="flex-1 rounded-lg"
                      >
                        <Text className="text-xs capitalize">{value}</Text>
                      </TabsTrigger>
                    ))}
                  </TabsList>
                </Tabs>
                {tab === "details" ? (
                  <View className="gap-4">
                    <Card className="gap-3 rounded-2xl border-border/80 p-4 shadow-sm shadow-black/5">
                      <View className="flex-row items-center justify-between gap-2">
                        <View className="flex-row items-center gap-2.5">
                          <View className="size-8 items-center justify-center rounded-xl bg-primary/12">
                            <Icon
                              as={FileText}
                              size={15}
                              className="text-primary"
                            />
                          </View>
                          <Text className="text-sm font-semibold text-foreground">
                            Description
                          </Text>
                        </View>
                        {canEdit && !editingDetails ? (
                          <Button
                            variant="outline"
                            size="sm"
                            className="h-8 gap-1.5 rounded-full border-primary/25 bg-primary/8 px-3 shadow-none"
                            accessibilityLabel="Edit task details"
                            onPress={() => setEditingDetails(true)}
                          >
                            <Icon
                              as={PencilLine}
                              size={13}
                              className="text-primary"
                            />
                            <Text className="text-xs font-semibold text-primary">
                              Edit
                            </Text>
                          </Button>
                        ) : null}
                      </View>
                      {canEdit && editingDetails ? (
                        <View className="gap-3">
                          <View className="gap-1.5">
                            <Text className="text-xs font-semibold text-muted-foreground">
                              Title
                            </Text>
                            <Input
                              accessibilityLabel="Task title"
                              value={title ?? task.title}
                              onChangeText={setTitle}
                              placeholder="Title"
                              className="h-11 rounded-xl"
                            />
                          </View>
                          <View className="gap-1.5">
                            <Text className="text-xs font-semibold text-muted-foreground">
                              Description
                            </Text>
                            <Input
                              accessibilityLabel="Task description"
                              value={description ?? messageText(task.description)}
                              onChangeText={setDescription}
                              placeholder="Add task details..."
                              multiline
                              className="min-h-24 rounded-xl py-2.5"
                            />
                          </View>
                          <View className="flex-row gap-2.5">
                            <Button
                              variant="outline"
                              className="flex-1 rounded-xl"
                              disabled={update.isPending}
                              onPress={() => {
                                setTitle(undefined);
                                setDescription(undefined);
                                setEditingDetails(false);
                              }}
                            >
                              <Text>Cancel</Text>
                            </Button>
                            <Button
                              variant="navy"
                              className="flex-1 rounded-xl"
                              disabled={update.isPending}
                              onPress={() => void save()}
                            >
                              <Text>
                                {update.isPending
                                  ? "Saving..."
                                  : "Save changes"}
                              </Text>
                            </Button>
                          </View>
                        </View>
                      ) : (
                        <Pressable
                          accessibilityRole={canEdit ? "button" : undefined}
                          disabled={!canEdit}
                          className="rounded-xl border border-border/50 bg-muted/30 p-3.5 active:bg-muted/55"
                          onPress={() => {
                            if (canEdit) setEditingDetails(true);
                          }}
                        >
                          <Text
                            className={
                              messageText(task.description)
                                ? "text-sm leading-6 text-foreground"
                                : "text-sm italic leading-6 text-muted-foreground"
                            }
                          >
                            {messageText(task.description) ||
                              (canEdit
                                ? "No description yet. Tap to add details..."
                                : "No description yet.")}
                          </Text>
                        </Pressable>
                      )}
                    </Card>
                    <BoardTaskProperties
                      key={`${task.id}:${task.column}:${task.updated_at ?? ""}`}
                      unitId={unitId}
                      boardId={boardId}
                      task={task}
                      members={board.data?.members ?? []}
                      canEdit={canEdit}
                      canManage={canManage}
                      doneColumn={
                        columns.find((column) => column.id === task.column)
                          ?.category === 3
                      }
                    />
                    <BoardSubtasks
                      key={`${task.id}:${task.column}`}
                      unitId={unitId}
                      boardId={boardId}
                      task={task}
                      canEdit={canEdit}
                    />
                    {canEdit ? (
                      <ConfirmAction
                        title="Delete task?"
                        description="This also deletes the task's subtasks."
                        triggerVariant="outline"
                        triggerSize="default"
                        triggerClassName="h-11 rounded-xl border-destructive/30 bg-destructive/5 shadow-none"
                        triggerTextClassName="font-semibold text-destructive"
                        onConfirm={async () => {
                          await remove.mutateAsync({
                            columnId: task.column,
                            taskId: task.id,
                          });
                          router.back();
                        }}
                      >
                        Delete task
                      </ConfirmAction>
                    ) : null}
                  </View>
                ) : null}
                {tab === "comments" ? (
                  <BoardTaskComments
                    key={`${task.id}:${task.column}`}
                    unitId={unitId}
                    boardId={boardId}
                    columnId={task.column}
                    taskId={task.id}
                    canEdit={canEdit}
                    canManage={canManage}
                  />
                ) : null}
                {tab === "activity" ? (
                  <View className="gap-3">
                    <ApiFeedback
                      loading={activity.isLoading}
                      skeletonVariant="compact"
                      error={activity.error}
                    />
                    {activity.data?.pages
                      .flatMap((page) => page.results)
                      .map((entry) => {
                        const text = (
                          entry.description ??
                          entry.message ??
                          entry.action ??
                          "Updated"
                        ).replace(/\*\*/g, "");
                        return (
                          <Card
                            key={entry.id}
                            className="gap-1.5 rounded-2xl border-border/80 p-4 shadow-sm shadow-black/5"
                          >
                            <View className="flex-row items-center justify-between gap-2">
                              <Badge
                                variant="secondary"
                                className="rounded-full px-2.5 py-0.5"
                              >
                                <Text className="text-caption font-semibold text-primary">
                                  {entry.actor?.full_name ??
                                    entry.actor?.name ??
                                    "Member"}
                                </Text>
                              </Badge>
                              <Text className="text-micro text-muted-foreground">
                                {new Date(entry.created_at).toLocaleString()}
                              </Text>
                            </View>
                            <Text className="text-sm leading-5 text-foreground">
                              {text}
                            </Text>
                          </Card>
                        );
                      })}
                    <LoadMore {...activity} />
                    {!activity.isLoading &&
                    !activity.isError &&
                    !activity.data?.pages.some(
                      (page) => page.results.length,
                    ) ? (
                      <Text className="p-4 text-center text-xs text-muted-foreground">
                        No activity recorded yet.
                      </Text>
                    ) : null}
                  </View>
                ) : null}
              </>
            ) : null}
          </ScrollView>
          </ScrollLoadMoreProvider>
        </KeyboardAvoidingView>
      </View>
    </View>
  );
}
