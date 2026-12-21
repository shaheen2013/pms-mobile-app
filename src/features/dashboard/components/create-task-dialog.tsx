import { router } from "expo-router";
import { AlertCircle, Plus } from "lucide-react-native";
import { useCallback, useState } from "react";
import { View } from "react-native";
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
import type { SprintTask, SprintTaskInput } from "@/lib/api/types";
import { useAuthStore } from "@/store/use-auth-store";

const CREATE_TASK_PORTAL_HOST = "create-task-dialog";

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
  return (
    <Dialog open={open} onOpenChange={setOpen}>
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
        portalHost={CREATE_TASK_PORTAL_HOST}
        className="h-[80%] max-h-[85%] max-w-md overflow-hidden rounded-2xl"
      >
        <DialogHeader>
          <DialogTitle>Create a task</DialogTitle>
        </DialogHeader>
        {open ? (
          <CreateTaskForm
            defaultAssignSelf={defaultAssignSelf}
            onClose={() => setOpen(false)}
            done={(created) => {
              setOpen(false);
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
  const unitId = Number(useAuthStore((s) => s.selectedWorkspace.id));
  const [submitTask, setSubmitTask] = useState<(() => void) | null>(null);
  const handleSubmitReady = useCallback((submit: () => void) => {
    setSubmitTask(() => submit);
  }, []);
  const projects = useBusinessUnitProjects(unitId);
  const [projectId, setProjectId] = useState<number>();
  const project =
    projects.data?.find((p) => p.id === projectId) ??
    projects.data?.find((p) => p.active) ??
    projects.data?.[0];
  const milestones = useProjectMilestones(unitId, project?.id);
  const [milestoneId, setMilestoneId] = useState<number>();
  const milestone =
    milestones.data?.find((m) => m.id === milestoneId) ??
    milestones.data?.find((m) => m.active_sprint_count > 0) ??
    milestones.data?.find((m) => m.total_sprint_count > 0) ??
    milestones.data?.find((m) => m.is_active) ??
    milestones.data?.[0];
  const sprints = useMilestoneSprints(unitId, project?.id, milestone?.id);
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
  const permissions = useTaskPermissions(unitId, scope.projectId);
  const create = useCreateTask(scope);
  const lists = [
    {
      label: "Project",
      placeholder: projects.isLoading
        ? "Loading projects..."
        : projects.data?.length === 0
          ? "No projects available"
          : "Select project",
      disabled: projects.isLoading || (projects.data?.length ?? 0) === 0,
      rows:
        projects.data?.map((p) => ({
          id: p.id,
          name: p.active ? p.title : `${p.title} (Inactive)`,
        })) ?? [],
      selected: project?.id,
      change: (id: number) => {
        setProjectId(id);
        setMilestoneId(undefined);
        setSprintId(undefined);
        setSubmitTask(null);
      },
    },
    {
      label: "Milestone",
      placeholder: milestones.isLoading
        ? "Loading milestones..."
        : project && (milestones.data?.length ?? 0) === 0
          ? "No milestones in this project"
          : "Select milestone",
      disabled:
        !project || milestones.isLoading || (milestones.data?.length ?? 0) === 0,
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
        setMilestoneId(id);
        setSprintId(undefined);
        setSubmitTask(null);
      },
    },
    {
      label: "Sprint",
      placeholder: sprints.isLoading
        ? "Loading sprints..."
        : milestone && (sprints.data?.length ?? 0) === 0
          ? "No sprints in this milestone"
          : "Select sprint",
      disabled:
        !milestone || sprints.isLoading || (sprints.data?.length ?? 0) === 0,
      rows: sprints.data ?? [],
      selected: sprint?.id,
      change: (id: number) => {
        setSprintId(id);
        setSubmitTask(null);
      },
    },
  ];
  const emptyReason = (() => {
    if (projects.isLoading || milestones.isLoading || sprints.isLoading) {
      return null;
    }
    if (!project) {
      return "No projects found in this workspace yet.";
    }
    if (permissions.isLoading) {
      return "Loading permissions...";
    }
    if (!permissions.canAdd) {
      return "Task creation is unavailable for your role in this project.";
    }
    if (!milestone) {
      return `"${project.title}" has no milestones yet. Choose another project or add a milestone first.`;
    }
    if (!sprint) {
      return `"${milestone.name}" has no sprints yet. Pick another milestone with a sprint, or open this milestone to create one.`;
    }
    if (statuses.isLoading) {
      return "Loading task statuses...";
    }
    if (!statuses.data?.[0]) {
      return `"${sprint.name}" has no task statuses configured yet. Choose another sprint or add a status column.`;
    }
    return null;
  })();
  const canOpenMilestoneToAddSprint =
    Boolean(project?.id && milestone?.id) &&
    !sprints.isLoading &&
    !sprint &&
    permissions.canAdd;
  return (
    <View className="min-h-0 flex-1 gap-3">
      <SheetScrollView
        className="min-h-0 flex-1"
        contentContainerClassName="gap-3 pb-3"
      >
        <ApiFeedback
          error={
            projects.error ??
            milestones.error ??
            sprints.error ??
            statuses.error ??
            permissions.error
          }
          loading={
            projects.isLoading || milestones.isLoading || sprints.isLoading
          }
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
        {sprint && statuses.data?.[0] && permissions.canAdd ? (
          <TaskFields
            key={scope.projectId}
            unitId={unitId}
            projectId={scope.projectId}
            pending={create.isPending}
            error={create.error}
            embedded
            defaultAssignSelf={defaultAssignSelf}
            onSubmitReady={handleSubmitReady}
            onSave={(input) =>
              create.mutate(
                {
                  title: "",
                  description: "",
                  priority: "normal",
                  start_date: null,
                  due_date: null,
                  assignees: [],
                  ...input,
                  status: statuses.data![0].id,
                  original_status: statuses.data![0].id,
                  sprint: scope.sprintId,
                  position: 1,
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
              )
            }
          />
        ) : emptyReason ? (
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
      </SheetScrollView>
      <View className="border-t border-border/50 pt-3">
        <Button
          variant="navy"
          className="h-11 rounded-xl"
          disabled={
            !submitTask ||
            !sprint ||
            !statuses.data?.[0] ||
            !permissions.canAdd ||
            create.isPending
          }
          onPress={() => submitTask?.()}
        >
          <Text>{create.isPending ? "Creating..." : "Create task"}</Text>
        </Button>
      </View>
    </View>
  );
}
