import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { View } from "react-native";
import { ApiFeedback } from "@/components/ui/api-feedback";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { ConfirmAction } from "@/components/ui/confirm-action";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Text } from "@/components/ui/text";
import { apiClient } from "@/lib/api/authenticated-client";
import { useUpdateBoardTask } from "@/lib/api/hooks/use-boards-blockers";
import { useCurrentEmployee } from "@/lib/api/hooks/use-business-units";
import { qk } from "@/lib/api/query-keys";
import type { BoardMember, BoardTask, TaskPriority } from "@/lib/api/types";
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
  const [error, setError] = useState<unknown>();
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
  return (
    <Card className="gap-3 rounded-xl p-4 shadow-none">
      <Text className="font-semibold">Properties & time</Text>
      <Text className="text-xs text-muted-foreground">
        {Number(task.tracked_time ?? 0)}m tracked
      </Text>
      <ApiFeedback
        error={error ?? update.error ?? timeAction.error ?? time.error}
      />
      {canEdit ? (
        <>
          <Select
            value={{ value: priority, label: priority }}
            onValueChange={(option) => {
              if (option) setPriority(option.value as TaskPriority);
            }}
          >
            <SelectTrigger>
              <SelectValue placeholder="Priority" />
            </SelectTrigger>
            <SelectContent>
              {["urgent", "high", "low"].map((p) => (
                <SelectItem key={p} value={p} label={p} />
              ))}
            </SelectContent>
          </Select>
          <Input
            accessibilityLabel="Start date"
            placeholder="Start date (YYYY-MM-DD)"
            value={start}
            onChangeText={setStart}
          />
          <Input
            accessibilityLabel="Due date"
            placeholder="Due date (YYYY-MM-DD)"
            value={due}
            onChangeText={setDue}
          />
          <Text className="text-xs font-semibold">Assignees</Text>
          {members.map((member) => (
            <View key={member.id} className="flex-row items-center gap-3">
              <Checkbox
                accessibilityLabel={`Assign ${member.user.full_name}`}
                checked={assignees.includes(member.id)}
                onCheckedChange={(checked) =>
                  setAssignees((old) =>
                    checked
                      ? [...old, member.id]
                      : old.filter((id) => id !== member.id),
                  )
                }
              />
              <Text className="text-sm">{member.user.full_name}</Text>
            </View>
          ))}
          <Button
            variant="outline"
            disabled={update.isPending}
            onPress={() => {
              const problem = validTaskDates(start, due);
              if (problem) {
                setError(new Error(problem));
                return;
              }
              const assigneesChanged =
                assignees.length !== task.assignee_ids.length ||
                assignees.some((id) => !task.assignee_ids.includes(id));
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
            <Text>Save properties</Text>
          </Button>
          {canLog ? (
            <>
              <View className="flex-row gap-2">
                <Input
                  accessibilityLabel="Board task minutes"
                  keyboardType="number-pad"
                  value={minutes}
                  onChangeText={setMinutes}
                  className="w-24"
                />
                <Button
                  className="flex-1"
                  disabled={timeAction.isPending}
                  onPress={() => timeAction.mutate(undefined)}
                >
                  <Text>Log minutes</Text>
                </Button>
              </View>
              <Input
                accessibilityLabel="Work ended at"
                placeholder="End date/time (optional, ISO 8601)"
                value={endedAt}
                onChangeText={setEndedAt}
              />
              <Input
                accessibilityLabel="Work note"
                placeholder="Work note"
                value={note}
                onChangeText={setNote}
              />
            </>
          ) : (
            <Text className="text-xs text-muted-foreground">
              Only assigned board members can log time on this task.
            </Text>
          )}
        </>
      ) : null}
      {!canEdit ? (
        <Text className="text-sm text-muted-foreground">
          Priority:{" "}
          {task.priority === "normal" ? "low" : (task.priority ?? "low")}
          {task.start_date ? ` · Start: ${task.start_date}` : ""}
          {task.due_date ? ` · Due: ${task.due_date}` : ""}
        </Text>
      ) : null}
      {time.data?.map((entry) => (
        <View key={entry.id} className="flex-row items-center gap-2">
          <Text className="flex-1 text-xs">
            {entry.working_time}m · {entry.work_note}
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
    </Card>
  );
}
