import { useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { StatusBar } from "expo-status-bar";
import {
  AlertCircle,
  ArrowLeft,
  Clock3,
  MessageSquare,
  Send,
} from "lucide-react-native";
import { useEffect, useState } from "react";
import { RefreshControl, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Text } from "@/components/ui/text";
import { getApiErrorMessage } from "@/lib/api/config";
import {
  useAddChecklistItem,
  useAddTaskComment,
  useSprintStatuses,
  useTaskActivity,
  useTaskChecklist,
  useTaskComments,
  useTaskDetail,
  useTaskTimeEntries,
  useToggleChecklistItem,
  useTrackTaskTime,
  useUpdateTaskStatus,
} from "@/lib/api/hooks/use-pms";
import { qk } from "@/lib/api/query-keys";
import { createReconnectingSocket } from "@/lib/ws/socket-client";
import { useAuthStore } from "@/store/use-auth-store";

export default function TaskDetailScreen() {
  const params = useLocalSearchParams<{
    taskId?: string;
    unitId?: string;
    projectId?: string;
    milestoneId?: string;
    sprintId?: string;
  }>();

  const scope = {
    unitId: Number(params.unitId),
    projectId: Number(params.projectId),
    milestoneId: Number(params.milestoneId),
    sprintId: Number(params.sprintId),
    taskId: Number(params.taskId),
  };

  const qc = useQueryClient();
  const [tab, setTab] = useState<"overview" | "checklist" | "comments" | "time">(
    "overview",
  );
  const [newCheckTitle, setNewCheckTitle] = useState("");
  const [commentBody, setCommentBody] = useState("");
  const [minutesInput, setMinutesInput] = useState("30");

  const taskQuery = useTaskDetail(scope);
  const statusesQuery = useSprintStatuses(scope);
  const checklistQuery = useTaskChecklist(scope);
  const commentsQuery = useTaskComments(scope);
  const timeQuery = useTaskTimeEntries(scope);
  const activityQuery = useTaskActivity(scope);

  const updateStatus = useUpdateTaskStatus(scope);
  const toggleChecklist = useToggleChecklistItem(scope);
  const addChecklist = useAddChecklistItem(scope);
  const addComment = useAddTaskComment(scope);
  const trackTime = useTrackTaskTime(scope);

  useEffect(() => {
    if (!Number.isFinite(scope.taskId) || scope.taskId <= 0) return;
    const handle = createReconnectingSocket({
      path: `/ws/tasks/${scope.taskId}/`,
      getAccessToken: () => useAuthStore.getState().accessToken,
      onMessage: () => {
        void qc.invalidateQueries({ queryKey: qk.tasks.detail(scope.taskId) });
        void qc.invalidateQueries({ queryKey: qk.tasks.comments(scope.taskId) });
        void qc.invalidateQueries({
          queryKey: qk.tasks.checklist(scope.taskId),
        });
        void qc.invalidateQueries({
          queryKey: qk.tasks.timeEntries(scope.taskId),
        });
        void qc.invalidateQueries({ queryKey: qk.tasks.activity(scope.taskId) });
      },
    });
    return () => handle.stop();
  }, [scope.taskId, qc]);

  const task = taskQuery.data;
  const statuses = statusesQuery.data ?? [];
  const checklist = checklistQuery.data ?? [];
  const comments = commentsQuery.data?.results ?? [];
  const timeEntries = timeQuery.data ?? [];
  const activities = activityQuery.data?.results ?? [];

  async function handleAddChecklist() {
    const trimmed = newCheckTitle.trim();
    if (!trimmed) return;
    await addChecklist.mutateAsync({
      task: scope.taskId,
      title: trimmed,
      description: "",
      is_checked: false,
      ordering: checklist.length + 1,
    });
    setNewCheckTitle("");
  }

  async function handleAddComment() {
    const trimmed = commentBody.trim();
    if (!trimmed) return;
    await addComment.mutateAsync({ body: trimmed });
    setCommentBody("");
  }

  async function handleLogTime() {
    const mins = Number(minutesInput);
    if (!Number.isFinite(mins) || mins <= 0) return;
    await trackTime.mutateAsync({
      end_date_time: new Date().toISOString(),
      working_time: Math.round(mins),
    });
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
              {task?.title ?? "Task Detail"}
            </Text>
            <Text className="text-xs text-blue-200">
              {task?.sprint_name ?? "Sprint Task"}
            </Text>
          </View>
        </SafeAreaView>

        <View className="flex-1 overflow-hidden rounded-t-2xl bg-background">
          <ScrollView
            className="flex-1"
            contentContainerClassName="gap-4 px-5 pb-12 pt-5"
            refreshControl={
              <RefreshControl
                refreshing={taskQuery.isRefetching}
                onRefresh={() => void taskQuery.refetch()}
              />
            }
          >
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
                        "Unable to load task details.",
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
                  <View className="flex-row flex-wrap items-center gap-2">
                    <Badge
                      variant="secondary"
                      className="border-0 bg-primary/10 px-2.5 py-0.5"
                    >
                      <Text className="text-xs font-semibold uppercase text-primary">
                        {task.priority}
                      </Text>
                    </Badge>
                    {task.due_date ? (
                      <Badge
                        variant="secondary"
                        className="border-0 bg-muted px-2.5 py-0.5"
                      >
                        <Text className="text-xs text-muted-foreground">
                          Due {task.due_date}
                        </Text>
                      </Badge>
                    ) : null}
                  </View>

                  {statuses.length > 0 ? (
                    <Select
                      value={{
                        value: String(task.status),
                        label: task.status_name,
                      }}
                      onValueChange={(opt) => {
                        if (opt) updateStatus.mutate(Number(opt.value));
                      }}
                    >
                      <SelectTrigger className="h-11 rounded-xl border-border/80 bg-background px-3 shadow-none sm:h-11">
                        <SelectValue placeholder="Status" className="text-sm" />
                      </SelectTrigger>
                      <SelectContent className="rounded-xl">
                        {statuses.map((s) => (
                          <SelectItem
                            key={s.id}
                            value={String(s.id)}
                            label={s.name}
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
                setTab(next as "overview" | "checklist" | "comments" | "time")
              }
            >
              <TabsList className="w-full">
                <TabsTrigger value="overview" className="flex-1">
                  <Text className="text-xs">Overview</Text>
                </TabsTrigger>
                <TabsTrigger value="checklist" className="flex-1">
                  <Text className="text-xs">Checklist ({checklist.length})</Text>
                </TabsTrigger>
                <TabsTrigger value="comments" className="flex-1">
                  <Text className="text-xs">Comments</Text>
                </TabsTrigger>
                <TabsTrigger value="time" className="flex-1">
                  <Text className="text-xs">Time</Text>
                </TabsTrigger>
              </TabsList>
            </Tabs>

            {tab === "overview" && task ? (
              <Card className="rounded-2xl py-0 shadow-none">
                <CardContent className="gap-3 p-4">
                  <Text className="text-xs font-semibold text-muted-foreground">
                    Description
                  </Text>
                  <Text className="text-sm leading-6">
                    {task.description || "No description provided."}
                  </Text>
                </CardContent>
              </Card>
            ) : null}

            {tab === "checklist" ? (
              <View className="gap-3">
                <View className="flex-row gap-2">
                  <Input
                    value={newCheckTitle}
                    onChangeText={setNewCheckTitle}
                    placeholder="Add checklist item..."
                    className="flex-1"
                  />
                  <Button
                    variant="navy"
                    disabled={addChecklist.isPending}
                    onPress={() => void handleAddChecklist()}
                  >
                    <Text>Add</Text>
                  </Button>
                </View>

                {checklist.map((item) => (
                  <Card
                    key={item.id}
                    className="flex-row items-center gap-3 rounded-xl p-3.5 shadow-none"
                  >
                    <Checkbox
                      checked={item.is_checked}
                      onCheckedChange={(checked) =>
                        toggleChecklist.mutate({
                          itemId: item.id,
                          is_checked: Boolean(checked),
                        })
                      }
                    />
                    <Label
                      className={
                        item.is_checked
                          ? "flex-1 text-sm text-muted-foreground line-through"
                          : "flex-1 text-sm"
                      }
                    >
                      {item.title}
                    </Label>
                  </Card>
                ))}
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
                    disabled={addComment.isPending}
                    onPress={() => void handleAddComment()}
                  >
                    <Icon as={Send} size={16} className="text-white" />
                  </Button>
                </View>

                {comments.map((c) => (
                  <Card key={c.id} className="rounded-xl py-0 shadow-none">
                    <CardContent className="gap-1.5 p-3.5">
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
                      <Text className="text-sm">{c.body ?? "(Attachment)"}</Text>
                    </CardContent>
                  </Card>
                ))}
              </View>
            ) : null}

            {tab === "time" ? (
              <View className="gap-3">
                <View className="flex-row items-center gap-2">
                  <Input
                    value={minutesInput}
                    onChangeText={setMinutesInput}
                    keyboardType="number-pad"
                    placeholder="Minutes"
                    className="w-28"
                  />
                  <Button
                    variant="navy"
                    className="flex-1"
                    disabled={trackTime.isPending}
                    onPress={() => void handleLogTime()}
                  >
                    <Text>
                      {trackTime.isPending ? "Logging..." : "Log Minutes"}
                    </Text>
                  </Button>
                </View>

                {timeEntries.map((entry) => (
                  <Card key={entry.id} className="rounded-xl py-0 shadow-none">
                    <CardContent className="flex-row items-center justify-between p-3.5">
                      <View className="flex-row items-center gap-2">
                        <Icon as={Clock3} size={15} className="text-primary" />
                        <Text className="text-sm font-medium">
                          {entry.assignee_detail?.full_name ?? "Member"}
                        </Text>
                      </View>
                      <Badge variant="secondary" className="border-0 bg-muted">
                        <Text className="text-xs font-semibold">
                          {entry.working_time}m
                        </Text>
                      </Badge>
                    </CardContent>
                  </Card>
                ))}

                {activities.length > 0 ? (
                  <Text className="pt-2 text-xs font-semibold text-muted-foreground">
                    Recent Activity ({activities.length})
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
