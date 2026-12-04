import { router, useLocalSearchParams } from "expo-router";
import { StatusBar } from "expo-status-bar";
import {
  AlertCircle,
  ArrowLeft,
  ChevronRight,
  Columns3,
  Plus,
  Trash2,
  Users,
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Text } from "@/components/ui/text";
import { ApiFeedback } from "@/components/ui/api-feedback";
import { BoardSettings } from "@/features/boards/board-settings";
import {
  canEditBoardTasks,
  canManageBoard,
  doneRuleProblem,
} from "@/features/boards/permissions";
import { getApiErrorMessage } from "@/lib/api/config";
import {
  useBoardColumns,
  useBoardDetail,
  useBoardMembers,
  useBoardTasks,
  useCreateBoardColumn,
  useCreateBoardTask,
  useDeleteBoardColumn,
  useDeleteBoardTask,
  useUpdateBoardTask,
} from "@/lib/api/hooks/use-boards-blockers";
import { useAuthStore } from "@/store/use-auth-store";

export default function BoardKanbanScreen() {
  const { boardId, unitId: routeUnitId } = useLocalSearchParams<{
    boardId?: string;
    unitId?: string;
  }>();
  const selectedWorkspace = useAuthStore((s) => s.selectedWorkspace);
  const unitId = Number(routeUnitId ?? selectedWorkspace.id);
  const validBoardId = Number(boardId);

  const boardQuery = useBoardDetail(unitId, validBoardId);
  const columnsQuery = useBoardColumns(unitId, validBoardId);
  const tasksQuery = useBoardTasks(unitId, validBoardId);
  const membersQuery = useBoardMembers(unitId, validBoardId);

  const createTaskMutation = useCreateBoardTask(unitId, validBoardId);
  const updateTaskMutation = useUpdateBoardTask(unitId, validBoardId);
  const deleteTaskMutation = useDeleteBoardTask(unitId, validBoardId);
  const createColumnMutation = useCreateBoardColumn(unitId, validBoardId);
  const deleteColumnMutation = useDeleteBoardColumn(unitId, validBoardId);

  const columns = columnsQuery.data ?? boardQuery.data?.columns ?? [];
  const tasks = tasksQuery.data ?? [];
  const members = membersQuery.data ?? [];
  const canEdit = canEditBoardTasks(boardQuery.data?.my_role);
  const canManage = canManageBoard(boardQuery.data?.my_role);
  const [actionError, setActionError] = useState<unknown>();

  const [selectedColumnId, setSelectedColumnId] = useState<
    number | undefined
  >();
  const activeColumn =
    columns.find((c) => c.id === selectedColumnId) ?? columns[0];

  const columnTasks = activeColumn
    ? tasks.filter((t) => t.column === activeColumn.id && !t.parent)
    : [];

  const [addOpen, setAddOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [taskError, setTaskError] = useState<string | null>(null);

  const [colOpen, setColOpen] = useState(false);
  const [colName, setColName] = useState("");
  const [colError, setColError] = useState<string | null>(null);

  async function handleAddTask() {
    const trimmed = title.trim();
    if (!trimmed) {
      setTaskError("Enter a task title.");
      return;
    }
    if (!activeColumn) return;
    if (activeColumn.category === 2) { setTaskError("Create the task in an active column, then assign someone and log time before moving it to Done."); return; }
    setTaskError(null);
    try {
      await createTaskMutation.mutateAsync({
        columnId: activeColumn.id,
        input: {
          title: trimmed,
          description: "",
          priority: "normal",
          position: columnTasks.length + 1,
        },
      });
      setTitle("");
      setAddOpen(false);
    } catch (err) {
      setTaskError(getApiErrorMessage(err, "Unable to add board task."));
    }
  }

  async function handleAddColumn() {
    const trimmed = colName.trim();
    if (!trimmed) {
      setColError("Enter a column name.");
      return;
    }
    setColError(null);
    try {
      await createColumnMutation.mutateAsync({
        name: trimmed,
        color: "#0058CC",
        category: 1,
        position: columns.length + 1,
      });
      setColName("");
      setColOpen(false);
    } catch (err) {
      setColError(getApiErrorMessage(err, "Unable to create column."));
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
              {boardQuery.data?.name ?? "Board"}
            </Text>
            <View className="flex-row items-center gap-2">
              <Text className="text-xs text-blue-200">
                {columns.length} columns · {tasks.length} tasks
              </Text>
              {members.length > 0 ? (
                <View className="flex-row items-center gap-1">
                  <Icon as={Users} size={11} className="text-blue-200" />
                  <Text className="text-xs text-blue-200">
                    {members.length}
                  </Text>
                </View>
              ) : null}
            </View>
          </View>
          {boardQuery.data && canManage ? (
            <BoardSettings
              unitId={unitId}
              board={boardQuery.data}
              columns={columns}
            />
          ) : null}
          <Button
            disabled={!canManage}
            variant="ghost"
            size="icon"
            className="size-10 rounded-full bg-white/15"
            accessibilityLabel="Add column"
            onPress={() => setColOpen(true)}
          >
            <Icon as={Columns3} size={18} className="text-white" />
          </Button>
          {activeColumn && canEdit ? (
            <Button
              variant="ghost"
              size="icon"
              className="size-10 rounded-full bg-white/15"
              accessibilityLabel="Add board task"
              onPress={() => setAddOpen(true)}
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
                  columnsQuery.isRefetching || tasksQuery.isRefetching
                }
                onRefresh={() => {
                  void columnsQuery.refetch();
                  void tasksQuery.refetch();
                }}
              />
            }
          >
            <ApiFeedback
              error={
                actionError ??
                columnsQuery.error ??
                updateTaskMutation.error ??
                deleteTaskMutation.error ??
                deleteColumnMutation.error
              }
              loading={boardQuery.isLoading || tasksQuery.isLoading}
            />
            {boardQuery.isError || tasksQuery.isError ? (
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
                        boardQuery.error ?? tasksQuery.error,
                        "Unable to load board.",
                      )}
                    </Text>
                  </View>
                </CardContent>
              </Card>
            ) : null}

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerClassName="gap-2"
            >
              {columns.map((col) => {
                const active = col.id === activeColumn?.id;
                const count = tasks.filter((t) => t.column === col.id).length;
                return (
                  <Button
                    key={col.id}
                    variant={active ? "navy" : "outline"}
                    size="sm"
                    className="h-9 gap-2 rounded-full px-3.5 sm:h-9"
                    onPress={() => setSelectedColumnId(col.id)}
                  >
                    <Text className="text-xs font-semibold">
                      {col.name} ({count})
                    </Text>
                  </Button>
                );
              })}
            </ScrollView>

            {activeColumn && canManage ? (
              <View className="flex-row items-center justify-between px-1">
                <Text className="text-xs text-muted-foreground">
                  Column: {activeColumn.name}
                </Text>
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-7 gap-1 px-2 sm:h-7"
                  onPress={() => deleteColumnMutation.mutate(activeColumn.id)}
                >
                  <Icon as={Trash2} size={13} className="text-destructive" />
                  <Text className="text-xs text-destructive">
                    Delete column
                  </Text>
                </Button>
              </View>
            ) : null}

            {columnTasks.map((task) => (
              <Card
                key={task.id}
                className="rounded-2xl border-border/70 py-0 shadow-none"
              >
                <CardContent className="gap-3 p-4">
                  <View className="flex-row items-start justify-between gap-2">
                    <Button
                      variant="ghost"
                      className="h-auto flex-1 justify-start gap-2 px-0 py-0"
                      onPress={() =>
                        router.push({
                          pathname: "/boards/[boardId]/tasks/[taskId]",
                          params: {
                            boardId: String(validBoardId),
                            unitId: String(unitId),
                            taskId: String(task.id),
                            columnId: String(task.column),
                          },
                        })
                      }
                    >
                      <Text className="flex-1 text-sm font-semibold">
                        {task.title}
                      </Text>
                      <Icon
                        as={ChevronRight}
                        size={16}
                        className="text-muted-foreground"
                      />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-7"
                      disabled={!canEdit}
                      onPress={() =>
                        deleteTaskMutation.mutate({
                          columnId: task.column,
                          taskId: task.id,
                        })
                      }
                    >
                      <Icon
                        as={Trash2}
                        size={14}
                        className="text-destructive"
                      />
                    </Button>
                  </View>

                  <View className="flex-row items-center justify-between gap-2">
                    {task.priority ? (
                      <Badge
                        variant="secondary"
                        className="border-0 bg-primary/10 px-2 py-0.5"
                      >
                        <Text className="text-[10px] font-semibold uppercase text-primary">
                          {task.priority}
                        </Text>
                      </Badge>
                    ) : (
                      <View />
                    )}

                    <Select
                      disabled={!canEdit}
                      value={{
                        value: String(task.column),
                        label: activeColumn?.name ?? "Move",
                      }}
                      onValueChange={(opt) => {
                        if (opt && Number(opt.value) !== task.column) {
                          const problem = doneRuleProblem(
                            columns.find((c) => c.id === Number(opt.value)),
                            task,
                          );
                          if (problem) {
                            setActionError(new Error(problem));
                            return;
                          }
                          setActionError(undefined);
                          updateTaskMutation.mutate({
                            columnId: task.column,
                            taskId: task.id,
                            input: { column: Number(opt.value) },
                          });
                        }
                      }}
                    >
                      <SelectTrigger className="h-8 rounded-lg border-border/80 bg-background px-2.5 shadow-none sm:h-8">
                        <SelectValue placeholder="Move" className="text-xs" />
                      </SelectTrigger>
                      <SelectContent className="rounded-xl">
                        {columns.map((c) => (
                          <SelectItem
                            key={c.id}
                            value={String(c.id)}
                            label={c.name}
                          />
                        ))}
                      </SelectContent>
                    </Select>
                  </View>
                </CardContent>
              </Card>
            ))}

            {!tasksQuery.isLoading &&
            columnTasks.length === 0 &&
            activeColumn ? (
              <Card className="rounded-2xl py-0 shadow-none">
                <CardContent className="items-center p-6">
                  <Text className="text-sm text-muted-foreground">
                    No tasks in {activeColumn.name}.
                  </Text>
                </CardContent>
              </Card>
            ) : null}
          </ScrollView>
        </View>
      </View>

      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent className="rounded-2xl">
          <DialogHeader>
            <DialogTitle>Add Card to {activeColumn?.name}</DialogTitle>
          </DialogHeader>
          <View className="gap-3 pt-2">
            <Input
              value={title}
              onChangeText={setTitle}
              placeholder="Card title"
              returnKeyType="done"
              onSubmitEditing={() => void handleAddTask()}
            />
            {taskError ? (
              <Text className="text-xs text-destructive">{taskError}</Text>
            ) : null}
            <Button
              variant="navy"
              disabled={createTaskMutation.isPending}
              onPress={() => void handleAddTask()}
            >
              <Text>
                {createTaskMutation.isPending ? "Adding..." : "Add Card"}
              </Text>
            </Button>
          </View>
        </DialogContent>
      </Dialog>

      <Dialog open={colOpen} onOpenChange={setColOpen}>
        <DialogContent className="rounded-2xl">
          <DialogHeader>
            <DialogTitle>New Column</DialogTitle>
          </DialogHeader>
          <View className="gap-3 pt-2">
            <Input
              value={colName}
              onChangeText={setColName}
              placeholder="Column name"
              returnKeyType="done"
              onSubmitEditing={() => void handleAddColumn()}
            />
            {colError ? (
              <Text className="text-xs text-destructive">{colError}</Text>
            ) : null}
            <Button
              variant="navy"
              disabled={createColumnMutation.isPending}
              onPress={() => void handleAddColumn()}
            >
              <Text>
                {createColumnMutation.isPending
                  ? "Creating..."
                  : "Create Column"}
              </Text>
            </Button>
          </View>
        </DialogContent>
      </Dialog>
    </View>
  );
}
