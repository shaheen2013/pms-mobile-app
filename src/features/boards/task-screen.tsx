import { router, useLocalSearchParams } from "expo-router";
import { StatusBar } from "expo-status-bar";
import {
  ArrowLeft,
  CalendarDays,
  Check,
  ChevronDown,
  Clock3,
  Flag,
  MoreVertical,
  PencilLine,
  Share2,
  Star,
  Trash2,
  Users,
} from "lucide-react-native";
import { useState } from "react";
import {
  Pressable,
  RefreshControl,
  ScrollView,
  Share,
  View,
} from "react-native";
import {
  SafeAreaView,
  useSafeAreaInsets,
} from "react-native-safe-area-context";

import { KeyboardSafeView } from "@/components/layout/keyboard-safe-view";
import { ActivityGroupList } from "@/components/ui/activity-groups";
import { ApiFeedback, LoadMore } from "@/components/ui/api-feedback";
import { AssigneePicker } from "@/components/ui/assignee-picker";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { ConfirmAlertDialog } from "@/components/ui/confirm-action";
import { DateTimePickerField } from "@/components/ui/date-time-picker";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  SheetScrollView,
  useDialogSheetMetrics,
  useSheetScroll,
} from "@/components/ui/dialog";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { PriorityPicker } from "@/components/ui/semantic-pills";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Text } from "@/components/ui/text";
import {
  canEditBoardTasks,
  canManageBoard,
  DONE_COLUMN_CATEGORY,
  doneAccessProblem,
  doneRuleProblem,
} from "@/features/boards/permissions";
import { useBoardFavorite } from "@/features/boards/queries";
import { BoardSubtasks } from "@/features/boards/subtasks";
import { BoardTaskComments } from "@/features/boards/task-comments";
import { BoardTaskProperties } from "@/features/boards/task-properties";
import { validTaskDates } from "@/features/tasks/task-fields";
import {
  ScrollLoadMoreProvider,
  useInfiniteScroll,
  useScrollLoadMoreContainer,
} from "@/hooks/use-infinite-scroll";
import { messageText } from "@/lib/api/communication";
import {
  useBoardColumns,
  useBoardDetail,
  useBoardTaskActivity,
  useBoardTaskComments,
  useBoardTaskDetail,
  useBoardTasks,
  useDeleteBoardTask,
  useUpdateBoardTask,
} from "@/lib/api/hooks/use-boards-blockers";
import { useCurrentEmployee } from "@/lib/api/hooks/use-business-units";
import { useUnitPermissions } from "@/lib/api/hooks/use-permissions";
import type { BoardPerson, BoardPriority } from "@/lib/api/types";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/store/use-auth-store";

type TaskSheet =
  | null
  | "edit"
  | "status"
  | "assignees"
  | "schedule"
  | "priority"
  | "time"
  | "more";

type DetailTab = "details" | "comments" | "activity";

const MONTHS_SHORT = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

function formatShortDate(iso?: string | null): string | null {
  if (!iso) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso.trim());
  if (!match) return iso;
  const monthIdx = Number(match[2]) - 1;
  const day = Number(match[3]);
  const month = MONTHS_SHORT[monthIdx];
  if (!month || !Number.isFinite(day)) return iso;
  return `${month} ${day}`;
}

function formatDateRangeLabel(
  start?: string | null,
  due?: string | null,
): string {
  const s = formatShortDate(start);
  const d = formatShortDate(due);
  if (s && d) return `${s} → ${d}`;
  if (d) return d;
  if (s) return `From ${s}`;
  return "Set dates";
}

function initialsOf(name?: string | null): string {
  return (
    (name ?? "?")
      .split(" ")
      .filter(Boolean)
      .map((part) => part[0])
      .slice(0, 2)
      .join("")
      .toUpperCase() || "?"
  );
}

function priorityChipStyle(priority?: BoardPriority) {
  if (priority === "urgent") {
    return {
      label: "Urgent",
      bg: "border-destructive/30 bg-destructive/12",
      text: "text-destructive",
    };
  }
  if (priority === "high") {
    return {
      label: "High",
      bg: "border-warning/35 bg-pastel-warning",
      text: "text-warning",
    };
  }
  return {
    label: "Low",
    bg: "border-pastel-info-border bg-pastel-info",
    text: "text-primary",
  };
}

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
  columnId: initialColumnId,
  taskId,
}: {
  unitId: number;
  boardId: number;
  columnId: number;
  taskId: number;
}) {
  const insets = useSafeAreaInsets();
  const hasExplicitColumnId =
    Number.isFinite(initialColumnId) && initialColumnId > 0;
  const board = useBoardDetail(unitId, boardId);
  const unitPermissions = useUnitPermissions(unitId);
  const boardTasksQuery = useBoardTasks(
    hasExplicitColumnId ? undefined : unitId,
    hasExplicitColumnId ? undefined : boardId,
  );
  const locatedTask = !hasExplicitColumnId
    ? boardTasksQuery.data?.find((item) => item.id === taskId)
    : undefined;
  const columnId = hasExplicitColumnId
    ? initialColumnId
    : (locatedTask?.column ?? 0);

  const query = useBoardTaskDetail(unitId, boardId, columnId, taskId);
  const columnsQuery = useBoardColumns(unitId, boardId);
  const commentsQuery = useBoardTaskComments(unitId, boardId, columnId, taskId);
  const activity = useBoardTaskActivity(unitId, boardId, columnId, taskId);
  const me = useCurrentEmployee();
  const update = useUpdateBoardTask(unitId, boardId);
  const remove = useDeleteBoardTask(unitId, boardId);
  const favorite = useBoardFavorite(unitId);

  const [tab, setTab] = useState<DetailTab>("details");
  const [sheet, setSheet] = useState<TaskSheet>(null);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [draftTitle, setDraftTitle] = useState("");
  const [draftDescription, setDraftDescription] = useState("");
  const [draftAssignees, setDraftAssignees] = useState<number[]>([]);
  const [draftStart, setDraftStart] = useState("");
  const [draftDue, setDraftDue] = useState("");
  const [sheetError, setSheetError] = useState<unknown>();

  const scrollContainer = useScrollLoadMoreContainer();
  const activityInfinite = useInfiniteScroll(activity, {
    enabled: tab === "activity",
  });

  const task = query.data;
  const canEdit = canEditBoardTasks(board.data?.my_role);
  const canManage = canManageBoard(board.data?.my_role);
  const columns = columnsQuery.data ?? board.data?.columns ?? [];
  const members = board.data?.members ?? [];
  const activeColumn = columns.find((column) => column.id === task?.column);
  const doneColumnIds = columns
    .filter((col) => col.category === DONE_COLUMN_CATEGORY)
    .map((col) => col.id);

  const taskOverdue = Boolean(
    task?.due_date &&
      task.due_date < new Date().toLocaleDateString("en-CA") &&
      activeColumn?.category !== DONE_COLUMN_CATEGORY,
  );

  const commentCount =
    commentsQuery.data?.pages.reduce(
      (sum, page) => sum + page.results.length,
      0,
    ) ?? 0;

  const assignedPeople: BoardPerson[] = (task?.assignee_ids ?? [])
    .map(
      (id) =>
        members.find((m) => m.id === id || m.user.id === id)?.user ?? null,
    )
    .filter((person): person is BoardPerson => person !== null);

  function openEditDetailsSheet() {
    if (!task || !canEdit) return;
    setDraftTitle(task.title);
    setDraftDescription(messageText(task.description));
    setSheetError(undefined);
    setSheet("edit");
  }

  async function saveDetails() {
    if (!task) return;
    const value = draftTitle.trim();
    if (!value) {
      setSheetError(new Error("Enter a card title."));
      return;
    }
    setSheetError(undefined);
    try {
      await update.mutateAsync({
        columnId: task.column,
        taskId: task.id,
        input: { title: value, description: draftDescription.trim() },
      });
      setSheet(null);
    } catch (err) {
      setSheetError(err);
    }
  }

  function handleMoveColumn(target: number) {
    if (!task || target === task.column) {
      setSheet(null);
      return;
    }
    const targetCol = columns.find((column) => column.id === target);
    const canUseDone =
      unitPermissions.isSuperuser ||
      unitPermissions.hasOwnership ||
      board.data?.my_role === "owner";
    const problem =
      doneAccessProblem(targetCol, canUseDone) ??
      doneRuleProblem(targetCol, task);
    if (problem) {
      setSheetError(new Error(problem));
      return;
    }
    setSheetError(undefined);
    update.mutate(
      {
        columnId: task.column,
        taskId: task.id,
        input: { column: target },
      },
      {
        onSuccess: () => {
          setSheet(null);
          router.setParams({ columnId: String(target) });
        },
        onError: setSheetError,
      },
    );
  }

  function handleSaveAssignees() {
    if (!task) return;
    const doneProblem = doneRuleProblem(
      activeColumn,
      { ...task, assignee_ids: draftAssignees },
      "keep",
    );
    if (doneProblem) {
      setSheetError(new Error(doneProblem));
      return;
    }
    setSheetError(undefined);
    update.mutate(
      {
        columnId: task.column,
        taskId: task.id,
        input: { assignees: draftAssignees },
      },
      {
        onSuccess: () => setSheet(null),
        onError: setSheetError,
      },
    );
  }

  function handleSaveSchedule() {
    if (!task) return;
    const problem = validTaskDates(draftStart, draftDue);
    if (problem) {
      setSheetError(new Error(problem));
      return;
    }
    setSheetError(undefined);
    update.mutate(
      {
        columnId: task.column,
        taskId: task.id,
        input: {
          start_date: draftStart || null,
          due_date: draftDue || null,
        },
      },
      {
        onSuccess: () => setSheet(null),
        onError: setSheetError,
      },
    );
  }

  function handleSelectPriority(next: "urgent" | "high" | "low") {
    if (!task) return;
    setSheetError(undefined);
    update.mutate(
      {
        columnId: task.column,
        taskId: task.id,
        input: { priority: next },
      },
      {
        onSuccess: () => setSheet(null),
        onError: setSheetError,
      },
    );
  }

  async function handleShare() {
    if (!task) return;
    const boardName = board.data?.name ?? "Board";
    try {
      await Share.share({
        title: `${boardName} / #${task.id}`,
        message: `${boardName} / #${task.id}: ${task.title}`,
      });
    } catch {
      // User dismissed share sheet
    }
  }

  const taskNotFoundError =
    !hasExplicitColumnId && boardTasksQuery.isSuccess && !locatedTask
      ? new Error(
          "This task could not be found. It may have been moved or deleted.",
        )
      : undefined;
  const isResolvingTask =
    query.isLoading || (!hasExplicitColumnId && boardTasksQuery.isLoading);

  function refresh() {
    if (!hasExplicitColumnId) void boardTasksQuery.refetch();
    void query.refetch();
    void board.refetch();
    void commentsQuery.refetch();
    void activity.refetch();
  }

  const pMeta = priorityChipStyle(task?.priority);
  const descriptionBody = task ? messageText(task.description) : "";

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
            <Text
              numberOfLines={1}
              className="text-lg font-bold text-white"
            >
              {board.data?.name ?? "Board"}
              <Text className="text-base font-normal text-blue-200/75">
                {" / "}
              </Text>
              {task ? `#${task.id}` : "..."}
            </Text>
          </View>
          {task ? (
            <View className="flex-row items-center gap-2">
              <Button
                variant="navyGhost"
                size="icon"
                className="size-10 rounded-full bg-white/15"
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
                  className={task.is_favorite ? "text-amber-300" : "text-white"}
                  fill={task.is_favorite ? "#fcd34d" : "none"}
                />
              </Button>
              <Button
                variant="navyGhost"
                size="icon"
                className="size-10 rounded-full bg-white/15"
                accessibilityLabel="More task actions"
                onPress={() => {
                  setSheetError(undefined);
                  setSheet("more");
                }}
              >
                <Icon as={MoreVertical} size={18} className="text-white" />
              </Button>
            </View>
          ) : null}
        </SafeAreaView>

        {/* Rounded White Sheet with Sticky Flush Underline Mother Tabs */}
        <KeyboardSafeView className="flex-1 overflow-hidden rounded-t-[28px] bg-background">
          {task ? (
            <Tabs
              value={tab}
              onValueChange={(next) => setTab(next as DetailTab)}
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
                    { key: "activity" as const, label: "Activity" },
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
          ) : null}

          <ScrollLoadMoreProvider register={scrollContainer.register}>
            <ScrollView
              className="flex-1"
              keyboardShouldPersistTaps="handled"
              contentContainerClassName="gap-3.5 px-4 pt-3.5"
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
                  refreshing={query.isRefetching}
                  onRefresh={refresh}
                />
              }
            >
              <ApiFeedback
                error={
                  taskNotFoundError ??
                  boardTasksQuery.error ??
                  query.error ??
                  board.error ??
                  columnsQuery.error ??
                  update.error ??
                  favorite.error
                }
                loading={isResolvingTask}
                skeletonVariant="detail"
                onRetry={refresh}
              />

              {task && tab === "details" ? (
                <View className="gap-3.5">
                  {/* 2-Band Hero Card: Title + Interactive Pill Controls + Tinted Description Strip */}
                  <View className="overflow-hidden rounded-2xl border border-border/80 bg-card shadow-xs shadow-black/5">
                    {/* Top Band: Task Title & Interactive Pill Triggers */}
                    <View className="gap-3 px-4 pb-3.5 pt-4">
                      <Pressable
                        accessibilityRole={canEdit ? "button" : undefined}
                        accessibilityLabel="Edit card title"
                        disabled={!canEdit}
                        onPress={openEditDetailsSheet}
                        className="active:opacity-75"
                      >
                        <Text
                          role="heading"
                          aria-level={1}
                          className="text-lg font-extrabold leading-6 text-foreground"
                        >
                          {task.title}
                        </Text>
                      </Pressable>

                      <View className="flex-row flex-wrap items-center gap-2">
                        {/* 1. Status Pill */}
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel="Move card to column"
                          disabled={!canEdit || update.isPending}
                          onPress={() => {
                            setSheetError(undefined);
                            setSheet("status");
                          }}
                          className="h-8 flex-row items-center gap-1 overflow-hidden rounded-[999px] border border-pastel-info-border bg-pastel-info px-3 active:opacity-80"
                        >
                          <Text className="bg-transparent text-xs font-bold text-primary">
                            {activeColumn?.name ?? "Status"}
                          </Text>
                          {canEdit ? (
                            <Icon
                              as={ChevronDown}
                              size={13}
                              className="text-primary"
                            />
                          ) : null}
                        </Pressable>

                        {/* 2. Priority Pill */}
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel="Edit card priority"
                          disabled={!canEdit || update.isPending}
                          onPress={() => {
                            setSheetError(undefined);
                            setSheet("priority");
                          }}
                          className={cn(
                            "h-8 flex-row items-center gap-1 overflow-hidden rounded-[999px] border px-3 active:opacity-80",
                            pMeta.bg,
                          )}
                        >
                          <Icon as={Flag} size={12} className={pMeta.text} />
                          <Text
                            className={cn(
                              "bg-transparent text-xs font-bold",
                              pMeta.text,
                            )}
                          >
                            {pMeta.label}
                          </Text>
                          {canEdit ? (
                            <Icon
                              as={ChevronDown}
                              size={13}
                              className={pMeta.text}
                            />
                          ) : null}
                        </Pressable>

                        {/* 3. Date Range Pill */}
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel="Edit card schedule"
                          disabled={!canEdit || update.isPending}
                          onPress={() => {
                            setDraftStart(task.start_date ?? "");
                            setDraftDue(task.due_date ?? "");
                            setSheetError(undefined);
                            setSheet("schedule");
                          }}
                          className={cn(
                            "h-8 flex-row items-center gap-1.5 overflow-hidden rounded-[999px] border px-3 active:opacity-80",
                            taskOverdue
                              ? "border-destructive/30 bg-destructive/12"
                              : "border-border/80 bg-background",
                          )}
                        >
                          <Icon
                            as={CalendarDays}
                            size={12}
                            className={
                              taskOverdue
                                ? "text-destructive"
                                : "text-muted-foreground"
                            }
                          />
                          <Text
                            className={cn(
                              "bg-transparent text-xs font-semibold",
                              taskOverdue
                                ? "text-destructive"
                                : "text-foreground",
                            )}
                          >
                            {formatDateRangeLabel(
                              task.start_date,
                              task.due_date,
                            )}
                          </Text>
                          {canEdit ? (
                            <Icon
                              as={ChevronDown}
                              size={13}
                              className={
                                taskOverdue
                                  ? "text-destructive"
                                  : "text-muted-foreground"
                              }
                            />
                          ) : null}
                        </Pressable>

                        {/* 4. Time Logged Pill */}
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel="Log time on card"
                          onPress={() => {
                            setSheetError(undefined);
                            setSheet("time");
                          }}
                          className="h-8 flex-row items-center gap-1.5 overflow-hidden rounded-[999px] border border-border/80 bg-background px-3 active:opacity-80"
                        >
                          <Icon
                            as={Clock3}
                            size={12}
                            className="text-muted-foreground"
                          />
                          <Text className="text-xs font-semibold text-foreground">
                            {Number(task.tracked_time ?? 0)}m logged
                          </Text>
                          <Icon
                            as={ChevronDown}
                            size={13}
                            className="text-muted-foreground"
                          />
                        </Pressable>
                      </View>
                    </View>

                    {/* Tinted Footer Strip: Clean Description on Left, Overlapping Assignees on Right */}
                    <View className="flex-row items-center justify-between gap-3 border-t border-border/50 bg-muted/35 px-4 py-3">
                      <Pressable
                        accessibilityRole={canEdit ? "button" : undefined}
                        accessibilityLabel="Edit card description"
                        disabled={!canEdit}
                        onPress={openEditDetailsSheet}
                        className="min-w-0 flex-1 active:opacity-75"
                      >
                        <Text
                          className={
                            descriptionBody
                              ? "text-sm leading-5 text-foreground"
                              : "text-xs italic leading-5 text-muted-foreground"
                          }
                        >
                          {descriptionBody ||
                            (canEdit
                              ? "Tap to add a description..."
                              : "No description yet.")}
                        </Text>
                      </Pressable>

                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Edit card assignees"
                        disabled={!canEdit || update.isPending}
                        onPress={() => {
                          setDraftAssignees(task.assignee_ids);
                          setSheetError(undefined);
                          setSheet("assignees");
                        }}
                        className="shrink-0 flex-row items-center rounded-full border border-border/70 bg-card px-2 py-1 active:bg-secondary/60"
                      >
                        {assignedPeople.length > 0 ? (
                          <View className="flex-row items-center pl-1">
                            {assignedPeople.slice(0, 3).map((person) => (
                              <Avatar
                                key={person.id}
                                alt={person.full_name}
                                className="-ml-1.5 size-6 border-2 border-card"
                              >
                                {person.image ? (
                                  <AvatarImage
                                    source={{ uri: person.image }}
                                  />
                                ) : null}
                                <AvatarFallback className="bg-pastel-info">
                                  <Text className="text-micro font-bold text-primary">
                                    {initialsOf(person.full_name)}
                                  </Text>
                                </AvatarFallback>
                              </Avatar>
                            ))}
                            {assignedPeople.length > 3 ? (
                              <Text className="ml-1 text-micro font-bold text-muted-foreground">
                                +{assignedPeople.length - 3}
                              </Text>
                            ) : null}
                          </View>
                        ) : (
                          <View className="flex-row items-center gap-1 px-1">
                            <Icon
                              as={Users}
                              size={12}
                              className="text-muted-foreground"
                            />
                            <Text className="text-micro font-semibold text-muted-foreground">
                              Assign
                            </Text>
                          </View>
                        )}
                      </Pressable>
                    </View>
                  </View>

                  {/* Collapsible Subtasks Card */}
                  <BoardSubtasks
                    key={`${task.id}:${task.column}`}
                    unitId={unitId}
                    boardId={boardId}
                    task={task}
                    canEdit={canEdit}
                    doneColumnIds={doneColumnIds}
                  />
                </View>
              ) : null}

              {task && tab === "comments" ? (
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

              {task && tab === "activity" ? (
                <View className="gap-3">
                  <ApiFeedback
                    loading={activity.isLoading}
                    skeletonVariant="compact"
                    error={activity.error}
                  />
                  <ActivityGroupList
                    items={
                      activity.data?.pages.flatMap((page) => page.results) ?? []
                    }
                    showEmpty={!activity.isLoading && !activity.isError}
                  />
                  <LoadMore {...activity} />
                </View>
              ) : null}
            </ScrollView>
          </ScrollLoadMoreProvider>
        </KeyboardSafeView>
      </View>

      {/* Bottom Sheet 0: Edit Card Title & Description */}
      {task ? (
        <Dialog
          open={sheet === "edit"}
          onOpenChange={(open) => {
            if (!open) setSheet(null);
          }}
        >
          <DialogContent variant="sheet" className="gap-3 px-5 pt-3">
            <EditBoardCardSheetBody
              title={draftTitle}
              setTitle={setDraftTitle}
              description={draftDescription}
              setDescription={setDraftDescription}
              pending={update.isPending}
              error={sheetError}
              onCancel={() => setSheet(null)}
              onSave={() => void saveDetails()}
            />
          </DialogContent>
        </Dialog>
      ) : null}

      {/* Bottom Sheet 1: Status / Column Picker */}
      {task ? (
        <Dialog
          open={sheet === "status"}
          onOpenChange={(open) => {
            if (!open) setSheet(null);
          }}
        >
          <DialogContent variant="sheet" className="gap-3 px-5 pt-3">
            <View className="mx-auto h-1 w-10 rounded-full bg-border" />
            <DialogHeader className="border-b border-border/70 pb-3 pr-10 text-left">
              <DialogTitle className="text-lg font-bold tracking-tight text-foreground">
                Move to status
              </DialogTitle>
              <Text className="text-xs text-muted-foreground">
                Choose a board column for this card
              </Text>
            </DialogHeader>
            <ApiFeedback error={sheetError} />
            <SheetScrollView
              showsVerticalScrollIndicator={false}
              contentContainerClassName="gap-1.5 pb-2"
            >
              {columns.map((column) => {
                const selected = column.id === task.column;
                return (
                  <Pressable
                    key={column.id}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    disabled={update.isPending}
                    onPress={() => handleMoveColumn(column.id)}
                    className={cn(
                      "flex-row items-center justify-between rounded-2xl border px-3.5 py-3 active:bg-secondary/40",
                      selected
                        ? "border-primary/45 bg-pastel-info/45"
                        : "border-border/75 bg-card",
                    )}
                  >
                    <View className="flex-row items-center gap-3">
                      <View
                        className="size-3 rounded-full"
                        style={{ backgroundColor: column.color ?? "#94a3b8" }}
                      />
                      <Text
                        className={cn(
                          "text-sm",
                          selected
                            ? "font-bold text-primary"
                            : "font-semibold text-foreground",
                        )}
                      >
                        {column.name}
                      </Text>
                    </View>
                    {selected ? (
                      <View className="size-6 items-center justify-center rounded-full bg-pastel-info">
                        <Icon as={Check} size={13} className="text-primary" />
                      </View>
                    ) : null}
                  </Pressable>
                );
              })}
            </SheetScrollView>
          </DialogContent>
        </Dialog>
      ) : null}

      {/* Bottom Sheet 2: Assignees */}
      {task ? (
        <Dialog
          open={sheet === "assignees"}
          onOpenChange={(open) => {
            if (!open) setSheet(null);
          }}
        >
          <DialogContent variant="sheet" className="gap-3.5 px-5 pt-3">
            <View className="mx-auto h-1 w-10 rounded-full bg-border" />
            <DialogHeader className="border-b border-border/70 pb-3 pr-10 text-left">
              <DialogTitle className="text-lg font-bold tracking-tight text-foreground">
                Assignees
              </DialogTitle>
              <Text className="text-xs text-muted-foreground">
                Select board members responsible for this card
              </Text>
            </DialogHeader>
            <ApiFeedback error={sheetError} />
            <AssigneePicker
              people={members.map((member) => ({
                id: member.id,
                name: member.user.full_name,
                email: member.user.email,
                image: member.user.image,
              }))}
              value={draftAssignees}
              onChange={setDraftAssignees}
              meEmail={me.data?.email}
              emptyText="Invite board members to assign tasks."
            />
            <View className="flex-row gap-2.5 border-t border-border/70 pt-3">
              <Button
                variant="outline"
                className="h-11 rounded-xl border-border/80 px-4"
                disabled={update.isPending}
                onPress={() => setSheet(null)}
              >
                <Text className="text-sm font-semibold text-muted-foreground">
                  Cancel
                </Text>
              </Button>
              <Button
                variant="navy"
                className="h-11 flex-1 rounded-xl"
                disabled={update.isPending}
                onPress={handleSaveAssignees}
              >
                <Text className="text-sm font-semibold text-white">
                  {update.isPending ? "Saving..." : "Save assignees"}
                </Text>
              </Button>
            </View>
          </DialogContent>
        </Dialog>
      ) : null}

      {/* Bottom Sheet 3: Schedule (Start & Due Date) */}
      {task ? (
        <Dialog
          open={sheet === "schedule"}
          onOpenChange={(open) => {
            if (!open) setSheet(null);
          }}
        >
          <DialogContent variant="sheet" className="gap-3.5 px-5 pt-3">
            <View className="mx-auto h-1 w-10 rounded-full bg-border" />
            <DialogHeader className="border-b border-border/70 pb-3 pr-10 text-left">
              <DialogTitle className="text-lg font-bold tracking-tight text-foreground">
                Schedule
              </DialogTitle>
              <Text className="text-xs text-muted-foreground">
                Update the start and due dates for this card
              </Text>
            </DialogHeader>
            <ApiFeedback error={sheetError} />
            <View className="flex-row gap-2.5">
              <View className="min-w-0 flex-1 gap-1.5">
                <Text className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  Start date
                </Text>
                <DateTimePickerField
                  compact
                  label="Start date"
                  placeholder="Start date"
                  accessibilityLabel="Start date"
                  value={draftStart}
                  onChange={setDraftStart}
                  maxDate={draftDue || undefined}
                  rangeStart={draftStart}
                  rangeEnd={draftDue}
                />
              </View>
              <View className="min-w-0 flex-1 gap-1.5">
                <Text className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  Due date
                </Text>
                <DateTimePickerField
                  compact
                  label="Due date"
                  placeholder="Due date"
                  accessibilityLabel="Due date"
                  value={draftDue}
                  onChange={setDraftDue}
                  minDate={draftStart || undefined}
                  rangeStart={draftStart}
                  rangeEnd={draftDue}
                  isDue
                />
              </View>
            </View>
            <View className="flex-row gap-2.5 border-t border-border/70 pt-3">
              <Button
                variant="outline"
                className="h-11 rounded-xl border-border/80 px-4"
                disabled={update.isPending}
                onPress={() => setSheet(null)}
              >
                <Text className="text-sm font-semibold text-muted-foreground">
                  Cancel
                </Text>
              </Button>
              <Button
                variant="navy"
                className="h-11 flex-1 rounded-xl"
                disabled={update.isPending}
                onPress={handleSaveSchedule}
              >
                <Text className="text-sm font-semibold text-white">
                  {update.isPending ? "Saving..." : "Save dates"}
                </Text>
              </Button>
            </View>
          </DialogContent>
        </Dialog>
      ) : null}

      {/* Bottom Sheet 4: Priority */}
      {task ? (
        <Dialog
          open={sheet === "priority"}
          onOpenChange={(open) => {
            if (!open) setSheet(null);
          }}
        >
          <DialogContent variant="sheet" className="gap-3.5 px-5 pt-3">
            <View className="mx-auto h-1 w-10 rounded-full bg-border" />
            <DialogHeader className="border-b border-border/70 pb-3 pr-10 text-left">
              <DialogTitle className="text-lg font-bold tracking-tight text-foreground">
                Priority
              </DialogTitle>
              <Text className="text-xs text-muted-foreground">
                Tap a priority level to update immediately
              </Text>
            </DialogHeader>
            <ApiFeedback error={sheetError} />
            <PriorityPicker
              value={
                task.priority === "normal" ? "low" : (task.priority ?? "low")
              }
              onChange={(next) => handleSelectPriority(next)}
              options={["urgent", "high", "low"] as const}
              disabled={update.isPending}
            />
          </DialogContent>
        </Dialog>
      ) : null}

      {/* Bottom Sheet 5: Time Tracking */}
      {task ? (
        <Dialog
          open={sheet === "time"}
          onOpenChange={(open) => {
            if (!open) setSheet(null);
          }}
        >
          <DialogContent variant="sheet" className="gap-3 px-5 pt-3">
            <View className="mx-auto h-1 w-10 rounded-full bg-border" />
            <DialogHeader className="border-b border-border/70 pb-3 pr-10 text-left">
              <DialogTitle className="text-lg font-bold tracking-tight text-foreground">
                Log time
              </DialogTitle>
              <Text className="text-xs text-muted-foreground">
                Track time spent on #{task.id}
              </Text>
            </DialogHeader>
            <SheetScrollView
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              <BoardTaskProperties
                key={`${task.id}:${task.column}:${task.updated_at ?? ""}`}
                unitId={unitId}
                boardId={boardId}
                task={task}
                members={members}
                canEdit={canEdit}
                canManage={canManage}
                doneColumn={activeColumn?.category === DONE_COLUMN_CATEGORY}
                section="time"
              />
            </SheetScrollView>
          </DialogContent>
        </Dialog>
      ) : null}

      {/* Bottom Sheet 6: More Actions (Edit, Share & Delete) */}
      {task ? (
        <Dialog
          open={sheet === "more"}
          onOpenChange={(open) => {
            if (!open) setSheet(null);
          }}
        >
          <DialogContent variant="sheet" className="gap-3 px-5 pt-3">
            <View className="mx-auto h-1 w-10 rounded-full bg-border" />
            <DialogHeader className="border-b border-border/70 pb-3 pr-10 text-left">
              <DialogTitle className="text-lg font-bold tracking-tight text-foreground">
                Card actions
              </DialogTitle>
              <Text className="text-xs text-muted-foreground">
                {board.data?.name ?? "Board"} / #{task.id}
              </Text>
            </DialogHeader>
            <View className="divide-y divide-border/50 overflow-hidden rounded-2xl border border-border/80 bg-card">
              {canEdit ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    setSheet(null);
                    openEditDetailsSheet();
                  }}
                  className="flex-row items-center gap-3 px-4 py-3.5 active:bg-secondary/50"
                >
                  <Icon as={PencilLine} size={17} className="text-primary" />
                  <Text className="text-sm font-semibold text-foreground">
                    Edit title & description
                  </Text>
                </Pressable>
              ) : null}

              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  setSheet(null);
                  void handleShare();
                }}
                className="flex-row items-center gap-3 px-4 py-3.5 active:bg-secondary/50"
              >
                <Icon as={Share2} size={17} className="text-foreground" />
                <Text className="text-sm font-semibold text-foreground">
                  Share card
                </Text>
              </Pressable>

              {canEdit ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    setSheet(null);
                    setConfirmDeleteOpen(true);
                  }}
                  className="flex-row items-center gap-3 px-4 py-3.5 active:bg-destructive/10"
                >
                  <Icon as={Trash2} size={17} className="text-destructive" />
                  <Text className="text-sm font-semibold text-destructive">
                    Delete card
                  </Text>
                </Pressable>
              ) : null}
            </View>
          </DialogContent>
        </Dialog>
      ) : null}

      {/* Confirm Delete Card */}
      {task ? (
        <ConfirmAlertDialog
          open={confirmDeleteOpen}
          onOpenChange={setConfirmDeleteOpen}
          title="Delete card?"
          description="This card and all of its subtasks will be permanently removed."
          confirmLabel="Delete"
          tone="destructive"
          pending={remove.isPending}
          error={remove.error}
          onConfirm={() => {
            void remove
              .mutateAsync({
                columnId: task.column,
                taskId: task.id,
              })
              .then(() => {
                setConfirmDeleteOpen(false);
                router.back();
              })
              .catch(() => {
                /* Error surfaced in ConfirmAlertDialog */
              });
          }}
        />
      ) : null}
    </View>
  );
}

function EditBoardCardSheetBody({
  title,
  setTitle,
  description,
  setDescription,
  pending,
  error,
  onCancel,
  onSave,
}: {
  title: string;
  setTitle: (v: string) => void;
  description: string;
  setDescription: (v: string) => void;
  pending: boolean;
  error: unknown;
  onCancel: () => void;
  onSave: () => void;
}) {
  const { isKeyboardVisible } = useDialogSheetMetrics();
  const { onInputFocus } = useSheetScroll();

  return (
    <>
      <View className="mx-auto h-1 w-10 rounded-full bg-border" />
      <DialogHeader className="border-b border-border/70 pb-3 pr-10 text-left">
        <DialogTitle className="text-lg font-bold tracking-tight text-foreground">
          Edit card details
        </DialogTitle>
        {!isKeyboardVisible ? (
          <Text className="text-xs text-muted-foreground">
            Update the title and description for this card
          </Text>
        ) : null}
      </DialogHeader>

      <SheetScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerClassName="gap-3.5 px-0.5 pb-2"
      >
        <ApiFeedback error={error} />

        <View className="gap-1.5">
          <Text className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
            Title
          </Text>
          <Input
            accessibilityLabel="Card title"
            value={title}
            onChangeText={setTitle}
            onFocus={onInputFocus}
            placeholder="Enter card title..."
            className="h-11 rounded-xl border-border/80 bg-background px-3.5"
          />
        </View>

        <View className="gap-1.5">
          <Text className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
            Description
          </Text>
          <Input
            accessibilityLabel="Card description"
            value={description}
            onChangeText={setDescription}
            onFocus={onInputFocus}
            placeholder="Add context, links, or notes..."
            multiline
            textAlignVertical="top"
            className="min-h-28 rounded-xl border-border/80 bg-background px-3.5 py-2.5"
          />
        </View>
      </SheetScrollView>

      <View className="flex-row gap-2.5 border-t border-border/70 pt-3">
        <Button
          variant="outline"
          className="h-11 rounded-xl border-border/80 px-4"
          disabled={pending}
          onPress={onCancel}
        >
          <Text className="text-sm font-semibold text-muted-foreground">
            Cancel
          </Text>
        </Button>
        <Button
          variant="navy"
          className="h-11 flex-1 rounded-xl"
          disabled={pending || !title.trim()}
          onPress={onSave}
        >
          <Text className="text-sm font-semibold text-white">
            {pending ? "Saving..." : "Save changes"}
          </Text>
        </Button>
      </View>
    </>
  );
}
