import { BoardSubtasks } from "@/features/boards/subtasks";
import { router, useLocalSearchParams } from "expo-router";
import { StatusBar } from "expo-status-bar";
import {
  AlertCircle,
  ArrowLeft,
  MessageSquare,
  Send,
  ThumbsUp,
  Trash2,
} from "lucide-react-native";
import { useState } from "react";
import { RefreshControl, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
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
import { ApiFeedback, LoadMore } from "@/components/ui/api-feedback";
import {
  canEditBoardTasks,
  doneRuleProblem,
} from "@/features/boards/permissions";
import { BoardTaskProperties } from "@/features/boards/task-properties";
import { messageText } from "@/lib/api/communication";
import { getApiErrorMessage } from "@/lib/api/config";
import {
  useBoardColumns,
  useBoardDetail,
  useBoardTaskActivity,
  useBoardTaskComments,
  useBoardTaskDetail,
  useCreateBoardTaskComment,
  useDeleteBoardTaskComment,
  useToggleBoardTaskCommentReaction,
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
  const selectedWorkspace = useAuthStore((s) => s.selectedWorkspace);
  const unitId = Number(params.unitId ?? selectedWorkspace.id);
  const boardId = Number(params.boardId);
  const columnId = Number(params.columnId);
  const taskId = Number(params.taskId);

  const boardQuery = useBoardDetail(unitId, boardId);
  const canEdit = canEditBoardTasks(boardQuery.data?.my_role);
  const [actionError, setActionError] = useState<unknown>();
  const taskQuery = useBoardTaskDetail(unitId, boardId, columnId, taskId);
  const columnsQuery = useBoardColumns(unitId, boardId);
  const commentsQuery = useBoardTaskComments(unitId, boardId, columnId, taskId);
  const activityQuery = useBoardTaskActivity(unitId, boardId, columnId, taskId);

  const updateTask = useUpdateBoardTask(unitId, boardId);
  const addComment = useCreateBoardTaskComment(
    unitId,
    boardId,
    columnId,
    taskId,
  );
  const deleteComment = useDeleteBoardTaskComment(
    unitId,
    boardId,
    columnId,
    taskId,
  );
  const toggleReaction = useToggleBoardTaskCommentReaction(
    unitId,
    boardId,
    taskId,
  );

  const [tab, setTab] = useState<"details" | "comments" | "activity">(
    "details",
  );
  const [commentBody, setCommentBody] = useState("");
  const [editTitle, setEditTitle] = useState<string | null>(null);
  const [editDescription, setEditDescription] = useState<string | null>(null);

  const task = taskQuery.data;
  const columns = columnsQuery.data ?? [];
  const comments = commentsQuery.data?.pages.flatMap((page) => page.results) ?? [];
  const activities = activityQuery.data?.pages.flatMap((page) => page.results) ?? [];

  async function handleSaveDetails() {
    if (!task) return;
    await updateTask.mutateAsync({
      columnId: task.column,
      taskId: task.id,
      input: {
        title: editTitle?.trim() ?? task.title,
        description: editDescription ?? task.description,
      },
    });
  }

  async function handlePostComment() {
    const trimmed = commentBody.trim();
    if (!trimmed) return;
    await addComment.mutateAsync({ body: trimmed });
    setCommentBody("");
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
          <View className="flex-1">
            <Text className="text-base font-bold text-white" numberOfLines={1}>
              {task?.title ?? "Board Card"}
            </Text>
            <Text className="text-xs text-blue-200">
              {selectedWorkspace.name}
            </Text>
          </View>
        </SafeAreaView>

        <View className="flex-1 overflow-hidden rounded-t-2xl bg-background">
          <ScrollView
            className="flex-1"
            contentContainerClassName="gap-4 px-5 pb-10 pt-5"
            refreshControl={
              <RefreshControl
                refreshing={taskQuery.isRefetching}
                onRefresh={() => void taskQuery.refetch()}
              />
            }
          >
            <ApiFeedback
              error={
                actionError ??
                boardQuery.error ??
                updateTask.error ??
                addComment.error ??
                deleteComment.error ??
                toggleReaction.error ??
                commentsQuery.error ??
                activityQuery.error
              }
              loading={taskQuery.isLoading}
            />
            {taskQuery.isError ? (
              <Card className="rounded-2xl border-destructive/30 bg-destructive/5 py-0 shadow-none">
                <CardContent className="gap-2 p-4">
                  <View className="flex-row items-center gap-2">
                    <Icon
                      as={AlertCircle}
                      size={18}
                      className="text-destructive"
                    />
                    <Text className="flex-1 text-sm text-destructive">
                      {getApiErrorMessage(
                        taskQuery.error,
                        "Unable to load board card.",
                      )}
                    </Text>
                  </View>
                </CardContent>
              </Card>
            ) : null}

            {task ? (
              <Card className="rounded-2xl border-border/70 py-0 shadow-none">
                <CardContent className="gap-3 p-4">
                  <Text className="text-base font-bold">{task.title}</Text>
                  {columns.length > 0 ? (
                    <Select
                      disabled={!canEdit}
                      value={{
                        value: String(task.column),
                        label:
                          columns.find((c) => c.id === task.column)?.name ??
                          "Column",
                      }}
                      onValueChange={(opt) => {
                        if (opt && Number(opt.value) !== task.column) {
                          const target = Number(opt.value);
                          const problem = doneRuleProblem(
                            columns.find((c) => c.id === target),
                            task,
                          );
                          if (problem) {
                            setActionError(new Error(problem));
                            return;
                          }
                          setActionError(undefined);
                          updateTask.mutate(
                            {
                              columnId: task.column,
                              taskId: task.id,
                              input: { column: target },
                            },
                            {
                              onSuccess: () =>
                                router.setParams({ columnId: String(target) }),
                            },
                          );
                        }
                      }}
                    >
                      <SelectTrigger accessibilityLabel="Move card to column" className="h-11 rounded-xl border-border/80 bg-background px-3 shadow-none sm:h-11">
                        <SelectValue placeholder="Column" className="text-sm" />
                      </SelectTrigger>
                      <SelectContent className="rounded-xl">
                        {columns.map((c) => (
                          <SelectItem
                            key={c.id}
                            value={String(c.id)}
                            label={c.name}
                          />
                        ))}
                      </SelectContent>
                    </Select>
                  ) : null}
                </CardContent>
              </Card>
            ) : null}

            <Tabs
              value={tab}
              onValueChange={(next) =>
                setTab(next as "details" | "comments" | "activity")
              }
            >
              <TabsList className="w-full">
                <TabsTrigger value="details" className="flex-1">
                  <Text className="text-xs">Details</Text>
                </TabsTrigger>
                <TabsTrigger value="comments" className="flex-1">
                  <Text className="text-xs">Comments ({comments.length})</Text>
                </TabsTrigger>
                <TabsTrigger value="activity" className="flex-1">
                  <Text className="text-xs">Activity</Text>
                </TabsTrigger>
              </TabsList>
            </Tabs>

            {tab === "details" && task ? (
              <View className="gap-4">
                <BoardSubtasks unitId={unitId} boardId={boardId} task={task} canEdit={canEdit} />
                <BoardTaskProperties
                  key={`${task.id}:${task.column}`}
                  unitId={unitId}
                  boardId={boardId}
                  task={task}
                  members={boardQuery.data?.members ?? []}
                  canEdit={canEdit}
                />
                <Card className="rounded-2xl py-0 shadow-none">
                  <CardContent className="gap-3 p-4">
                    <Text className="text-xs font-semibold text-muted-foreground">
                      Edit Card
                    </Text>
                    <Input
                      value={editTitle ?? task.title}
                      onChangeText={setEditTitle}
                      placeholder="Title"
                    />
                    <Input
                      value={editDescription ?? messageText(task.description)}
                      onChangeText={setEditDescription}
                      placeholder="Description"
                      multiline
                    />
                    <Button
                      variant="navy"
                      disabled={
                        updateTask.isPending ||
                        !canEdit ||
                        (editTitle !== null && !editTitle.trim())
                      }
                      onPress={() => {
                        void handleSaveDetails().catch(setActionError);
                      }}
                    >
                      <Text>
                        {updateTask.isPending ? "Saving..." : "Save Changes"}
                      </Text>
                    </Button>
                  </CardContent>
                </Card>
              </View>
            ) : null}

            {tab === "comments" ? (
              <View className="gap-3">
                <View className="flex-row gap-2">
                  <Input
                    value={commentBody}
                    onChangeText={setCommentBody}
                    placeholder="Write a comment..."
                    className="flex-1"
                  />
                  <Button
                    variant="navy"
                    size="icon"
                    disabled={addComment.isPending || !canEdit}
                    onPress={() => {
                      void handlePostComment().catch(setActionError);
                    }}
                  >
                    <Icon as={Send} size={16} className="text-white" />
                  </Button>
                </View>

                <LoadMore {...commentsQuery} />
                {comments.map((c) => (
                  <Card key={c.id} className="rounded-xl py-0 shadow-none">
                    <CardContent className="gap-2 p-3.5">
                      <View className="flex-row items-center justify-between">
                        <View className="flex-row items-center gap-2">
                          <Icon
                            as={MessageSquare}
                            size={14}
                            className="text-primary"
                          />
                          <Text className="text-xs font-semibold">
                            {c.author_detail?.name ?? "Member"}
                          </Text>
                        </View>
                        <View className="flex-row items-center gap-1">
                          <Button
                            variant="ghost"
                            size="icon"
                            className="size-7"
                            onPress={() =>
                              toggleReaction.mutate({
                                commentId: c.id,
                                reaction: "like",
                              })
                            }
                          >
                            <Icon
                              as={ThumbsUp}
                              size={13}
                              className="text-primary"
                            />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="size-7"
                            onPress={() => deleteComment.mutate(c.id)}
                          >
                            <Icon
                              as={Trash2}
                              size={13}
                              className="text-muted-foreground"
                            />
                          </Button>
                        </View>
                      </View>
                      <Text className="text-sm">
                        {c.body ?? "(Attachment)"}
                      </Text>
                    </CardContent>
                  </Card>
                ))}
              </View>
            ) : null}

            {tab === "activity" ? (
              <View className="gap-2.5">
                <LoadMore {...activityQuery} />
                {activities.map((act) => (
                  <Card key={act.id} className="rounded-xl py-0 shadow-none">
                    <CardContent className="gap-1 p-3">
                      <Badge
                        variant="secondary"
                        className="self-start border-0 bg-muted"
                      >
                        <Text className="text-[10px]">
                          {act.actor?.full_name ?? act.actor?.name ?? "Update"}
                        </Text>
                      </Badge>
                      <Text className="text-xs text-muted-foreground">
                        {act.description ??
                          act.message ??
                          act.action ??
                          "Updated"}
                      </Text>
                    </CardContent>
                  </Card>
                ))}
                {activities.length === 0 ? (
                  <Text className="text-xs text-muted-foreground">
                    No activity recorded yet.
                  </Text>
                ) : null}
              </View>
            ) : null}
          </ScrollView>
        </View>
      </View>
    </View>
  );
}
