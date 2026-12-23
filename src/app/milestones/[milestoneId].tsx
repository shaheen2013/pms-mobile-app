import { router, useLocalSearchParams } from "expo-router";
import { StatusBar } from "expo-status-bar";
import {
  AlertCircle,
  ArrowLeft,
  Calendar,
  CheckSquare,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  History,
  MoreVertical,
  Pencil,
  Plus,
  Search,
  Star,
  Trash2,
  X,
  Zap,
} from "lucide-react-native";
import { useMemo, useState } from "react";
import {
  LayoutAnimation,
  Pressable,
  RefreshControl,
  ScrollView,
  View,
} from "react-native";
import {
  SafeAreaView,
  useSafeAreaInsets,
} from "react-native-safe-area-context";

import { FeatureScreen } from "@/components/layout/feature-screen";
import { KeyboardSafeView } from "@/components/layout/keyboard-safe-view";
import { ApiFeedback } from "@/components/ui/api-feedback";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ConfirmAlertDialog } from "@/components/ui/confirm-action";
import {
  addDaysIso,
  DateTimePickerField,
  todayIsoDate,
} from "@/components/ui/date-time-picker";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  SheetScrollView,
  useDialogSheetMetrics,
  useSheetScroll,
} from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { PriorityPicker } from "@/components/ui/semantic-pills";
import { Text } from "@/components/ui/text";
import { ChooseSprintSheet } from "@/features/milestones/choose-sprint-sheet";
import {
  SprintFormSheet,
  type SprintFormSeed,
} from "@/features/milestones/milestone-sprint-sheets";
import { MoveTaskSheet } from "@/features/milestones/move-task-sheet";
import {
  formatDateRange,
  formatRelativeDueText,
  formatShortDate,
  getMilestoneStatusInfo,
  getMilestoneSummaryFromList,
  getSprintCategory,
  getSprintCategoryLabel,
  getSprintCategoryTone,
  getTaskAssigneesDisplay,
  getTaskStatusTone,
  getToneClasses,
} from "@/features/milestones/project-ui-helpers";
import { getApiErrorMessage } from "@/lib/api/config";
import { useTaskPermissions } from "@/lib/api/hooks/use-permissions";
import {
  useCreateSprint,
  useCreateTask,
  useDeleteSprint,
  useMilestoneSprints,
  useProjectMilestones,
  useSprintStatuses,
  useSprintTasks,
  useUpdateSprint,
} from "@/lib/api/hooks/use-pms";
import {
  useFavorites,
  useToggleFavorite,
} from "@/lib/api/hooks/use-search-favorites";
import { qk } from "@/lib/api/query-keys";
import { updateSprintTaskStatus } from "@/lib/api/tasks";
import type { SprintStatus, SprintTask } from "@/lib/api/types";
import { cn } from "@/lib/utils";
import { useMutation, useQueryClient } from "@tanstack/react-query";

type TaskPriority = "urgent" | "high" | "normal" | "low";

export default function MilestoneSprintsScreen() {
  const params = useLocalSearchParams<{
    milestoneId?: string;
    sprintId?: string;
    unitId?: string;
    projectId?: string;
    title?: string;
  }>();

  const unitId = Number(params.unitId);
  const projectId = Number(params.projectId);
  const milestoneId = Number(params.milestoneId);
  const initialSprintId = Number(params.sprintId) || undefined;
  const insets = useSafeAreaInsets();

  const milestonesQuery = useProjectMilestones(unitId, projectId);
  const sprintsQuery = useMilestoneSprints(unitId, projectId, milestoneId);
  const sprints = useMemo(
    () => sprintsQuery.data ?? [],
    [sprintsQuery.data],
  );
  const [selectedSprintId, setSelectedSprintId] = useState<number | undefined>(
    initialSprintId,
  );
  const [recentSprintIds, setRecentSprintIds] = useState<number[]>([]);

  const currentSprint = useMemo(
    () => sprints.find((s) => s.is_active) ?? sprints[0],
    [sprints],
  );

  const activeSprint =
    sprints.find((s) => s.id === selectedSprintId) ??
    currentSprint ??
    sprints[0];

  const activeSprintIndex = activeSprint
    ? sprints.findIndex((s) => s.id === activeSprint.id)
    : -1;

  const scope = {
    unitId,
    projectId,
    milestoneId,
    sprintId: activeSprint?.id ?? 0,
  };

  const tasksQuery = useSprintTasks(
    activeSprint ? scope : { unitId, projectId, milestoneId },
  );
  const statusesQuery = useSprintStatuses(
    activeSprint ? scope : { unitId, projectId, milestoneId },
  );
  const createTaskMutation = useCreateTask(scope);
  const createSprint = useCreateSprint(unitId, projectId, milestoneId);
  const updateSprint = useUpdateSprint(unitId, projectId, milestoneId);
  const deleteSprint = useDeleteSprint(unitId, projectId, milestoneId);
  const toggleFav = useToggleFavorite();
  const favoritesQuery = useFavorites(
    "",
    Number.isInteger(milestoneId) && milestoneId > 0,
  );
  const permissions = useTaskPermissions(unitId, projectId);

  const canAddSprint = permissions.can("pms.add_sprint");
  const canEditSprint = permissions.can("pms.change_sprint");
  const canDeleteSprint = permissions.can("pms.delete_sprint");

  const [starredOverride, setStarredOverride] = useState<boolean | null>(null);
  const starred =
    starredOverride ??
    (favoritesQuery.data?.pages
      .flatMap((p) => p.results)
      .some(
        (f) =>
          (f.content_type.split(".").pop() ?? "").toLowerCase() ===
            "milestone" && (f.milestone_id ?? f.target_id) === milestoneId,
      ) ??
      false);

  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [taskSearch, setTaskSearch] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);

  // Sheet visibility states
  const [chooseSprintOpen, setChooseSprintOpen] = useState(false);
  const [actionsMenuOpen, setActionsMenuOpen] = useState(false);
  const [movingTask, setMovingTask] = useState<SprintTask | null>(null);

  // Task creation sheet state
  const [createOpen, setCreateOpen] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newDescription, setNewDescription] = useState("");
  const [newStartDate, setNewStartDate] = useState("");
  const [newDueDate, setNewDueDate] = useState("");
  const [newPriority, setNewPriority] = useState<TaskPriority>("normal");
  const [newStatusId, setNewStatusId] = useState<number | undefined>();
  const [createError, setCreateError] = useState<string | null>(null);

  // Sprint create/edit/delete state
  const [sprintSheetOpen, setSprintSheetOpen] = useState(false);
  const [editingSprint, setEditingSprint] = useState<SprintFormSeed | null>(
    null,
  );
  const [deletingSprint, setDeletingSprint] = useState<{
    id: number;
    name: string;
  } | null>(null);

  const qc = useQueryClient();
  const moveTaskMutation = useMutation({
    mutationFn: ({ taskId, statusId }: { taskId: number; statusId: number }) =>
      updateSprintTaskStatus({ ...scope, taskId }, statusId),
    onSuccess: () => {
      setMovingTask(null);
      void qc.invalidateQueries({ queryKey: qk.tasks.all });
      void qc.invalidateQueries({
        queryKey: qk.sprints.boardView(
          unitId,
          projectId,
          milestoneId,
          activeSprint?.id ?? 0,
        ),
      });
      void qc.invalidateQueries({
        queryKey: qk.sprints.all(unitId, projectId, milestoneId),
      });
      void qc.invalidateQueries({
        queryKey: qk.milestones.all(unitId, projectId),
      });
      void qc.invalidateQueries({
        queryKey: qk.projectDashboard(unitId, projectId),
      });
    },
  });

  const statuses = useMemo(
    () => statusesQuery.data ?? [],
    [statusesQuery.data],
  );
  const tasks = useMemo(() => {
    const direct = tasksQuery.data ?? [];
    if (direct.length > 0) return direct;
    return statuses.flatMap((st) =>
      (st.tasks ?? []).map((t) => ({
        ...t,
        status_name: t.status_name || st.name,
      })),
    );
  }, [tasksQuery.data, statuses]);

  const defaultStatus = statuses[0]?.id;
  const tasksLoading =
    tasks.length === 0 && tasksQuery.isLoading && statusesQuery.isLoading;

  const statusCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const t of tasks) {
      const key = t.status_name || "Other";
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    const ordered: [string, number][] = [];
    for (const st of statuses) {
      const c = counts.get(st.name);
      if (c && c > 0) {
        ordered.push([st.name, c]);
        counts.delete(st.name);
      }
    }
    for (const entry of counts.entries()) {
      ordered.push(entry);
    }
    return ordered;
  }, [statuses, tasks]);

  const filteredTasks = useMemo(() => {
    const q = taskSearch.trim().toLowerCase();
    return tasks.filter((t) => {
      if (
        statusFilter !== "all" &&
        (t.status_name || "Other") !== statusFilter
      ) {
        return false;
      }
      if (q && !t.title.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [tasks, statusFilter, taskSearch]);

  const milestoneDetail = getMilestoneSummaryFromList(
    milestonesQuery.data,
    milestoneId,
  );
  const milestoneName =
    milestoneDetail?.name ?? params.title ?? "Milestone Sprints";
  const milestonePct = milestoneDetail
    ? Math.min(100, Math.max(0, Math.round(milestoneDetail.progress_percent)))
    : sprints.length > 0
      ? Math.round(
          sprints.reduce((acc, s) => acc + s.progress_percent, 0) /
            sprints.length,
        )
      : 0;
  const milestoneStatusInfo = getMilestoneStatusInfo({
    status: milestoneDetail?.status,
    is_active: milestoneDetail?.is_active ?? true,
    end_date: milestoneDetail?.end_date,
    pct: milestonePct,
    sprints_count: sprints.length,
  });
  const milestoneTone = getToneClasses(milestoneStatusInfo.tone);
  const milestoneDateLabel = formatShortDate(milestoneDetail?.end_date);
  const milestoneRelLabel = formatRelativeDueText(
    milestoneDetail?.end_date,
    milestoneStatusInfo.label === "Done",
  );
  const milestoneDueText = [milestoneDateLabel, milestoneRelLabel]
    .filter(Boolean)
    .join(" · ");

  function selectSprintById(sprintId: number) {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setSelectedSprintId(sprintId);
    setStatusFilter("all");
    setRecentSprintIds((prev) =>
      [sprintId, ...prev.filter((id) => id !== sprintId)].slice(0, 4),
    );
  }

  async function handleCreateTask() {
    const trimmed = newTitle.trim();
    if (!trimmed) {
      setCreateError("Enter a task title.");
      return;
    }
    if (newStartDate && newDueDate && newDueDate < newStartDate) {
      setCreateError("Due date must be on or after the start date.");
      return;
    }
    const targetStatus = newStatusId ?? defaultStatus;
    if (!activeSprint || !targetStatus) {
      setCreateError("Sprint statuses are still loading.");
      return;
    }
    setCreateError(null);
    try {
      await createTaskMutation.mutateAsync({
        title: trimmed,
        description: newDescription.trim(),
        status: targetStatus,
        original_status: targetStatus,
        sprint: activeSprint.id,
        priority: newPriority,
        start_date: newStartDate || null,
        due_date: newDueDate || null,
        position: tasks.length + 1,
        assignees: [],
      });
      setNewTitle("");
      setNewDescription("");
      setNewStartDate("");
      setNewDueDate("");
      setNewPriority("normal");
      setNewStatusId(undefined);
      setCreateOpen(false);
    } catch (err) {
      setCreateError(getApiErrorMessage(err, "Unable to create task."));
    }
  }

  const invalidScope =
    !Number.isInteger(unitId) ||
    unitId <= 0 ||
    !Number.isInteger(projectId) ||
    projectId <= 0 ||
    !Number.isInteger(milestoneId) ||
    milestoneId <= 0;

  if (invalidScope) {
    return (
      <FeatureScreen title="Milestone">
        <View className="p-5">
          <ApiFeedback
            error={new Error("This milestone link is incomplete or invalid.")}
          />
        </View>
      </FeatureScreen>
    );
  }

  const activeSprintPct = activeSprint
    ? Math.min(100, Math.max(0, Math.round(activeSprint.progress_percent)))
    : 0;
  const activeSprintCategory = activeSprint
    ? getSprintCategory(activeSprint)
    : "running";
  const activeSprintCatLabel = activeSprint
    ? getSprintCategoryLabel(activeSprintCategory)
    : "";
  const activeSprintTone = getToneClasses(
    getSprintCategoryTone(activeSprintCategory),
  );
  const activeSprintDates = activeSprint
    ? formatDateRange(activeSprint.start_date, activeSprint.end_date)
    : "";
  const isViewingNonCurrent =
    Boolean(currentSprint) &&
    Boolean(activeSprint) &&
    currentSprint!.id !== activeSprint!.id;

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
              {milestoneName}
            </Text>
            <Text className="text-xs text-blue-200" numberOfLines={1}>
              {sprints.length.toLocaleString()}{" "}
              {sprints.length === 1 ? "sprint" : "sprints"} · Milestone{" "}
              {milestonePct}%
            </Text>
          </View>
          <View className="flex-row items-center gap-2">
            {milestoneId > 0 ? (
              <Button
                variant="navyGhost"
                size="icon"
                className="size-10 rounded-full bg-white/15"
                accessibilityLabel={
                  starred ? "Unstar milestone" : "Star milestone"
                }
                disabled={toggleFav.isPending}
                onPress={() => {
                  toggleFav.mutate(
                    {
                      content_type: "pms.milestone",
                      target_id: milestoneId,
                      name: milestoneName,
                    },
                    {
                      onSuccess: (res) => setStarredOverride(res.is_favorite),
                    },
                  );
                }}
              >
                <Icon
                  as={Star}
                  size={18}
                  className={starred ? "text-amber-300" : "text-white"}
                  fill={starred ? "#fcd34d" : "none"}
                />
              </Button>
            ) : null}
            <Button
              variant="navyGhost"
              size="icon"
              className="size-10 rounded-full bg-white/15"
              accessibilityLabel="Milestone and sprint actions"
              onPress={() => setActionsMenuOpen(true)}
            >
              <Icon as={MoreVertical} size={18} className="text-white" />
            </Button>
          </View>
        </SafeAreaView>

        <KeyboardSafeView className="flex-1 overflow-hidden rounded-t-[28px] bg-background">
          <ScrollView
            className="flex-1"
            contentContainerClassName="gap-3.5 px-4 pt-4"
            contentContainerStyle={{
              paddingBottom: Math.max(insets.bottom, 16) + 24,
            }}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            refreshControl={
              <RefreshControl
                refreshing={
                  sprintsQuery.isRefetching || tasksQuery.isRefetching
                }
                onRefresh={() => {
                  void sprintsQuery.refetch();
                  void tasksQuery.refetch();
                }}
              />
            }
          >
            <ApiFeedback
              error={
                tasksQuery.error ?? statusesQuery.error ?? permissions.error
              }
              loading={sprintsQuery.isLoading && sprints.length === 0}
              skeletonVariant="cards"
            />

            {sprintsQuery.isError ? (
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
                        sprintsQuery.error,
                        "Unable to load sprints.",
                      )}
                    </Text>
                  </View>
                </CardContent>
              </Card>
            ) : null}

            
                        {/* 1. Hero Sprint Header & Switcher Card */}
            {activeSprint ? (
              <View className="overflow-hidden rounded-2xl border border-border/80 bg-card shadow-xs shadow-black/5">
                {/* Tappable Hero Band: Sprint Title + Dropdown Trigger + Status + Progress */}
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Change sprint, currently ${activeSprint.name}`}
                  onPress={() => setChooseSprintOpen(true)}
                  className="gap-3.5 px-4 pb-3.5 pt-4 active:bg-secondary/35"
                >
                  <View className="flex-row items-center justify-between gap-3">
                    <View className="min-w-0 flex-1 flex-row items-center gap-3">
                      <View className="size-10 shrink-0 items-center justify-center rounded-xl bg-pastel-info">
  <Icon as={Zap} size={18} className="text-primary" />
</View>


                      <View className="min-w-0 flex-1 gap-1">
                        <View className="flex-row items-center gap-1.5">
                          <Text
                            numberOfLines={1}
                            className="shrink text-lg font-extrabold tracking-tight text-foreground"
                          >
                            {activeSprint.name}
                          </Text>
                          <View className="size-6 shrink-0 items-center justify-center rounded-full bg-secondary">
                            <Icon
                              as={ChevronDown}
                              size={14}
                              className="text-foreground"
                            />
                          </View>
                        </View>

                        <View className="flex-row items-center gap-2">
                          <View
                            className={cn(
                              "overflow-hidden rounded-[999px] px-2.5 py-0.5",
                              activeSprintTone.pillBg,
                            )}
                          >
                            <Text
                              className={cn(
                                "bg-transparent text-micro font-bold",
                                activeSprintTone.pillText,
                              )}
                            >
                              {activeSprintCatLabel}
                            </Text>
                          </View>

                          {sprints.length > 1 ? (
                            <Text className="text-xs font-medium text-muted-foreground">
                              {activeSprintIndex + 1} of {sprints.length} sprints
                            </Text>
                          ) : null}
                        </View>
                      </View>
                    </View>
                  </View>

                  {/* Hero Progress Bar */}
                  <View className="flex-row items-center gap-2.5">
                    <View className="h-2 flex-1 overflow-hidden rounded-full bg-secondary">
                      {activeSprintPct > 0 ? (
                        <View
                          style={{ width: `${activeSprintPct}%` }}
                          className={cn(
                            "h-full rounded-full",
                            activeSprintPct >= 100
                              ? "bg-success"
                              : "bg-primary",
                          )}
                        />
                      ) : null}
                    </View>
                    <Text className="w-10 text-right text-xs font-extrabold text-foreground">
                      {activeSprintPct}%
                    </Text>
                  </View>
                </Pressable>

                {/* Tinted Footer Strip: Full Date Range on Left, Task Count on Right */}
                <View className="flex-row items-center justify-between gap-2 border-t border-border/50 bg-muted/35 px-4 py-2.5">
                  <View className="flex-row items-center gap-1.5">
                    <Icon
                      as={Calendar}
                      size={12}
                      className="text-muted-foreground"
                    />
                    <Text className="text-xs font-medium text-muted-foreground">
                      {activeSprintDates || "No sprint dates"}
                    </Text>
                  </View>

                  <View className="flex-row items-center gap-1.5">
                    <Icon
                      as={CheckSquare}
                      size={12}
                      className="text-muted-foreground"
                    />
                    <Text className="text-xs font-semibold text-foreground">
                      {activeSprint.complete_task_count}/
                      {activeSprint.total_task_count} tasks done
                    </Text>
                  </View>
                </View>

                {/* Quick-Return Strip when viewing a non-current sprint */}
                {isViewingNonCurrent && currentSprint ? (
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => selectSprintById(currentSprint.id)}
                    className="flex-row items-center justify-between gap-2 border-t border-border/50 bg-pastel-info/55 px-4 py-2.5 active:opacity-80"
                  >
                    <View className="min-w-0 flex-1 flex-row items-center gap-1.5">
                      <Icon as={History} size={13} className="text-primary" />
                      <Text
                        numberOfLines={1}
                        className="flex-1 text-xs font-bold text-primary"
                      >
                        Jump to current: {currentSprint.name}
                      </Text>
                    </View>
                    <Icon
                      as={ChevronRight}
                      size={14}
                      className="text-primary"
                    />
                  </Pressable>
                ) : null}
              </View>
            ) : !sprintsQuery.isLoading ? (


              <View className="gap-3">
                <EmptyState
                  icon={Zap}
                  title="No sprints yet"
                  description="Create your first sprint to start organizing and tracking tasks."
                />
                {canAddSprint ? (
                  <Button
                    variant="navy"
                    className="self-center rounded-full px-5"
                    onPress={() => {
                      setEditingSprint(null);
                      setSprintSheetOpen(true);
                    }}
                  >
                    <Icon as={Plus} size={15} className="text-white" />
                    <Text className="text-xs font-semibold text-white">
                      New Sprint
                    </Text>
                  </Button>
                ) : null}
              </View>
            ) : null}

            {/* 2. Pinned Search Toggle + Status Filter Chips + Unified 2-Band Task Cards */}
            {activeSprint ? (
              <View className="gap-3">
                <View className="flex-row items-center gap-2">
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Toggle task search"
                    onPress={() => {
                      LayoutAnimation.configureNext(
                        LayoutAnimation.Presets.easeInEaseOut,
                      );
                      setSearchOpen((prev) => !prev);
                    }}
                    className={cn(
                      "size-9 shrink-0 items-center justify-center rounded-full border",
                      searchOpen || taskSearch.length > 0
                        ? "border-brand-navy bg-brand-navy"
                        : "border-border/80 bg-card",
                    )}
                  >
                    <Icon
                      as={Search}
                      size={15}
                      className={
                        searchOpen || taskSearch.length > 0
                          ? "text-white"
                          : "text-foreground"
                      }
                    />
                  </Pressable>

                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerClassName="flex-row items-center gap-1.5 pr-2"
                  >
                    <Pressable
                      accessibilityRole="button"
                      accessibilityState={{ selected: statusFilter === "all" }}
                      onPress={() => setStatusFilter("all")}
                      className={cn(
                        "flex-row items-center gap-1.5 rounded-full border px-3 py-1.5",
                        statusFilter === "all"
                          ? "border-brand-navy bg-brand-navy"
                          : "border-border/80 bg-card",
                      )}
                    >
                      <Text
                        className={cn(
                          "text-xs font-semibold",
                          statusFilter === "all"
                            ? "text-white"
                            : "text-foreground",
                        )}
                      >
                        All
                      </Text>
                      <View
                        className={cn(
                          "min-w-4.5 items-center justify-center overflow-hidden rounded-[999px] px-1.5 py-0.5",
                          statusFilter === "all" ? "bg-white/20" : "bg-muted",
                        )}
                      >
                        <Text
                          className={cn(
                            "text-micro font-bold leading-none",
                            statusFilter === "all"
                              ? "text-white"
                              : "text-muted-foreground",
                          )}
                        >
                          {tasks.length}
                        </Text>
                      </View>
                    </Pressable>

                    {statusCounts.map(([name, count]) => {
                      const active = statusFilter === name;
                      return (
                        <Pressable
                          key={name}
                          accessibilityRole="button"
                          accessibilityState={{ selected: active }}
                          onPress={() => setStatusFilter(name)}
                          className={cn(
                            "flex-row items-center gap-1.5 rounded-full border px-3 py-1.5",
                            active
                              ? "border-brand-navy bg-brand-navy"
                              : "border-border/80 bg-card",
                          )}
                        >
                          <Text
                            className={cn(
                              "text-xs font-semibold",
                              active ? "text-white" : "text-foreground",
                            )}
                          >
                            {name}
                          </Text>
                          <View
                            className={cn(
                              "min-w-4.5 items-center justify-center overflow-hidden rounded-[999px] px-1.5 py-0.5",
                              active ? "bg-white/20" : "bg-muted",
                            )}
                          >
                            <Text
                              className={cn(
                                "text-micro font-bold leading-none",
                                active
                                  ? "text-white"
                                  : "text-muted-foreground",
                              )}
                            >
                              {count}
                            </Text>
                          </View>
                        </Pressable>
                      );
                    })}
                  </ScrollView>
                </View>

                {searchOpen || taskSearch.length > 0 ? (
                  <View className="h-11 flex-row items-center gap-2 rounded-2xl border border-border/80 bg-card px-3.5">
                    <Icon
                      as={Search}
                      size={15}
                      className="text-muted-foreground"
                    />
                    <Input
                      accessibilityLabel="Search sprint tasks"
                      placeholder="Filter tasks by title..."
                      value={taskSearch}
                      onChangeText={setTaskSearch}
                      autoFocus={searchOpen && taskSearch.length === 0}
                      className="h-full flex-1 border-0 bg-transparent px-0 py-0 text-sm shadow-none sm:h-full"
                    />
                    {taskSearch.length > 0 ? (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Clear task search"
                        onPress={() => setTaskSearch("")}
                        className="size-6 items-center justify-center rounded-full bg-secondary"
                      >
                        <Icon
                          as={X}
                          size={12}
                          className="text-muted-foreground"
                        />
                      </Pressable>
                    ) : null}
                  </View>
                ) : null}

                <ApiFeedback
                  loading={tasksLoading}
                  skeletonVariant="compact"
                />

                {/* 3. Unified 2-Band Task Cards */}
                <View className="gap-3">
                  {filteredTasks.map((task) => {
                    const isUrgent = task.priority === "urgent";
                    const isHigh = task.priority === "high";
                    const statusTone = getToneClasses(
                      getTaskStatusTone(task.status_name),
                    );
                    const assignees = getTaskAssigneesDisplay(task);
                    const dueShort = formatShortDate(task.due_date);
                    const subtaskCount =
                      task.subtask_count ?? task.subtasks?.length ?? 0;
                    const subtaskDone =
                      task.subtasks?.filter((st) =>
                        (st.status_name ?? "").toLowerCase().includes("done"),
                      ).length ?? 0;

                    return (
                      <Pressable
                        key={task.id}
                        accessibilityRole="button"
                        onPress={() =>
                          router.push({
                            pathname: "/tasks/[taskId]",
                            params: {
                              taskId: String(task.id),
                              unitId: String(unitId),
                              projectId: String(projectId),
                              milestoneId: String(milestoneId),
                              sprintId: String(activeSprint.id),
                            },
                          })
                        }
                        className="overflow-hidden rounded-2xl border border-border/80 bg-card shadow-xs shadow-black/5 active:opacity-90"
                      >
                        {/* Top Band: Task Title + Priority Pill + Interactive Status Dropdown Pill */}
                        <View className="px-4 pb-3 pt-3.5">
                          <View className="flex-row items-start justify-between gap-2.5">
                            <Text
                              className="flex-1 text-subhead font-bold leading-5 text-foreground"
                              numberOfLines={2}
                            >
                              {task.title}
                            </Text>

                            <View className="shrink-0 flex-row items-center gap-1.5">
                              {isHigh || isUrgent ? (
                                <View
                                  className={cn(
                                    "overflow-hidden rounded-[999px] px-2 py-0.5",
                                    isUrgent
                                      ? "bg-destructive/12"
                                      : "bg-pastel-warning",
                                  )}
                                >
                                  <Text
                                    className={cn(
                                      "bg-transparent text-micro font-bold",
                                      isUrgent
                                        ? "text-destructive"
                                        : "text-warning",
                                    )}
                                  >
                                    {isUrgent ? "Urgent" : "High"}
                                  </Text>
                                </View>
                              ) : null}

                              <Pressable
                                accessibilityRole="button"
                                accessibilityLabel={`Change status for ${task.title}`}
                                hitSlop={6}
                                onPress={(e) => {
                                  e.stopPropagation();
                                  setMovingTask(task);
                                }}
                                className={cn(
                                  "flex-row items-center gap-1 overflow-hidden rounded-[999px] px-2.5 py-0.5 active:opacity-75",
                                  statusTone.pillBg,
                                )}
                              >
                                <Text
                                  numberOfLines={1}
                                  className={cn(
                                    "bg-transparent text-micro font-bold",
                                    statusTone.pillText,
                                  )}
                                >
                                  {task.status_name}
                                </Text>
                                <Icon
                                  as={ChevronDown}
                                  size={11}
                                  className={statusTone.pillText}
                                />
                              </Pressable>
                            </View>
                          </View>
                        </View>

                        {/* Tinted Footer Strip: Due Date & Subtasks on Left, Overlapping Avatars on Right */}
                        <View className="flex-row items-center justify-between gap-2 border-t border-border/50 bg-muted/35 px-4 py-2">
                          <View className="min-w-0 flex-1 flex-row items-center gap-3">
                            {dueShort ? (
                              <View className="flex-row items-center gap-1">
                                <Icon
                                  as={Calendar}
                                  size={11}
                                  className="text-muted-foreground"
                                />
                                <Text className="text-micro font-medium text-muted-foreground">
                                  {dueShort}
                                </Text>
                              </View>
                            ) : (
                              <Text className="text-micro font-medium text-muted-foreground">
                                No due date
                              </Text>
                            )}

                            {subtaskCount > 0 ? (
                              <View className="flex-row items-center gap-1">
                                <Icon
                                  as={CheckSquare}
                                  size={11}
                                  className="text-muted-foreground"
                                />
                                <Text className="text-micro font-medium text-muted-foreground">
                                  {task.subtasks && task.subtasks.length > 0
                                    ? `${subtaskDone}/${subtaskCount}`
                                    : `${subtaskCount}`}
                                </Text>
                              </View>
                            ) : null}
                          </View>

                          {assignees.length > 0 ? (
                            <View className="flex-row items-center pl-1.5">
                              {assignees.slice(0, 3).map((person, idx) => (
                                <Avatar
                                  key={`${person.name}-${idx}`}
                                  alt={person.name}
                                  className={cn(
                                    "-ml-1.5 size-6 border-2 border-card",
                                  )}
                                >
                                  {person.image ? (
                                    <AvatarImage
                                      source={{ uri: person.image }}
                                    />
                                  ) : null}
                                  <AvatarFallback className="bg-pastel-info">
                                    <Text className="text-micro font-bold text-primary">
                                      {person.initials}
                                    </Text>
                                  </AvatarFallback>
                                </Avatar>
                              ))}
                              {assignees.length > 3 ? (
                                <Text className="ml-1 text-micro font-semibold text-muted-foreground">
                                  +{assignees.length - 3}
                                </Text>
                              ) : null}
                            </View>
                          ) : (
                            <Text className="text-micro font-medium text-muted-foreground">
                              Unassigned
                            </Text>
                          )}
                        </View>
                      </Pressable>
                    );
                  })}

                  {!tasksLoading && filteredTasks.length === 0 ? (
                    <View className="gap-3">
                      <EmptyState
                        icon={Zap}
                        title={
                          taskSearch.trim() || statusFilter !== "all"
                            ? "No matching tasks"
                            : "No tasks in this sprint"
                        }
                        description={
                          taskSearch.trim() || statusFilter !== "all"
                            ? "Try clearing your search or status filter."
                            : "Create a task to start tracking work in this sprint."
                        }
                      />
                      {!taskSearch.trim() &&
                      statusFilter === "all" &&
                      permissions.canAdd ? (
                        <Button
                          variant="navy"
                          className="self-center rounded-full px-5"
                          onPress={() => {
                            setCreateError(null);
                            setNewStatusId(defaultStatus);
                            setCreateOpen(true);
                          }}
                        >
                          <Icon as={Plus} size={15} className="text-white" />
                          <Text className="text-xs font-semibold text-white">
                            New Task
                          </Text>
                        </Button>
                      ) : null}
                    </View>
                  ) : null}
                </View>
              </View>
            ) : null}
          </ScrollView>
        </KeyboardSafeView>
      </View>

      {/* Choose Sprint Bottom Sheet */}
      <ChooseSprintSheet
        open={chooseSprintOpen}
        onOpenChange={setChooseSprintOpen}
        sprints={sprints}
        activeSprintId={activeSprint?.id}
        recentSprintIds={recentSprintIds}
        onSelectSprint={(sp) => selectSprintById(sp.id)}
      />

      {/* Move Task Status Bottom Sheet */}
      <MoveTaskSheet
        open={!!movingTask}
        onOpenChange={(open) => {
          if (!open) {
            setMovingTask(null);
            moveTaskMutation.reset();
          }
        }}
        task={movingTask}
        statuses={statuses}
        canMoveToStatus={permissions.canMoveToStatus}
        pending={moveTaskMutation.isPending}
        error={moveTaskMutation.error}
        onSelectStatus={(statusId) => {
          if (!movingTask) return;
          if (movingTask.status === statusId) {
            setMovingTask(null);
            return;
          }
          moveTaskMutation.mutate({ taskId: movingTask.id, statusId });
        }}
      />

      {/* Header ⋮ Actions Bottom Sheet */}
      <Dialog open={actionsMenuOpen} onOpenChange={setActionsMenuOpen}>
        {actionsMenuOpen ? (
          <DialogContent variant="sheet" className="gap-3 px-5 pt-3">
            <View className="mx-auto h-1 w-10 rounded-full bg-border" />
            <DialogHeader className="border-b border-border/70 pb-3 pr-10 text-left">
              <Text className="text-xs font-medium text-muted-foreground">
                {milestoneName}
              </Text>
              <DialogTitle className="text-lg font-bold tracking-tight text-foreground">
                {activeSprint ? activeSprint.name : "Milestone actions"}
              </DialogTitle>
            </DialogHeader>
            <View className="divide-y divide-border/50 overflow-hidden rounded-2xl border border-border/80 bg-card">
              {permissions.canAdd && activeSprint ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    setActionsMenuOpen(false);
                    setCreateError(null);
                    setNewStatusId(defaultStatus);
                    setCreateOpen(true);
                  }}
                  className="flex-row items-center gap-3 px-4 py-3.5 active:bg-secondary/50"
                >
                  <Icon as={Plus} size={17} className="text-primary" />
                  <Text className="text-sm font-semibold text-foreground">
                    New task in {activeSprint.name}
                  </Text>
                </Pressable>
              ) : null}

              {canAddSprint ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    setActionsMenuOpen(false);
                    setEditingSprint(null);
                    setSprintSheetOpen(true);
                  }}
                  className="flex-row items-center gap-3 px-4 py-3.5 active:bg-secondary/50"
                >
                  <Icon as={Zap} size={17} className="text-primary" />
                  <Text className="text-sm font-semibold text-foreground">
                    New sprint
                  </Text>
                </Pressable>
              ) : null}

              {canEditSprint && activeSprint ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    setActionsMenuOpen(false);
                    setEditingSprint({
                      id: activeSprint.id,
                      name: activeSprint.name,
                      start_date: activeSprint.start_date,
                      end_date: activeSprint.end_date,
                      estimated_hours: activeSprint.estimated_hours,
                      is_active: activeSprint.is_active,
                      order: activeSprint.order,
                      status: activeSprint.status,
                      priority: activeSprint.priority,
                    });
                    setSprintSheetOpen(true);
                  }}
                  className="flex-row items-center gap-3 px-4 py-3.5 active:bg-secondary/50"
                >
                  <Icon
                    as={Pencil}
                    size={17}
                    className="text-muted-foreground"
                  />
                  <Text className="text-sm font-semibold text-foreground">
                    Edit current sprint
                  </Text>
                </Pressable>
              ) : null}

              {canDeleteSprint && activeSprint ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    setActionsMenuOpen(false);
                    setDeletingSprint({
                      id: activeSprint.id,
                      name: activeSprint.name,
                    });
                  }}
                  className="flex-row items-center gap-3 px-4 py-3.5 active:bg-destructive/10"
                >
                  <Icon as={Trash2} size={17} className="text-destructive" />
                  <Text className="text-sm font-semibold text-destructive">
                    Delete current sprint
                  </Text>
                </Pressable>
              ) : null}
            </View>
          </DialogContent>
        ) : null}
      </Dialog>

      {/* New Sprint Task Bottom Sheet */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent variant="sheet" className="gap-3 px-5 pt-3">
          <NewSprintTaskSheetBody
            activeSprintName={activeSprint?.name}
            newTitle={newTitle}
            setNewTitle={setNewTitle}
            newPriority={newPriority}
            setNewPriority={setNewPriority}
            statuses={statuses}
            newStatusId={newStatusId}
            defaultStatus={defaultStatus}
            setNewStatusId={setNewStatusId}
            newStartDate={newStartDate}
            setNewStartDate={setNewStartDate}
            newDueDate={newDueDate}
            setNewDueDate={setNewDueDate}
            newDescription={newDescription}
            setNewDescription={setNewDescription}
            createError={createError}
            pending={createTaskMutation.isPending}
            onCancel={() => setCreateOpen(false)}
            onSubmit={() => void handleCreateTask()}
          />
        </DialogContent>
      </Dialog>

      {/* Sprint Create / Edit Sheet */}
      <SprintFormSheet
        open={sprintSheetOpen}
        onOpenChange={(open) => {
          setSprintSheetOpen(open);
          if (!open) setEditingSprint(null);
        }}
        projectId={projectId}
        milestoneId={milestoneId}
        initial={editingSprint}
        nextOrder={sprints.length + 1}
        pending={createSprint.isPending || updateSprint.isPending}
        error={createSprint.error ?? updateSprint.error}
        onSubmit={(input) => {
          if (editingSprint) {
            updateSprint.mutate(
              { sprintId: editingSprint.id, input },
              {
                onSuccess: () => {
                  setSprintSheetOpen(false);
                  setEditingSprint(null);
                },
              },
            );
          } else {
            createSprint.mutate(input, {
              onSuccess: (created) => {
                setSprintSheetOpen(false);
                if (created?.id) selectSprintById(created.id);
              },
            });
          }
        }}
      />

      {/* Confirm Delete Sprint */}
      <ConfirmAlertDialog
        open={!!deletingSprint}
        onOpenChange={(open) => {
          if (!open) setDeletingSprint(null);
        }}
        title="Delete sprint?"
        description={
          deletingSprint
            ? `"${deletingSprint.name}" and its tasks will be removed from this milestone.`
            : undefined
        }
        confirmLabel="Delete sprint"
        pending={deleteSprint.isPending}
        error={deleteSprint.error}
        onConfirm={() => {
          if (!deletingSprint) return;
          deleteSprint.mutate(deletingSprint.id, {
            onSuccess: () => {
              setDeletingSprint(null);
              setSelectedSprintId(undefined);
            },
          });
        }}
      />
    </View>
  );
}

function NewSprintTaskSheetBody({
  activeSprintName,
  newTitle,
  setNewTitle,
  newPriority,
  setNewPriority,
  statuses,
  newStatusId,
  defaultStatus,
  setNewStatusId,
  newStartDate,
  setNewStartDate,
  newDueDate,
  setNewDueDate,
  newDescription,
  setNewDescription,
  createError,
  pending,
  onCancel,
  onSubmit,
}: {
  activeSprintName?: string;
  newTitle: string;
  setNewTitle: (v: string) => void;
  newPriority: TaskPriority;
  setNewPriority: (v: TaskPriority) => void;
  statuses: SprintStatus[];
  newStatusId?: number;
  defaultStatus?: number;
  setNewStatusId: (id: number) => void;
  newStartDate: string;
  setNewStartDate: (v: string) => void;
  newDueDate: string;
  setNewDueDate: (v: string) => void;
  newDescription: string;
  setNewDescription: (v: string) => void;
  createError: string | null;
  pending: boolean;
  onCancel: () => void;
  onSubmit: () => void;
}) {
  const { isKeyboardVisible } = useDialogSheetMetrics();

  return (
    <>
      <View className="mx-auto h-1 w-10 rounded-full bg-border" />
      <DialogHeader className="border-b border-border/70 pb-3 pr-10 text-left">
        <DialogTitle className="text-lg font-bold">New Sprint Task</DialogTitle>
        {!isKeyboardVisible && activeSprintName ? (
          <DialogDescription>Adding to {activeSprintName}</DialogDescription>
        ) : null}
      </DialogHeader>

      <SheetScrollView contentContainerClassName="gap-3.5 px-0.5 pb-2">
        <NewSprintTaskFields
          newTitle={newTitle}
          setNewTitle={setNewTitle}
          newPriority={newPriority}
          setNewPriority={setNewPriority}
          statuses={statuses}
          newStatusId={newStatusId}
          defaultStatus={defaultStatus}
          setNewStatusId={setNewStatusId}
          newStartDate={newStartDate}
          setNewStartDate={setNewStartDate}
          newDueDate={newDueDate}
          setNewDueDate={setNewDueDate}
          newDescription={newDescription}
          setNewDescription={setNewDescription}
          createError={createError}
          onSubmit={onSubmit}
        />
      </SheetScrollView>

      <View className="flex-row gap-2.5 border-t border-border/70 pt-3">
        <Button
          variant="outline"
          className="h-11 rounded-xl border-border/80 px-4"
          onPress={onCancel}
        >
          <Text className="text-sm font-semibold text-muted-foreground">
            Cancel
          </Text>
        </Button>
        <Button
          variant="navy"
          className="h-11 flex-1 rounded-xl"
          disabled={pending}
          onPress={onSubmit}
        >
          <Text className="text-sm font-semibold text-white">
            {pending ? "Creating..." : "Create Task"}
          </Text>
        </Button>
      </View>
    </>
  );
}

function NewSprintTaskFields({
  newTitle,
  setNewTitle,
  newPriority,
  setNewPriority,
  statuses,
  newStatusId,
  defaultStatus,
  setNewStatusId,
  newStartDate,
  setNewStartDate,
  newDueDate,
  setNewDueDate,
  newDescription,
  setNewDescription,
  createError,
  onSubmit,
}: {
  newTitle: string;
  setNewTitle: (v: string) => void;
  newPriority: TaskPriority;
  setNewPriority: (v: TaskPriority) => void;
  statuses: SprintStatus[];
  newStatusId?: number;
  defaultStatus?: number;
  setNewStatusId: (id: number) => void;
  newStartDate: string;
  setNewStartDate: (v: string) => void;
  newDueDate: string;
  setNewDueDate: (v: string) => void;
  newDescription: string;
  setNewDescription: (v: string) => void;
  createError: string | null;
  onSubmit: () => void;
}) {
  const { onInputFocus } = useSheetScroll();

  return (
    <>
      <View className="gap-1.5">
        <Text className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
          Title
        </Text>
        <Input
          accessibilityLabel="Task title"
          value={newTitle}
          onChangeText={setNewTitle}
          placeholder="What needs to be done?"
          returnKeyType="done"
          onFocus={onInputFocus}
          onSubmitEditing={onSubmit}
          className="h-11 rounded-xl border-border/80 bg-background px-3.5"
          autoFocus
        />
      </View>

      <View className="gap-1.5">
        <Text className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
          Priority
        </Text>
        <PriorityPicker
          value={newPriority}
          onChange={setNewPriority}
          options={["urgent", "high", "normal", "low"]}
        />
      </View>

      {statuses.length > 0 ? (
        <View className="gap-1.5">
          <Text className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
            Status
          </Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerClassName="gap-1.5"
          >
            {statuses.map((st) => {
              const active = (newStatusId ?? defaultStatus) === st.id;
              const dotColor = st.color || "#0058CC";
              return (
                <Pressable
                  key={st.id}
                  accessibilityRole="button"
                  onPress={() => setNewStatusId(st.id)}
                  className={cn(
                    "flex-row items-center gap-1.5 rounded-full border px-3 py-1.5",
                    active
                      ? "border-brand-navy bg-brand-navy"
                      : "border-border/80 bg-card",
                  )}
                >
                  <View
                    className="size-2 rounded-full"
                    style={{
                      backgroundColor: active ? "#ffffff" : dotColor,
                    }}
                  />
                  <Text
                    className={cn(
                      "text-xs font-semibold",
                      active ? "text-white" : "text-foreground",
                    )}
                  >
                    {st.name}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      ) : null}

      <View className="flex-row gap-2.5">
        <View className="flex-1">
          <DateTimePickerField
            label="Start date"
            accessibilityLabel="Task start date"
            placeholder="Optional"
            value={newStartDate}
            onChange={setNewStartDate}
            rangeStart={newStartDate}
            rangeEnd={newDueDate}
            compact
          />
        </View>
        <View className="flex-1">
          <DateTimePickerField
            label="Due date"
            accessibilityLabel="Task due date"
            placeholder={addDaysIso(todayIsoDate(), 3)}
            value={newDueDate}
            onChange={setNewDueDate}
            minDate={newStartDate || undefined}
            rangeStart={newStartDate}
            rangeEnd={newDueDate}
            isDue
            compact
          />
        </View>
      </View>

      <View className="gap-1.5">
        <Text className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
          Description
        </Text>
        <Input
          accessibilityLabel="Task description"
          value={newDescription}
          onChangeText={setNewDescription}
          placeholder="Add context or acceptance criteria (optional)"
          multiline
          textAlignVertical="top"
          onFocus={onInputFocus}
          className="min-h-20 rounded-xl border-border/80 bg-background px-3.5 py-2.5"
        />
      </View>

      {createError ? (
        <Text className="text-xs font-medium text-destructive">
          {createError}
        </Text>
      ) : null}
    </>
  );
}
