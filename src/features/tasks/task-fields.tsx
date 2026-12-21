import { ApiError } from "@/lib/api/client";
import { messageText } from "@/lib/api/communication";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
  embedded = false,
  defaultAssignSelf = false,
  onSubmitReady,
  onSave,
}: {
  task?: SprintTask;
  unitId: number;
  projectId: number;
  pending: boolean;
  error?: unknown;
  embedded?: boolean;
  defaultAssignSelf?: boolean;
  onSubmitReady?: (submit: () => void) => void;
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
  const [selectedAssignees, setSelectedAssignees] = useState<number[] | null>(
    task ? task.assignees.map((p) => p.project_member_id) : null,
  );
  const [validation, setValidation] = useState<string>();

  const selfMemberId =
    defaultAssignSelf && !task && typeof me.data?.id === "number"
      ? members.data?.find(
          (member) => member.unit_member.member.id === me.data?.id,
        )?.id
      : undefined;
  const assignees = useMemo(
    () =>
      selectedAssignees ?? (selfMemberId !== undefined ? [selfMemberId] : []),
    [selectedAssignees, selfMemberId],
  );
  const submit = useCallback(() => {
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
  }, [assignees, description, due, onSave, priority, start, task, title]);

  const submitRef = useRef(submit);
  const submitLatest = useCallback(() => submitRef.current(), []);

  useEffect(() => {
    submitRef.current = submit;
  }, [submit]);

  useEffect(() => {
    onSubmitReady?.(submitLatest);
  }, [onSubmitReady, submitLatest]);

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
      <View className="flex-row gap-2.5">
        <View className="min-w-0 flex-1 gap-1">
          <Text className="text-micro font-medium text-muted-foreground">
            Start date
          </Text>
          <DateTimePickerField
            compact
            label="Start date"
            placeholder="Start date"
            accessibilityLabel="Start date"
            value={start}
            onChange={setStart}
            maxDate={due || undefined}
            rangeStart={start}
            rangeEnd={due}
          />
        </View>
        <View className="min-w-0 flex-1 gap-1">
          <Text className="text-micro font-medium text-muted-foreground">
            Due date
          </Text>
          <DateTimePickerField
            compact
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
        </View>
      </View>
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
        onChange={setSelectedAssignees}
        emptyText="No members in this project yet."
      />
      <ApiFeedback error={validation ? new Error(validation) : error} />
    </>
  );
  if (embedded) return fields;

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

  return (
    <SheetScrollView contentContainerClassName="gap-3 pb-3">
      {fields}
      {submitButton}
    </SheetScrollView>
  );
}
