import { ApiError } from "@/lib/api/client";
import { messageText } from "@/lib/api/communication";
import { useState } from "react";
import { View } from "react-native";
import { ApiFeedback } from "@/components/ui/api-feedback";
import { AssigneePicker } from "@/components/ui/assignee-picker";
import { Button } from "@/components/ui/button";
import { DateTimePickerField } from "@/components/ui/date-time-picker";
import { SheetScrollView } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PriorityPicker } from "@/components/ui/semantic-pills";
import { Text } from "@/components/ui/text";
import { useCurrentEmployee } from "@/lib/api/hooks/use-business-units";
import { useProjectMembers } from "@/lib/api/hooks/use-permissions";
import type {
  SprintTask,
  SprintTaskInput,
  TaskPriority,
} from "@/lib/api/types";

export function validTaskDates(start: string, due: string): string | null {
  const valid = (value: string) =>
    !value ||
    (/^\d{4}-\d{2}-\d{2}$/.test(value) &&
      !Number.isNaN(Date.parse(value)) &&
      new Date(value).toISOString().slice(0, 10) === value);
  if (!valid(start) || !valid(due))
    return "Use a valid date in YYYY-MM-DD format.";
  return start && due && due < start
    ? "Due date must be on or after the start date."
    : null;
}

export function TaskFields({
  task,
  unitId,
  projectId,
  pending,
  error,
  fixedSubmit = false,
  onSave,
}: {
  task?: SprintTask;
  unitId: number;
  projectId: number;
  pending: boolean;
  error?: unknown;
  fixedSubmit?: boolean;
  onSave: (input: Partial<SprintTaskInput>) => void;
}) {
  const members = useProjectMembers(unitId, projectId);
  const me = useCurrentEmployee();
  const [title, setTitle] = useState(task?.title ?? "");
  const [description, setDescription] = useState(messageText(task?.description ?? ""));
  const [priority, setPriority] = useState<TaskPriority>(
    task?.priority ?? "normal",
  );
  const [start, setStart] = useState(task?.start_date ?? "");
  const [due, setDue] = useState(task?.due_date ?? "");
  const [assignees, setAssignees] = useState<number[]>(
    task?.assignees.map((p) => p.project_member_id) ?? [],
  );
  const [validation, setValidation] = useState<string>();
  function submit() {
    const problem = !title.trim()
      ? "Enter a task title."
      : validTaskDates(start, due);
    if (problem) {
      setValidation(problem);
      return;
    }
    setValidation(undefined);
    onSave({
      title: title.trim(),
      description: task && description === messageText(task.description) ? task.description : description,
      priority,
      start_date: start || null,
      due_date: due || null,
      assignees,
    });
  }
  const fields = (
    <>
      <Input
        accessibilityLabel="Task title"
        placeholder="Task title"
        value={title}
        onChangeText={setTitle}
      />
      {error instanceof ApiError && error.fieldErrors?.title ? (
        <Text className="text-xs text-destructive">
          {error.fieldErrors.title.join(" ")}
        </Text>
      ) : null}
      <Input
        accessibilityLabel="Task description"
        placeholder="Description"
        value={description}
        onChangeText={setDescription}
        multiline
      />
      {error instanceof ApiError && error.fieldErrors?.description ? (
        <Text className="text-xs text-destructive">
          {error.fieldErrors.description.join(" ")}
        </Text>
      ) : null}
      <Label>Priority</Label>
      <PriorityPicker
        value={priority}
        onChange={setPriority}
        options={["urgent", "high", "normal", "low"]}
      />
      <Label>Dates</Label>
      <DateTimePickerField
        label="Start date"
        placeholder="Start date"
        accessibilityLabel="Start date"
        value={start}
        onChange={setStart}
        maxDate={due || undefined}
        rangeStart={start}
        rangeEnd={due}
      />
      <DateTimePickerField
        label="Due date"
        placeholder="Due date"
        accessibilityLabel="Due date"
        value={due}
        onChange={setDue}
        minDate={start || undefined}
        rangeStart={start}
        rangeEnd={due}
        isDue
      />
      <ApiFeedback error={members.error} loading={members.isLoading} />
      <AssigneePicker
        people={
          members.data?.map((member) => ({
            id: member.id,
            name: member.unit_member.member.full_name,
            image: member.unit_member.member.image,
            isMe:
              typeof me.data?.id === "number" &&
              member.unit_member.member.id === me.data.id,
          })) ?? []
        }
        value={assignees}
        onChange={setAssignees}
        emptyText="No members in this project yet."
      />
      <ApiFeedback error={validation ? new Error(validation) : error} />
    </>
  );
  const submitButton = (
    <Button
      variant="navy"
      className="h-11 rounded-xl"
      disabled={pending}
      onPress={submit}
    >
      <Text>
        {pending ? "Saving..." : task ? "Save changes" : "Create task"}
      </Text>
    </Button>
  );

  if (fixedSubmit) {
    return (
      <View className="min-h-0 flex-1 gap-2">
        <SheetScrollView
          className="min-h-0 flex-1"
          contentContainerClassName="gap-3 pb-3"
        >
          {fields}
        </SheetScrollView>
        <View className="border-t border-border/50 pt-3">{submitButton}</View>
      </View>
    );
  }

  return (
    <SheetScrollView contentContainerClassName="gap-3 pb-3">
      {fields}
      {submitButton}
    </SheetScrollView>
  );
}
