import { router, useLocalSearchParams } from "expo-router";
import { StatusBar } from "expo-status-bar";
import {
  AlertCircle,
  ArrowLeft,
  Calendar,
  ChevronRight,
  Pencil,
  Plus,
  Search,
  Star,
  Trash2,
  X,
  Zap,
} from "lucide-react-native";
import { type ComponentRef, useMemo, useRef, useState } from "react";
import { Pressable, RefreshControl, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { KeyboardSafeView } from "@/components/layout/keyboard-safe-view";
import { ApiFeedback } from "@/components/ui/api-feedback";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ConfirmAlertDialog } from "@/components/ui/confirm-action";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Text } from "@/components/ui/text";
import {
  SprintFormSheet,
  type SprintFormSeed,
} from "@/features/milestones/milestone-sprint-sheets";
import { getApiErrorMessage } from "@/lib/api/config";
import { useTaskPermissions } from "@/lib/api/hooks/use-permissions";
import {
  useCreateSprint,
  useCreateTask,
  useDeleteSprint,
  useMilestoneSprints,
  useSprintStatuses,
  useSprintTasks,
  useUpdateSprint,
} from "@/lib/api/hooks/use-pms";
import { useToggleFavorite } from "@/lib/api/hooks/use-search-favorites";
import { cn } from "@/lib/utils";

type TaskPriority = "urgent" | "high" | "normal" | "low";

const PRIORITY_STYLE: Record<
  TaskPriority,
  { bar: string; pillBg: string; pillText: string; label: string }
> = {
  urgent: {
    bar: "bg-destructive",
    pillBg: "bg-destructive/12",
    pillText: "text-destructive",
    label: "Urgent",
  },
  high: {
    bar: "bg-warning",
    pillBg: "bg-pastel-warning",
    pillText: "text-warning",
    label: "High",
  },
  normal: {
    bar: "bg-brand-primary",
    pillBg: "bg-pastel-info",
    pillText: "text-brand-primary",
    label: "Normal",
  },
  low: {
    bar: "bg-muted-foreground/40",
    pillBg: "bg-secondary",
    pillText: "text-muted-foreground",
    label: "Low",
  },
};

export default function MilestoneSprintsScreen() {
  const params = useLocalSearchParams<{
    milestoneId?: string;
    unitId?: string;
    projectId?: string;
    title?: string;
  }>();

  const unitId = Number(params.unitId);
  const projectId = Number(params.projectId);
  const milestoneId = Number(params.milestoneId);

  const sprintsQuery = useMilestoneSprints(unitId, projectId, milestoneId);
  const sprints = sprintsQuery.data ?? [];
  const sprintListRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const [selectedSprintId, setSelectedSprintId] = useState<
    number | undefined
  >();

  const activeSprint =
    sprints.find((s) => s.id === selectedSprintId) ??
    sprints.find((s) => s.is_active) ??
    sprints[0];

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
  const permissions = useTaskPermissions(unitId, projectId);

  const canAddSprint = permissions.can("pms.add_sprint") || permissions.canAdd;
  const canEditSprint =
    permissions.can("pms.change_sprint") || permissions.canChange;
  const canDeleteSprint =
    permissions.can("pms.delete_sprint") || permissions.canDelete;

  const [starred, setStarred] = useState(false);
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [taskSearch, setTaskSearch] = useState("");

  // Task creation sheet state
  const [createOpen, setCreateOpen] = useState(false);
  const [newTitle, setNewTitle] = useState("");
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

  const statuses = useMemo(
    () => statusesQuery.data ?? [],
    [statusesQuery.data],
  );
  const tasks = useMemo(() => {
    const direct = tasksQuery.data ?? [];
    if (direct.length > 0) return direct;
    const fromStatuses = statuses.flatMap((st) =>
      (st.tasks ?? []).map((t) => ({
        ...t,
        status_name: t.status_name || st.name,
      })),
    );
    return fromStatuses;
  }, [tasksQuery.data, statuses]);
  const defaultStatus = statuses[0]?.id;
  const tasksLoading =
    tasks.length === 0 &&
    tasksQuery.isLoading &&
    statusesQuery.isLoading;

  const statusCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const t of tasks) {
      const key = t.status_name || "Other";
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    return [...counts.entries()];
  }, [tasks]);

  const filteredTasks = useMemo(() => {
    const q = taskSearch.trim().toLowerCase();
    return tasks.filter((t) => {
      if (statusFilter !== "all" && (t.status_name || "Other") !== statusFilter)
        return false;
      if (q && !t.title.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [tasks, statusFilter, taskSearch]);

  async function handleCreateTask() {
    const trimmed = newTitle.trim();
    if (!trimmed) {
      setCreateError("Enter a task title.");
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
        description: "",
        status: targetStatus,
        original_status: targetStatus,
        sprint: activeSprint.id,
        priority: newPriority,
        start_date: null,
        due_date: null,
        position: tasks.length + 1,
        assignees: [],
      });
      setNewTitle("");
      setNewPriority("normal");
      setNewStatusId(undefined);
      setCreateOpen(false);
    } catch (err) {
      setCreateError(getApiErrorMessage(err, "Unable to create task."));
    }
  }

  return (
    <View className="flex-1 bg-muted">
      <StatusBar style="light" />
      <View className="mx-auto w-full max-w-2xl flex-1 bg-brand-navy">
        <SafeAreaView
          edges={["top"]}
          className="flex-row items-center gap-2.5 px-4 py-3"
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
          <View className="flex-1">
            <Text className="text-base font-bold text-white" numberOfLines={1}>
              {params.title ?? "Milestone Sprints"}
            </Text>
            <Text className="text-xs text-blue-200">
              {sprints.length} {sprints.length === 1 ? "sprint" : "sprints"}
            </Text>
          </View>
          {milestoneId > 0 ? (
            <Button
              variant="navyGhost"
              size="icon"
              className="size-10"
              accessibilityLabel={
                starred ? "Unstar milestone" : "Star milestone"
              }
              disabled={toggleFav.isPending}
              onPress={() => {
                toggleFav.mutate(
                  {
                    content_type: "pms.milestone",
                    target_id: milestoneId,
                    name: params.title ?? "Milestone",
                  },
                  {
                    onSuccess: (res) => setStarred(res.is_favorite),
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
          {canAddSprint ? (
            <Button
              variant="navyGhost"
              size="sm"
              className="h-9 gap-1 rounded-full px-3 py-0"
              accessibilityLabel="Add sprint"
              onPress={() => {
                setEditingSprint(null);
                setSprintSheetOpen(true);
              }}
            >
              <Icon as={Plus} size={15} className="text-white" />
              <Text className="text-xs font-semibold text-white">Sprint</Text>
            </Button>
          ) : null}
        </SafeAreaView>

        <KeyboardSafeView className="flex-1 overflow-hidden rounded-t-3xl bg-background">
          <ScrollView
            className="flex-1"
            contentContainerClassName="gap-4 px-4 pb-10 pt-4"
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

            {/* Sprints Carousel */}
            {sprints.length > 0 ? (
              <ScrollView
                ref={sprintListRef}
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerClassName="gap-2.5 pr-2"
              >
                {sprints.map((sprint) => {
                  const selected = sprint.id === activeSprint?.id;
                  const pct = Math.min(
                    100,
                    Math.max(0, Math.round(sprint.progress_percent)),
                  );
                  return (
                    <Pressable
                      key={sprint.id}
                      accessibilityRole="button"
                      onPress={() => {
                        setSelectedSprintId(sprint.id);
                        setStatusFilter("all");
                      }}
                      className={cn(
                        "w-48 gap-2 rounded-2xl border p-3.5",
                        selected
                          ? "border-brand-navy bg-brand-navy/6"
                          : "border-border/75 bg-card",
                      )}
                    >
                      <View className="flex-row items-center justify-between gap-2">
                        <View
                          className={cn(
                            "size-7 items-center justify-center rounded-lg",
                            selected ? "bg-brand-navy" : "bg-pastel-info",
                          )}
                        >
                          <Icon
                            as={Zap}
                            size={14}
                            className={
                              selected ? "text-white" : "text-brand-primary"
                            }
                          />
                        </View>
                        <Badge
                          variant="secondary"
                          className="border-0 bg-pastel-info px-2 py-0.5"
                        >
                          <Text className="text-micro font-bold text-brand-primary">
                            {pct}%
                          </Text>
                        </Badge>
                      </View>
                      <Text
                        className="text-sm font-bold text-foreground"
                        numberOfLines={1}
                      >
                        {sprint.name}
                      </Text>
                      <Progress value={pct} />
                      <View className="flex-row items-center justify-between gap-2">
                        <Text className="text-caption font-medium text-muted-foreground">
                          {sprint.complete_task_count}/{sprint.total_task_count}{" "}
                          tasks
                        </Text>
                        {sprint.end_date ? (
                          <Text className="text-micro text-muted-foreground">
                            Due {sprint.end_date}
                          </Text>
                        ) : null}
                      </View>
                    </Pressable>
                  );
                })}
              </ScrollView>
            ) : !sprintsQuery.isLoading ? (
              <EmptyState
                icon={Zap}
                title="No sprints yet"
                description="Create your first sprint to start organizing and tracking tasks."
              />
            ) : null}

            {/* Tasks Header + Sprint Actions + Add Task */}
            {activeSprint ? (
              <View className="gap-3">
                <View className="flex-row items-center justify-between gap-2">
                  <View className="min-w-0 flex-1">
                    <Text
                      numberOfLines={1}
                      className="text-sm font-bold text-foreground"
                    >
                      {activeSprint.name}
                    </Text>
                    <Text className="text-xs text-muted-foreground">
                      {filteredTasks.length} of {tasks.length} tasks
                    </Text>
                  </View>
                  <View className="flex-row items-center gap-1.5">
                    {canEditSprint ? (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Edit sprint ${activeSprint.name}`}
                        onPress={() => {
                          setEditingSprint({
                            id: activeSprint.id,
                            name: activeSprint.name,
                            start_date: activeSprint.start_date,
                            end_date: activeSprint.end_date,
                            estimated_hours: activeSprint.estimated_hours,
                            is_active: activeSprint.is_active,
                            order: activeSprint.order,
                          });
                          setSprintSheetOpen(true);
                        }}
                        className="size-9 items-center justify-center rounded-xl border border-border/80 bg-card active:bg-secondary"
                      >
                        <Icon
                          as={Pencil}
                          size={14}
                          className="text-muted-foreground"
                        />
                      </Pressable>
                    ) : null}
                    {canDeleteSprint ? (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Delete sprint ${activeSprint.name}`}
                        onPress={() =>
                          setDeletingSprint({
                            id: activeSprint.id,
                            name: activeSprint.name,
                          })
                        }
                        className="size-9 items-center justify-center rounded-xl border border-destructive/25 bg-destructive/10 active:bg-destructive/20"
                      >
                        <Icon
                          as={Trash2}
                          size={14}
                          className="text-destructive"
                        />
                      </Pressable>
                    ) : null}
                    {permissions.canAdd ? (
                      <Button
                        variant="navy"
                        size="sm"
                        className="h-9 gap-1 rounded-xl px-3 py-0 shadow-none"
                        accessibilityLabel="Add task"
                        onPress={() => {
                          setCreateError(null);
                          setNewStatusId(defaultStatus);
                          setCreateOpen(true);
                        }}
                      >
                        <Icon as={Plus} size={14} className="text-white" />
                        <Text className="text-xs font-semibold text-white">
                          New Task
                        </Text>
                      </Button>
                    ) : null}
                  </View>
                </View>

                {/* Task Search */}
                {tasks.length > 3 ? (
                  <View className="flex-row items-center rounded-xl border border-border/80 bg-card px-3">
                    <Icon
                      as={Search}
                      size={15}
                      className="text-muted-foreground"
                    />
                    <Input
                      accessibilityLabel="Search sprint tasks"
                      placeholder="Filter tasks..."
                      value={taskSearch}
                      onChangeText={setTaskSearch}
                      className="h-10 flex-1 border-0 bg-transparent px-2 text-sm shadow-none"
                    />
                    {taskSearch.length > 0 ? (
                      <Pressable
                        accessibilityRole="button"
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

                {/* Status Filter Chips */}
                {statusCounts.length > 1 ? (
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerClassName="gap-1.5"
                  >
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => setStatusFilter("all")}
                      className={cn(
                        "flex-row items-center gap-1.5 rounded-full border px-3 py-1",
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
                        All ({tasks.length})
                      </Text>
                    </Pressable>
                    {statusCounts.map(([name, count]) => {
                      const active = statusFilter === name;
                      return (
                        <Pressable
                          key={name}
                          accessibilityRole="button"
                          onPress={() => setStatusFilter(name)}
                          className={cn(
                            "flex-row items-center gap-1.5 rounded-full border px-3 py-1",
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
                            {name} ({count})
                          </Text>
                        </Pressable>
                      );
                    })}
                  </ScrollView>
                ) : null}

                <ApiFeedback loading={tasksLoading} skeletonVariant="compact" />

                {/* Task List */}
                <View className="gap-2.5">
                  {filteredTasks.map((task) => {
                    const p =
                      PRIORITY_STYLE[
                        (task.priority as TaskPriority) ?? "normal"
                      ] ?? PRIORITY_STYLE.normal;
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
                        className="flex-row overflow-hidden rounded-2xl border border-border/75 bg-card active:bg-secondary/45"
                      >
                        <View className={cn("w-1", p.bar)} />
                        <View className="flex-1 flex-row items-center gap-3 p-3.5">
                          <View className="min-w-0 flex-1 gap-1.5">
                            <Text
                              className="text-sm font-semibold text-foreground"
                              numberOfLines={2}
                            >
                              {task.title}
                            </Text>
                            <View className="flex-row flex-wrap items-center gap-1.5">
                              <View className="rounded-full bg-secondary px-2 py-0.5">
                                <Text className="text-micro font-medium text-muted-foreground">
                                  {task.status_name}
                                </Text>
                              </View>
                              <View
                                className={cn(
                                  "rounded-full px-2 py-0.5",
                                  p.pillBg,
                                )}
                              >
                                <Text
                                  className={cn(
                                    "text-micro font-bold",
                                    p.pillText,
                                  )}
                                >
                                  {p.label}
                                </Text>
                              </View>
                              {task.due_date ? (
                                <View className="flex-row items-center gap-1">
                                  <Icon
                                    as={Calendar}
                                    size={11}
                                    className="text-muted-foreground"
                                  />
                                  <Text className="text-micro text-muted-foreground">
                                    {task.due_date}
                                  </Text>
                                </View>
                              ) : null}
                            </View>
                          </View>
                          <Icon
                            as={ChevronRight}
                            size={16}
                            className="text-muted-foreground"
                          />
                        </View>
                      </Pressable>
                    );
                  })}

                  {!tasksLoading && filteredTasks.length === 0 ? (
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
                          : "Tap New Task above to add work to this sprint."
                      }
                    />
                  ) : null}
                </View>
              </View>
            ) : null}
          </ScrollView>
        </KeyboardSafeView>
      </View>

      {/* New Sprint Task Bottom Sheet */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent variant="sheet" className="gap-3 px-5 pb-6 pt-3">
          <View className="mx-auto h-1 w-10 rounded-full bg-border" />
          <DialogHeader className="pr-10 text-left">
            <DialogTitle className="text-lg font-bold">
              New Sprint Task
            </DialogTitle>
            <DialogDescription>
              {activeSprint ? `Adding to ${activeSprint.name}` : ""}
            </DialogDescription>
          </DialogHeader>
          <View className="gap-3">
            <Input
              accessibilityLabel="Task title"
              value={newTitle}
              onChangeText={setNewTitle}
              placeholder="What needs to be done?"
              returnKeyType="done"
              onSubmitEditing={() => void handleCreateTask()}
              className="h-11 rounded-xl"
              autoFocus
            />

            <View className="gap-1.5">
              <Text className="text-xs font-semibold text-muted-foreground">
                Priority
              </Text>
              <View className="flex-row gap-1.5">
                {(["urgent", "high", "normal", "low"] as const).map((level) => {
                  const active = newPriority === level;
                  const meta = PRIORITY_STYLE[level];
                  return (
                    <Pressable
                      key={level}
                      accessibilityRole="button"
                      onPress={() => setNewPriority(level)}
                      className={cn(
                        "flex-1 items-center rounded-xl border py-2",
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
                        {meta.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {statuses.length > 0 ? (
              <View className="gap-1.5">
                <Text className="text-xs font-semibold text-muted-foreground">
                  Status
                </Text>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerClassName="gap-1.5"
                >
                  {statuses.map((st) => {
                    const active = (newStatusId ?? defaultStatus) === st.id;
                    return (
                      <Pressable
                        key={st.id}
                        accessibilityRole="button"
                        onPress={() => setNewStatusId(st.id)}
                        className={cn(
                          "rounded-full border px-3 py-1.5",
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
                          {st.name}
                        </Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>
              </View>
            ) : null}

            {createError ? (
              <Text className="text-xs font-medium text-destructive">
                {createError}
              </Text>
            ) : null}

            <View className="flex-row gap-2 pt-1">
              <Button
                variant="outline"
                className="flex-1 rounded-xl"
                onPress={() => setCreateOpen(false)}
              >
                <Text>Cancel</Text>
              </Button>
              <Button
                variant="navy"
                className="flex-1 rounded-xl"
                disabled={createTaskMutation.isPending}
                onPress={() => void handleCreateTask()}
              >
                <Text className="text-white">
                  {createTaskMutation.isPending ? "Creating..." : "Create Task"}
                </Text>
              </Button>
            </View>
          </View>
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
                if (created?.id) setSelectedSprintId(created.id);
                setTimeout(() => {
                  sprintListRef.current?.scrollToEnd({ animated: true });
                }, 150);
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
