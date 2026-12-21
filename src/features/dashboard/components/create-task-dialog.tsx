import { Plus } from "lucide-react-native";
import { useCallback, useState } from "react";
import { View } from "react-native";
import { ApiFeedback } from "@/components/ui/api-feedback";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  SheetScrollView,
} from "@/components/ui/dialog";
import { Icon } from "@/components/ui/icon";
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
  done,
}: {
  defaultAssignSelf: boolean;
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
    projects.data?.find((p) => p.id === projectId) ?? projects.data?.[0];
  const milestones = useProjectMilestones(unitId, project?.id);
  const [milestoneId, setMilestoneId] = useState<number>();
  const milestone =
    milestones.data?.find((m) => m.id === milestoneId) ?? milestones.data?.[0];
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
      rows: projects.data?.map((p) => ({ id: p.id, name: p.title })) ?? [],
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
      rows: milestones.data ?? [],
      selected: milestone?.id,
      change: (id: number) => {
        setMilestoneId(id);
        setSprintId(undefined);
        setSubmitTask(null);
      },
    },
    {
      label: "Sprint",
      rows: sprints.data ?? [],
      selected: sprint?.id,
      change: (id: number) => {
        setSprintId(id);
        setSubmitTask(null);
      },
    },
  ];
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
          <Select
            key={list.label}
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
            <SelectTrigger accessibilityLabel={list.label}>
              <SelectValue placeholder={`Select ${list.label.toLowerCase()}`} />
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
        ) : (
          <Text className="text-sm text-muted-foreground">
            {permissions.isLoading
              ? "Loading permissions..."
              : !permissions.canAdd && project
                ? "Task creation is unavailable for your role."
                : "Choose a project with a milestone, sprint and task status."}
          </Text>
        )}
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
