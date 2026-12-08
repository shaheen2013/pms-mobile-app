import { ListPlus, Plus } from "lucide-react-native";
import { useState } from "react";
import { ScrollView, View, useWindowDimensions } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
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
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Text } from "@/components/ui/text";
import { validTaskDates } from "@/features/tasks/task-fields";
import { useKeyboardHeight } from "@/hooks/use-keyboard-height";
import { useCreateBoardTask } from "@/lib/api/hooks/use-boards-blockers";
import { useCurrentEmployee } from "@/lib/api/hooks/use-business-units";
import type { BoardColumn, BoardMember, BoardPriority } from "@/lib/api/types";
import { cn } from "@/lib/utils";
import { DONE_COLUMN_CATEGORY } from "./permissions";

const PRIORITY_OPTIONS: readonly {
  value: BoardPriority;
  label: string;
  dot: string;
  activeCard: string;
  activeText: string;
}[] = [
  {
    value: "low",
    label: "Low",
    dot: "bg-primary",
    activeCard: "border-primary/45 bg-pastel-info",
    activeText: "text-primary",
  },
  {
    value: "high",
    label: "High",
    dot: "bg-warning",
    activeCard: "border-warning/50 bg-pastel-warning",
    activeText: "text-warning",
  },
  {
    value: "urgent",
    label: "Urgent",
    dot: "bg-destructive",
    activeCard: "border-destructive/45 bg-destructive/12",
    activeText: "text-destructive",
  },
];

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
  const { height } = useWindowDimensions();
  const keyboardHeight = useKeyboardHeight();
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
  const column = columns.find((col) => col.id === columnId);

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
      <DialogContent
        variant="sheet"
        className={cn(
          "gap-3 px-5 pt-2.5",
          keyboardHeight > 0 ? "pb-3" : "pb-5",
        )}
      >
        <View className="mx-auto h-1 w-10 rounded-full bg-border" />
        <DialogHeader className="flex-row items-center gap-2.5 pr-10 text-left">
          <View className="size-8 items-center justify-center rounded-xl border border-pastel-info-border bg-pastel-info">
            <Icon as={ListPlus} size={16} className="text-primary" />
          </View>
          <DialogTitle className="text-lg font-bold tracking-tight">
            Create task
          </DialogTitle>
        </DialogHeader>
        <Separator className="bg-border/50" />

        <ScrollView
          style={{
            maxHeight:
              keyboardHeight > 0
                ? Math.max(180, height - keyboardHeight - 210)
                : Math.max(280, height * 0.64),
          }}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerClassName="gap-3 py-0.5"
        >
          {/* Title & Description */}
          <View className="gap-2">
            <Input
              accessibilityLabel="Task title"
              placeholder="What needs to be done?"
              value={title}
              onChangeText={setTitle}
              autoFocus
              className="h-11 rounded-xl border-pastel-info-border bg-pastel-info/25 px-3.5 text-sm font-semibold shadow-none"
            />
            <Input
              accessibilityLabel="Task description"
              placeholder="Add details (optional)"
              value={description}
              onChangeText={setDescription}
              multiline
              className="min-h-14 rounded-xl border-border/75 bg-muted/25 px-3.5 py-2 text-sm leading-5 shadow-none"
            />
          </View>

          {/* Status */}
          <View className="gap-1.5">
            <Text className="text-micro font-semibold uppercase tracking-wider text-muted-foreground">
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
              <SelectTrigger
                accessibilityLabel="Task column"
                className="h-10 w-full rounded-xl border-border/80 bg-card px-3 shadow-none"
              >
                <View className="flex-row items-center gap-2">
                  {column?.color ? (
                    <View
                      className="size-2.5 rounded-full"
                      style={{ backgroundColor: column.color }}
                    />
                  ) : null}
                  <SelectValue placeholder="Choose column" />
                </View>
              </SelectTrigger>
              <SelectContent className="rounded-xl">
                {columns.map((col) => (
                  <SelectItem
                    key={col.id}
                    value={String(col.id)}
                    label={col.name}
                  />
                ))}
              </SelectContent>
            </Select>
          </View>

          {/* 1-Tap Colorful Priority Pills */}
          <View className="gap-1.5">
            <Text className="text-micro font-semibold uppercase tracking-wider text-muted-foreground">
              Priority
            </Text>
            <View className="flex-row gap-2">
              {PRIORITY_OPTIONS.map((item) => {
                const selected = priority === item.value;
                return (
                  <Button
                    key={`${item.value}-${selected ? "on" : "off"}`}
                    variant="ghost"
                    size="sm"
                    accessibilityLabel={`Priority: ${item.label}`}
                    accessibilityState={{ selected }}
                    className={cn(
                      "h-9 flex-1 flex-row items-center justify-center gap-1.5 rounded-xl border px-2 shadow-none",
                      selected
                        ? item.activeCard
                        : "border-border/80 bg-card",
                    )}
                    onPress={() => setPriority(item.value)}
                  >
                    <View className={cn("size-2 rounded-full", item.dot)} />
                    <Text
                      className={cn(
                        "text-xs",
                        selected
                          ? cn("font-semibold", item.activeText)
                          : "font-medium text-foreground",
                      )}
                    >
                      {item.label}
                    </Text>
                  </Button>
                );
              })}
            </View>
          </View>

          {/* Side-by-Side Start & Due Dates */}
          <View className="gap-1.5">
            <Text className="text-micro font-semibold uppercase tracking-wider text-muted-foreground">
              Schedule
            </Text>
            <View className="flex-row gap-2">
              <View className="min-w-0 flex-1">
                <DateTimePickerField
                  compact
                  label="Start date"
                  placeholder="Start date"
                  accessibilityLabel="Task start date"
                  value={start}
                  onChange={setStart}
                  maxDate={due || undefined}
                  rangeStart={start}
                  rangeEnd={due}
                  className="min-h-11 rounded-xl border-pastel-info-border/80 bg-pastel-info/20 px-2.5 py-1.5"
                />
              </View>
              <View className="min-w-0 flex-1">
                <DateTimePickerField
                  compact
                  label="Due date"
                  placeholder="Due date"
                  accessibilityLabel="Task due date"
                  value={due}
                  onChange={setDue}
                  minDate={start || undefined}
                  rangeStart={start}
                  rangeEnd={due}
                  isDue
                  className="min-h-11 rounded-xl border-warning/35 bg-pastel-warning/25 px-2.5 py-1.5"
                />
              </View>
            </View>
          </View>

          {/* Assignees */}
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
        </ScrollView>

        <SafeAreaView edges={keyboardHeight > 0 ? [] : ["bottom"]}>
          <View className="flex-row gap-2.5 border-t border-border/50 pt-3">
            <Button
              variant="outline"
              className="h-11 flex-1 rounded-xl border-border/80 bg-card"
              disabled={create.isPending}
              onPress={onClose}
            >
              <Text className="font-semibold text-foreground">Cancel</Text>
            </Button>
            <Button
              variant="navy"
              className="h-11 flex-[1.5] gap-1.5 rounded-xl shadow-xs"
              disabled={create.isPending}
              onPress={() => void save()}
            >
              <Icon as={Plus} size={16} className="text-white" />
              <Text className="font-semibold text-white">
                {create.isPending ? "Creating..." : "Create task"}
              </Text>
            </Button>
          </View>
        </SafeAreaView>
      </DialogContent>
    </Dialog>
  );
}
