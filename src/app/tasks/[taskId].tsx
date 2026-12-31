import { useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { StatusBar } from "expo-status-bar";
import * as WebBrowser from "expo-web-browser";
import {
  AlertCircle,
  ArrowLeft,
  Calendar,
  ChevronDown,
  ChevronRight,
  Clock3,
  ExternalLink,
  FileText,
  GitBranch,
  Link2,
  ListChecks,
  MoreVertical,
  Paperclip,
  Pencil,
  Plus,
  Trash2,
  Users,
} from "lucide-react-native";
import { useEffect, useState } from "react";
import { Pressable, RefreshControl, ScrollView, View } from "react-native";
import {
  SafeAreaView,
  useSafeAreaInsets,
} from "react-native-safe-area-context";

import { KeyboardSafeView } from "@/components/layout/keyboard-safe-view";
import { ActivityGroupList } from "@/components/ui/activity-groups";
import { ApiFeedback, LoadMore } from "@/components/ui/api-feedback";
import { TaskDetailSkeleton } from "@/components/ui/app-skeletons";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { CommentRichText } from "@/components/ui/comment-ui";
import {
  ConfirmAction,
  ConfirmAlertDialog,
} from "@/components/ui/confirm-action";
import { DateTimePickerField } from "@/components/ui/date-time-picker";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Text } from "@/components/ui/text";
import { MoveTaskSheet } from "@/features/milestones/move-task-sheet";
import { TaskComments } from "@/features/tasks/task-comments";
import { TaskFields } from "@/features/tasks/task-fields";
import { TaskTools } from "@/features/tasks/task-tools";
import {
  ScrollLoadMoreProvider,
  useInfiniteScroll,
  useScrollLoadMoreContainer,
} from "@/hooks/use-infinite-scroll";
import { messageText } from "@/lib/api/communication";
import { getApiErrorMessage, resolveMediaUrl } from "@/lib/api/config";
import { useCurrentEmployee } from "@/lib/api/hooks/use-business-units";
import { useTaskPermissions } from "@/lib/api/hooks/use-permissions";
import {
  useAddChecklistItem,
  useCreateMilestoneTask,
  useCreateTask,
  useDeleteDependency,
  useDeleteTask,
  useDeleteTaskAttachment,
  useExtraTaskAction,
  useMilestoneTaskStatuses,
  useSprintStatuses,
  useTaskActivity,
  useTaskAttachments,
  useTaskChecklist,
  useTaskComments,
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
import { qk } from "@/lib/api/query-keys";
import type { SprintChecklistItem } from "@/lib/api/types";
import {
  resolveSubtaskStatusLabel,
  resolveTaskStatus,
} from "@/lib/milestone-status";
import { cn } from "@/lib/utils";
import { hasRichTextMedia } from "@/lib/rich-text";
import { createReconnectingSocket } from "@/lib/ws/socket-client";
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
      pill: "border-destructive/30 bg-destructive/12",
      text: "text-destructive",
    };
  }
  if (key === "high") {
    return {
      pill: "border-warning/35 bg-pastel-warning",
      text: "text-warning",
    };
  }
  if (key === "low") {
    return {
      pill: "border-border/80 bg-muted",
      text: "text-muted-foreground",
    };
  }
  return {
    pill: "border-pastel-info-border bg-pastel-info",
    text: "text-primary",
  };
}

function formatLoggedMinutes(value: number): string {
  const minutes = Math.round(Number(value) || 0);
  if (minutes >= 60) {
    const hours = Math.floor(minutes / 60);
    const remainder = minutes % 60;
    return remainder ? `${hours}h ${remainder}m` : `${hours}h`;
  }
  return `${minutes}m`;
}

function statusPillStyle(
  category?: number,
  statusName?: string,
  milestoneCategory?: number,
) {
  const lower = (statusName ?? "").toLowerCase();
  if (milestoneCategory === 2 || lower.includes("review")) {
    return {
      trigger: "border-pastel-planning-border bg-pastel-planning",
      text: "text-planning",
    };
  }
  if (
    milestoneCategory === 3 ||
    (milestoneCategory !== undefined && milestoneCategory >= 5) ||
    category === 2 ||
    category === 3 ||
    lower.includes("done") ||
    lower.includes("complete") ||
    lower.includes("closed")
  ) {
    return {
      trigger: "border-success/25 bg-pastel-success",
      text: "text-success",
    };
  }
  if (
    milestoneCategory === 1 ||
    category === 1 ||
    lower.includes("progress") ||
    lower.includes("design")
  ) {
    return {
      trigger: "border-pastel-info-border bg-pastel-info",
      text: "text-primary",
    };
  }
  return {
    trigger: "border-border/80 bg-secondary",
    text: "text-foreground",
  };
}

function formatLocalYmd(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function minAllowedWorkDate(): string {
  const date = new Date();
  date.setDate(date.getDate() - 30);
  return formatLocalYmd(date);
}

function formatTimeEntryDate(value: string): string {
  const date = new Date(
    /^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T00:00:00` : value,
  );
  if (Number.isNaN(date.getTime())) return "Date unavailable";
  return date.toLocaleDateString([], {
    month: "short",
    day: "numeric",
  });
}

function TaskChecklistCard({
  items,
  newTitle,
  onChangeTitle,
  onAdd,
  addPending,
  canChange,
  togglePending,
  onToggle,
  onEdit,
}: {
  items: SprintChecklistItem[];
  newTitle: string;
  onChangeTitle: (value: string) => void;
  onAdd: () => void;
  addPending: boolean;
  canChange: boolean;
  togglePending: boolean;
  onToggle: (itemId: number, checked: boolean) => void;
  onEdit: (item: Pick<SprintChecklistItem, "id" | "title">) => void;
}) {
  const completedCount = items.filter((item) => item.is_checked).length;
  const progress = items.length ? (completedCount / items.length) * 100 : 0;

  return (
    <View className="overflow-hidden rounded-2xl border border-border/80 bg-card shadow-xs shadow-black/5">
      <View className="flex-row items-center justify-between px-4 pb-2.5 pt-3.5">
        <View className="flex-row items-center gap-2">
          <View className="size-7 items-center justify-center rounded-lg bg-pastel-info">
            <Icon as={ListChecks} size={14} className="text-primary" />
          </View>
          <Text className="text-sm font-bold text-foreground">Checklist</Text>
        </View>
        <View className="overflow-hidden rounded-[999px] bg-pastel-info px-2.5 py-0.5">
          <Text className="bg-transparent text-micro font-bold text-primary">
            {completedCount}/{items.length} done
          </Text>
        </View>
      </View>

      <View className="mx-4 mb-2.5 h-1.5 overflow-hidden rounded-full bg-secondary">
        {progress > 0 ? (
          <View
            className={cn(
              "h-full rounded-full",
              progress >= 100 ? "bg-success" : "bg-primary",
            )}
            style={{ width: `${progress}%` }}
          />
        ) : null}
      </View>

      {items.length === 0 ? (
        <View className="mx-4 border-t border-border/60 py-3.5">
          <Text className="text-xs text-muted-foreground">
            No checklist items yet.
          </Text>
        </View>
      ) : (
        items.map((item) => (
          <View
            key={item.id}
            className="mx-4 flex-row items-center gap-3 border-t border-border/60 py-3"
          >
            <Checkbox
              disabled={!canChange || togglePending}
              accessibilityLabel={item.title}
              checked={item.is_checked}
              onCheckedChange={(checked) => onToggle(item.id, Boolean(checked))}
              className="size-5.5 rounded-full border-border bg-background shadow-none"
              checkedClassName="border-primary"
              indicatorClassName="bg-primary"
              iconClassName="text-white"
            />
            <Pressable
              accessibilityRole={canChange ? "button" : "text"}
              accessibilityLabel={
                canChange ? `Edit ${item.title}` : item.title
              }
              disabled={!canChange}
              onPress={() => onEdit({ id: item.id, title: item.title })}
              className="flex-1 py-0.5 active:opacity-70"
            >
              <Text
                className={
                  item.is_checked
                    ? "text-sm text-muted-foreground line-through"
                    : "text-sm text-foreground"
                }
              >
                {item.title}
              </Text>
            </Pressable>
          </View>
        ))
      )}

      {canChange ? (
        <View className="mx-4 flex-row items-center gap-2 border-t border-border/60 py-2">
          <Icon as={Plus} size={16} className="text-muted-foreground" />
          <Input
            value={newTitle}
            onChangeText={onChangeTitle}
            placeholder="Add checklist item..."
            accessibilityLabel="Add checklist item"
            returnKeyType="done"
            onSubmitEditing={() => {
              if (!addPending && newTitle.trim()) onAdd();
            }}
            className="h-9 flex-1 border-0 bg-transparent px-0 text-sm shadow-none sm:h-9"
          />
          {newTitle.trim() ? (
            <Button
              variant="navy"
              size="sm"
              className="h-8 rounded-full px-3"
              disabled={addPending}
              onPress={onAdd}
            >
              <Text className="text-xs font-semibold text-white">Add</Text>
            </Button>
          ) : null}
        </View>
      ) : null}
    </View>
  );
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
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState<"details" | "comments" | "time">("details");
  const [newSubtaskTitle, setNewSubtaskTitle] = useState("");
  const [newCheckTitle, setNewCheckTitle] = useState("");
  const [minutesInput, setMinutesInput] = useState("30");
  const [workDate, setWorkDate] = useState(() => formatLocalYmd(new Date()));
  const me = useCurrentEmployee();

  const permissions = useTaskPermissions(scope.unitId, scope.projectId);
  const milestoneStatusesQuery = useMilestoneTaskStatuses(
    scope.unitId,
    scope.projectId,
    scope.milestoneId,
    { canInitialize: permissions.can("pms.change_milestone") },
  );
  const usesMilestoneStatuses = milestoneStatusesQuery.usesMilestoneStatuses;

  const taskQuery = useTaskDetail(scope);
  const commentsQuery = useTaskComments(scope);
  const statusesQuery = useSprintStatuses(
    scope,
    milestoneStatusesQuery.shouldFallbackToSprintStatuses,
  );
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
  const createMilestoneSubtask = useCreateMilestoneTask(scope);

  // Consistent Bottom Sheet States
  const [statusSheetOpen, setStatusSheetOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [actionsMenuOpen, setActionsMenuOpen] = useState(false);
  const [confirmDeleteTaskOpen, setConfirmDeleteTaskOpen] = useState(false);

  const toggleChecklist = useToggleChecklistItem(scope);
  const addChecklist = useAddChecklistItem(scope);
  const trackTime = useTrackTaskTime(scope);
  const updateDependency = useUpdateDependencyStatus(scope);
  const deleteDependency = useDeleteDependency(scope);
  const deleteAttachment = useDeleteTaskAttachment(scope);
  const extra = useExtraTaskAction(scope);
  const [actionError, setActionError] = useState<unknown>();
  const [editingChecklist, setEditingChecklist] = useState<{
    id: number;
    title: string;
  } | null>(null);
  const [deletingChecklistId, setDeletingChecklistId] = useState<number | null>(
    null,
  );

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
        void qc.invalidateQueries({
          queryKey: qk.tasks.sprintList(
            scope.unitId,
            scope.projectId,
            scope.milestoneId,
            scope.sprintId,
          ),
        });
        void qc.invalidateQueries({
          queryKey: qk.tasks.myTasks(),
        });
        void qc.invalidateQueries({
          queryKey: qk.milestones.statuses(
            scope.unitId,
            scope.projectId,
            scope.milestoneId,
          ),
        });
        void qc.invalidateQueries({
          queryKey: qk.milestones.statusTasks(
            scope.unitId,
            scope.projectId,
            scope.milestoneId,
          ),
        });
        void qc.invalidateQueries({
          queryKey: qk.sprints.all(
            scope.unitId,
            scope.projectId,
            scope.milestoneId,
          ),
        });
        void qc.invalidateQueries({
          queryKey: qk.milestones.all(scope.unitId, scope.projectId),
        });
      },
    });
    return () => handle.stop();
  }, [
    scope.taskId,
    scope.unitId,
    scope.projectId,
    scope.milestoneId,
    scope.sprintId,
    qc,
  ]);

  const task = taskQuery.data;
  const statuses = usesMilestoneStatuses
    ? milestoneStatusesQuery.statuses
    : (statusesQuery.data ?? []);
  const allMilestoneStatuses = milestoneStatusesQuery.allStatuses;
  const resolvedStatus = task
    ? resolveTaskStatus(task, statuses, {
        usesMilestoneStatuses,
        allMilestoneStatuses,
      })
    : null;
  const subtasks = subtasksQuery.data ?? [];
  const subtaskFallbackMilestoneStatus = new Map(
    (task?.subtasks ?? []).map((st) => [st.id, st.milestone_status ?? null]),
  );
  const dependencies = dependenciesQuery.data ?? [];
  const attachments = attachmentsQuery.data ?? [];
  const checklist = checklistQuery.data ?? [];
  const timeEntries = timeQuery.data ?? [];
  const totalLoggedMinutes = timeEntries.reduce(
    (sum, entry) => sum + (Number(entry.working_time) || 0),
    0,
  );
  const activities = activityQuery.data?.pages.flatMap((p) => p.results) ?? [];
  const commentCount = new Set(
    commentsQuery.data?.pages.flatMap((page) =>
      page.results.map((comment) => comment.id),
    ) ?? [],
  ).size;

  async function handleAddSubtask() {
    const trimmed = newSubtaskTitle.trim();
    if (!trimmed || !task) return;
    const initialStatus =
      statuses.find((item) => item.category === 0)?.id ??
      resolvedStatus?.statusId ??
      (usesMilestoneStatuses ? undefined : task.status);
    const inheritedAssignees = task.assignees
      .map((person) => person.project_member_id || person.id)
      .filter((id) => id > 0);
    if (usesMilestoneStatuses && initialStatus) {
      await createMilestoneSubtask.mutateAsync({
        statusId: initialStatus,
        input: {
          title: trimmed,
          description: "",
          priority: task.priority,
          start_date: null,
          due_date: task.due_date ?? null,
          parent: scope.taskId,
          assignees: inheritedAssignees,
          ...(scope.sprintId ? { sprint_id: scope.sprintId } : {}),
        },
      });
    } else if (initialStatus) {
      await createSubtask.mutateAsync({
        title: trimmed,
        description: "",
        status: initialStatus,
        original_status: initialStatus,
        sprint: scope.sprintId,
        priority: task.priority,
        start_date: null,
        due_date: task.due_date ?? null,
        position: subtasks.length,
        parent: scope.taskId,
        assignees: inheritedAssignees,
      });
    }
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
    const mins = Math.round(Number(minutesInput));
    if (!Number.isFinite(mins) || mins < 1 || mins > 1440) {
      setActionError(new Error("Enter between 1 and 1440 minutes."));
      return;
    }
    const today = formatLocalYmd(new Date());
    const chosenDate = workDate.trim().slice(0, 10) || today;
    if (chosenDate > today || chosenDate < minAllowedWorkDate()) {
      setActionError(
        new Error(
          "Work date must be within the last 30 days and not in the future.",
        ),
      );
      return;
    }
    setActionError(undefined);
    await trackTime.mutateAsync({
      work_date: chosenDate,
      working_time: mins,
    });
  }

  return (
    <View className="flex-1 bg-muted dark:bg-background">
      <StatusBar style="light" />
      <View className="mx-auto w-full max-w-2xl flex-1 bg-header-surface">
        {/* Balanced Navy Header */}
        <SafeAreaView
          edges={["top"]}
          className="flex-row items-center gap-3 px-4 py-3.5"
        >
          <Button
            variant="navyGhost"
            size="icon"
            className="size-10 rounded-full bg-white/15"
            accessibilityLabel="Go back"
            onPress={() => router.back()}
          >
            <Icon as={ArrowLeft} size={20} className="text-white" />
          </Button>
          <View className="min-w-0 flex-1 gap-0.5">
            <Text className="text-lg font-bold text-white" numberOfLines={1}>
              {task?.title ?? "Task Detail"}
            </Text>
            <Text className="text-xs text-blue-200" numberOfLines={1}>
              {task?.sprint_name ?? "Sprint Task"}
            </Text>
          </View>
          {task ? (
            <View className="flex-row items-center gap-2">
              {permissions.canChange ? (
                <Button
                  variant="navyGhost"
                  size="icon"
                  className="size-10 rounded-full bg-white/15"
                  accessibilityLabel="Edit task"
                  onPress={() => setEditOpen(true)}
                >
                  <Icon as={Pencil} size={17} className="text-white" />
                </Button>
              ) : null}
              {permissions.canChange || permissions.canDelete ? (
                <Button
                  variant="navyGhost"
                  size="icon"
                  className="size-10 rounded-full bg-white/15"
                  accessibilityLabel="Task actions"
                  onPress={() => setActionsMenuOpen(true)}
                >
                  <Icon as={MoreVertical} size={18} className="text-white" />
                </Button>
              ) : null}
            </View>
          ) : null}
        </SafeAreaView>

        <KeyboardSafeView className="flex-1 overflow-hidden rounded-t-[28px] bg-background">
          {/* Sticky Flush Underline Mother Tab Bar (Details | Comments | Time) */}
          <Tabs
            value={tab}
            onValueChange={(next) =>
              setTab(next as "details" | "comments" | "time")
            }
          >
            <TabsList className="h-12 w-full flex-row rounded-none border-b border-border bg-card px-2 py-0">
              {(
                [
                  { key: "details" as const, label: "Details" },
                  {
                    key: "comments" as const,
                    label: "Comments",
                    count: commentCount > 0 ? commentCount : undefined,
                  },
                  {
                    key: "time" as const,
                    label: "Time",
                    badgeText:
                      totalLoggedMinutes > 0
                        ? formatLoggedMinutes(totalLoggedMinutes)
                        : undefined,
                  },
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
                      {"count" in item && item.count !== undefined ? (
                        <View
                          className={cn(
                            "min-w-5 items-center justify-center overflow-hidden rounded-[999px] px-1.5 py-0.5",
                            active ? "bg-pastel-info" : "bg-muted",
                          )}
                        >
                          <Text
                            className={cn(
                              "text-micro font-bold leading-none",
                              active
                                ? "text-primary"
                                : "text-muted-foreground",
                            )}
                          >
                            {item.count > 99 ? "99+" : item.count}
                          </Text>
                        </View>
                      ) : null}
                      {"badgeText" in item && item.badgeText ? (
                        <View
                          className={cn(
                            "overflow-hidden rounded-[999px] px-2 py-0.5",
                            active ? "bg-pastel-info" : "bg-muted",
                          )}
                        >
                          <Text
                            className={cn(
                              "text-micro font-bold leading-none",
                              active
                                ? "text-primary"
                                : "text-muted-foreground",
                            )}
                          >
                            {item.badgeText}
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

          <ScrollLoadMoreProvider register={scrollContainer.register}>
            <ScrollView
              className="flex-1"
              keyboardShouldPersistTaps="handled"
              contentContainerClassName={cn(
                "gap-3.5 px-4 pt-3.5",
                tab === "comments" && "flex-grow",
              )}
              contentContainerStyle={{
                paddingBottom: Math.max(insets.bottom, 16) + 28,
              }}
              scrollEventThrottle={32}
              onScroll={(event) => {
                scrollContainer.handleScroll(event);
                activityInfinite.handleScroll(event);
              }}
              refreshControl={
                <RefreshControl
                  refreshing={
                    taskQuery.isRefetching ||
                    milestoneStatusesQuery.isRefetching
                  }
                  onRefresh={() => {
                    void taskQuery.refetch();
                    void milestoneStatusesQuery.refetch();
                    void subtasksQuery.refetch();
                    if (milestoneStatusesQuery.shouldFallbackToSprintStatuses) {
                      void statusesQuery.refetch();
                    }
                  }}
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
                  createMilestoneSubtask.error ??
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
                <View className="flex-row items-center gap-2.5 rounded-2xl border border-destructive/30 bg-destructive/10 p-4">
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
              ) : null}

              {taskQuery.isLoading && !task ? <TaskDetailSkeleton /> : null}

              {/* Quick-Action Strip: Bottom-Sheet Status Pill + Priority + Due Date */}
              {task ? (
                <View className="flex-row flex-wrap items-center gap-2">
                  {(() => {
                    const activeStatus = resolvedStatus?.activeStatus;
                    const waitingForMilestoneStatus =
                      milestoneStatusesQuery.isLoading &&
                      !usesMilestoneStatuses &&
                      typeof task.milestone_status === "number" &&
                      task.milestone_status > 0;
                    const statusLabel = waitingForMilestoneStatus
                      ? "Loading..."
                      : resolvedStatus?.label || "Status";
                    const style = waitingForMilestoneStatus
                      ? statusPillStyle(undefined, "")
                      : statusPillStyle(
                          resolvedStatus?.category ?? activeStatus?.category,
                          statusLabel,
                          resolvedStatus?.milestoneCategory,
                        );
                    const canOpenStatusSheet =
                      !waitingForMilestoneStatus &&
                      permissions.canChange &&
                      statuses.length > 0;

                    return (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Change task status, currently ${statusLabel}`}
                        disabled={!canOpenStatusSheet}
                        onPress={() => {
                          updateStatus.reset();
                          setStatusSheetOpen(true);
                        }}
                        className={cn(
                          "h-8 flex-row items-center gap-1 overflow-hidden rounded-[999px] border px-3 active:opacity-80",
                          style.trigger,
                        )}
                      >
                        <Text
                          className={cn(
                            "bg-transparent text-xs font-bold",
                            style.text,
                          )}
                        >
                          {statusLabel}
                        </Text>
                        {canOpenStatusSheet ? (
                          <Icon
                            as={ChevronDown}
                            size={13}
                            className={style.text}
                          />
                        ) : null}
                      </Pressable>
                    );
                  })()}

                  {(() => {
                    const pStyle = priorityBadgeStyle(task.priority);
                    return (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Edit task priority"
                        disabled={!permissions.canChange}
                        onPress={() => setEditOpen(true)}
                        className={cn(
                          "h-8 flex-row items-center overflow-hidden rounded-[999px] border px-3",
                          pStyle.pill,
                        )}
                      >
                        <Text
                          className={cn(
                            "bg-transparent text-xs font-bold capitalize",
                            pStyle.text,
                          )}
                        >
                          {task.priority}
                        </Text>
                      </Pressable>
                    );
                  })()}

                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Edit task due date"
                    disabled={!permissions.canChange}
                    onPress={() => setEditOpen(true)}
                    className="h-8 flex-row items-center gap-1.5 overflow-hidden rounded-[999px] border border-border/80 bg-card px-3"
                  >
                    <Icon
                      as={Calendar}
                      size={12}
                      className="text-muted-foreground"
                    />
                    <Text className="text-xs font-semibold text-foreground">
                      {task.due_date
                        ? formatTimeEntryDate(task.due_date)
                        : "No due date"}
                    </Text>
                  </Pressable>
                </View>
              ) : null}

              {tab === "details" && task ? (
                <View className="gap-3.5">
                  {/* Properties card: Assignees, Due date, Time */}
                  <View className="gap-3 rounded-2xl border border-border/80 bg-card p-4 shadow-xs shadow-black/5">
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Edit assignees"
                      disabled={!permissions.canChange}
                      onPress={() => setEditOpen(true)}
                      className="flex-row items-center justify-between"
                    >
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
                      <View className="flex-row items-center gap-2">
                        <View className="min-w-5 items-center justify-center overflow-hidden rounded-[999px] bg-muted px-2 py-0.5">
                          <Text className="text-micro font-bold text-muted-foreground">
                            {task.assignees.length}
                          </Text>
                        </View>
                        {permissions.canChange ? (
                          <View className="size-6 items-center justify-center rounded-full bg-secondary">
                            <Icon
                              as={Plus}
                              size={12}
                              className="text-foreground"
                            />
                          </View>
                        ) : null}
                      </View>
                    </Pressable>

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
                                  <Text className="text-micro font-bold text-primary">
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

                    <Pressable
                      accessibilityRole="button"
                      disabled={!permissions.canChange}
                      onPress={() => setEditOpen(true)}
                      className="flex-row items-center justify-between border-t border-border/60 pt-3"
                    >
                      <Text className="text-xs text-muted-foreground">
                        Due date
                      </Text>
                      <Text className="text-xs font-semibold text-foreground">
                        {task.due_date
                          ? formatTimeEntryDate(task.due_date)
                          : "Not set"}
                      </Text>
                    </Pressable>

                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Open time tab"
                      onPress={() => setTab("time")}
                      className="flex-row items-center justify-between border-t border-border/60 pt-3"
                    >
                      <Text className="text-xs text-muted-foreground">
                        Time logged
                      </Text>
                      <View className="flex-row items-center gap-1.5">
                        <Icon
                          as={Clock3}
                          size={13}
                          className="text-muted-foreground"
                        />
                        <Text className="text-xs font-semibold text-foreground">
                          {formatLoggedMinutes(totalLoggedMinutes)} logged
                        </Text>
                        <Icon
                          as={ChevronRight}
                          size={14}
                          className="text-muted-foreground"
                        />
                      </View>
                    </Pressable>
                  </View>

                  {/* Description card */}
                  <View className="gap-2.5 rounded-2xl border border-border/80 bg-card p-4 shadow-xs shadow-black/5">
                    <View className="flex-row items-center gap-2">
                      <View className="size-7 items-center justify-center rounded-lg bg-pastel-info">
                        <Icon
                          as={FileText}
                          size={14}
                          className="text-primary"
                        />
                      </View>
                      <Text className="text-sm font-bold text-foreground">
                        Description
                      </Text>
                    </View>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Edit description"
                      disabled={!permissions.canChange}
                      onPress={() => setEditOpen(true)}
                      className="rounded-xl bg-secondary/40 p-3.5"
                    >
                      {messageText(task.description) ||
                      hasRichTextMedia(task.description) ? (
                        <CommentRichText
                          raw={task.description}
                          compactImages
                          textClassName="text-sm leading-6 text-foreground"
                        />
                      ) : (
                        <Text className="text-xs italic leading-5 text-muted-foreground">
                          {permissions.canChange
                            ? "Tap to add a description"
                            : "No description provided."}
                        </Text>
                      )}
                    </Pressable>
                  </View>

                  <TaskChecklistCard
                    items={checklist}
                    newTitle={newCheckTitle}
                    onChangeTitle={setNewCheckTitle}
                    onAdd={() => run(handleAddChecklist())}
                    addPending={addChecklist.isPending}
                    canChange={permissions.canChange}
                    togglePending={toggleChecklist.isPending}
                    onToggle={(itemId, is_checked) =>
                      toggleChecklist.mutate({ itemId, is_checked })
                    }
                    onEdit={setEditingChecklist}
                  />

                  {/* Subtasks card */}
                  <View className="gap-3 rounded-2xl border border-border/80 bg-card p-4 shadow-xs shadow-black/5">
                    <View className="flex-row items-center justify-between">
                      <View className="flex-row items-center gap-2">
                        <View className="size-7 items-center justify-center rounded-lg bg-pastel-info">
                          <Icon
                            as={GitBranch}
                            size={14}
                            className="text-primary"
                          />
                        </View>
                        <Text className="text-sm font-bold text-foreground">
                          Subtasks
                        </Text>
                      </View>
                      <View className="min-w-5 items-center justify-center overflow-hidden rounded-[999px] bg-muted px-2 py-0.5">
                        <Text className="text-micro font-bold text-muted-foreground">
                          {subtasksQuery.data !== undefined
                            ? subtasks.length
                            : (task.subtask_count ?? subtasks.length)}
                        </Text>
                      </View>
                    </View>

                    <View className="flex-row gap-2">
                      <Input
                        value={newSubtaskTitle}
                        onChangeText={setNewSubtaskTitle}
                        placeholder="Add a subtask..."
                        className="h-10 flex-1 rounded-xl border-border/80 bg-background px-3.5"
                      />
                      <Button
                        variant="navy"
                        className="h-10 rounded-xl px-3.5"
                        disabled={
                          createSubtask.isPending ||
                          createMilestoneSubtask.isPending ||
                          !permissions.canAdd ||
                          !newSubtaskTitle.trim()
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
                          <Pressable
                            key={sub.id}
                            accessibilityRole="button"
                            className={cn(
                              "flex-row items-center justify-between gap-2.5 px-3.5 py-2.5 active:bg-secondary/40",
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
                            <View className="overflow-hidden rounded-[999px] bg-secondary px-2.5 py-0.5">
                              <Text className="bg-transparent text-micro font-semibold text-muted-foreground">
                                {resolveSubtaskStatusLabel(sub, statuses, {
                                  usesMilestoneStatuses,
                                  allMilestoneStatuses,
                                  fallbackMilestoneStatusId:
                                    subtaskFallbackMilestoneStatus.get(sub.id),
                                })}
                              </Text>
                            </View>
                          </Pressable>
                        ))}
                      </View>
                    ) : null}
                  </View>

                  {/* Quick actions: Upload files + Add blocker */}
                  <TaskTools scope={scope} canChange={permissions.canChange} />

                  {/* Dependencies card */}
                  <View className="gap-3 rounded-2xl border border-border/80 bg-card p-4 shadow-xs shadow-black/5">
                    <View className="flex-row items-center justify-between">
                      <View className="flex-row items-center gap-2">
                        <View className="size-7 items-center justify-center rounded-lg bg-pastel-warning">
                          <Icon as={Link2} size={14} className="text-warning" />
                        </View>
                        <Text className="text-sm font-bold text-foreground">
                          Blocked By
                        </Text>
                      </View>
                      <View className="min-w-5 items-center justify-center overflow-hidden rounded-[999px] bg-muted px-2 py-0.5">
                        <Text className="text-micro font-bold text-muted-foreground">
                          {dependencies.length}
                        </Text>
                      </View>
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
                              disabled={
                                !permissions.can("pms.change_taskdependency")
                              }
                              onPress={() =>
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
                            {permissions.can("pms.delete_taskdependency") ? (
                              <ConfirmAction
                                title="Remove dependency?"
                                triggerVariant="ghost"
                                triggerSize="icon"
                                triggerClassName="size-7 rounded-lg"
                                onConfirm={() =>
                                  deleteDependency.mutateAsync(dep.id)
                                }
                              >
                                <Icon
                                  as={Trash2}
                                  size={14}
                                  className="text-destructive"
                                />
                              </ConfirmAction>
                            ) : null}
                          </View>
                        ))}
                      </View>
                    ) : (
                      <Text className="text-xs text-muted-foreground">
                        No blocking dependencies.
                      </Text>
                    )}
                  </View>

                  {/* Attachments card */}
                  <View className="gap-3 rounded-2xl border border-border/80 bg-card p-4 shadow-xs shadow-black/5">
                    <View className="flex-row items-center justify-between">
                      <View className="flex-row items-center gap-2">
                        <View className="size-7 items-center justify-center rounded-lg bg-pastel-info">
                          <Icon
                            as={Paperclip}
                            size={14}
                            className="text-primary"
                          />
                        </View>
                        <Text className="text-sm font-bold text-foreground">
                          Attachments
                        </Text>
                      </View>
                      <View className="min-w-5 items-center justify-center overflow-hidden rounded-[999px] bg-muted px-2 py-0.5">
                        <Text className="text-micro font-bold text-muted-foreground">
                          {attachments.length}
                        </Text>
                      </View>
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
                                  className="text-primary"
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
                              {permissions.canChange ? (
                                <ConfirmAction
                                  title="Delete attachment?"
                                  triggerVariant="ghost"
                                  triggerSize="icon"
                                  triggerClassName="size-7 rounded-lg"
                                  onConfirm={() =>
                                    deleteAttachment.mutateAsync([att.id])
                                  }
                                >
                                  <Icon
                                    as={Trash2}
                                    size={14}
                                    className="text-destructive"
                                  />
                                </ConfirmAction>
                              ) : null}
                            </View>
                          );
                        })}
                      </View>
                    ) : (
                      <Text className="text-xs text-muted-foreground">
                        No attachments uploaded yet.
                      </Text>
                    )}
                  </View>
                </View>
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
                  <View className="gap-3 rounded-2xl border border-border/80 bg-card p-4 shadow-xs shadow-black/5">
                    <View className="flex-row items-center justify-between">
                      <View className="gap-0.5">
                        <Text className="text-2xl font-bold leading-7 text-foreground">
                          {formatLoggedMinutes(totalLoggedMinutes)}
                        </Text>
                        <Text className="text-xs text-muted-foreground">
                          logged · {timeEntries.length}{" "}
                          {timeEntries.length === 1 ? "entry" : "entries"}
                        </Text>
                      </View>
                      <View className="size-10 items-center justify-center rounded-xl bg-pastel-info">
                        <Icon as={Clock3} size={19} className="text-primary" />
                      </View>
                    </View>

                    <View className="flex-row gap-1.5 rounded-xl border border-border/70 bg-secondary/60 p-1">
                      {TIME_PRESETS.map((preset) => {
                        const active = minutesInput === preset.value;
                        return (
                          <Pressable
                            key={`${preset.value}-${active ? "on" : "off"}`}
                            accessibilityRole="button"
                            onPress={() => setMinutesInput(preset.value)}
                            className={cn(
                              "h-8 flex-1 items-center justify-center rounded-lg",
                              active ? "bg-brand-navy" : "bg-transparent",
                            )}
                          >
                            <Text
                              className={cn(
                                "text-xs font-semibold",
                                active
                                  ? "text-white"
                                  : "text-muted-foreground",
                              )}
                            >
                              {preset.label}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>

                    <View className="flex-row items-center gap-2">
                      <Input
                        value={minutesInput}
                        onChangeText={(next) => {
                          setMinutesInput(next);
                          setActionError(undefined);
                        }}
                        keyboardType="number-pad"
                        placeholder="Minutes"
                        accessibilityLabel="Minutes to log"
                        className="h-11 flex-1 rounded-xl border-border/80 bg-background px-3.5 font-semibold"
                      />
                      <View className="flex-1">
                        <DateTimePickerField
                          compact
                          mode="date"
                          label="Work date"
                          placeholder="Today"
                          accessibilityLabel="Time entry date"
                          value={workDate}
                          minDate={minAllowedWorkDate()}
                          maxDate={formatLocalYmd(new Date())}
                          onChange={(next) => {
                            setWorkDate(next || formatLocalYmd(new Date()));
                            setActionError(undefined);
                          }}
                        />
                      </View>
                    </View>

                    <Button
                      variant="navy"
                      className="h-11 rounded-xl"
                      disabled={trackTime.isPending}
                      onPress={() => run(handleLogTime())}
                    >
                      <Text className="text-sm font-semibold text-white">
                        {trackTime.isPending ? "Logging..." : "Log time"}
                      </Text>
                    </Button>

                    <ApiFeedback
                      error={timeQuery.error ?? activityQuery.error}
                      loading={timeQuery.isLoading}
                    />

                    {timeEntries.length > 0 ? (
                      <View className="overflow-hidden rounded-xl border border-border/60 bg-background">
                        {timeEntries.map((entry, idx) => {
                          const entryUserName =
                            entry.user?.full_name ??
                            entry.assignee_detail?.full_name ??
                            "Member";
                          const entryAvatarUri = resolveMediaUrl(
                            entry.user?.image ?? entry.assignee_detail?.image,
                          );
                          const entryUserId =
                            entry.user?.id ?? entry.assignee_detail?.id;
                          const canDeleteEntry =
                            typeof entry.is_mine === "boolean"
                              ? entry.is_mine
                              : Boolean(
                                  me.data &&
                                    entryUserId != null &&
                                    entryUserId === me.data.id,
                                );
                          const entryInitials = entryUserName
                            .split(/\s+/)
                            .filter(Boolean)
                            .slice(0, 2)
                            .map((part) => part[0]?.toUpperCase() ?? "")
                            .join("");
                          return (
                            <View
                              key={entry.id}
                              className={cn(
                                "flex-row items-center justify-between gap-2.5 px-3 py-2.5",
                                idx > 0 && "border-t border-border/60",
                              )}
                            >
                              <Avatar alt={entryUserName} className="size-8">
                                {entryAvatarUri ? (
                                  <AvatarImage
                                    source={{ uri: entryAvatarUri }}
                                  />
                                ) : null}
                                <AvatarFallback className="bg-pastel-info">
                                  <Text className="text-micro font-bold text-primary">
                                    {entryInitials || "M"}
                                  </Text>
                                </AvatarFallback>
                              </Avatar>
                              <View className="min-w-0 flex-1 gap-0.5">
                                <Text
                                  numberOfLines={1}
                                  className="text-sm font-semibold text-foreground"
                                >
                                  {entryUserName}
                                </Text>
                                <Text
                                  numberOfLines={1}
                                  className="text-caption text-muted-foreground"
                                >
                                  {formatTimeEntryDate(
                                    entry.work_date ||
                                      entry.end_date_time ||
                                      "",
                                  )}
                                </Text>
                              </View>
                              <View className="overflow-hidden rounded-[999px] bg-pastel-info px-2.5 py-0.5">
                                <Text className="bg-transparent text-xs font-bold text-primary">
                                  {formatLoggedMinutes(entry.working_time)}
                                </Text>
                              </View>
                              {canDeleteEntry ? (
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
                              ) : null}
                            </View>
                          );
                        })}
                      </View>
                    ) : !timeQuery.isLoading ? (
                      <View className="rounded-xl border border-dashed border-border/70 px-4 py-6">
                        <Text className="text-center text-xs text-muted-foreground">
                          No time entries yet.
                        </Text>
                      </View>
                    ) : null}
                  </View>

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
        </KeyboardSafeView>
      </View>

      {/* Bottom Sheet 1: Move Task Status (Identical to Sprint Details Status Sheet) */}
      <MoveTaskSheet
        open={statusSheetOpen}
        onOpenChange={(open) => {
          setStatusSheetOpen(open);
          if (!open) updateStatus.reset();
        }}
        task={task ?? null}
        statuses={statuses}
        allStatuses={usesMilestoneStatuses ? allMilestoneStatuses : undefined}
        selectedStatusId={
          resolvedStatus?.statusId ??
          (usesMilestoneStatuses ? task?.milestone_status : task?.status) ??
          null
        }
        canMoveToStatus={permissions.canMoveToStatus}
        pending={updateStatus.isPending}
        error={updateStatus.error}
        onSelectStatus={(statusId) => {
          if (!task) return;
          const currentId =
            resolvedStatus?.statusId ??
            (usesMilestoneStatuses ? task.milestone_status : task.status);
          if (currentId === statusId) {
            setStatusSheetOpen(false);
            return;
          }
          updateStatus.mutate(
            { statusId, useMilestoneStatus: usesMilestoneStatuses },
            {
              onSuccess: () => setStatusSheetOpen(false),
            },
          );
        }}
      />

      {/* Bottom Sheet 2: Header ⋮ Task Actions */}
      <Dialog open={actionsMenuOpen} onOpenChange={setActionsMenuOpen}>
        {actionsMenuOpen ? (
          <DialogContent variant="sheet" className="gap-3 px-5 pt-3">
            <View className="mx-auto h-1 w-10 rounded-full bg-border" />
            <DialogHeader className="border-b border-border/70 pb-3 pr-10 text-left">
              <DialogTitle className="text-lg font-bold tracking-tight text-foreground">
                Task actions
              </DialogTitle>
              <Text
                numberOfLines={1}
                className="text-xs text-muted-foreground"
              >
                {task?.title ?? "Manage this task"}
              </Text>
            </DialogHeader>
            <View className="divide-y divide-border/50 overflow-hidden rounded-2xl border border-border/80 bg-card">
              {permissions.canChange ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    setActionsMenuOpen(false);
                    setEditOpen(true);
                  }}
                  className="flex-row items-center gap-3 px-4 py-3.5 active:bg-secondary/50"
                >
                  <Icon as={Pencil} size={17} className="text-primary" />
                  <Text className="text-sm font-semibold text-foreground">
                    Edit task details
                  </Text>
                </Pressable>
              ) : null}

              {permissions.canDelete ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    setActionsMenuOpen(false);
                    setConfirmDeleteTaskOpen(true);
                  }}
                  className="flex-row items-center gap-3 px-4 py-3.5 active:bg-destructive/10"
                >
                  <Icon as={Trash2} size={17} className="text-destructive" />
                  <Text className="text-sm font-semibold text-destructive">
                    Delete task
                  </Text>
                </Pressable>
              ) : null}
            </View>
          </DialogContent>
        ) : null}
      </Dialog>

      {/* Confirm Delete Task */}
      <ConfirmAlertDialog
        open={confirmDeleteTaskOpen}
        onOpenChange={setConfirmDeleteTaskOpen}
        title="Delete task?"
        description="This moves the task to Trash where it can be restored later."
        confirmLabel="Delete"
        tone="destructive"
        pending={deleteTask.isPending}
        error={deleteTask.error}
        onConfirm={() => {
          void deleteTask
            .mutateAsync()
            .then(() => {
              setConfirmDeleteTaskOpen(false);
              router.back();
            })
            .catch(() => {
              /* Error surfaced in ConfirmAlertDialog */
            });
        }}
      />

      {/* Bottom Sheet 3: Edit Checklist Item */}
      <Dialog
        open={!!editingChecklist}
        onOpenChange={(open) => {
          if (!open) setEditingChecklist(null);
        }}
      >
        <DialogContent variant="sheet" className="gap-3.5 px-5 pt-3">
          <View className="mx-auto h-1 w-10 rounded-full bg-border" />
          <DialogHeader className="border-b border-border/70 pb-3 pr-10 text-left">
            <DialogTitle className="text-lg font-bold tracking-tight text-foreground">
              Edit checklist item
            </DialogTitle>
            <Text className="text-xs text-muted-foreground">
              Update the checklist label or remove it from this task
            </Text>
          </DialogHeader>

          <View className="gap-1.5">
            <Text className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              Item title
            </Text>
            <Input
              accessibilityLabel="Checklist item title"
              value={editingChecklist?.title ?? ""}
              onChangeText={(title) =>
                setEditingChecklist((item) =>
                  item ? { ...item, title } : null,
                )
              }
              className="h-11 rounded-xl border-border/80 bg-background px-3.5"
            />
          </View>

          <ApiFeedback error={extra.error} />

          <View className="flex-row gap-2.5 border-t border-border/70 pt-3">
            <Button
              variant="outline"
              className="h-11 gap-1.5 rounded-xl border-destructive/30 px-4"
              disabled={extra.isPending}
              onPress={() => {
                if (!editingChecklist) return;
                const id = editingChecklist.id;
                setEditingChecklist(null);
                setDeletingChecklistId(id);
              }}
            >
              <Icon as={Trash2} size={15} className="text-destructive" />
              <Text className="text-sm font-semibold text-destructive">
                Delete
              </Text>
            </Button>
            <Button
              variant="navy"
              className="h-11 flex-1 rounded-xl"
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
              <Text className="text-sm font-semibold text-white">
                Save item
              </Text>
            </Button>
          </View>
        </DialogContent>
      </Dialog>

      <ConfirmAlertDialog
        open={deletingChecklistId !== null}
        onOpenChange={(open) => {
          if (!open) setDeletingChecklistId(null);
        }}
        title="Delete checklist item?"
        description="This item will be permanently removed from the checklist."
        confirmLabel="Delete"
        tone="destructive"
        pending={extra.isPending}
        error={extra.error}
        onConfirm={() => {
          if (deletingChecklistId === null) return;
          void extra
            .mutateAsync({
              kind: "delete-checklist",
              itemId: deletingChecklistId,
            })
            .then(() => setDeletingChecklistId(null))
            .catch(() => {
              /* Error displayed in ConfirmAlertDialog */
            });
        }}
      />

      {/* Bottom Sheet 4: Edit Task */}
      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent variant="sheet" className="gap-3 px-5 pt-3">
          <View className="mx-auto h-1 w-10 rounded-full bg-border" />
          <DialogHeader className="border-b border-border/70 pb-3 pr-10 text-left">
            <DialogTitle className="text-lg font-bold tracking-tight text-foreground">
              Edit task
            </DialogTitle>
            <Text className="text-xs text-muted-foreground">
              Update title, priority, dates, or assigned members
            </Text>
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
