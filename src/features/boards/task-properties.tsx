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
import { qk } from "@/lib/api/query-keys";
import type { BoardMember, BoardTask, TaskPriority } from "@/lib/api/types";
import { validTaskDates } from "@/features/tasks/task-fields";

type TimeEntry = {
  id: number;
  working_time: number;
  work_note?: string;
  end_date_time: string;
};
export function BoardTaskProperties({
  unitId,
  boardId,
  task,
  members,
  canEdit,
}: {
  unitId: number;
  boardId: number;
  task: BoardTask;
  members: BoardMember[];
  canEdit: boolean;
}) {
  const update = useUpdateBoardTask(unitId, boardId);
  const qc = useQueryClient();
  const [priority, setPriority] = useState<TaskPriority>(
    task.priority ?? "normal",
  );
  const [assignees, setAssignees] = useState(task.assignee_ids);
  const [start, setStart] = useState(task.start_date ?? "");
  const [due, setDue] = useState(task.due_date ?? "");
  const [minutes, setMinutes] = useState("30");
  const [note, setNote] = useState("");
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
      if (!entryId && (!Number.isFinite(value) || value <= 0))
        throw new Error("Enter a positive number of minutes.");
      await apiClient.request(
        {
          method: entryId ? "DELETE" : "POST",
          path: entryId ? `${path}${entryId}/` : path,
        },
        entryId
          ? {}
          : {
              body: {
                end_date_time: new Date().toISOString(),
                working_time: Math.round(value),
                work_note: note,
              },
            },
      );
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk.boards.tasks(unitId, boardId) });
    },
  });
  return (
    <Card className="gap-3 rounded-xl p-4 shadow-none">
      <Text className="font-semibold">Properties & time</Text>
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
              {["urgent", "high", "normal", "low"].map((p) => (
                <SelectItem key={p} value={p} label={p} />
              ))}
            </SelectContent>
          </Select>
          <Input
            placeholder="Start date (YYYY-MM-DD)"
            value={start}
            onChangeText={setStart}
          />
          <Input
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
              setError(undefined);
              update.mutate({
                columnId: task.column,
                taskId: task.id,
                input: {
                  priority,
                  start_date: start || null,
                  due_date: due || null,
                  assignees,
                },
              });
            }}
          >
            <Text>Save properties</Text>
          </Button>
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
          <Input placeholder="Work note" value={note} onChangeText={setNote} />
        </>
      ) : null}
      {time.data?.map((entry) => (
        <View key={entry.id} className="flex-row items-center gap-2">
          <Text className="flex-1 text-xs">
            {entry.working_time}m · {entry.work_note}
          </Text>
          {canEdit ? (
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
