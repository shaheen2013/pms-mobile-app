import { router } from "expo-router";
import { AlertCircle, Plus } from "lucide-react-native";
import { useCallback, useMemo, useRef, useState } from "react";
import { Keyboard, View } from "react-native";
import { ApiFeedback } from "@/components/ui/api-feedback";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  SheetScrollView,
} from "@/components/ui/dialog";
import { Icon } from "@/components/ui/icon";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Text } from "@/components/ui/text";
import { TaskFields } from "@/features/tasks/task-fields";
import { useBusinessUnitProjects } from "@/lib/api/hooks/use-business-units";
import {
  useCreateTask,
  useMilestoneSprints,
  useProjectMilestones,
  useSprintStatuses,
} from "@/lib/api/hooks/use-pms";
import { useTaskPermissions } from "@/lib/api/hooks/use-permissions";
import type {
  SprintStatus,
  SprintTask,
  SprintTaskInput,
} from "@/lib/api/types";
import { useAuthStore } from "@/store/use-auth-store";

const CREATE_TASK_PORTAL_HOST = "create-task-dialog";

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
  const sessionIdRef = useRef(0);
  const [sessionId, setSessionId] = useState(0);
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
        className="gap-3"
      >
        <View className="mx-auto mb-0.5 h-1.5 w-10 rounded-full bg-muted-foreground/30" />
        <DialogHeader className="gap-0.5 pr-10 text-left">
          <DialogTitle>Create a task</DialogTitle>
          {hasValidUnit && selectedWorkspaceName ? (
            <Text className="text-xs text-muted-foreground" numberOfLines={1}>
              {selectedWorkspaceName}
            </Text>
          ) : null}
        </DialogHeader>
        {open ? (
          <CreateTaskForm
            defaultAssignSelf={defaultAssignSelf}
            onClose={() => setOpen(false)}
            done={(created) => {
              if (sessionIdRef.current === sessionId) {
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
  defaultAssignSelf,
  onClose,
  done,
}: {
  defaultAssignSelf: boolean;
  onClose: () => void;
  done: (created: CreatedTaskContext) => void;
}) {
  const rawUnitId = Number(useAuthStore((s) => s.selectedWorkspace.id));
  const hasValidUnit = Number.isFinite(rawUnitId) && rawUnitId > 0;
  const unitId = hasValidUnit ? rawUnitId : 0;

  const [submitTask, setSubmitTask] = useState<(() => void) | null>(null);
  const [assigneesLoading, setAssigneesLoading] = useState(false);
  const [hasUnlockedFields, setHasUnlockedFields] = useState(false);
  const handleSubmitReady = useCallback((submit: () => void) => {
    setSubmitTask(() => submit);
  }, []);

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
  const statuses = useSprintStatuses(scope);
  const sortedStatuses = useMemo(
    () => sortSprintStatuses(statuses.data ?? []),
    [statuses.data],
  );
  const [statusId, setStatusId] = useState<number>();
  const selectedStatus =
    sortedStatuses.find((s) => s.id === statusId) ??
    pickDefaultSprintStatus(sortedStatuses);

  const permissions = useTaskPermissions(unitId, scope.projectId);
  const create = useCreateTask(scope);

  const canSubmitScope = Boolean(
    hasValidUnit &&
      project &&
      milestone &&
      sprint &&
      selectedStatus &&
      permissions.canAdd,
  );
  if (canSubmitScope && !hasUnlockedFields) {
    setHasUnlockedFields(true);
  }

  const queryError =
    projects.error ??
    milestones.error ??
    sprints.error ??
    permissions.error ??
    statuses.error;
  const isScopeLoading =
    projects.isLoading ||
    permissions.isLoading ||
    milestones.isLoading ||
    sprints.isLoading ||
    statuses.isLoading;

  const retryFailedQueries = useCallback(() => {
    if (projects.error) void projects.refetch();
    if (milestones.error) void milestones.refetch();
    if (sprints.error) void sprints.refetch();
    if (permissions.error) permissions.refetch();
    if (statuses.error) void statuses.refetch();
  }, [milestones, permissions, projects, sprints, statuses]);

  const shouldShowFields = Boolean(
    hasValidUnit &&
      project &&
      !permissions.error &&
      permissions.canAdd &&
      (canSubmitScope || hasUnlockedFields),
  );

  const lists = [
    {
      label: "Project",
      placeholder: !hasValidUnit
        ? "Select a workspace first"
        : projects.isLoading
          ? "Loading projects..."
          : projects.error
            ? "Unable to load projects"
            : projects.data?.length === 0
              ? "No projects available"
              : "Select project",
      disabled:
        !hasValidUnit ||
        projects.isLoading ||
        Boolean(projects.error) ||
        (projects.data?.length ?? 0) === 0,
      rows:
        projects.data?.map((p) => ({
          id: p.id,
          name: p.active ? p.title : `${p.title} (Inactive)`,
        })) ?? [],
      selected: project?.id,
      change: (id: number) => {
        if (id === project?.id) return;
        setProjectId(id);
        setMilestoneId(undefined);
        setSprintId(undefined);
        setStatusId(undefined);
        create.reset();
      },
    },
    {
      label: "Milestone",
      placeholder: milestones.isLoading
        ? "Loading milestones..."
        : milestones.error
          ? "Unable to load milestones"
          : project && (milestones.data?.length ?? 0) === 0
            ? "No milestones in this project"
            : "Select milestone",
      disabled:
        !project ||
        milestones.isLoading ||
        Boolean(milestones.error) ||
        (milestones.data?.length ?? 0) === 0,
      rows:
        milestones.data?.map((m) => {
          const count = m.total_sprint_count ?? 0;
          const suffix =
            count === 0
              ? "No sprints"
              : count === 1
                ? "1 sprint"
                : `${count} sprints`;
          return { id: m.id, name: `${m.name} (${suffix})` };
        }) ?? [],
      selected: milestone?.id,
      change: (id: number) => {
        if (id === milestone?.id) return;
        setMilestoneId(id);
        setSprintId(undefined);
        setStatusId(undefined);
        create.reset();
      },
    },
    {
      label: "Sprint",
      placeholder: sprints.isLoading
        ? "Loading sprints..."
        : sprints.error
          ? "Unable to load sprints"
          : milestone && (sprints.data?.length ?? 0) === 0
            ? "No sprints in this milestone"
            : "Select sprint",
      disabled:
        !milestone ||
        sprints.isLoading ||
        Boolean(sprints.error) ||
        (sprints.data?.length ?? 0) === 0,
      rows: sprints.data ?? [],
      selected: sprint?.id,
      change: (id: number) => {
        if (id === sprint?.id) return;
        setSprintId(id);
        setStatusId(undefined);
        create.reset();
      },
    },
    {
      label: "Status",
      placeholder: statuses.isLoading
        ? "Loading statuses..."
        : statuses.error
          ? "Unable to load statuses"
          : sprint && sortedStatuses.length === 0
            ? "No statuses configured"
            : "Select status",
      disabled:
        !sprint ||
        statuses.isLoading ||
        Boolean(statuses.error) ||
        sortedStatuses.length === 0,
      rows: sortedStatuses.map((s) => ({
        id: s.id,
        name: s.label?.trim() || s.name,
      })),
      selected: selectedStatus?.id,
      change: (id: number) => {
        if (id === selectedStatus?.id) return;
        setStatusId(id);
        create.reset();
      },
    },
  ];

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
        : "No projects found in this workspace yet.";
    }
    if (permissions.error) {
      return null;
    }
    if (!permissions.canAdd) {
      return "Task creation is unavailable for your role in this project.";
    }
    if (!milestone) {
      return milestones.error
        ? null
        : `"${project.title}" has no milestones yet. Choose another project or add a milestone first.`;
    }
    if (!sprint) {
      return sprints.error
        ? null
        : `"${milestone.name}" has no sprints yet. Pick another milestone with a sprint, or open this milestone to create one.`;
    }
    if (!selectedStatus) {
      return statuses.error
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
    permissions.canAdd;

  const canRetry = Boolean(
    projects.error ||
      milestones.error ||
      sprints.error ||
      permissions.error ||
      statuses.error,
  );

  return (
    <>
      <SheetScrollView
        className="min-h-0 shrink"
        contentContainerClassName="gap-3 pb-3"
      >
        <ApiFeedback
          error={queryError}
          loading={isScopeLoading}
          onRetry={canRetry ? retryFailedQueries : undefined}
        />
        {lists.map((list) => (
          <View key={list.label} className="gap-1.5">
            <Label className="text-xs font-semibold text-muted-foreground">
              {list.label}
            </Label>
            <Select
              value={
                list.selected
                  ? {
                      value: String(list.selected),
                      label:
                        list.rows.find((r) => r.id === list.selected)?.name ??
                        list.label,
                    }
                  : undefined
              }
              onOpenChange={(isOpen) => {
                if (isOpen) Keyboard.dismiss();
              }}
              onValueChange={(option) => {
                if (option) list.change(Number(option.value));
              }}
            >
              <SelectTrigger
                accessibilityLabel={list.label}
                disabled={list.disabled}
              >
                <SelectValue placeholder={list.placeholder} />
              </SelectTrigger>
              <SelectContent>
                {list.rows.map((row) => (
                  <SelectItem
                    key={row.id}
                    value={String(row.id)}
                    label={row.name}
                  />
                ))}
              </SelectContent>
            </Select>
          </View>
        ))}
        {emptyReason ? (
          <Card className="rounded-2xl border-warning/30 bg-pastel-warning/50 py-0 shadow-none">
            <CardContent className="gap-2.5 p-3.5">
              <View className="flex-row items-start gap-2.5">
                <Icon
                  as={AlertCircle}
                  size={17}
                  className="mt-0.5 text-warning"
                />
                <Text className="flex-1 text-xs leading-5 text-foreground">
                  {emptyReason}
                </Text>
              </View>
              {canOpenMilestoneToAddSprint ? (
                <Button
                  variant="outline"
                  size="sm"
                  className="self-start rounded-full bg-card px-3.5"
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
                  <Text className="text-xs font-semibold text-primary">
                    Open milestone
                  </Text>
                </Button>
              ) : null}
            </CardContent>
          </Card>
        ) : null}
        {shouldShowFields ? (
          <TaskFields
            unitId={unitId}
            projectId={scope.projectId}
            pending={create.isPending}
            error={create.error}
            embedded
            defaultAssignSelf={defaultAssignSelf}
            minDate={milestone?.start_date || undefined}
            maxDate={milestone?.end_date || undefined}
            onAssigneesLoadingChange={setAssigneesLoading}
            onSubmitReady={handleSubmitReady}
            onSave={(input) => {
              if (!canSubmitScope || !selectedStatus || !sprint) return;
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
                {
                  onSuccess: (createdTask) =>
                    done({
                      task: createdTask,
                      unitId,
                      projectId: scope.projectId,
                      projectTitle: project?.title,
                      milestoneId: scope.milestoneId,
                      milestoneName: milestone?.name,
                      sprintId: scope.sprintId,
                      sprintName: sprint?.name,
                    }),
                },
              );
            }}
          />
        ) : null}
      </SheetScrollView>
      <View className="border-t border-border/50 pt-3">
        <Button
          variant="navy"
          className="h-11 rounded-xl"
          disabled={
            !submitTask ||
            !canSubmitScope ||
            (defaultAssignSelf && assigneesLoading) ||
            isScopeLoading ||
            Boolean(queryError) ||
            create.isPending
          }
          onPress={() => submitTask?.()}
        >
          <Text>{create.isPending ? "Creating..." : "Create task"}</Text>
        </Button>
      </View>
    </>
  );
}
