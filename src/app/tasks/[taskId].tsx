import { useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { StatusBar } from "expo-status-bar";
import * as WebBrowser from "expo-web-browser";
import {
  AlertCircle,
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Clock3,
  ExternalLink,
  FileText,
  GitBranch,
  Link2,
  Paperclip,
  Pencil,
  Plus,
  Trash2,
  Users,
} from "lucide-react-native";
import { useEffect, useState } from "react";
import { KeyboardAvoidingView, Platform, RefreshControl, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
import { messageText } from "@/lib/api/communication";
import { getApiErrorMessage, resolveMediaUrl } from "@/lib/api/config";
import {
  useAddChecklistItem,
  useCreateTask,
  useDeleteDependency,
  useDeleteTask,
  useDeleteTaskAttachment,
  useSprintStatuses,
  useTaskActivity,
  useExtraTaskAction,
  useTaskAttachments,
  useTaskChecklist,
  useTaskDependencies,
  useTaskDetail,
  useTaskSubtasks,
  useTaskTimeEntries,
  useToggleChecklistItem,
  useTrackTaskTime,
  useUpdateDependencyStatus,
  useUpdateTask,
  useUpdateTaskStatus,
} from "@/lib/api/hooks/use-pms";
import { ActivityGroupList } from "@/components/ui/activity-groups";
import { ApiFeedback, LoadMore } from "@/components/ui/api-feedback";
import { TaskDetailSkeleton } from "@/components/ui/app-skeletons";
import { ConfirmAction } from "@/components/ui/confirm-action";
import { TaskFields } from "@/features/tasks/task-fields";
import { TaskTools } from "@/features/tasks/task-tools";
import { TaskComments } from "@/features/tasks/task-comments";
import {
  ScrollLoadMoreProvider,
  useInfiniteScroll,
  useScrollLoadMoreContainer,
} from "@/hooks/use-infinite-scroll";
import { useTaskPermissions } from "@/lib/api/hooks/use-permissions";
import { qk } from "@/lib/api/query-keys";
import { createReconnectingSocket } from "@/lib/ws/socket-client";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/store/use-auth-store";

const TIME_PRESETS = [
  { label: "15m", value: "15" },
  { label: "30m", value: "30" },
  { label: "1h", value: "60" },
  { label: "2h", value: "120" },
] as const;

function priorityBadgeStyle(priority?: string) {
  const key = (priority ?? "").toLowerCase();
  if (key === "urgent") {
    return {
      pill: "border-destructive/30 bg-destructive/10",
      dot: "bg-destructive",
      text: "text-destructive",
    };
  }
  if (key === "high") {
    return {
      pill: "border-warning/35 bg-pastel-warning",
      dot: "bg-warning",
      text: "text-warning",
    };
  }
  if (key === "low") {
    return {
      pill: "border-border bg-secondary",
      dot: "bg-muted-foreground",
      text: "text-muted-foreground",
    };
  }
  return {
    pill: "border-pastel-info-border bg-pastel-info",
    dot: "bg-brand-primary",
    text: "text-brand-primary",
  };
}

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
  const [tab, setTab] = useState<
    "overview" | "checklist" | "comments" | "time"
  >("overview");
  const [newSubtaskTitle, setNewSubtaskTitle] = useState("");
  const [newCheckTitle, setNewCheckTitle] = useState("");
  const [minutesInput, setMinutesInput] = useState("30");

  const taskQuery = useTaskDetail(scope);
  const statusesQuery = useSprintStatuses(scope);
  const subtasksQuery = useTaskSubtasks(scope);
  const dependenciesQuery = useTaskDependencies(scope);
  const attachmentsQuery = useTaskAttachments(scope);
  const checklistQuery = useTaskChecklist(scope);
  const timeQuery = useTaskTimeEntries(scope);
  const activityQuery = useTaskActivity(scope);
  const scrollContainer = useScrollLoadMoreContainer();
  const activityInfinite = useInfiniteScroll(activityQuery, {
    enabled: tab === "time",
  });

  const updateStatus = useUpdateTaskStatus(scope);
  const updateTask = useUpdateTask(scope);
  const deleteTask = useDeleteTask(scope);
  const createSubtask = useCreateTask(scope);
  const [editOpen, setEditOpen] = useState(false);
  const toggleChecklist = useToggleChecklistItem(scope);
  const addChecklist = useAddChecklistItem(scope);
  const trackTime = useTrackTaskTime(scope);
  const updateDependency = useUpdateDependencyStatus(scope);
  const deleteDependency = useDeleteDependency(scope);
  const deleteAttachment = useDeleteTaskAttachment(scope);
  const extra = useExtraTaskAction(scope);
  const permissions = useTaskPermissions(scope.unitId, scope.projectId);
  const [actionError, setActionError] = useState<unknown>();
  const [editingChecklist, setEditingChecklist] = useState<{ id: number; title: string } | null>(null);
  function run(action: Promise<unknown>) {
    setActionError(undefined);
    void action.catch(setActionError);
  }

  useEffect(() => {
    if (!Number.isFinite(scope.taskId) || scope.taskId <= 0) return;
    const handle = createReconnectingSocket({
      path: `/ws/tasks/${scope.taskId}/`,
      getAccessToken: () => useAuthStore.getState().accessToken,
      onMessage: () => {
        void qc.invalidateQueries({ queryKey: qk.tasks.detail(scope.taskId) });
        void qc.invalidateQueries({
          queryKey: qk.tasks.subtasks(scope.taskId),
        });
        void qc.invalidateQueries({
          queryKey: qk.tasks.dependencies(scope.taskId),
        });
        void qc.invalidateQueries({
          queryKey: qk.tasks.attachments(scope.taskId),
        });
        void qc.invalidateQueries({
          queryKey: qk.tasks.comments(scope.taskId),
        });
        void qc.invalidateQueries({
          queryKey: qk.tasks.checklist(scope.taskId),
        });
        void qc.invalidateQueries({
          queryKey: qk.tasks.timeEntries(scope.taskId),
        });
        void qc.invalidateQueries({
          queryKey: qk.tasks.activity(scope.taskId),
        });
      },
    });
    return () => handle.stop();
  }, [scope.taskId, qc]);

  const task = taskQuery.data;
  const statuses = statusesQuery.data ?? [];
  const subtasks = subtasksQuery.data ?? [];
  const dependencies = dependenciesQuery.data ?? [];
  const attachments = attachmentsQuery.data ?? [];
  const checklist = checklistQuery.data ?? [];
  const timeEntries = timeQuery.data ?? [];
  const activities = activityQuery.data?.pages.flatMap((p) => p.results) ?? [];

  async function handleAddSubtask() {
    const trimmed = newSubtaskTitle.trim();
    if (!trimmed || !task) return;
    await createSubtask.mutateAsync({
      title: trimmed,
      description: "",
      status: task.status,
      original_status: task.original_status || task.status,
      sprint: scope.sprintId,
      priority: task.priority,
      start_date: null,
      due_date: null,
      position: subtasks.length + 1,
      parent: scope.taskId,
      assignees: [],
    });
    setNewSubtaskTitle("");
    void qc.invalidateQueries({ queryKey: qk.tasks.subtasks(scope.taskId) });
  }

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

  async function handleLogTime() {
    const mins = Number(minutesInput);
    if (!Number.isFinite(mins) || mins <= 0) { setActionError(new Error("Enter a positive number of minutes.")); return; }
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
            variant="navyGhost"
            size="icon"
            className="size-9 rounded-full bg-white/10"
            accessibilityLabel="Go back"
            onPress={() => router.back()}
          >
            <Icon as={ArrowLeft} size={19} className="text-white" />
          </Button>
          <View className="flex-1 gap-0.5">
            <Text className="text-base font-bold text-white" numberOfLines={1}>
              {task?.title ?? "Task Detail"}
            </Text>
            <Text className="text-xs text-blue-200" numberOfLines={1}>
              {task?.sprint_name ?? "Sprint Task"}
            </Text>
          </View>
          {task ? (
            <View className="flex-row items-center gap-2">
              <Button
                variant="navyGhost"
                size="icon"
                className="size-9 rounded-full bg-white/12"
                disabled={!permissions.canChange}
                accessibilityLabel="Edit task"
                onPress={() => {
                  setEditOpen(true);
                }}
              >
                <Icon as={Pencil} size={15} className="text-white" />
              </Button>
              {permissions.canDelete ? (
                <ConfirmAction
                  title="Delete task?"
                  description="This moves the task to Trash where it can be restored later."
                  triggerVariant="ghost"
                  triggerSize="sm"
                  triggerClassName="h-9 rounded-full border-0 bg-destructive/25 px-3"
                  triggerTextClassName="text-xs font-semibold text-white"
                  onConfirm={async () => {
                    await deleteTask.mutateAsync();
                    router.back();
                  }}
                >
                  Delete
                </ConfirmAction>
              ) : null}
            </View>
          ) : null}
        </SafeAreaView>

        <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} className="flex-1 overflow-hidden rounded-t-2xl bg-background">
          <ScrollLoadMoreProvider register={scrollContainer.register}>
          <ScrollView
            className="flex-1"
            contentContainerClassName="gap-4 px-5 pb-12 pt-5"
            scrollEventThrottle={32}
            onScroll={(event) => {
              scrollContainer.handleScroll(event);
              activityInfinite.handleScroll(event);
            }}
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
                permissions.error ??
                updateStatus.error ??
                updateTask.error ??
                deleteTask.error ??
                createSubtask.error ??
                toggleChecklist.error ??
                addChecklist.error ??
                trackTime.error ??
                updateDependency.error ??
                deleteDependency.error ??
                deleteAttachment.error ??
                extra.error
              }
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
                        "Unable to load task details.",
                      )}
                    </Text>
                  </View>
                </CardContent>
              </Card>
            ) : null}

            {taskQuery.isLoading && !task ? <TaskDetailSkeleton /> : null}

            {task ? (
              <Card className="rounded-2xl border-border/70 py-0 shadow-none">
                <CardContent className="gap-3 p-4">
                  <Text className="text-lg font-bold leading-6 tracking-tight text-foreground">
                    {task.title}
                  </Text>
                  <View className="flex-row flex-wrap items-center gap-2">
                    {(() => {
                      const pStyle = priorityBadgeStyle(task.priority);
                      return (
                        <View
                          className={cn(
                            "flex-row items-center gap-1.5 rounded-full border px-2.5 py-1",
                            pStyle.pill,
                          )}
                        >
                          <View
                            className={cn("size-1.5 rounded-full", pStyle.dot)}
                          />
                          <Text
                            className={cn(
                              "text-xs font-semibold capitalize",
                              pStyle.text,
                            )}
                          >
                            {task.priority}
                          </Text>
                        </View>
                      );
                    })()}
                    {task.due_date ? (
                      <View className="flex-row items-center gap-1.5 rounded-full border border-border/70 bg-secondary/50 px-2.5 py-1">
                        <Icon
                          as={Calendar}
                          size={12}
                          className="text-muted-foreground"
                        />
                        <Text className="text-xs font-medium text-muted-foreground">
                          Due {task.due_date}
                        </Text>
                      </View>
                    ) : null}
                    {timeEntries.length > 0 ? (
                      <View className="flex-row items-center gap-1.5 rounded-full border border-pastel-info-border bg-pastel-info/70 px-2.5 py-1">
                        <Icon
                          as={Clock3}
                          size={12}
                          className="text-brand-primary"
                        />
                        <Text className="text-xs font-semibold text-brand-primary">
                          {timeEntries.reduce(
                            (sum, e) => sum + (Number(e.working_time) || 0),
                            0,
                          )}
                          m logged
                        </Text>
                      </View>
                    ) : null}
                  </View>

                  {statuses.length > 0 ? (
                    <Select
                      disabled={!permissions.canChange}
                      value={{
                        value: String(task.status),
                        label: task.status_name,
                      }}
                      onValueChange={(opt) => {
                        if (opt) { const status = statuses.find((s) => s.id === Number(opt.value)); if (status && permissions.canMoveToStatus(status.category)) updateStatus.mutate(status.id); else setActionError(new Error("Your role cannot move tasks into this status.")); }
                      }}
                    >
                      <SelectTrigger className="h-11 rounded-xl border-border/80 bg-background px-3 shadow-none sm:h-11">
                        <SelectValue placeholder="Status" className="text-sm" />
                      </SelectTrigger>
                      <SelectContent className="rounded-xl">
                        {statuses.filter((s) => s.id === task.status || permissions.canMoveToStatus(s.category)).map((s) => (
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
                <TabsTrigger value="overview" className="flex-1 px-1">
                  <Text numberOfLines={1} className="text-xs">
                    Overview
                  </Text>
                </TabsTrigger>
                <TabsTrigger value="checklist" className="flex-1 px-1">
                  <Text numberOfLines={1} className="text-xs">
                    Checklist
                  </Text>
                </TabsTrigger>
                <TabsTrigger value="comments" className="flex-1 px-1">
                  <Text numberOfLines={1} className="text-xs">
                    Comments
                  </Text>
                </TabsTrigger>
                <TabsTrigger value="time" className="flex-1 px-1">
                  <Text numberOfLines={1} className="text-xs">
                    Time
                  </Text>
                </TabsTrigger>
              </TabsList>
            </Tabs>

            {tab === "overview" && task ? (
              <View className="gap-3.5">
                {/* Description card */}
                <Card className="rounded-2xl border-border/70 py-0 shadow-none">
                  <CardContent className="gap-2.5 p-4">
                    <View className="flex-row items-center gap-2">
                      <View className="size-7 items-center justify-center rounded-lg bg-pastel-info">
                        <Icon
                          as={FileText}
                          size={14}
                          className="text-brand-primary"
                        />
                      </View>
                      <Text className="text-sm font-bold text-foreground">
                        Description
                      </Text>
                    </View>
                    <View className="rounded-xl bg-secondary/40 p-3.5">
                      <Text
                        className={
                          messageText(task.description)
                            ? "text-sm leading-6 text-foreground"
                            : "text-xs italic leading-5 text-muted-foreground"
                        }
                      >
                        {messageText(task.description) ||
                          "No description provided."}
                      </Text>
                    </View>
                  </CardContent>
                </Card>

                {/* Assignees card */}
                <Card className="rounded-2xl border-border/70 py-0 shadow-none">
                  <CardContent className="gap-3 p-4">
                    <View className="flex-row items-center justify-between">
                      <View className="flex-row items-center gap-2">
                        <View className="size-7 items-center justify-center rounded-lg bg-pastel-planning">
                          <Icon
                            as={Users}
                            size={14}
                            className="text-planning"
                          />
                        </View>
                        <Text className="text-sm font-bold text-foreground">
                          Assignees
                        </Text>
                      </View>
                      <Badge
                        variant="secondary"
                        className="border-0 bg-secondary"
                      >
                        <Text className="text-xs font-semibold text-muted-foreground">
                          {task.assignees.length}
                        </Text>
                      </Badge>
                    </View>
                    {task.assignees.length > 0 ? (
                      <View className="flex-row flex-wrap gap-2">
                        {task.assignees.map((person) => {
                          const uri = resolveMediaUrl(person.image);
                          return (
                            <View
                              key={person.id}
                              className="flex-row items-center gap-2 rounded-full border border-border/70 bg-secondary/35 py-1 pl-1.5 pr-3"
                            >
                              <Avatar alt={person.name} className="size-6">
                                {uri ? <AvatarImage source={{ uri }} /> : null}
                                <AvatarFallback className="bg-pastel-info">
                                  <Text className="text-micro font-bold text-brand-primary">
                                    {person.name.slice(0, 2).toUpperCase()}
                                  </Text>
                                </AvatarFallback>
                              </Avatar>
                              <Text className="text-xs font-semibold text-foreground">
                                {person.name}
                              </Text>
                            </View>
                          );
                        })}
                      </View>
                    ) : (
                      <Text className="text-xs text-muted-foreground">
                        No assignees yet.
                      </Text>
                    )}
                  </CardContent>
                </Card>

                {/* Subtasks card */}
                <Card className="rounded-2xl border-border/70 py-0 shadow-none">
                  <CardContent className="gap-3 p-4">
                    <View className="flex-row items-center justify-between">
                      <View className="flex-row items-center gap-2">
                        <View className="size-7 items-center justify-center rounded-lg bg-pastel-info">
                          <Icon
                            as={GitBranch}
                            size={14}
                            className="text-brand-primary"
                          />
                        </View>
                        <Text className="text-sm font-bold text-foreground">
                          Subtasks
                        </Text>
                      </View>
                      <Badge
                        variant="secondary"
                        className="border-0 bg-secondary"
                      >
                        <Text className="text-xs font-semibold text-muted-foreground">
                          {subtasks.length}
                        </Text>
                      </Badge>
                    </View>
                    <View className="flex-row gap-2">
                      <Input
                        value={newSubtaskTitle}
                        onChangeText={setNewSubtaskTitle}
                        placeholder="Add a subtask..."
                        className="h-10 flex-1 rounded-xl border-border/80 bg-background"
                      />
                      <Button
                        variant="navy"
                        className="h-10 rounded-xl px-3.5"
                        disabled={
                          createSubtask.isPending || !permissions.canAdd
                        }
                        onPress={() => run(handleAddSubtask())}
                      >
                        <Icon as={Plus} size={15} className="text-white" />
                        <Text className="text-xs font-semibold text-white">
                          Add
                        </Text>
                      </Button>
                    </View>
                    {subtasks.length > 0 ? (
                      <View className="overflow-hidden rounded-xl border border-border/60 bg-background">
                        {subtasks.map((sub, idx) => (
                          <Button
                            key={sub.id}
                            variant="ghost"
                            className={cn(
                              "h-auto justify-between rounded-none px-3 py-2.5",
                              idx > 0 && "border-t border-border/60",
                            )}
                            onPress={() =>
                              router.push({
                                pathname: "/tasks/[taskId]",
                                params: {
                                  taskId: String(sub.id),
                                  unitId: String(scope.unitId),
                                  projectId: String(scope.projectId),
                                  milestoneId: String(scope.milestoneId),
                                  sprintId: String(scope.sprintId),
                                },
                              })
                            }
                          >
                            <Text
                              className="flex-1 text-xs font-semibold text-foreground"
                              numberOfLines={1}
                            >
                              {sub.title}
                            </Text>
                            <Badge
                              variant="secondary"
                              className="border-0 bg-secondary"
                            >
                              <Text className="text-micro font-medium text-muted-foreground">
                                {sub.status_name}
                              </Text>
                            </Badge>
                          </Button>
                        ))}
                      </View>
                    ) : null}
                  </CardContent>
                </Card>

                {/* Quick actions: Upload files + Add blocker */}
                <TaskTools scope={scope} canChange={permissions.canChange} />

                {/* Dependencies card */}
                <Card className="rounded-2xl border-border/70 py-0 shadow-none">
                  <CardContent className="gap-3 p-4">
                    <View className="flex-row items-center justify-between">
                      <View className="flex-row items-center gap-2">
                        <View className="size-7 items-center justify-center rounded-lg bg-pastel-warning">
                          <Icon as={Link2} size={14} className="text-warning" />
                        </View>
                        <Text className="text-sm font-bold text-foreground">
                          Blocked By
                        </Text>
                      </View>
                      <Badge
                        variant="secondary"
                        className="border-0 bg-secondary"
                      >
                        <Text className="text-xs font-semibold text-muted-foreground">
                          {dependencies.length}
                        </Text>
                      </Badge>
                    </View>
                    {dependencies.length > 0 ? (
                      <View className="overflow-hidden rounded-xl border border-border/60 bg-background">
                        {dependencies.map((dep, idx) => (
                          <View
                            key={dep.id}
                            className={cn(
                              "flex-row items-center justify-between gap-2 px-3 py-2.5",
                              idx > 0 && "border-t border-border/60",
                            )}
                          >
                            <View className="flex-1 gap-0.5">
                              <Text
                                className="text-xs font-semibold text-foreground"
                                numberOfLines={1}
                              >
                                {dep.depend_on_task?.title ?? "Linked task"}
                              </Text>
                              {dep.reason ? (
                                <Text className="text-caption text-muted-foreground">
                                  {dep.reason}
                                </Text>
                              ) : null}
                            </View>
                            <Button
                              variant="outline"
                              size="sm"
                              className="h-7 rounded-lg px-2 sm:h-7"
                              onPress={() =>
                                permissions.can("pms.change_taskdependency") &&
                                updateDependency.mutate({
                                  dependencyId: dep.id,
                                  status:
                                    dep.status === "active"
                                      ? "resolved"
                                      : "active",
                                })
                              }
                            >
                              <Text className="text-micro font-semibold">
                                {dep.status === "active"
                                  ? "Resolve"
                                  : "Resolved"}
                              </Text>
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="size-7"
                              disabled={
                                !permissions.can("pms.delete_taskdependency")
                              }
                              onPress={() => deleteDependency.mutate(dep.id)}
                            >
                              <Icon
                                as={Trash2}
                                size={14}
                                className="text-destructive"
                              />
                            </Button>
                          </View>
                        ))}
                      </View>
                    ) : (
                      <Text className="text-xs text-muted-foreground">
                        No blocking dependencies.
                      </Text>
                    )}
                  </CardContent>
                </Card>

                {/* Attachments card */}
                <Card className="rounded-2xl border-border/70 py-0 shadow-none">
                  <CardContent className="gap-3 p-4">
                    <View className="flex-row items-center justify-between">
                      <View className="flex-row items-center gap-2">
                        <View className="size-7 items-center justify-center rounded-lg bg-pastel-info">
                          <Icon
                            as={Paperclip}
                            size={14}
                            className="text-brand-primary"
                          />
                        </View>
                        <Text className="text-sm font-bold text-foreground">
                          Attachments
                        </Text>
                      </View>
                      <Badge
                        variant="secondary"
                        className="border-0 bg-secondary"
                      >
                        <Text className="text-xs font-semibold text-muted-foreground">
                          {attachments.length}
                        </Text>
                      </Badge>
                    </View>
                    {attachments.length > 0 ? (
                      <View className="overflow-hidden rounded-xl border border-border/60 bg-background">
                        {attachments.map((att, idx) => {
                          const targetUrl =
                            resolveMediaUrl(att.file) ?? att.url ?? null;
                          return (
                            <View
                              key={att.id}
                              className={cn(
                                "flex-row items-center justify-between gap-2 px-3 py-2.5",
                                idx > 0 && "border-t border-border/60",
                              )}
                            >
                              <Button
                                variant="ghost"
                                className="h-auto flex-1 justify-start gap-2 px-1 py-0"
                                onPress={() => {
                                  if (targetUrl) {
                                    void WebBrowser.openBrowserAsync(targetUrl);
                                  }
                                }}
                              >
                                <Icon
                                  as={ExternalLink}
                                  size={14}
                                  className="text-brand-primary"
                                />
                                <Text
                                  className="flex-1 text-xs font-medium text-foreground"
                                  numberOfLines={1}
                                >
                                  {att.original_name ??
                                    att.label ??
                                    "Attachment"}
                                </Text>
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="size-7"
                                disabled={!permissions.canChange}
                                onPress={() =>
                                  deleteAttachment.mutate([att.id])
                                }
                              >
                                <Icon
                                  as={Trash2}
                                  size={14}
                                  className="text-destructive"
                                />
                              </Button>
                            </View>
                          );
                        })}
                      </View>
                    ) : (
                      <Text className="text-xs text-muted-foreground">
                        No attachments uploaded yet.
                      </Text>
                    )}
                  </CardContent>
                </Card>
              </View>
            ) : null}

            {tab === "checklist" ? (
              <Card className="gap-0 overflow-hidden rounded-2xl border-border/70 py-0 shadow-none">
                <View className="flex-row items-center justify-between border-b border-border/60 bg-secondary/40 px-4 py-3">
                  <View className="flex-row items-center gap-2">
                    <View className="size-7 items-center justify-center rounded-lg bg-pastel-success">
                      <Icon
                        as={CheckCircle2}
                        size={14}
                        className="text-success"
                      />
                    </View>
                    <Text className="text-sm font-bold text-foreground">
                      Checklist
                    </Text>
                  </View>
                  <Badge variant="secondary" className="border-0 bg-background">
                    <Text className="text-xs font-semibold text-muted-foreground">
                      {checklist.filter((c) => c.is_checked).length}/
                      {checklist.length} done
                    </Text>
                  </Badge>
                </View>

                <View className="flex-row gap-2 border-b border-border/60 p-3.5">
                  <Input
                    value={newCheckTitle}
                    onChangeText={setNewCheckTitle}
                    placeholder="Add checklist item..."
                    className="h-10 flex-1 rounded-xl border-border/80 bg-background"
                  />
                  <Button
                    variant="navy"
                    className="h-10 rounded-xl px-3.5"
                    disabled={addChecklist.isPending || !permissions.canChange}
                    onPress={() => run(handleAddChecklist())}
                  >
                    <Icon as={Plus} size={15} className="text-white" />
                    <Text className="text-xs font-semibold text-white">Add</Text>
                  </Button>
                </View>

                {checklist.length === 0 ? (
                  <View className="p-4">
                    <Text className="text-xs text-muted-foreground">
                      No checklist items yet.
                    </Text>
                  </View>
                ) : (
                  checklist.map((item, idx) => (
                    <View
                      key={item.id}
                      className={cn(
                        "flex-row items-center gap-2.5 px-4 py-3",
                        idx > 0 && "border-t border-border/60",
                      )}
                    >
                      <Checkbox
                        disabled={
                          !permissions.canChange || toggleChecklist.isPending
                        }
                        accessibilityLabel={item.title}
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
                            : "flex-1 text-sm text-foreground"
                        }
                      >
                        {item.title}
                      </Label>
                      {permissions.canChange ? (
                        <Button
                          variant="ghost"
                          size="icon"
                          className="size-8 rounded-lg"
                          accessibilityLabel="Edit checklist item"
                          onPress={() =>
                            setEditingChecklist({
                              id: item.id,
                              title: item.title,
                            })
                          }
                        >
                          <Icon
                            as={Pencil}
                            size={14}
                            className="text-muted-foreground"
                          />
                        </Button>
                      ) : null}
                      {permissions.canChange ? (
                        <ConfirmAction
                          title="Delete checklist item?"
                          triggerVariant="ghost"
                          triggerSize="sm"
                          triggerClassName="h-8 rounded-lg px-2"
                          triggerTextClassName="text-xs text-destructive"
                          onConfirm={() =>
                            extra.mutateAsync({
                              kind: "delete-checklist",
                              itemId: item.id,
                            })
                          }
                        >
                          Delete
                        </ConfirmAction>
                      ) : null}
                    </View>
                  ))
                )}
              </Card>
            ) : null}

            {tab === "comments" ? (
              <TaskComments
                scope={scope}
                canAdd={permissions.can("pms.add_taskcomment")}
                canChange={permissions.can("pms.change_taskcomment")}
                canDelete={permissions.can("pms.delete_taskcomment")}
              />
            ) : null}

            {tab === "time" ? (
              <View className="gap-4">
                <Card className="gap-3 rounded-2xl border-border/70 p-4 shadow-none">
                  <View className="flex-row items-center justify-between">
                    <View className="flex-row items-center gap-2">
                      <View className="size-8 items-center justify-center rounded-xl bg-pastel-info">
                        <Icon
                          as={Clock3}
                          size={15}
                          className="text-brand-primary"
                        />
                      </View>
                      <Text className="text-sm font-bold text-foreground">
                        Time tracking
                      </Text>
                    </View>
                    <Badge
                      variant="secondary"
                      className="border-0 bg-pastel-info px-2.5 py-1"
                    >
                      <Text className="text-xs font-bold text-brand-primary">
                        {timeEntries.reduce(
                          (sum, e) => sum + (Number(e.working_time) || 0),
                          0,
                        )}
                        m logged
                      </Text>
                    </Badge>
                  </View>

                  <View className="flex-row gap-1.5 rounded-xl border border-border/70 bg-secondary/60 p-1">
                    {TIME_PRESETS.map((preset) => {
                      const active = minutesInput === preset.value;
                      return (
                        <Button
                          key={`${preset.value}-${active ? "on" : "off"}`}
                          variant="ghost"
                          size="sm"
                          className={cn(
                            "h-8 flex-1 rounded-lg",
                            active && "bg-brand-navy",
                          )}
                          onPress={() => setMinutesInput(preset.value)}
                        >
                          <Text
                            className={cn(
                              "text-xs font-semibold",
                              active ? "text-white" : "text-muted-foreground",
                            )}
                          >
                            {preset.label}
                          </Text>
                        </Button>
                      );
                    })}
                  </View>

                  <View className="flex-row items-center gap-2">
                    <Input
                      value={minutesInput}
                      onChangeText={setMinutesInput}
                      keyboardType="number-pad"
                      placeholder="Minutes"
                      className="h-11 w-24 rounded-xl border-border/80 bg-background text-center font-semibold"
                    />
                    <Button
                      variant="navy"
                      className="h-11 flex-1 rounded-xl"
                      disabled={trackTime.isPending}
                      onPress={() => run(handleLogTime())}
                    >
                      <Text className="text-sm font-semibold text-white">
                        {trackTime.isPending ? "Logging..." : "Log Minutes"}
                      </Text>
                    </Button>
                  </View>

                  <ApiFeedback
                    error={timeQuery.error ?? activityQuery.error}
                    loading={timeQuery.isLoading}
                  />

                  {timeEntries.length > 0 ? (
                    <View className="overflow-hidden rounded-xl border border-border/60 bg-background">
                      {timeEntries.map((entry, idx) => (
                        <View
                          key={entry.id}
                          className={cn(
                            "flex-row items-center justify-between gap-2 px-3 py-2.5",
                            idx > 0 && "border-t border-border/60",
                          )}
                        >
                          <View className="min-w-0 flex-1 flex-row items-center gap-2">
                            <Icon
                              as={Clock3}
                              size={14}
                              className="text-brand-primary"
                            />
                            <Text
                              numberOfLines={1}
                              className="text-sm font-medium text-foreground"
                            >
                              {entry.assignee_detail?.full_name ?? "Member"}
                            </Text>
                          </View>
                          <Badge
                            variant="secondary"
                            className="border-0 bg-pastel-info"
                          >
                            <Text className="text-xs font-semibold text-brand-primary">
                              {entry.working_time}m
                            </Text>
                          </Badge>
                          <ConfirmAction
                            title="Delete time entry?"
                            triggerVariant="ghost"
                            triggerSize="sm"
                            triggerClassName="h-8 rounded-lg px-2"
                            triggerTextClassName="text-xs text-destructive"
                            onConfirm={() =>
                              extra.mutateAsync({
                                kind: "delete-time",
                                entryId: entry.id,
                              })
                            }
                          >
                            Delete
                          </ConfirmAction>
                        </View>
                      ))}
                    </View>
                  ) : null}
                </Card>

                <View className="gap-2.5">
                  <Text className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    Activity Log ({activities.length})
                  </Text>
                  <ActivityGroupList
                    items={activities}
                    showEmpty={!activityQuery.isLoading}
                  />
                  <LoadMore {...activityQuery} />
                </View>
              </View>
            ) : null}
          </ScrollView>
          </ScrollLoadMoreProvider>
        </KeyboardAvoidingView>
      </View>

      <Dialog
        open={!!editingChecklist}
        onOpenChange={(open) => {
          if (!open) setEditingChecklist(null);
        }}
      >
        <DialogContent variant="sheet" className="gap-3.5 px-5 pb-6 pt-3">
          <View className="mx-auto h-1 w-10 rounded-full bg-border" />
          <DialogHeader className="pr-10 text-left">
            <DialogTitle className="text-lg font-bold">
              Edit checklist item
            </DialogTitle>
          </DialogHeader>
          <Input
            accessibilityLabel="Checklist item title"
            value={editingChecklist?.title ?? ""}
            onChangeText={(title) =>
              setEditingChecklist((item) => (item ? { ...item, title } : null))
            }
            className="h-11 rounded-xl"
          />
          <ApiFeedback error={extra.error} />
          <Button
            variant="navy"
            className="h-11 rounded-xl"
            disabled={extra.isPending || !editingChecklist?.title?.trim()}
            onPress={() => {
              if (!editingChecklist?.title?.trim()) return;
              extra.mutate(
                {
                  kind: "edit-checklist",
                  itemId: editingChecklist.id,
                  title: editingChecklist.title.trim(),
                },
                { onSuccess: () => setEditingChecklist(null) },
              );
            }}
          >
            <Text className="text-sm font-semibold text-white">Save item</Text>
          </Button>
        </DialogContent>
      </Dialog>
      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent variant="sheet" className="gap-3 px-5 pb-6 pt-3">
          <View className="mx-auto h-1 w-10 rounded-full bg-border" />
          <DialogHeader className="pr-10 text-left">
            <DialogTitle className="text-lg font-bold">Edit Task</DialogTitle>
          </DialogHeader>
          {task ? (
            <TaskFields
              key={String(editOpen)}
              task={task}
              unitId={scope.unitId}
              projectId={scope.projectId}
              pending={updateTask.isPending}
              error={updateTask.error}
              onSave={(input) =>
                updateTask.mutate(input, {
                  onSuccess: () => setEditOpen(false),
                })
              }
            />
          ) : null}
        </DialogContent>
      </Dialog>
    </View>
  );
}
