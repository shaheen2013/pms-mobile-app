import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarDays, Clock3, SlidersHorizontal } from "lucide-react-native";
import { useState } from "react";
import { View } from "react-native";
import { ApiFeedback } from "@/components/ui/api-feedback";
import { AssigneePicker } from "@/components/ui/assignee-picker";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmAction } from "@/components/ui/confirm-action";
import { DateTimePickerField } from "@/components/ui/date-time-picker";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { Text } from "@/components/ui/text";
import { apiClient } from "@/lib/api/authenticated-client";
import { useUpdateBoardTask } from "@/lib/api/hooks/use-boards-blockers";
import { useCurrentEmployee } from "@/lib/api/hooks/use-business-units";
import { qk } from "@/lib/api/query-keys";
import type { BoardMember, BoardTask, TaskPriority } from "@/lib/api/types";
import { cn } from "@/lib/utils";
import { validTaskDates } from "@/features/tasks/task-fields";
import { doneRuleProblem } from "./permissions";

type TimeEntry = {
  id: number;
  working_time: number;
  work_note?: string;
  end_date_time: string;
  user?:
    | string
    | number
    | { id?: number; email?: string | null; full_name?: string; name?: string }
    | null;
};
export function BoardTaskProperties({
  unitId,
  boardId,
  task,
  members,
  canEdit,
  canManage = false,
  doneColumn = false,
}: {
  unitId: number;
  boardId: number;
  task: BoardTask;
  members: BoardMember[];
  canEdit: boolean;
  canManage?: boolean;
  doneColumn?: boolean;
}) {
  const update = useUpdateBoardTask(unitId, boardId);
  const qc = useQueryClient();
  const me = useCurrentEmployee();
  const myself = me.data?.email
    ? members.find(
        (member) =>
          member.user.email?.trim().toLowerCase() ===
          me.data?.email?.trim().toLowerCase(),
      )
    : undefined;
  const canLog = canEdit && !!myself && task.assignee_ids.includes(myself.id);
  const [priority, setPriority] = useState<TaskPriority>(
    task.priority === "normal" ? "low" : (task.priority ?? "low"),
  );
  const [assignees, setAssignees] = useState(task.assignee_ids);
  const [start, setStart] = useState(task.start_date ?? "");
  const [due, setDue] = useState(task.due_date ?? "");
  const [minutes, setMinutes] = useState("30");
  const [note, setNote] = useState("");
  const [endedAt, setEndedAt] = useState("");
  const [showCustomEnd, setShowCustomEnd] = useState(false);
  const [error, setError] = useState<unknown>();

  const initialPriority: TaskPriority =
    task.priority === "normal" ? "low" : (task.priority ?? "low");
  const assigneesChanged =
    assignees.length !== task.assignee_ids.length ||
    assignees.some((id) => !task.assignee_ids.includes(id));
  const isDirty =
    priority !== initialPriority ||
    start !== (task.start_date ?? "") ||
    due !== (task.due_date ?? "") ||
    assigneesChanged;
  const path = `/business-unit/${unitId}/${boardId}/columns/${task.column}/tasks/${task.id}/time-entries/`;
  const time = useQuery({
    queryKey: [
      ...qk.boards.tasks(unitId, boardId),
      "time",
      task.column,
      task.id,
    ],
    queryFn: async ({ signal }) => {
      const res = await apiClient.request({ method: "GET", path }, { signal });
      return Array.isArray(res)
        ? (res as TimeEntry[])
        : ((res as { results?: TimeEntry[]; entries?: TimeEntry[] }).results ??
            (res as { entries?: TimeEntry[] }).entries ??
            []);
    },
  });
  const timeAction = useMutation({
    mutationFn: async (entryId?: number) => {
      const value = Number(minutes);
      if (!entryId && (!Number.isInteger(value) || value <= 0))
        throw new Error("Enter a positive whole number of minutes.");
      if (!entryId && !canLog)
        throw new Error("Only task assignees can log time.");
      if (!entryId && endedAt.trim() && !Number.isFinite(Date.parse(endedAt)))
        throw new Error(
          "Enter a valid end date and time, or leave it empty to use now.",
        );
      await apiClient.request(
        {
          method: entryId ? "DELETE" : "POST",
          path: entryId ? `${path}${entryId}/` : path,
        },
        entryId
          ? {}
          : {
              body: {
                end_date_time: endedAt.trim()
                  ? new Date(endedAt).toISOString()
                  : new Date().toISOString(),
                working_time: value,
                work_note: note,
              },
            },
      );
    },
    onSuccess: () => {
      setNote("");
      setEndedAt("");
      void qc.invalidateQueries({ queryKey: qk.boards.all(unitId) });
    },
  });
  function isMyEntry(entry: TimeEntry) {
    if (!me.data) return false;
    if (typeof entry.user === "number") return entry.user === me.data.id;
    if (typeof entry.user === "string")
      return [me.data.full_name, me.data.name, me.data.email].some(
        (value) =>
          value &&
          value.trim().toLowerCase() ===
            String(entry.user).trim().toLowerCase(),
      );
    return (
      !!entry.user &&
      ((entry.user.email &&
        entry.user.email.toLowerCase() === me.data.email?.toLowerCase()) ||
        (entry.user.id !== undefined && entry.user.id === me.data.id))
    );
  }
  const priorityOptions: {
    value: TaskPriority;
    label: string;
    dot: string;
  }[] = [
    { value: "urgent", label: "Urgent", dot: "bg-destructive" },
    { value: "high", label: "High", dot: "bg-warning" },
    { value: "low", label: "Low", dot: "bg-primary" },
  ];

  const durationPresets = [
    { value: "15", label: "15m" },
    { value: "30", label: "30m" },
    { value: "60", label: "1h" },
    { value: "120", label: "2h" },
  ];

  return (
    <View className="gap-4">
      <Card className="gap-4 rounded-2xl border-border/80 p-4 shadow-sm shadow-black/5">
        <View className="flex-row items-center justify-between gap-2">
          <View className="flex-row items-center gap-2.5">
            <View className="size-8 items-center justify-center rounded-xl bg-primary/12">
              <Icon as={SlidersHorizontal} size={15} className="text-primary" />
            </View>
            <Text className="text-sm font-semibold text-foreground">
              Properties
            </Text>
          </View>
          {canEdit && isDirty ? (
            <Badge variant="secondary" className="rounded-full px-2.5 py-0.5">
              <Text className="text-[10px] font-semibold text-primary">
                Unsaved
              </Text>
            </Badge>
          ) : null}
        </View>

        <ApiFeedback error={error ?? update.error} />

        {canEdit ? (
          <>
            <View className="gap-2">
              <Text className="text-xs font-semibold text-muted-foreground">
                Priority
              </Text>
              <View className="flex-row gap-2">
                {priorityOptions.map((item) => {
                  const active = priority === item.value;
                  return (
                    <Button
                      key={item.value}
                      variant={active ? "navy" : "outline"}
                      size="sm"
                      className={cn(
                        "h-10 flex-1 gap-2 rounded-xl",
                        !active && "border-border/80 bg-background",
                      )}
                      accessibilityLabel={`Priority ${item.label}`}
                      accessibilityState={{ selected: active }}
                      onPress={() => setPriority(item.value)}
                    >
                      <View className={cn("size-2 rounded-full", item.dot)} />
                      <Text
                        className={cn(
                          "text-xs",
                          active
                            ? "font-semibold text-white"
                            : "text-foreground",
                        )}
                      >
                        {item.label}
                      </Text>
                    </Button>
                  );
                })}
              </View>
            </View>

            <View className="flex-row gap-2.5">
              <View className="flex-1 gap-1.5">
                <View className="flex-row items-center gap-1">
                  <Icon
                    as={CalendarDays}
                    size={12}
                    className="text-muted-foreground"
                  />
                  <Text className="text-xs font-semibold text-muted-foreground">
                    Start date
                  </Text>
                </View>
                <DateTimePickerField
                  compact
                  label="Start date"
                  placeholder="Select start"
                  accessibilityLabel="Start date"
                  value={start}
                  onChange={setStart}
                  maxDate={due || undefined}
                  rangeStart={start}
                  rangeEnd={due}
                />
              </View>
              <View className="flex-1 gap-1.5">
                <View className="flex-row items-center gap-1">
                  <Icon
                    as={CalendarDays}
                    size={12}
                    className="text-muted-foreground"
                  />
                  <Text className="text-xs font-semibold text-muted-foreground">
                    Due date
                  </Text>
                </View>
                <DateTimePickerField
                  compact
                  label="Due date"
                  placeholder="Select due"
                  accessibilityLabel="Due date"
                  value={due}
                  onChange={setDue}
                  minDate={start || undefined}
                  rangeStart={start}
                  rangeEnd={due}
                  isDue
                />
              </View>
            </View>

            <AssigneePicker
              people={members.map((member) => ({
                id: member.id,
                name: member.user.full_name,
                email: member.user.email,
                image: member.user.image,
              }))}
              value={assignees}
              onChange={setAssignees}
              meEmail={me.data?.email}
              emptyText="Invite board members to assign tasks."
            />

            <Button
              variant={isDirty ? "navy" : "outline"}
              className="rounded-xl"
              disabled={update.isPending}
              onPress={() => {
                const problem = validTaskDates(start, due);
                if (problem) {
                  setError(new Error(problem));
                  return;
                }
                const doneProblem =
                  doneColumn && assigneesChanged
                    ? doneRuleProblem(
                        { category: 3 },
                        { ...task, assignee_ids: assignees },
                      )
                    : null;
                if (doneProblem) {
                  setError(new Error(doneProblem));
                  return;
                }
                setError(undefined);
                update.mutate({
                  columnId: task.column,
                  taskId: task.id,
                  input: {
                    priority,
                    start_date: start || null,
                    due_date: due || null,
                    ...(assigneesChanged ? { assignees } : {}),
                  },
                });
              }}
            >
              <Text>
                {update.isPending ? "Saving..." : "Save properties"}
              </Text>
            </Button>
          </>
        ) : (
          <View className="flex-row flex-wrap gap-2">
            <Badge variant="secondary" className="rounded-full px-3 py-1">
              <Text className="text-xs">
                Priority:{" "}
                {task.priority === "normal"
                  ? "Low"
                  : (task.priority ?? "low")[0].toUpperCase() +
                    (task.priority ?? "low").slice(1)}
              </Text>
            </Badge>
            {task.start_date ? (
              <Badge variant="secondary" className="rounded-full px-3 py-1">
                <Text className="text-xs">Start: {task.start_date}</Text>
              </Badge>
            ) : null}
            {task.due_date ? (
              <Badge variant="secondary" className="rounded-full px-3 py-1">
                <Text className="text-xs">Due: {task.due_date}</Text>
              </Badge>
            ) : null}
          </View>
        )}
      </Card>

      <Card className="gap-3.5 rounded-2xl border-border/80 p-4 shadow-sm shadow-black/5">
        <View className="flex-row items-center justify-between gap-2">
          <View className="flex-row items-center gap-2.5">
            <View className="size-8 items-center justify-center rounded-xl bg-primary/12">
              <Icon as={Clock3} size={15} className="text-primary" />
            </View>
            <Text className="text-sm font-semibold text-foreground">
              Time tracking
            </Text>
          </View>
          <Badge variant="secondary" className="rounded-full px-2.5 py-0.5">
            <Text className="text-xs font-semibold text-primary">
              {Number(task.tracked_time ?? 0)}m logged
            </Text>
          </Badge>
        </View>

        <ApiFeedback error={timeAction.error ?? time.error} />

        {canEdit ? (
          canLog ? (
            <View className="gap-3">
              <View className="flex-row gap-2">
                {durationPresets.map((preset) => {
                  const selected = minutes === preset.value;
                  return (
                    <Button
                      key={preset.value}
                      variant={selected ? "secondary" : "outline"}
                      size="sm"
                      className={cn(
                        "h-8 flex-1 rounded-full",
                        selected && "border-primary/40 bg-primary/10",
                      )}
                      onPress={() => setMinutes(preset.value)}
                    >
                      <Text
                        className={cn(
                          "text-xs",
                          selected && "font-semibold text-primary",
                        )}
                      >
                        {preset.label}
                      </Text>
                    </Button>
                  );
                })}
              </View>
              <View className="flex-row gap-2">
                <Input
                  accessibilityLabel="Board task minutes"
                  keyboardType="number-pad"
                  value={minutes}
                  onChangeText={setMinutes}
                  placeholder="Min"
                  className="h-11 w-24 rounded-xl text-center"
                />
                <Button
                  variant="navy"
                  className="h-11 flex-1 rounded-xl"
                  disabled={timeAction.isPending}
                  onPress={() => timeAction.mutate(undefined)}
                >
                  <Text>
                    {timeAction.isPending ? "Logging..." : "Log minutes"}
                  </Text>
                </Button>
              </View>
              <Input
                accessibilityLabel="Work note"
                placeholder="What did you work on?"
                value={note}
                onChangeText={setNote}
                className="h-11 rounded-xl"
              />
              <View className="gap-2">
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-auto self-start px-0 py-1"
                  onPress={() => setShowCustomEnd((prev) => !prev)}
                >
                  <Text className="text-xs font-medium text-primary">
                    {showCustomEnd
                      ? "Hide custom end time"
                      : "+ Add custom end time"}
                  </Text>
                </Button>
                {showCustomEnd ? (
                  <DateTimePickerField
                    mode="datetime"
                    label="Work ended at"
                    placeholder="End date & time (optional)"
                    accessibilityLabel="Work ended at"
                    value={endedAt}
                    onChange={setEndedAt}
                  />
                ) : null}
              </View>
            </View>
          ) : (
            <View className="rounded-xl bg-muted/45 p-3">
              <Text className="text-xs leading-5 text-muted-foreground">
                Only assigned board members can log time on this task.
              </Text>
            </View>
          )
        ) : null}

        {(time.data?.length ?? 0) > 0 ? (
          <View className="gap-2 border-t border-border/50 pt-3">
            {time.data?.map((entry) => (
              <View
                key={entry.id}
                className="flex-row items-center gap-3 rounded-xl bg-muted/40 px-3 py-2.5"
              >
                <Badge
                  variant="secondary"
                  className="rounded-full bg-primary/10 px-2.5 py-0.5"
                >
                  <Text className="text-xs font-semibold text-primary">
                    {entry.working_time}m
                  </Text>
                </Badge>
                <Text
                  numberOfLines={2}
                  className="flex-1 text-xs leading-4 text-foreground"
                >
                  {entry.work_note?.trim() || "Logged work"}
                </Text>
                {canEdit && (canManage || isMyEntry(entry)) ? (
                  <ConfirmAction
                    title="Delete time entry?"
                    onConfirm={() => timeAction.mutateAsync(entry.id)}
                  >
                    Delete
                  </ConfirmAction>
                ) : null}
              </View>
            ))}
          </View>
        ) : null}
      </Card>
    </View>
  );
}
