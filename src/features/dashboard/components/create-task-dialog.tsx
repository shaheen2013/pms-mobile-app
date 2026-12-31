import { router } from "expo-router";
import {
  AlertCircle,
  ArrowLeft,
  Check,
  ChevronRight,
  Flag,
  FolderKanban,
  ListPlus,
  Plus,
  Search,
  X,
  Zap,
} from "lucide-react-native";
import { useCallback, useMemo, useRef, useState } from "react";
import {
  Animated,
  Keyboard,
  Pressable,
  ScrollView,
  View,
  useWindowDimensions,
} from "react-native";

import { ApiFeedback } from "@/components/ui/api-feedback";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  SheetScrollView,
  useHideDialogCloseButton,
} from "@/components/ui/dialog";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { Text } from "@/components/ui/text";
import { TaskFields } from "@/features/tasks/task-fields";
import { useBusinessUnitProjects } from "@/lib/api/hooks/use-business-units";
import {
  useCreateMilestoneTask,
  useCreateTask,
  useMilestoneSprints,
  useMilestoneTaskStatuses,
  useProjectMilestones,
  useSprintStatuses,
} from "@/lib/api/hooks/use-pms";
import { useTaskPermissions } from "@/lib/api/hooks/use-permissions";
import type {
  SprintStatus,
  SprintTask,
  SprintTaskInput,
} from "@/lib/api/types";
import { filterPickerStatuses } from "@/lib/milestone-status";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/store/use-auth-store";

const CREATE_TASK_PORTAL_HOST = "create-task-dialog";

type PickerKind = "project" | "milestone" | "sprint";

export function sortSprintStatuses(statuses: SprintStatus[]): SprintStatus[] {
  return [...statuses].sort((a, b) => {
    const posA = Number.isFinite(a.position)
      ? a.position
      : Number.MAX_SAFE_INTEGER;
    const posB = Number.isFinite(b.position)
      ? b.position
      : Number.MAX_SAFE_INTEGER;
    return posA - posB;
  });
}

export function pickDefaultSprintStatus(
  statuses: SprintStatus[],
): SprintStatus | undefined {
  const sorted = sortSprintStatuses(statuses);
  return (
    sorted.find((s) => s.category === 0) ??
    sorted.find((s) => s.category === 1) ??
    sorted[0]
  );
}

export interface CreatedTaskContext {
  task?: SprintTask;
  unitId: number;
  projectId: number;
  projectTitle?: string;
  milestoneId: number;
  milestoneName?: string;
  sprintId: number;
  sprintName?: string;
}

export function CreateTaskDialog({
  floating = false,
  defaultAssignSelf = false,
  onCreated,
}: {
  floating?: boolean;
  defaultAssignSelf?: boolean;
  onCreated?: (created: CreatedTaskContext) => void;
}) {
  const [open, setOpen] = useState(false);
  const [sessionId, setSessionId] = useState(0);
  const sessionIdRef = useRef(0);
  const { height: windowHeight } = useWindowDimensions();
  const selectedWorkspaceName = useAuthStore((s) => s.selectedWorkspace.name);
  const rawWorkspaceId = Number(useAuthStore((s) => s.selectedWorkspace.id));
  const hasValidUnit = Number.isFinite(rawWorkspaceId) && rawWorkspaceId > 0;

  const handleOpenChange = useCallback((next: boolean) => {
    if (next) {
      sessionIdRef.current += 1;
      setSessionId(sessionIdRef.current);
    }
    setOpen(next);
  }, []);

  const sheetHeight = Math.max(540, Math.round(windowHeight * 0.86));

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button
          variant={floating ? "navy" : "default"}
          size="default"
          accessibilityLabel="Create a task"
          className={
            floating
              ? "absolute bottom-5 right-5 h-11 gap-2 rounded-full px-4 shadow-lg"
              : "h-11 gap-2 rounded-xl"
          }
        >
          <Icon as={Plus} size={18} className="text-primary-foreground" />
          <Text>New task</Text>
        </Button>
      </DialogTrigger>
      <DialogContent
        variant="sheet"
        portalHost={CREATE_TASK_PORTAL_HOST}
        style={{ height: sheetHeight }}
        className="overflow-hidden px-5 pt-3"
      >
        {open ? (
          <CreateTaskForm
            workspaceName={
              hasValidUnit && selectedWorkspaceName
                ? selectedWorkspaceName
                : undefined
            }
            defaultAssignSelf={defaultAssignSelf}
            onClose={() => setOpen(false)}
            done={(created) => {
              if (sessionId === sessionIdRef.current) {
                setOpen(false);
              }
              onCreated?.(created);
            }}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function CreateTaskForm({
  workspaceName,
  defaultAssignSelf,
  onClose,
  done,
}: {
  workspaceName?: string;
  defaultAssignSelf: boolean;
  onClose: () => void;
  done: (created: CreatedTaskContext) => void;
}) {
  const { width: windowWidth } = useWindowDimensions();
  const rawUnitId = Number(useAuthStore((s) => s.selectedWorkspace.id));
  const hasValidUnit = Number.isFinite(rawUnitId) && rawUnitId > 0;
  const unitId = hasValidUnit ? rawUnitId : 0;

  const [submitTask, setSubmitTask] = useState<(() => void) | null>(null);
  const [assigneesLoading, setAssigneesLoading] = useState(false);
  const handleSubmitReady = useCallback((submit: () => void) => {
    setSubmitTask(() => submit);
  }, []);

  const [activePicker, setActivePicker] = useState<PickerKind | null>(null);
  const [pickerSearch, setPickerSearch] = useState("");
  const [slideAnim] = useState(() => new Animated.Value(windowWidth));
  const closingPickerRef = useRef(false);

  useHideDialogCloseButton(activePicker !== null);

  function openRightPicker(kind: PickerKind) {
    Keyboard.dismiss();
    closingPickerRef.current = false;
    setPickerSearch("");
    setActivePicker(kind);
    slideAnim.setValue(windowWidth);
    Animated.spring(slideAnim, {
      toValue: 0,
      useNativeDriver: true,
      damping: 26,
      stiffness: 280,
      mass: 0.9,
    }).start();
  }

  function closeRightPicker() {
    if (closingPickerRef.current) return;
    closingPickerRef.current = true;
    Keyboard.dismiss();
    Animated.timing(slideAnim, {
      toValue: windowWidth,
      duration: 210,
      useNativeDriver: true,
    }).start(({ finished }) => {
      closingPickerRef.current = false;
      if (finished) {
        setActivePicker(null);
        setPickerSearch("");
      }
    });
  }

  const projects = useBusinessUnitProjects(hasValidUnit ? unitId : undefined);
  const [projectId, setProjectId] = useState<number>();
  const project =
    projects.data?.find((p) => p.id === projectId) ??
    projects.data?.find((p) => p.active) ??
    projects.data?.[0];

  const milestones = useProjectMilestones(
    hasValidUnit ? unitId : undefined,
    project?.id,
  );
  const [milestoneId, setMilestoneId] = useState<number>();
  const milestone =
    milestones.data?.find((m) => m.id === milestoneId) ??
    milestones.data?.find((m) => m.active_sprint_count > 0) ??
    milestones.data?.find((m) => m.total_sprint_count > 0) ??
    milestones.data?.find((m) => m.is_active) ??
    milestones.data?.[0];

  const sprints = useMilestoneSprints(
    hasValidUnit ? unitId : undefined,
    project?.id,
    milestone?.id,
  );
  const [sprintId, setSprintId] = useState<number>();
  const sprint =
    sprints.data?.find((s) => s.id === sprintId) ??
    sprints.data?.find((s) => s.is_active) ??
    sprints.data?.[0];

  const scope = {
    unitId,
    projectId: project?.id ?? 0,
    milestoneId: milestone?.id ?? 0,
    sprintId: sprint?.id ?? 0,
  };
  const permissions = useTaskPermissions(unitId, scope.projectId);
  const milestoneStatuses = useMilestoneTaskStatuses(
    hasValidUnit ? unitId : undefined,
    project?.id,
    milestone?.id,
    {
      isStatus: milestone?.is_status,
      canInitialize: permissions.can("pms.change_milestone"),
      enabled: Boolean(hasValidUnit && project?.id && milestone?.id),
    },
  );
  const usesMilestoneStatuses = milestoneStatuses.usesMilestoneStatuses;
  const statuses = useSprintStatuses(
    scope,
    milestoneStatuses.shouldFallbackToSprintStatuses,
  );
  const sortedStatuses = useMemo(
    () =>
      sortSprintStatuses(
        usesMilestoneStatuses
          ? filterPickerStatuses(milestoneStatuses.statuses)
          : (statuses.data ?? []),
      ),
    [usesMilestoneStatuses, milestoneStatuses.statuses, statuses.data],
  );
  const [statusId, setStatusId] = useState<number>();
  const selectedStatus =
    sortedStatuses.find((s) => s.id === statusId) ??
    pickDefaultSprintStatus(sortedStatuses);

  const create = useCreateTask(scope);
  const createMilestoneTask = useCreateMilestoneTask(scope);
  const createPending = create.isPending || createMilestoneTask.isPending;
  const createError = create.error ?? createMilestoneTask.error;
  const resetCreate = useCallback(() => {
    create.reset();
    createMilestoneTask.reset();
  }, [create, createMilestoneTask]);

  const canSubmitScope = Boolean(
    hasValidUnit &&
      project &&
      milestone &&
      sprint &&
      selectedStatus &&
      permissions.canAdd,
  );

  const statusesError = usesMilestoneStatuses
    ? undefined
    : statuses.error ??
      ((statuses.data?.length ?? 0) === 0 ? milestoneStatuses.error : undefined);
  const statusesLoading =
    milestoneStatuses.isLoading ||
    (milestoneStatuses.shouldFallbackToSprintStatuses && statuses.isLoading);
  const statusesFetching =
    milestoneStatuses.isFetching ||
    (milestoneStatuses.shouldFallbackToSprintStatuses && statuses.isFetching);

  const queryError =
    projects.error ??
    milestones.error ??
    sprints.error ??
    permissions.error ??
    statusesError;
  const isScopeLoading =
    projects.isLoading ||
    permissions.isLoading ||
    milestones.isLoading ||
    sprints.isLoading ||
    statusesLoading;

  const retryFailedQueries = useCallback(() => {
    if (projects.error) void projects.refetch();
    if (milestones.error) void milestones.refetch();
    if (sprints.error) void sprints.refetch();
    if (permissions.error) permissions.refetch();
    if (milestoneStatuses.error) void milestoneStatuses.refetch();
    if (statuses.error) void statuses.refetch();
  }, [milestones, milestoneStatuses, permissions, projects, sprints, statuses]);

  const shouldShowFields = Boolean(
    hasValidUnit &&
      project &&
      !permissions.error &&
      permissions.canAdd &&
      (canSubmitScope || (milestone && sprint && statusesFetching)),
  );

  const pickerConfigs: Record<
    PickerKind,
    {
      title: string;
      subtitle: string;
      placeholder: string;
      disabled: boolean;
      selectedId?: number;
      icon: typeof FolderKanban;
      rows: { id: number; name: string; meta?: string }[];
    }
  > = {
    project: {
      title: "Select product",
      subtitle: workspaceName ?? "Choose destination product",
      placeholder: !hasValidUnit
        ? "Select a workspace first"
        : projects.isLoading
          ? "Loading products..."
          : projects.error
            ? "Unable to load products"
            : projects.data?.length === 0
              ? "No products available"
              : "Select product",
      disabled:
        !hasValidUnit ||
        projects.isLoading ||
        Boolean(projects.error) ||
        (projects.data?.length ?? 0) === 0,
      selectedId: project?.id,
      icon: FolderKanban,
      rows:
        projects.data?.map((p) => ({
          id: p.id,
          name: p.title,
          meta: p.active ? "Active product" : "Inactive",
        })) ?? [],
    },
    milestone: {
      title: "Select milestone",
      subtitle: project?.title ?? "Product milestone",
      placeholder: milestones.isLoading
        ? "Loading..."
        : milestones.error
          ? "Unavailable"
          : project && (milestones.data?.length ?? 0) === 0
            ? "No milestones"
            : "Select milestone",
      disabled:
        !project ||
        milestones.isLoading ||
        Boolean(milestones.error) ||
        (milestones.data?.length ?? 0) === 0,
      selectedId: milestone?.id,
      icon: Flag,
      rows:
        milestones.data?.map((m) => {
          const count = m.total_sprint_count ?? 0;
          const suffix =
            count === 0
              ? "No sprints"
              : count === 1
                ? "1 sprint"
                : `${count} sprints`;
          return { id: m.id, name: m.name, meta: suffix };
        }) ?? [],
    },
    sprint: {
      title: "Select sprint",
      subtitle: milestone?.name ?? "Milestone sprint",
      placeholder: sprints.isLoading
        ? "Loading..."
        : sprints.error
          ? "Unavailable"
          : milestone && (sprints.data?.length ?? 0) === 0
            ? "No sprints"
            : "Select sprint",
      disabled:
        !milestone ||
        sprints.isLoading ||
        Boolean(sprints.error) ||
        (sprints.data?.length ?? 0) === 0,
      selectedId: sprint?.id,
      icon: Zap,
      rows:
        sprints.data?.map((s) => ({
          id: s.id,
          name: s.name,
        })) ?? [],
    },
  };

  function handleSelectPickerRow(kind: PickerKind, id: number) {
    if (closingPickerRef.current) return;
    if (kind === "project") {
      if (id !== project?.id) {
        setProjectId(id);
        setMilestoneId(undefined);
        setSprintId(undefined);
        setStatusId(undefined);
        resetCreate();
      }
    } else if (kind === "milestone") {
      if (id !== milestone?.id) {
        setMilestoneId(id);
        setSprintId(undefined);
        setStatusId(undefined);
        resetCreate();
      }
    } else if (id !== sprint?.id) {
      setSprintId(id);
      setStatusId(undefined);
      resetCreate();
    }
    closeRightPicker();
  }

  const emptyReason = (() => {
    if (!hasValidUnit) {
      return "Select a workspace first to create a task.";
    }
    if (isScopeLoading) {
      return null;
    }
    if (!project) {
      return projects.error
        ? null
        : "No products found in this workspace yet.";
    }
    if (permissions.error) {
      return null;
    }
    if (!permissions.canAdd) {
      return "Task creation is unavailable for your role in this product.";
    }
    if (!milestone) {
      return milestones.error
        ? null
        : `"${project.title}" has no milestones yet. Choose another product or add a milestone first.`;
    }
    if (!sprint) {
      return sprints.error
        ? null
        : `"${milestone.name}" has no sprints yet. Pick another milestone with a sprint, or open this milestone to create one.`;
    }
    if (!selectedStatus) {
      return statusesError
        ? null
        : `"${sprint.name}" has no task statuses configured yet. Choose another sprint or add a status column.`;
    }
    return null;
  })();

  const canOpenMilestoneToAddSprint =
    Boolean(project?.id && milestone?.id) &&
    !sprints.isLoading &&
    !sprints.error &&
    !sprint &&
    !permissions.error &&
    permissions.can("pms.add_sprint");

  const canRetry = Boolean(
    projects.error ||
      milestones.error ||
      sprints.error ||
      permissions.error ||
      statusesError,
  );

  const isCreateDisabled =
    !submitTask ||
    !canSubmitScope ||
    (defaultAssignSelf && assigneesLoading) ||
    isScopeLoading ||
    Boolean(queryError) ||
    createPending;

  const currentPicker = activePicker ? pickerConfigs[activePicker] : null;
  const trimmedPickerSearch = pickerSearch.trim().toLowerCase();
  const filteredPickerRows = !currentPicker
    ? []
    : !trimmedPickerSearch
      ? currentPicker.rows
      : currentPicker.rows.filter(
          (r) =>
            r.name.toLowerCase().includes(trimmedPickerSearch) ||
            (r.meta && r.meta.toLowerCase().includes(trimmedPickerSearch)),
        );

  return (
    <View className="relative flex-1">
      {/* PRIMARY SHEET: Create Task Form */}
      <View className="mx-auto mb-2.5 h-1 w-10 rounded-full bg-border" />
      <DialogHeader className="border-b border-border/70 pb-3 pr-10 text-left">
        <View className="flex-row items-center gap-2.5">
          <View className="size-8 shrink-0 items-center justify-center rounded-xl bg-pastel-info">
            <Icon as={ListPlus} size={16} className="text-primary" />
          </View>
          <View className="min-w-0 flex-1">
            <DialogTitle className="text-lg font-bold tracking-tight text-foreground">
              Create task
            </DialogTitle>
            <Text className="text-xs text-muted-foreground" numberOfLines={1}>
              {workspaceName ?? "Add a sprint task to your product"}
            </Text>
          </View>
        </View>
      </DialogHeader>

      <SheetScrollView
        className="flex-1"
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerClassName="gap-3.5 px-0.5 pb-4 pt-3"
      >
        <ApiFeedback
          error={queryError}
          loading={isScopeLoading}
          onRetry={canRetry ? retryFailedQueries : undefined}
        />

        {/* Compact Destination Card */}
        <View className="gap-2.5 rounded-2xl border border-border/75 bg-secondary/35 p-3">
          <View className="gap-1">
            <Text className="text-micro font-bold uppercase tracking-wider text-muted-foreground">
              Product
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Select product"
              disabled={pickerConfigs.project.disabled}
              onPress={() => openRightPicker("project")}
              className={cn(
                "h-10 flex-row items-center justify-between gap-2 rounded-xl border border-border/80 bg-card px-3 active:bg-secondary/50",
                pickerConfigs.project.disabled && "opacity-55",
              )}
            >
              <Text
                numberOfLines={1}
                className={cn(
                  "flex-1 text-sm",
                  project
                    ? "font-semibold text-foreground"
                    : "text-muted-foreground",
                )}
              >
                {project?.title ?? pickerConfigs.project.placeholder}
              </Text>
              <Icon
                as={ChevronRight}
                size={15}
                className="shrink-0 text-muted-foreground"
              />
            </Pressable>
          </View>

          <View className="flex-row gap-2">
            {(["milestone", "sprint"] as const).map((kind) => {
              const cfg = pickerConfigs[kind];
              const selectedLabel =
                kind === "milestone" ? milestone?.name : sprint?.name;
              return (
                <View key={kind} className="min-w-0 flex-1 gap-1">
                  <Text className="text-micro font-bold uppercase tracking-wider text-muted-foreground">
                    {kind === "milestone" ? "Milestone" : "Sprint"}
                  </Text>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={cfg.title}
                    disabled={cfg.disabled}
                    onPress={() => openRightPicker(kind)}
                    className={cn(
                      "h-10 flex-row items-center justify-between gap-1.5 rounded-xl border border-border/80 bg-card px-3 active:bg-secondary/50",
                      cfg.disabled && "opacity-55",
                    )}
                  >
                    <Text
                      numberOfLines={1}
                      className={cn(
                        "flex-1 text-xs",
                        selectedLabel
                          ? "font-semibold text-foreground"
                          : "text-muted-foreground",
                      )}
                    >
                      {selectedLabel ?? cfg.placeholder}
                    </Text>
                    <Icon
                      as={ChevronRight}
                      size={14}
                      className="shrink-0 text-muted-foreground"
                    />
                  </Pressable>
                </View>
              );
            })}
          </View>
        </View>

        {/* 1-Tap Status Pill Rail */}
        {sprint && sortedStatuses.length > 0 ? (
          <View className="gap-1.5">
            <Text className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              Status
            </Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerClassName="gap-1.5"
            >
              {sortedStatuses.map((st) => {
                const active = st.id === selectedStatus?.id;
                const label = st.label?.trim() || st.name;
                return (
                  <Pressable
                    key={st.id}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: active }}
                    onPress={() => {
                      if (st.id === selectedStatus?.id) return;
                      setStatusId(st.id);
                      resetCreate();
                    }}
                    className={cn(
                      "flex-row items-center gap-1.5 rounded-full border px-3.5 py-1.5",
                      active
                        ? "border-brand-navy bg-brand-navy"
                        : "border-border/80 bg-card",
                    )}
                  >
                    {st.color ? (
                      <View
                        className="size-2 rounded-full"
                        style={{
                          backgroundColor: active ? "#ffffff" : st.color,
                        }}
                      />
                    ) : null}
                    <Text
                      className={cn(
                        "text-xs font-semibold",
                        active ? "text-white" : "text-foreground",
                      )}
                    >
                      {label}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        ) : null}

        {/* Warning / Empty Scope Banner */}
        {emptyReason ? (
          <View className="gap-2.5 rounded-2xl border border-warning/30 bg-pastel-warning/50 p-3.5">
            <View className="flex-row items-start gap-2.5">
              <Icon
                as={AlertCircle}
                size={16}
                className="mt-0.5 shrink-0 text-warning"
              />
              <Text className="flex-1 text-xs leading-5 text-foreground">
                {emptyReason}
              </Text>
            </View>
            {canOpenMilestoneToAddSprint ? (
              <Button
                variant="outline"
                size="sm"
                className="h-8 self-start rounded-full border-border/80 bg-card px-3.5"
                onPress={() => {
                  onClose();
                  router.push({
                    pathname: "/milestones/[milestoneId]",
                    params: {
                      milestoneId: String(milestone!.id),
                      unitId: String(unitId),
                      projectId: String(project!.id),
                      title: milestone!.name,
                    },
                  });
                }}
              >
                <Text className="text-xs font-bold text-primary">
                  Open milestone
                </Text>
              </Button>
            ) : null}
          </View>
        ) : null}

        {/* Embedded Task Fields */}
        {shouldShowFields ? (
          <TaskFields
            unitId={unitId}
            projectId={scope.projectId}
            pending={createPending}
            error={createError}
            embedded
            defaultAssignSelf={defaultAssignSelf}
            minDate={milestone?.start_date || undefined}
            maxDate={milestone?.end_date || undefined}
            onAssigneesLoadingChange={setAssigneesLoading}
            onSubmitReady={handleSubmitReady}
            onSave={(input) => {
              if (!canSubmitScope || !selectedStatus || !sprint) return;
              const onSuccess = (createdTask?: SprintTask) =>
                done({
                  task: createdTask,
                  unitId,
                  projectId: scope.projectId,
                  projectTitle: project?.title,
                  milestoneId: scope.milestoneId,
                  milestoneName: milestone?.name,
                  sprintId: scope.sprintId,
                  sprintName: sprint?.name,
                });
              if (usesMilestoneStatuses) {
                createMilestoneTask.mutate(
                  {
                    statusId: selectedStatus.id,
                    input: {
                      title: input.title ?? "",
                      description: input.description ?? "",
                      priority: input.priority ?? "normal",
                      start_date: input.start_date ?? null,
                      due_date: input.due_date ?? null,
                      assignees: input.assignees ?? [],
                      sprint_id: scope.sprintId,
                    },
                  },
                  { onSuccess },
                );
                return;
              }
              create.mutate(
                {
                  title: "",
                  description: "",
                  priority: "normal",
                  start_date: null,
                  due_date: null,
                  assignees: [],
                  ...input,
                  status: selectedStatus.id,
                  original_status: selectedStatus.id,
                  sprint: scope.sprintId,
                  position: 0,
                } as SprintTaskInput,
                { onSuccess },
              );
            }}
          />
        ) : null}
      </SheetScrollView>

      {/* Dual-Action Bottom Sheet Footer */}
      <View className="flex-row gap-2.5 border-t border-border/70 pt-3">
        <Button
          variant="outline"
          className="h-11 rounded-xl border-border/80 px-4"
          disabled={createPending}
          onPress={onClose}
        >
          <Text className="text-sm font-semibold text-muted-foreground">
            Cancel
          </Text>
        </Button>
        <Button
          variant="navy"
          className="h-11 flex-1 gap-1.5 rounded-xl"
          disabled={isCreateDisabled}
          onPress={() => submitTask?.()}
        >
          <Icon as={Plus} size={16} className="text-white" />
          <Text className="text-sm font-semibold text-white">
            {createPending ? "Creating..." : "Create task"}
          </Text>
        </Button>
      </View>

      {/* SECONDARY SUB-SHEET: Slides In From Right (Top-right X hidden) */}
      {currentPicker ? (
        <Animated.View
          style={{ transform: [{ translateX: slideAnim }] }}
          className="absolute inset-0 z-40 flex-1 bg-background"
        >
          <View className="mx-auto mb-2.5 h-1 w-10 rounded-full bg-border" />
          <View className="flex-row items-center gap-2.5 border-b border-border/70 pb-3">
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Back to create task"
              onPress={closeRightPicker}
              className="size-8 shrink-0 items-center justify-center rounded-full bg-secondary active:bg-secondary/70"
            >
              <Icon as={ArrowLeft} size={16} className="text-foreground" />
            </Pressable>
            <View className="min-w-0 flex-1">
              <Text
                numberOfLines={1}
                className="text-lg font-bold tracking-tight text-foreground"
              >
                {currentPicker.title}
              </Text>
              <Text
                numberOfLines={1}
                className="text-xs text-muted-foreground"
              >
                {currentPicker.subtitle}
              </Text>
            </View>
          </View>

          {currentPicker.rows.length >= 5 ? (
            <View className="mt-3 h-10 flex-row items-center gap-2 rounded-xl border border-border/80 bg-card px-3">
              <Icon as={Search} size={14} className="text-muted-foreground" />
              <Input
                accessibilityLabel={`Search ${currentPicker.title}`}
                placeholder="Filter options..."
                value={pickerSearch}
                onChangeText={setPickerSearch}
                className="h-full flex-1 border-0 bg-transparent px-0 py-0 text-sm shadow-none sm:h-full"
              />
              {pickerSearch.length > 0 ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Clear search"
                  hitSlop={8}
                  onPress={() => setPickerSearch("")}
                  className="size-5 items-center justify-center rounded-full bg-secondary"
                >
                  <Icon as={X} size={11} className="text-muted-foreground" />
                </Pressable>
              ) : null}
            </View>
          ) : null}

          <SheetScrollView
            className="flex-1"
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            contentContainerClassName="gap-2 pb-6 pt-3"
          >
            {filteredPickerRows.length === 0 ? (
              <View className="items-center justify-center rounded-2xl border border-dashed border-border/80 py-8">
                <Text className="text-xs font-medium text-muted-foreground">
                  No matching options found.
                </Text>
              </View>
            ) : (
              filteredPickerRows.map((row) => {
                const isSelected = row.id === currentPicker.selectedId;
                return (
                  <Pressable
                    key={row.id}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: isSelected }}
                    onPress={() => {
                      if (activePicker) {
                        handleSelectPickerRow(activePicker, row.id);
                      }
                    }}
                    className={cn(
                      "flex-row items-center justify-between gap-3 rounded-2xl border px-3.5 py-3 active:bg-secondary/40",
                      isSelected
                        ? "border-primary/45 bg-pastel-info/45"
                        : "border-border/75 bg-card",
                    )}
                  >
                    <View className="min-w-0 flex-1 flex-row items-center gap-3">
                      <View
                        className={cn(
                          "size-8 shrink-0 items-center justify-center rounded-xl",
                          isSelected ? "bg-pastel-info" : "bg-secondary",
                        )}
                      >
                        <Icon
                          as={currentPicker.icon}
                          size={15}
                          className={
                            isSelected ? "text-primary" : "text-muted-foreground"
                          }
                        />
                      </View>

                      <View className="min-w-0 flex-1 gap-0.5">
                        <Text
                          numberOfLines={1}
                          className={cn(
                            "text-sm",
                            isSelected
                              ? "font-bold text-primary"
                              : "font-semibold text-foreground",
                          )}
                        >
                          {row.name}
                        </Text>
                        {row.meta ? (
                          <Text
                            numberOfLines={1}
                            className="text-xs text-muted-foreground"
                          >
                            {row.meta}
                          </Text>
                        ) : null}
                      </View>
                    </View>

                    {isSelected ? (
                      <View className="size-6 shrink-0 items-center justify-center rounded-full bg-pastel-info">
                        <Icon as={Check} size={13} className="text-primary" />
                      </View>
                    ) : null}
                  </Pressable>
                );
              })
            )}
          </SheetScrollView>
        </Animated.View>
      ) : null}
    </View>
  );
}
