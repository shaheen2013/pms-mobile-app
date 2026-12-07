import { useState } from "react";
import { ScrollView } from "react-native";
import { ApiFeedback } from "@/components/ui/api-feedback";
import { AssigneePicker } from "@/components/ui/assignee-picker";
import { Button } from "@/components/ui/button";
import { DateTimePickerField } from "@/components/ui/date-time-picker";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Text } from "@/components/ui/text";
import { validTaskDates } from "@/features/tasks/task-fields";
import { useCreateBoardTask } from "@/lib/api/hooks/use-boards-blockers";
import { useCurrentEmployee } from "@/lib/api/hooks/use-business-units";
import type { BoardColumn, BoardMember, BoardPriority } from "@/lib/api/types";
import { DONE_COLUMN_CATEGORY } from "./permissions";

export function BoardTaskForm({
  unitId,
  boardId,
  columns,
  members,
  initialColumn,
  onClose,
}: {
  unitId: number;
  boardId: number;
  columns: BoardColumn[];
  members: BoardMember[];
  initialColumn?: number;
  onClose: () => void;
}) {
  const create = useCreateBoardTask(unitId, boardId);
  const me = useCurrentEmployee();
  const [columnId, setColumnId] = useState(
    initialColumn ??
      columns.find((column) => column.category !== DONE_COLUMN_CATEGORY)?.id,
  );
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [priority, setPriority] = useState<BoardPriority>("low");
  const [start, setStart] = useState("");
  const [due, setDue] = useState("");
  const [assignees, setAssignees] = useState<number[]>([]);
  const [error, setError] = useState<unknown>();
  const column = columns.find((column) => column.id === columnId);
  async function save() {
    const datesProblem = validTaskDates(start, due);
    if (!title.trim()) {
      setError(new Error("Enter a task title."));
      return;
    }
    if (!column) {
      setError(new Error("Choose a column."));
      return;
    }
    if (column.category === DONE_COLUMN_CATEGORY) {
      setError(
        new Error(
          "Create this task in another column, then assign someone and log time before moving it to Done.",
        ),
      );
      return;
    }
    if (datesProblem) {
      setError(new Error(datesProblem));
      return;
    }
    setError(undefined);
    try {
      await create.mutateAsync({
        columnId: column.id,
        input: {
          title: title.trim(),
          description: description.trim(),
          priority,
          assignee_ids: assignees,
          start_date: start || null,
          due_date: due || null,
        },
      });
      onClose();
    } catch (err) {
      setError(err);
    }
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !create.isPending) onClose();
      }}
    >
      <DialogContent className="max-h-[88%] rounded-3xl p-5">
        <DialogHeader>
          <DialogTitle>Create task</DialogTitle>
        </DialogHeader>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerClassName="gap-3 pb-4"
        >
          <Input
            accessibilityLabel="Task title"
            placeholder="What needs to be done?"
            value={title}
            onChangeText={setTitle}
            autoFocus
          />
          <Input
            accessibilityLabel="Task description"
            placeholder="Add details (optional)"
            value={description}
            onChangeText={setDescription}
            multiline
            className="min-h-20"
          />
          <Text className="text-xs font-semibold text-muted-foreground">
            Status
          </Text>
          <Select
            value={
              column
                ? { value: String(column.id), label: column.name }
                : undefined
            }
            onValueChange={(option) => setColumnId(Number(option?.value))}
          >
            <SelectTrigger accessibilityLabel="Task column">
              <SelectValue placeholder="Choose column" />
            </SelectTrigger>
            <SelectContent>
              {columns.map((column) => (
                <SelectItem
                  key={column.id}
                  value={String(column.id)}
                  label={column.name}
                />
              ))}
            </SelectContent>
          </Select>
          <Text className="text-xs font-semibold text-muted-foreground">
            Priority
          </Text>
          <Select
            value={{
              value: priority,
              label: priority[0].toUpperCase() + priority.slice(1),
            }}
            onValueChange={(option) => {
              if (option) setPriority(option.value as BoardPriority);
            }}
          >
            <SelectTrigger accessibilityLabel="Task priority">
              <SelectValue placeholder="Priority" />
            </SelectTrigger>
            <SelectContent>
              {["urgent", "high", "low"].map((value) => (
                <SelectItem
                  key={value}
                  value={value}
                  label={value[0].toUpperCase() + value.slice(1)}
                />
              ))}
            </SelectContent>
          </Select>
          <Text className="text-xs font-semibold text-muted-foreground">
            Dates
          </Text>
          <DateTimePickerField
            label="Start date"
            placeholder="Start date"
            accessibilityLabel="Task start date"
            value={start}
            onChange={setStart}
            maxDate={due || undefined}
            rangeStart={start}
            rangeEnd={due}
          />
          <DateTimePickerField
            label="Due date"
            placeholder="Due date"
            accessibilityLabel="Task due date"
            value={due}
            onChange={setDue}
            minDate={start || undefined}
            rangeStart={start}
            rangeEnd={due}
            isDue
          />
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
          <ApiFeedback error={error} />
          <Button
            variant="navy"
            disabled={create.isPending}
            onPress={() => void save()}
          >
            <Text>{create.isPending ? "Creating..." : "Create task"}</Text>
          </Button>
        </ScrollView>
      </DialogContent>
    </Dialog>
  );
}
