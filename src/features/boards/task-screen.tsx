import { router, useLocalSearchParams } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { ArrowLeft, Star } from "lucide-react-native";
import { useState } from "react";
import { RefreshControl, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ApiFeedback, LoadMore } from "@/components/ui/api-feedback";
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
import { BoardPriorityBadge } from "@/features/boards/board-ui";
import {
  canEditBoardTasks,
  canManageBoard,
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
    } catch (err) {
      setError(err);
    }
  }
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
            variant="ghost"
            size="icon"
            className="size-10 rounded-full bg-white/10"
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
              variant="ghost"
              size="icon"
              className="size-10 rounded-full bg-white/10"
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
        <View className="flex-1 overflow-hidden rounded-t-3xl bg-background">
          <ScrollLoadMoreProvider register={scrollContainer.register}>
            <ScrollView
              className="flex-1"
              keyboardShouldPersistTaps="handled"
              contentContainerClassName="gap-4 px-5 pb-10 pt-5"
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
              onRetry={refresh}
            />
            {task ? (
              <>
                <View className="gap-3">
                  <View className="flex-row items-start justify-between gap-2">
                    <Text
                      role="heading"
                      aria-level={1}
                      className="flex-1 text-xl font-bold leading-7"
                    >
                      {task.title}
                    </Text>
                    <BoardPriorityBadge priority={task.priority} />
                  </View>
                  <Select
                    disabled={!canEdit || update.isPending}
                    value={{
                      value: String(task.column),
                      label:
                        columns.find((column) => column.id === task.column)
                          ?.name ?? "Status",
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
                      className="h-12 rounded-xl"
                    >
                      <SelectValue placeholder="Status" />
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
                    <Card className="gap-3 rounded-2xl p-4 shadow-none">
                      <Text className="text-sm font-semibold">Details</Text>
                      {canEdit ? (
                        <>
                          <Input
                            accessibilityLabel="Task title"
                            value={title ?? task.title}
                            onChangeText={setTitle}
                            placeholder="Title"
                          />
                          <Input
                            accessibilityLabel="Task description"
                            value={description ?? messageText(task.description)}
                            onChangeText={setDescription}
                            placeholder="Description"
                            multiline
                            className="min-h-24"
                          />
                          <Button
                            variant="navy"
                            disabled={update.isPending}
                            onPress={() => void save()}
                          >
                            <Text>
                              {update.isPending ? "Saving..." : "Save changes"}
                            </Text>
                          </Button>
                        </>
                      ) : (
                        <Text className="text-sm leading-6 text-muted-foreground">
                          {messageText(task.description) ||
                            "No description yet."}
                        </Text>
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
                      error={activity.error}
                    />
                    {activity.data?.pages
                      .flatMap((page) => page.results)
                      .map((entry) => (
                        <Card
                          key={entry.id}
                          className="gap-2 rounded-2xl p-4 shadow-none"
                        >
                          <Text className="text-xs font-semibold text-primary">
                            {entry.actor?.full_name ??
                              entry.actor?.name ??
                              "Member"}
                          </Text>
                          <Text className="text-sm">
                            {entry.description ??
                              entry.message ??
                              entry.action ??
                              "Updated"}
                          </Text>
                          <Text className="text-[10px] text-muted-foreground">
                            {new Date(entry.created_at).toLocaleString()}
                          </Text>
                        </Card>
                      ))}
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
        </View>
      </View>
    </View>
  );
}
