import { router, useLocalSearchParams } from "expo-router";
import { StatusBar } from "expo-status-bar";
import {
  AlertCircle,
  ArrowLeft,
  ChevronRight,
  Plus,
  Zap,
} from "lucide-react-native";
import { useState } from "react";
import { RefreshControl, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Text } from "@/components/ui/text";
import { ApiFeedback } from "@/components/ui/api-feedback";
import { useTaskPermissions } from "@/lib/api/hooks/use-permissions";
import { getApiErrorMessage } from "@/lib/api/config";
import {
  useCreateTask,
  useMilestoneSprints,
  useSprintStatuses,
  useSprintTasks,
} from "@/lib/api/hooks/use-pms";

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
  const permissions = useTaskPermissions(unitId, projectId);

  const [createOpen, setCreateOpen] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [createError, setCreateError] = useState<string | null>(null);

  const tasks = tasksQuery.data ?? [];
  const defaultStatus = statusesQuery.data?.[0]?.id;

  async function handleCreateTask() {
    const trimmed = newTitle.trim();
    if (!trimmed) {
      setCreateError("Enter a task title.");
      return;
    }
    if (!activeSprint || !defaultStatus) {
      setCreateError("Sprint statuses are still loading.");
      return;
    }
    setCreateError(null);
    try {
      await createTaskMutation.mutateAsync({
        title: trimmed,
        description: "",
        status: defaultStatus,
        original_status: defaultStatus,
        sprint: activeSprint.id,
        priority: "normal",
        start_date: null,
        due_date: null,
        position: tasks.length + 1,
        assignees: [],
      });
      setNewTitle("");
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
          className="flex-row items-center gap-3 px-4 py-3"
        >
          <Button
            variant="ghost"
            size="icon"
            className="size-10 rounded-full bg-white/10"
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
              {sprints.length} sprints
            </Text>
          </View>
          {activeSprint && permissions.canAdd ? (
            <Button
              variant="ghost"
              size="icon"
              className="size-10 rounded-full bg-white/15"
              accessibilityLabel="Add task"
              onPress={() => setCreateOpen(true)}
            >
              <Icon as={Plus} size={20} className="text-white" />
            </Button>
          ) : null}
        </SafeAreaView>

        <View className="flex-1 overflow-hidden rounded-t-2xl bg-background">
          <ScrollView
            className="flex-1"
            contentContainerClassName="gap-4 px-5 pb-10 pt-5"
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
              loading={tasksQuery.isLoading}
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

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerClassName="gap-2.5"
            >
              {sprints.map((sprint) => {
                const selected = sprint.id === activeSprint?.id;
                const pct = Math.min(
                  100,
                  Math.max(0, Math.round(sprint.progress_percent)),
                );
                return (
                  <Card
                    key={sprint.id}
                    className={`w-52 rounded-2xl py-0 shadow-none ${
                      selected
                        ? "border-primary bg-primary/6"
                        : "border-border/70"
                    }`}
                  >
                    <Button
                      variant="ghost"
                      className="h-auto flex-col items-stretch gap-2 rounded-2xl p-3.5"
                      onPress={() => setSelectedSprintId(sprint.id)}
                    >
                      <View className="flex-row items-center justify-between gap-2">
                        <Icon
                          as={Zap}
                          size={15}
                          className={
                            selected ? "text-primary" : "text-muted-foreground"
                          }
                        />
                        <Badge
                          variant="secondary"
                          className="border-0 bg-primary/10 px-2 py-0.5"
                        >
                          <Text className="text-[10px] font-semibold text-primary">
                            {pct}%
                          </Text>
                        </Badge>
                      </View>
                      <Text className="text-sm font-semibold" numberOfLines={1}>
                        {sprint.name}
                      </Text>
                      <Progress value={pct} />
                      <Text className="text-[11px] text-muted-foreground">
                        {sprint.complete_task_count}/{sprint.total_task_count}{" "}
                        tasks
                      </Text>
                    </Button>
                  </Card>
                );
              })}
            </ScrollView>

            <Text className="text-sm font-semibold">
              Tasks {activeSprint ? `in ${activeSprint.name}` : ""}
            </Text>

            {tasks.map((task) => (
              <Card
                key={task.id}
                className="rounded-2xl border-border/70 py-0 shadow-none"
              >
                <Button
                  variant="ghost"
                  className="h-auto justify-start gap-3 rounded-2xl p-4"
                  onPress={() =>
                    router.push({
                      pathname: "/tasks/[taskId]",
                      params: {
                        taskId: String(task.id),
                        unitId: String(unitId),
                        projectId: String(projectId),
                        milestoneId: String(milestoneId),
                        sprintId: String(activeSprint!.id),
                      },
                    })
                  }
                >
                  <View className="flex-1 gap-1.5">
                    <Text className="text-sm font-semibold" numberOfLines={2}>
                      {task.title}
                    </Text>
                    <View className="flex-row items-center gap-2">
                      <Badge
                        variant="secondary"
                        className="border-0 bg-muted px-2 py-0.5"
                      >
                        <Text className="text-[10px] text-muted-foreground">
                          {task.status_name}
                        </Text>
                      </Badge>
                      <Badge
                        variant="secondary"
                        className="border-0 bg-primary/10 px-2 py-0.5"
                      >
                        <Text className="text-[10px] font-semibold uppercase text-primary">
                          {task.priority}
                        </Text>
                      </Badge>
                    </View>
                  </View>
                  <Icon
                    as={ChevronRight}
                    size={17}
                    className="text-muted-foreground"
                  />
                </Button>
              </Card>
            ))}

            {!tasksQuery.isLoading && tasks.length === 0 && activeSprint ? (
              <Card className="rounded-2xl py-0 shadow-none">
                <CardContent className="items-center p-6">
                  <Text className="text-sm text-muted-foreground">
                    No tasks in this sprint yet.
                  </Text>
                </CardContent>
              </Card>
            ) : null}
          </ScrollView>
        </View>
      </View>

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="rounded-2xl">
          <DialogHeader>
            <DialogTitle>New Sprint Task</DialogTitle>
          </DialogHeader>
          <View className="gap-3 pt-2">
            <Input
              value={newTitle}
              onChangeText={setNewTitle}
              placeholder="Task title"
              returnKeyType="done"
              onSubmitEditing={() => void handleCreateTask()}
            />
            {createError ? (
              <Text className="text-xs text-destructive">{createError}</Text>
            ) : null}
            <Button
              variant="navy"
              disabled={createTaskMutation.isPending}
              onPress={() => void handleCreateTask()}
            >
              <Text>
                {createTaskMutation.isPending ? "Creating..." : "Create Task"}
              </Text>
            </Button>
          </View>
        </DialogContent>
      </Dialog>
    </View>
  );
}
