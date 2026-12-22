import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CalendarDays,
  Check,
  Clock3,
  SlidersHorizontal,
} from "lucide-react-native";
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
import { PriorityPicker, PriorityPill } from "@/components/ui/semantic-pills";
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
  work_date?: string | null;
  end_date_time: string | null;
  is_mine?: boolean;
  source?: "timer" | "manual" | null;
  user?:
    | string
    | number
    | { id?: number; email?: string | null; full_name?: string; name?: string }
    | null;
};
function formatLocalYmd(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}
function minAllowedWorkDate(): string {
  const date = new Date();
  date.setDate(date.getDate() - 30);
  return formatLocalYmd(date);
}

function resolveEntryAuthor(entry: TimeEntry, members: BoardMember[]): string {
  if (typeof entry.user === "string" && entry.user.trim()) {
    return entry.user.trim();
  }
  if (typeof entry.user === "number") {
    const found = members.find(
      (m) => m.user.id === entry.user || m.id === entry.user,
    );
    return found?.user.full_name ?? "Team member";
  }
  if (entry.user && typeof entry.user === "object") {
    return (
      entry.user.full_name?.trim() ||
      (entry.user as { name?: string }).name?.trim() ||
      entry.user.email?.trim() ||
      "Team member"
    );
  }
  return "Team member";
}

function formatEntryTimeAgo(entry: TimeEntry): string {
  const raw =
    entry.end_date_time ??
    (entry as { created_at?: string }).created_at ??
    (entry as { updated_at?: string }).updated_at;
  if (!raw) {
    if (entry.work_date && /^\d{4}-\d{2}-\d{2}$/.test(entry.work_date)) {
      const [y, m, d] = entry.work_date.split("-").map(Number);
      return new Date(y, m - 1, d).toLocaleDateString(undefined, {
        month: "short",
        day: "numeric",
        year: "numeric",
      });
    }
    return "";
  }
  const ms = Date.parse(raw);
  if (!Number.isFinite(ms)) return "";

  const diffMin = Math.max(1, Math.floor((Date.now() - ms) / 60_000));
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay}d ago`;

  return new Date(ms).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}
export function BoardTaskProperties({
  unitId,
  boardId,
  task,
  members,
  canEdit,
  canManage = false,
  doneColumn = false,
  section = "all",
}: {
  unitId: number;
  boardId: number;
  task: BoardTask;
  members: BoardMember[];
  canEdit: boolean;
  canManage?: boolean;
  doneColumn?: boolean;
  section?: "all" | "time";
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
      if (!entryId && (!Number.isInteger(value) || value < 1 || value > 1440))
        throw new Error("Enter a whole number of minutes between 1 and 1440.");
      if (!entryId && !canLog)
        throw new Error("Only task assignees can log time.");
      const today = formatLocalYmd(new Date());
      const workDate = endedAt.trim() ? endedAt.trim().slice(0, 10) : today;
      if (!entryId && !/^\d{4}-\d{2}-\d{2}$/.test(workDate))
        throw new Error("Enter a valid work date (YYYY-MM-DD).");
      if (!entryId && (workDate > today || workDate < minAllowedWorkDate()))
        throw new Error("Work date must be within the last 30 days and not in the future.");
      await apiClient.request(
        {
          method: entryId ? "DELETE" : "POST",
          path: entryId ? `${path}${entryId}/` : path,
        },
        entryId
          ? {}
          : {
              body: {
                work_date: workDate,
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
    if (typeof entry.is_mine === "boolean") return entry.is_mine;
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
  const durationPresets = [
    { value: "15", label: "15m" },
    { value: "30", label: "30m" },
    { value: "60", label: "1h" },
    { value: "120", label: "2h" },
  ];

  return (
    <View className="gap-4">
      {section === "all" ? (
      <Card className="gap-4 rounded-2xl border-border/80 bg-card p-4 shadow-xs">
        <View className="flex-row items-center justify-between gap-2">
          <View className="flex-row items-center gap-2.5">
            <View className="size-9 items-center justify-center rounded-xl border border-pastel-info-border bg-pastel-info/75">
              <Icon as={SlidersHorizontal} size={16} className="text-primary" />
            </View>
            <View className="gap-0.5">
              <Text className="text-sm font-semibold text-foreground">
                Properties
              </Text>
              <Text className="text-micro text-muted-foreground">
                Priority, schedule & owners
              </Text>
            </View>
          </View>
          {canEdit && isDirty ? (
            <Badge
              variant="secondary"
              className="rounded-xl bg-pastel-warning px-2.5 py-0.5"
            >
              <Text className="text-micro font-bold text-warning">Unsaved</Text>
            </Badge>
          ) : null}
        </View>

        <ApiFeedback error={error ?? update.error} />

        {canEdit ? (
          <>
            <View className="gap-2">
              <Text className="text-micro font-semibold uppercase tracking-wider text-muted-foreground">
                Priority
              </Text>
              <PriorityPicker
                value={priority === "normal" ? "low" : priority}
                onChange={(next) => setPriority(next)}
                options={["urgent", "high", "low"] as const}
              />
            </View>

            <View className="flex-row gap-2">
              <View className="min-w-0 flex-1 gap-1.5">
                <View className="flex-row items-center gap-1">
                  <Icon
                    as={CalendarDays}
                    size={12}
                    className="text-primary"
                  />
                  <Text className="text-micro font-semibold uppercase tracking-wider text-muted-foreground">
                    Start date
                  </Text>
                </View>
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
                  className="border-pastel-info-border/80 bg-pastel-info/20"
                />
              </View>
              <View className="min-w-0 flex-1 gap-1.5">
                <View className="flex-row items-center gap-1">
                  <Icon
                    as={CalendarDays}
                    size={12}
                    className="text-warning"
                  />
                  <Text className="text-micro font-semibold uppercase tracking-wider text-muted-foreground">
                    Due date
                  </Text>
                </View>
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
                  className="border-warning/35 bg-pastel-warning/25"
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
              className={cn(
                "h-11 gap-2 rounded-xl",
                !isDirty && "border-border/80 bg-muted/30 opacity-75 shadow-none",
              )}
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
              <Icon
                as={Check}
                size={15}
                className={isDirty ? "text-white" : "text-muted-foreground"}
              />
              <Text
                className={cn(
                  "font-semibold",
                  isDirty ? "text-white" : "text-foreground",
                )}
              >
                {update.isPending ? "Saving..." : "Save properties"}
              </Text>
            </Button>
          </>
        ) : (
          <View className="flex-row flex-wrap items-center gap-2">
            <PriorityPill priority={task.priority ?? "low"} mapNormalToLow />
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
      ) : null}

            <Card className={cn("gap-3.5 rounded-2xl border-border/80 bg-card p-4 shadow-xs", section === "time" && "border-0 bg-transparent p-0 shadow-none")}>
        <View className="flex-row items-center gap-2.5">
          <View className="size-9 items-center justify-center rounded-xl border border-pastel-info-border bg-pastel-info/75">
            <Icon as={Clock3} size={16} className="text-primary" />
          </View>
          <View className="gap-0.5">
            <Text className="text-sm font-semibold text-foreground">
              Time tracking
            </Text>
            <Text className="text-micro text-muted-foreground">
              Quick log work duration
            </Text>
          </View>
        </View>

        <ApiFeedback error={timeAction.error ?? time.error} />

        {canEdit ? (
          canLog ? (
            <View className="gap-3">
              <View className="flex-row gap-1 rounded-2xl border border-border/70 bg-secondary p-1">
                {durationPresets.map((preset) => {
                  const selected = minutes === preset.value;
                  return (
                    <Button
                      key={`${preset.value}-${selected ? "on" : "off"}`}
                      variant={selected ? "navy" : "ghost"}
                      size="sm"
                      className={cn(
                        "h-8 flex-1 rounded-xl px-1 shadow-none",
                        !selected && "bg-transparent",
                      )}
                      onPress={() => setMinutes(preset.value)}
                    >
                      <Text
                        className={cn(
                          "text-xs",
                          selected
                            ? "font-semibold text-white"
                            : "font-medium text-muted-foreground",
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
                  className="h-11 w-24 rounded-xl border-border/80 bg-muted/30 text-center font-bold shadow-none"
                />
                <Button
                  variant="navy"
                  className="h-11 flex-1 gap-1.5 rounded-xl shadow-xs"
                  disabled={timeAction.isPending}
                  onPress={() => timeAction.mutate(undefined)}
                >
                  <Icon as={Clock3} size={15} className="text-white" />
                  <Text className="font-semibold text-white">
                    {timeAction.isPending ? "Logging..." : "Log minutes"}
                  </Text>
                </Button>
              </View>
              <Input
                accessibilityLabel="Work note"
                placeholder="What did you work on?"
                value={note}
                onChangeText={setNote}
                className="h-11 rounded-xl border-border/80 bg-muted/30 px-3.5 shadow-none"
              />
              <View className="gap-2">
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-8 self-start rounded-xl bg-pastel-info/55 px-3"
                  onPress={() => setShowCustomEnd((prev) => !prev)}
                >
                  <Text className="text-xs font-semibold text-primary">
                    {showCustomEnd ? "Hide work date" : "+ Pick work date"}
                  </Text>
                </Button>
                {showCustomEnd ? (
                  <DateTimePickerField
                    mode="date"
                    label="Work date"
                    placeholder="Today (or pick last 30 days)"
                    accessibilityLabel="Work date"
                    value={endedAt}
                    minDate={minAllowedWorkDate()}
                    maxDate={formatLocalYmd(new Date())}
                    onChange={setEndedAt}
                  />
                ) : null}
              </View>
            </View>
          ) : (
            <View className="rounded-xl border border-dashed border-border/80 bg-muted/25 p-3">
              <Text className="text-xs leading-5 text-muted-foreground">
                Only assigned board members can log time on this task.
              </Text>
            </View>
          )
        ) : null}

                <View className="gap-2.5 border-t border-border/60 pt-3">
          <View className="flex-row items-center justify-between gap-2">
            <Text className="text-micro font-semibold uppercase tracking-wider text-muted-foreground">
              Logged entries
            </Text>
            <Badge
              variant="secondary"
              className={cn(
                "rounded-xl px-2.5 py-0.5",
                Number(task.tracked_time ?? 0) > 0
                  ? "bg-pastel-success"
                  : "bg-pastel-info",
              )}
            >
              <Text
                className={cn(
                  "text-xs font-bold",
                  Number(task.tracked_time ?? 0) > 0
                    ? "text-success"
                    : "text-primary",
                )}
              >
                {Number(task.tracked_time ?? 0)}m logged
              </Text>
            </Badge>
          </View>

                    {(time.data?.length ?? 0) > 0 ? (
            time.data?.map((entry) => {
              const author = resolveEntryAuthor(entry, members);
              const when = formatEntryTimeAgo(entry);
              const metaLine = [author, when].filter(Boolean).join(" · ");

              return (
                <View
                  key={entry.id}
                  className="flex-row items-center gap-3 rounded-xl border border-border/60 bg-secondary/40 px-3 py-2.5"
                >
                  <Badge
                    variant="secondary"
                    className="rounded-xl bg-pastel-success px-2.5 py-1"
                  >
                    <Text className="text-xs font-bold text-success">
                      {entry.working_time}m
                    </Text>
                  </Badge>

                  <View className="min-w-0 flex-1 gap-0.5">
                    <Text
                      numberOfLines={1}
                      className="text-xs font-semibold text-foreground"
                    >
                      {entry.work_note?.trim() || "Logged work"}
                    </Text>
                    <Text
                      numberOfLines={1}
                      className="text-micro text-muted-foreground"
                    >
                      {metaLine}
                    </Text>
                  </View>

                  {canEdit && (canManage || isMyEntry(entry)) ? (
                    <ConfirmAction
                      title="Delete time entry?"
                      onConfirm={() => timeAction.mutateAsync(entry.id)}
                    >
                      Delete
                    </ConfirmAction>
                  ) : null}
                </View>
              );
            })
          ) : (
            <Text className="text-xs text-muted-foreground">
              No time entries logged yet.
            </Text>
          )}

        </View>

      </Card>

    </View>
  );
}
