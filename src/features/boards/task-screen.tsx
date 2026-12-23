import { router, useLocalSearchParams } from "expo-router";
import { StatusBar } from "expo-status-bar";
import {
  CalendarDays,
  Check,
  ChevronDown,
  ChevronLeft,
  Clock3,
  Flag,
  MoreVertical,
  PencilLine,
  Share2,
  Star,
  Users,
} from "lucide-react-native";
import { useEffect, useState } from "react";
import {
  Pressable,
  RefreshControl,
  ScrollView,
  Share,
  View,
} from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";
import { KeyboardSafeView } from "@/components/layout/keyboard-safe-view";
import { ActivityGroupList } from "@/components/ui/activity-groups";
import { ApiFeedback, LoadMore } from "@/components/ui/api-feedback";
import { AssigneePicker } from "@/components/ui/assignee-picker";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmAction } from "@/components/ui/confirm-action";
import { DateTimePickerField } from "@/components/ui/date-time-picker";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { PriorityPicker } from "@/components/ui/semantic-pills";
import { Text } from "@/components/ui/text";
import {
  canEditBoardTasks,
  canManageBoard,
  DONE_COLUMN_CATEGORY,
  doneAccessProblem,
  doneRuleProblem,
} from "@/features/boards/permissions";
import { useUnitPermissions } from "@/lib/api/hooks/use-permissions";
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
import type { BoardPerson, BoardPriority } from "@/lib/api/types";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/store/use-auth-store";

type TaskSheet =
  | null
  | "status"
  | "assignees"
  | "schedule"
  | "priority"
  | "time"
  | "more";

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
    return { label: "Urgent", colorClass: "text-destructive" };
  }
  if (priority === "high") {
    return { label: "High", colorClass: "text-warning" };
  }
  return { label: "Low", colorClass: "text-primary" };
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

const DETAIL_TABS = ["details", "comments", "activity"] as const;
type DetailTab = (typeof DETAIL_TABS)[number];

function TaskUnderlineTabs({
  tab,
  commentCount,
  onChange,
}: {
  tab: DetailTab;
  commentCount: number;
  onChange: (next: DetailTab) => void;
}) {
  const [barWidth, setBarWidth] = useState(0);
  const activeIndex = DETAIL_TABS.indexOf(tab);
  const translateX = useSharedValue(0);
  const tabWidth = barWidth / 3;

  useEffect(() => {
    if (tabWidth <= 0) return;
    const targetX = activeIndex * tabWidth;
    if (translateX.value === 0 && activeIndex === 0) {
      translateX.value = withTiming(0, {
        duration: 120,
        easing: Easing.out(Easing.cubic),
      });
    } else {
      translateX.value = withSpring(targetX, {
        damping: 22,
        stiffness: 260,
        mass: 0.75,
      });
    }
  }, [activeIndex, tabWidth, translateX]);

  const indicatorStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: translateX.value }],
    width: tabWidth,
  }));

  return (
    <View
      className="relative border-b border-border/75 bg-card"
      onLayout={(e) => setBarWidth(e.nativeEvent.layout.width)}
    >
      <View className="flex-row">
        {DETAIL_TABS.map((value) => {
          const active = tab === value;
          const label =
            value === "details"
              ? "Details"
              : value === "comments"
                ? commentCount > 0
                  ? `Comments (${commentCount})`
                  : "Comments"
                : "Activity";
          return (
            <Pressable
              key={value}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              onPress={() => onChange(value)}
              className="flex-1 items-center justify-center py-3.5"
            >
              <Text
                numberOfLines={1}
                className={cn(
                  "text-sm",
                  active
                    ? "font-bold text-brand-navy"
                    : "font-medium text-muted-foreground",
                )}
              >
                {label}
              </Text>
            </Pressable>
          );
        })}
      </View>
      {tabWidth > 0 ? (
        <Animated.View
          pointerEvents="none"
          style={[
            indicatorStyle,
            {
              position: "absolute",
              bottom: 0,
              left: 0,
              height: 2.5,
            },
          ]}
          className="rounded-full bg-primary"
        />
      ) : null}
    </View>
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
  const [editingDetails, setEditingDetails] = useState(false);
  const [title, setTitle] = useState<string>();
  const [description, setDescription] = useState<string>();
  const [draftAssignees, setDraftAssignees] = useState<number[]>([]);
  const [draftStart, setDraftStart] = useState("");
  const [draftDue, setDraftDue] = useState("");
  const [sheetError, setSheetError] = useState<unknown>();
  const [error, setError] = useState<unknown>();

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

  async function saveDetails() {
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
    setError(undefined);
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
      ? new Error("This task could not be found. It may have been moved or deleted.")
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

  return (
    <View className="flex-1 bg-muted dark:bg-background">
      <StatusBar style="light" />
      <View className="mx-auto w-full max-w-2xl flex-1 bg-header-surface">
        {/* Top Navy Header matching reference screenshot */}
        <SafeAreaView
          edges={["top"]}
          className="flex-row items-center gap-2 px-3 py-2.5"
        >
          <Button
            variant="navyGhost"
            size="icon"
            className="size-10 border-0 bg-transparent"
            accessibilityLabel="Go back"
            onPress={() => router.back()}
          >
            <Icon as={ChevronLeft} size={24} className="text-white" />
          </Button>
          <View className="min-w-0 flex-1 flex-row items-center">
            <Text
              numberOfLines={1}
              className="text-base font-bold text-white"
            >
              {board.data?.name ?? "Board"}
              <Text className="text-base font-normal text-blue-200/70">
                {" / "}
              </Text>
              {task ? `#${task.id}` : "..."}
            </Text>
          </View>
          {task ? (
            <View className="flex-row items-center gap-0.5">
              <Button
                variant="navyGhost"
                size="icon"
                className="size-10 border-0 bg-transparent"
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
                  size={20}
                  className="text-white"
                  fill={task.is_favorite ? "#f59e0b" : "none"}
                />
              </Button>
              <Button
                variant="navyGhost"
                size="icon"
                className="size-10 border-0 bg-transparent"
                accessibilityLabel="Share task"
                onPress={() => void handleShare()}
              >
                <Icon as={Share2} size={19} className="text-white" />
              </Button>
              <Button
                variant="navyGhost"
                size="icon"
                className="size-10 border-0 bg-transparent"
                accessibilityLabel="More task actions"
                onPress={() => {
                  setSheetError(undefined);
                  setSheet("more");
                }}
              >
                <Icon as={MoreVertical} size={20} className="text-white" />
              </Button>
            </View>
          ) : null}
        </SafeAreaView>

        {/* Rounded White Sheet with Underline Tabs at Top */}
        <KeyboardSafeView className="flex-1 overflow-hidden rounded-t-3xl bg-background">
          {task ? (
            <TaskUnderlineTabs
              tab={tab}
              commentCount={commentCount}
              onChange={setTab}
            />
          ) : null}

          <ScrollLoadMoreProvider register={scrollContainer.register}>
            <ScrollView
              className="flex-1"
              keyboardShouldPersistTaps="handled"
              contentContainerClassName="gap-4 px-4 pb-12 pt-4"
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
                <View className="gap-4">
                  {/* Hero Task Card: Title + Interactive Chips + Divider + Description */}
                  <Card className="gap-0 rounded-2xl border-border/75 bg-card p-4 shadow-xs">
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
                        <View className="flex-row gap-2.5 pt-1">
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
                            onPress={() => void saveDetails()}
                          >
                            <Text>
                              {update.isPending ? "Saving..." : "Save changes"}
                            </Text>
                          </Button>
                        </View>
                      </View>
                    ) : (
                      <>
                        {/* Title */}
                        <Pressable
                          accessibilityRole={canEdit ? "button" : undefined}
                          accessibilityLabel="Edit task details"
                          disabled={!canEdit}
                          onPress={() => setEditingDetails(true)}
                          className="active:opacity-75"
                        >
                          <Text
                            role="heading"
                            aria-level={1}
                            className="text-xl font-bold leading-7 text-foreground"
                          >
                            {task.title}
                          </Text>
                        </Pressable>

                        {/* Interactive Metadata Chips */}
                        <View className="mt-3 flex-row flex-wrap items-center gap-2">
                          {/* 1. Status Chip */}
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel="Move card to column"
                            disabled={!canEdit || update.isPending}
                            onPress={() => {
                              setSheetError(undefined);
                              setSheet("status");
                            }}
                            className="h-9 flex-row items-center gap-1.5 rounded-xl border border-border/75 bg-muted/65 px-3 active:bg-muted"
                          >
                            <View
                              className="size-2.5 rounded-full"
                              style={{
                                backgroundColor:
                                  activeColumn?.color ?? "#94a3b8",
                              }}
                            />
                            <Text className="text-xs font-semibold text-foreground">
                              {activeColumn?.name ?? "Status"}
                            </Text>
                            {canEdit ? (
                              <Icon
                                as={ChevronDown}
                                size={13}
                                className="text-muted-foreground"
                              />
                            ) : null}
                          </Pressable>

                          {/* 2. Assignees Chip */}
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel="Edit task assignees"
                            disabled={!canEdit || update.isPending}
                            onPress={() => {
                              setDraftAssignees(task.assignee_ids);
                              setSheetError(undefined);
                              setSheet("assignees");
                            }}
                            className="h-9 flex-row items-center rounded-xl border border-border/80 bg-card px-2.5 active:bg-muted/50"
                          >
                            {assignedPeople.length > 0 ? (
                              <View className="flex-row items-center">
                                {assignedPeople.slice(0, 3).map((person, i) => (
                                  <Avatar
                                    key={person.id}
                                    alt={person.full_name}
                                    className={cn(
                                      "size-6 border-2 border-card",
                                      i > 0 && "-ml-1.5",
                                    )}
                                  >
                                    {person.image ? (
                                      <AvatarImage
                                        source={{ uri: person.image }}
                                      />
                                    ) : null}
                                    <AvatarFallback className="bg-primary/12">
                                      <Text className="text-caption font-bold text-primary">
                                        {initialsOf(person.full_name)}
                                      </Text>
                                    </AvatarFallback>
                                  </Avatar>
                                ))}
                                {assignedPeople.length > 3 ? (
                                  <View className="ml-1 size-6 items-center justify-center rounded-full bg-muted">
                                    <Text className="text-caption font-bold text-foreground">
                                      +{assignedPeople.length - 3}
                                    </Text>
                                  </View>
                                ) : null}
                              </View>
                            ) : (
                              <View className="flex-row items-center gap-1.5 px-0.5">
                                <Icon
                                  as={Users}
                                  size={13}
                                  className="text-muted-foreground"
                                />
                                <Text className="text-xs font-medium text-muted-foreground">
                                  Assign
                                </Text>
                              </View>
                            )}
                          </Pressable>

                          {/* 3. Date Range Chip */}
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel="Edit task schedule"
                            disabled={!canEdit || update.isPending}
                            onPress={() => {
                              setDraftStart(task.start_date ?? "");
                              setDraftDue(task.due_date ?? "");
                              setSheetError(undefined);
                              setSheet("schedule");
                            }}
                            className={cn(
                              "h-9 flex-row items-center gap-1.5 rounded-xl border px-3 active:bg-muted/50",
                              taskOverdue
                                ? "border-destructive/40 bg-destructive/5"
                                : "border-border/80 bg-card",
                            )}
                          >
                            <Icon
                              as={CalendarDays}
                              size={14}
                              className={
                                taskOverdue
                                  ? "text-destructive"
                                  : "text-foreground/75"
                              }
                            />
                            <Text
                              className={cn(
                                "text-xs font-medium",
                                taskOverdue
                                  ? "font-semibold text-destructive"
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
                                className="text-muted-foreground"
                              />
                            ) : null}
                          </Pressable>

                          {/* 4. Priority Chip */}
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel="Edit task priority"
                            disabled={!canEdit || update.isPending}
                            onPress={() => {
                              setSheetError(undefined);
                              setSheet("priority");
                            }}
                            className="h-9 flex-row items-center gap-1.5 rounded-xl border border-border/80 bg-card px-3 active:bg-muted/50"
                          >
                            <Icon
                              as={Flag}
                              size={13}
                              className={pMeta.colorClass}
                            />
                            <Text
                              className={cn(
                                "text-xs font-semibold",
                                pMeta.colorClass,
                              )}
                            >
                              {pMeta.label}
                            </Text>
                            {canEdit ? (
                              <Icon
                                as={ChevronDown}
                                size={13}
                                className="text-muted-foreground"
                              />
                            ) : null}
                          </Pressable>

                          {/* 5. Time Logged Chip */}
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel="Log time on task"
                            onPress={() => {
                              setSheetError(undefined);
                              setSheet("time");
                            }}
                            className="h-9 flex-row items-center gap-1.5 rounded-xl border border-border/80 bg-card px-3 active:bg-muted/50"
                          >
                            <Icon
                              as={Clock3}
                              size={14}
                              className="text-foreground/80"
                            />
                            <Text className="text-xs font-medium text-foreground">
                              {Number(task.tracked_time ?? 0)}m logged
                            </Text>
                            <Icon
                              as={ChevronDown}
                              size={13}
                              className="text-muted-foreground"
                            />
                          </Pressable>
                        </View>

                        {/* Thin Divider */}
                        <View className="my-4 h-px bg-border/65" />

                        {/* Description Section */}
                        <Pressable
                          accessibilityRole={canEdit ? "button" : undefined}
                          disabled={!canEdit}
                          onPress={() => {
                            if (canEdit) setEditingDetails(true);
                          }}
                          className="gap-1.5 active:opacity-75"
                        >
                          <Text className="text-xs font-medium text-muted-foreground">
                            Description
                          </Text>
                          <Text
                            className={
                              messageText(task.description)
                                ? "text-sm leading-6 text-foreground"
                                : "text-sm italic leading-6 text-muted-foreground"
                            }
                          >
                            {messageText(task.description) ||
                              (canEdit
                                ? "Add a description..."
                                : "No description yet.")}
                          </Text>
                        </Pressable>
                      </>
                    )}
                  </Card>

                  {/* Collapsible Subtasks Card matching reference screenshot */}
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

      {/* Bottom Sheet: Status / Column Picker */}
      {task ? (
        <Dialog
          open={sheet === "status"}
          onOpenChange={(open) => {
            if (!open) setSheet(null);
          }}
        >
          <DialogContent variant="sheet" className="gap-3">
            <DialogHeader>
              <DialogTitle>Move to status</DialogTitle>
              <DialogDescription>
                Choose a board column for this task.
              </DialogDescription>
            </DialogHeader>
            <ApiFeedback error={sheetError} />
            <View className="gap-2">
              {columns.map((column) => {
                const selected = column.id === task.column;
                return (
                  <Pressable
                    key={column.id}
                    accessibilityRole="button"
                    disabled={update.isPending}
                    onPress={() => handleMoveColumn(column.id)}
                    className={cn(
                      "flex-row items-center justify-between rounded-xl border px-3.5 py-3",
                      selected
                        ? "border-primary bg-pastel-info/55"
                        : "border-border/75 bg-card active:bg-muted/50",
                    )}
                  >
                    <View className="flex-row items-center gap-2.5">
                      <View
                        className="size-3 rounded-full"
                        style={{ backgroundColor: column.color ?? "#94a3b8" }}
                      />
                      <Text
                        className={cn(
                          "text-sm",
                          selected
                            ? "font-bold text-primary"
                            : "font-medium text-foreground",
                        )}
                      >
                        {column.name}
                      </Text>
                    </View>
                    {selected ? (
                      <Icon as={Check} size={16} className="text-primary" />
                    ) : null}
                  </Pressable>
                );
              })}
            </View>
          </DialogContent>
        </Dialog>
      ) : null}

      {/* Bottom Sheet: Assignees */}
      {task ? (
        <Dialog
          open={sheet === "assignees"}
          onOpenChange={(open) => {
            if (!open) setSheet(null);
          }}
        >
          <DialogContent variant="sheet" className="gap-3.5">
            <DialogHeader>
              <DialogTitle>Assignees</DialogTitle>
              <DialogDescription>
                Select board members responsible for this task.
              </DialogDescription>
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
            <View className="flex-row gap-2.5 pt-1">
              <Button
                variant="outline"
                className="flex-1 rounded-xl"
                disabled={update.isPending}
                onPress={() => setSheet(null)}
              >
                <Text>Cancel</Text>
              </Button>
              <Button
                variant="navy"
                className="flex-1 rounded-xl"
                disabled={update.isPending}
                onPress={handleSaveAssignees}
              >
                <Text>{update.isPending ? "Saving..." : "Save assignees"}</Text>
              </Button>
            </View>
          </DialogContent>
        </Dialog>
      ) : null}

      {/* Bottom Sheet: Schedule (Start & Due Date) */}
      {task ? (
        <Dialog
          open={sheet === "schedule"}
          onOpenChange={(open) => {
            if (!open) setSheet(null);
          }}
        >
          <DialogContent variant="sheet" className="gap-3.5">
            <DialogHeader>
              <DialogTitle>Schedule</DialogTitle>
              <DialogDescription>
                Update the start and due dates for this task.
              </DialogDescription>
            </DialogHeader>
            <ApiFeedback error={sheetError} />
            <View className="flex-row gap-2.5">
              <View className="min-w-0 flex-1 gap-1.5">
                <Text className="text-xs font-semibold text-muted-foreground">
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
                <Text className="text-xs font-semibold text-muted-foreground">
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
            <View className="flex-row gap-2.5 pt-1">
              <Button
                variant="outline"
                className="flex-1 rounded-xl"
                disabled={update.isPending}
                onPress={() => setSheet(null)}
              >
                <Text>Cancel</Text>
              </Button>
              <Button
                variant="navy"
                className="flex-1 rounded-xl"
                disabled={update.isPending}
                onPress={handleSaveSchedule}
              >
                <Text>{update.isPending ? "Saving..." : "Save dates"}</Text>
              </Button>
            </View>
          </DialogContent>
        </Dialog>
      ) : null}

      {/* Bottom Sheet: Priority */}
      {task ? (
        <Dialog
          open={sheet === "priority"}
          onOpenChange={(open) => {
            if (!open) setSheet(null);
          }}
        >
          <DialogContent variant="sheet" className="gap-3.5">
            <DialogHeader>
              <DialogTitle>Priority</DialogTitle>
              <DialogDescription>
                Tap a priority level to update immediately.
              </DialogDescription>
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

      {/* Bottom Sheet: Time Tracking */}
      {task ? (
        <Dialog
          open={sheet === "time"}
          onOpenChange={(open) => {
            if (!open) setSheet(null);
          }}
        >
          <DialogContent variant="sheet" className="gap-3">
            <ScrollView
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
            </ScrollView>
          </DialogContent>
        </Dialog>
      ) : null}

      {/* Bottom Sheet: More Actions (Edit & Delete) */}
      {task ? (
        <Dialog
          open={sheet === "more"}
          onOpenChange={(open) => {
            if (!open) setSheet(null);
          }}
        >
          <DialogContent variant="sheet" className="gap-3">
            <DialogHeader>
              <DialogTitle>Task actions</DialogTitle>
              <DialogDescription>
                {board.data?.name ?? "Board"} / #{task.id}
              </DialogDescription>
            </DialogHeader>
            <View className="gap-2.5">
              {canEdit ? (
                <Button
                  variant="outline"
                  className="h-11 justify-start gap-2.5 rounded-xl border-border/80 bg-card px-4 shadow-none"
                  onPress={() => {
                    setSheet(null);
                    setTab("details");
                    setEditingDetails(true);
                  }}
                >
                  <Icon as={PencilLine} size={16} className="text-primary" />
                  <Text className="font-semibold text-foreground">
                    Edit title & description
                  </Text>
                </Button>
              ) : null}
              <Button
                variant="outline"
                className="h-11 justify-start gap-2.5 rounded-xl border-border/80 bg-card px-4 shadow-none"
                onPress={() => {
                  setSheet(null);
                  void handleShare();
                }}
              >
                <Icon as={Share2} size={16} className="text-foreground" />
                <Text className="font-semibold text-foreground">
                  Share task
                </Text>
              </Button>
              {canEdit ? (
                <ConfirmAction
                  title="Delete task?"
                  description="This also deletes the task's subtasks."
                  triggerVariant="outline"
                  triggerSize="default"
                  triggerClassName="h-11 rounded-xl border-destructive/30 bg-destructive/5 shadow-none"
                  triggerTextClassName="font-semibold text-destructive"
                  onConfirm={async () => {
                    setSheet(null);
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
          </DialogContent>
        </Dialog>
      ) : null}
    </View>
  );
}
