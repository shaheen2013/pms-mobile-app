import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CalendarDays,
  Check,
  CheckSquare,
  Clock3,
  ListChecks,
  Plus,
  SlidersHorizontal,
  Trash2,
} from "lucide-react-native";
import { useMemo, useState } from "react";
import { Pressable, View } from "react-native";

import { ApiFeedback } from "@/components/ui/api-feedback";
import { AssigneePicker } from "@/components/ui/assignee-picker";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmAlertDialog } from "@/components/ui/confirm-action";
import { DateTimePickerField } from "@/components/ui/date-time-picker";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { PriorityPicker, PriorityPill } from "@/components/ui/semantic-pills";
import { Text } from "@/components/ui/text";
import { validTaskDates } from "@/features/tasks/task-fields";
import { apiClient } from "@/lib/api/authenticated-client";
import { resolveMediaUrl } from "@/lib/api/config";
import { useUpdateBoardTask } from "@/lib/api/hooks/use-boards-blockers";
import { useCurrentEmployee } from "@/lib/api/hooks/use-business-units";
import { qk } from "@/lib/api/query-keys";
import type { BoardMember, BoardTask, TaskPriority } from "@/lib/api/types";
import { cn } from "@/lib/utils";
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
    | {
        id?: number;
        email?: string | null;
        full_name?: string;
        name?: string;
        image?: string | null;
      }
    | null;
};

type CombinedTimeEntry = TimeEntry & {
  sourceTaskId: number;
  sourceColumnId: number;
  subtaskTitle?: string;
};

type LogSourceFilter = "all" | "task" | "subtasks";

function formatLocalYmd(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function offsetYmd(daysOffset: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysOffset);
  return formatLocalYmd(d);
}

function minAllowedWorkDate(): string {
  return offsetYmd(-30);
}

function formatTotalMinutes(minutes: number): string {
  const total = Math.max(0, Math.round(minutes));
  if (total >= 60) {
    const hours = Math.floor(total / 60);
    const rem = total % 60;
    return rem > 0 ? `${hours}h ${rem}m` : `${total}m`;
  }
  return `${total}m`;
}

function formatWorkDateLabel(ymd: string): string {
  const today = offsetYmd(0);
  if (!ymd || ymd === today) return "Today";
  if (ymd === offsetYmd(-1)) return "Yesterday";
  if (/^\d{4}-\d{2}-\d{2}$/.test(ymd)) {
    const [y, m, d] = ymd.split("-").map(Number);
    return new Date(y, m - 1, d).toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
    });
  }
  return ymd;
}

function initialsOf(name: string): string {
  return (
    name
      .split(" ")
      .filter(Boolean)
      .map((part) => part[0])
      .slice(0, 2)
      .join("")
      .toUpperCase() || "?"
  );
}

function resolveEntryUser(
  entry: TimeEntry,
  members: BoardMember[],
): { name: string; image?: string | null } {
  if (typeof entry.user === "string" && entry.user.trim()) {
    const clean = entry.user.trim();
    const matched = members.find(
      (m) =>
        m.user.full_name.trim().toLowerCase() === clean.toLowerCase() ||
        (m.user.email ?? "").trim().toLowerCase() === clean.toLowerCase(),
    );
    return { name: clean, image: matched?.user.image };
  }
  if (typeof entry.user === "number") {
    const found = members.find(
      (m) => m.user.id === entry.user || m.id === entry.user,
    );
    return {
      name: found?.user.full_name ?? "Team member",
      image: found?.user.image,
    };
  }
  if (entry.user && typeof entry.user === "object") {
    const user = entry.user;
    const name =
      user.full_name?.trim() ||
      user.name?.trim() ||
      user.email?.trim() ||
      "Team member";
    const matched =
      user.id != null
        ? members.find(
            (m) => m.user.id === user.id || m.id === user.id,
          )
        : undefined;
    return {
      name,
      image: user.image ?? matched?.user.image,
    };
  }
  return { name: "Team member" };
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
  });
}

function entrySortTimestamp(entry: TimeEntry): number {
  const raw =
    entry.end_date_time ??
    (entry as { created_at?: string }).created_at ??
    (entry as { updated_at?: string }).updated_at ??
    entry.work_date;
  if (!raw) return 0;
  const parsed = Date.parse(raw);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function BoardTaskProperties({
  unitId,
  boardId,
  task,
  subtasks = [],
  members,
  canEdit,
  canManage = false,
  doneColumn = false,
  section = "all",
}: {
  unitId: number;
  boardId: number;
  task: BoardTask;
  subtasks?: BoardTask[];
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
  const [endedAt, setEndedAt] = useState(() => offsetYmd(0));
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [logFilter, setLogFilter] = useState<LogSourceFilter>("all");
  const [justLoggedBanner, setJustLoggedBanner] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<{
    entryId: number;
    sourceTaskId: number;
    sourceColumnId: number;
  } | null>(null);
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

  const subtasksKey = subtasks.map((s) => `${s.id}:${s.column}`).join(",");
  const subtasksTime = useQuery({
    queryKey: [
      ...qk.boards.tasks(unitId, boardId),
      "subtasks-time",
      task.id,
      subtasksKey,
    ],
    enabled: task.parent == null && subtasks.length > 0,
    queryFn: async ({ signal }) => {
      const perSubtask = await Promise.all(
        subtasks.map(async (sub): Promise<CombinedTimeEntry[]> => {
          const subPath = `/business-unit/${unitId}/${boardId}/columns/${sub.column}/tasks/${sub.id}/time-entries/`;
          try {
            const res = await apiClient.request(
              { method: "GET", path: subPath },
              { signal },
            );
            const list = Array.isArray(res)
              ? (res as TimeEntry[])
              : ((res as { results?: TimeEntry[]; entries?: TimeEntry[] })
                  .results ??
                (res as { entries?: TimeEntry[] }).entries ??
                []);
            return list.map((entry) => ({
              ...entry,
              sourceTaskId: sub.id,
              sourceColumnId: sub.column,
              subtaskTitle: sub.title,
            }));
          } catch {
            return [];
          }
        }),
      );
      return perSubtask.flat();
    },
  });

  const combinedEntries = useMemo<CombinedTimeEntry[]>(() => {
    const parentEntries: CombinedTimeEntry[] = (time.data ?? []).map(
      (entry) => ({
        ...entry,
        sourceTaskId: task.id,
        sourceColumnId: task.column,
      }),
    );
    const childEntries: CombinedTimeEntry[] = subtasksTime.data ?? [];
    return [...parentEntries, ...childEntries].sort(
      (a, b) => entrySortTimestamp(b) - entrySortTimestamp(a),
    );
  }, [time.data, subtasksTime.data, task.id, task.column]);

  const filteredEntries = useMemo(() => {
    if (logFilter === "task") {
      return combinedEntries.filter((e) => !e.subtaskTitle);
    }
    if (logFilter === "subtasks") {
      return combinedEntries.filter((e) => Boolean(e.subtaskTitle));
    }
    return combinedEntries;
  }, [combinedEntries, logFilter]);

  const subtasksLoggedMinutes = useMemo(() => {
    if (task.parent != null) return 0;
    if (subtasksTime.data) {
      return subtasksTime.data.reduce(
        (sum, entry) =>
          sum + Math.max(0, Math.round(Number(entry.working_time) || 0)),
        0,
      );
    }
    return subtasks.reduce((sum, sub) => {
      const raw = sub as BoardTask & {
        tracked_time?: number | string | null;
        total_tracked_time?: number | string | null;
        logged_minutes?: number | string | null;
      };
      return (
        sum +
        Math.max(
          0,
          Math.round(
            Number(
              raw.tracked_time ??
                raw.total_tracked_time ??
                raw.logged_minutes ??
                0,
            ) || 0,
          ),
        )
      );
    }, 0);
  }, [subtasks, subtasksTime.data, task.parent]);

  const parentLoggedMinutes = time.data?.length
    ? time.data.reduce(
        (sum, entry) =>
          sum + Math.max(0, Math.round(Number(entry.working_time) || 0)),
        0,
      )
    : Math.max(0, Math.round(Number(task.tracked_time ?? 0)));

  const combinedLoggedMinutes = parentLoggedMinutes + subtasksLoggedMinutes;
  const hasSubtaskLogs = (subtasksTime.data?.length ?? 0) > 0;
  const cardPct =
    combinedLoggedMinutes > 0
      ? Math.round((parentLoggedMinutes / combinedLoggedMinutes) * 100)
      : 0;

  const timeAction = useMutation({
    mutationFn: async (deleteTarget?: {
      entryId: number;
      sourceTaskId: number;
      sourceColumnId: number;
    }) => {
      const value = Number(minutes);
      if (
        !deleteTarget &&
        (!Number.isInteger(value) || value < 1 || value > 1440)
      ) {
        throw new Error("Enter a whole number of minutes between 1 and 1440.");
      }
      if (!deleteTarget && !canLog) {
        throw new Error("Only task assignees can log time.");
      }
      const today = offsetYmd(0);
      const workDate = endedAt.trim() ? endedAt.trim().slice(0, 10) : today;
      if (!deleteTarget && !/^\d{4}-\d{2}-\d{2}$/.test(workDate)) {
        throw new Error("Enter a valid work date (YYYY-MM-DD).");
      }
      if (
        !deleteTarget &&
        (workDate > today || workDate < minAllowedWorkDate())
      ) {
        throw new Error(
          "Work date must be within the last 30 days and not in the future.",
        );
      }

      const targetPath = deleteTarget
        ? `/business-unit/${unitId}/${boardId}/columns/${deleteTarget.sourceColumnId}/tasks/${deleteTarget.sourceTaskId}/time-entries/${deleteTarget.entryId}/`
        : path;

      await apiClient.request(
        {
          method: deleteTarget ? "DELETE" : "POST",
          path: targetPath,
        },
        deleteTarget
          ? {}
          : {
              body: {
                work_date: workDate,
                working_time: value,
                work_note: note.trim(),
              },
            },
      );

      return { isDelete: Boolean(deleteTarget), loggedMinutes: value };
    },
    onSuccess: (result) => {
      setNote("");
      setShowDatePicker(false);
      setPendingDelete(null);
      if (!result.isDelete) {
        setJustLoggedBanner(
          `Saved ${formatTotalMinutes(result.loggedMinutes)} (${formatWorkDateLabel(endedAt)})`,
        );
      } else {
        setJustLoggedBanner(null);
      }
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

  const todayIso = offsetYmd(0);
  const yesterdayIso = offsetYmd(-1);
  const isCustomDate = endedAt !== todayIso && endedAt !== yesterdayIso;

  const parsedMinutes = Math.max(0, Math.round(Number(minutes) || 0));
  const isValidMinutes =
    Number.isInteger(Number(minutes)) &&
    parsedMinutes >= 1 &&
    parsedMinutes <= 1440;
  const activeWorkDateLabel = formatWorkDateLabel(endedAt);

  return (
    <View className="gap-4">
      {section === "all" ? (
        <Card className="gap-4 rounded-2xl border-border/80 bg-card p-4 shadow-xs">
          <View className="flex-row items-center justify-between gap-2">
            <View className="flex-row items-center gap-2.5">
              <View className="size-9 items-center justify-center rounded-xl border border-pastel-info-border bg-pastel-info/75">
                <Icon
                  as={SlidersHorizontal}
                  size={16}
                  className="text-primary"
                />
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
                <Text className="text-micro font-bold text-warning">
                  Unsaved
                </Text>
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
                  !isDirty &&
                    "border-border/80 bg-muted/30 opacity-75 shadow-none",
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

      {/* 1. Total Tracked Summary Card with Card vs Subtasks Breakdown */}
      <View className="gap-3 rounded-2xl border border-border/80 bg-card p-4">
        <View className="flex-row items-center justify-between gap-3">
          <View className="flex-row items-center gap-3">
            <View className="size-10 items-center justify-center rounded-xl bg-pastel-info">
              <Icon as={Clock3} size={19} className="text-primary" />
            </View>
            <View className="gap-0.5">
              <Text className="text-xs font-medium text-muted-foreground">
                Total logged time
              </Text>
              <Text className="text-xl font-bold tracking-tight text-foreground">
                {combinedLoggedMinutes > 0
                  ? `${formatTotalMinutes(combinedLoggedMinutes)} logged`
                  : "0m logged"}
              </Text>
            </View>
          </View>

          <View className="rounded-full bg-secondary px-3 py-1">
            <Text className="text-xs font-semibold text-foreground">
              {combinedEntries.length}{" "}
              {combinedEntries.length === 1 ? "log" : "logs"}
            </Text>
          </View>
        </View>

        {subtasksLoggedMinutes > 0 ? (
          <View className="gap-1.5 border-t border-border/50 pt-2.5">
            <View className="h-1.5 w-full flex-row overflow-hidden rounded-full bg-pastel-info">
              <View
                className="h-full bg-brand-navy"
                style={{ width: `${cardPct}%` }}
              />
            </View>
            <View className="flex-row items-center justify-between">
              <View className="flex-row items-center gap-1.5">
                <View className="size-2 rounded-full bg-brand-navy" />
                <Text className="text-xs font-medium text-muted-foreground">
                  This card: {formatTotalMinutes(parentLoggedMinutes)}
                </Text>
              </View>
              <View className="flex-row items-center gap-1.5">
                <View className="size-2 rounded-full bg-primary" />
                <Text className="text-xs font-semibold text-primary">
                  Subtasks: {formatTotalMinutes(subtasksLoggedMinutes)}
                </Text>
              </View>
            </View>
          </View>
        ) : null}
      </View>

      <ApiFeedback
        error={timeAction.error ?? time.error ?? subtasksTime.error}
      />

      {justLoggedBanner ? (
        <View className="flex-row items-center justify-between gap-2 rounded-xl border border-success/30 bg-pastel-success px-3.5 py-2.5">
          <View className="flex-row items-center gap-2">
            <Icon as={Check} size={14} className="text-success" />
            <Text className="text-xs font-semibold text-success">
              {justLoggedBanner}
            </Text>
          </View>
          <Pressable
            accessibilityRole="button"
            onPress={() => setJustLoggedBanner(null)}
            hitSlop={8}
          >
            <Text className="text-xs font-bold text-success">Dismiss</Text>
          </Pressable>
        </View>
      ) : null}

      {/* 2. Top-to-Bottom Log Time Form */}
      {canEdit ? (
        canLog ? (
          <Card className="gap-3.5 rounded-2xl border-border/80 bg-card p-4 shadow-xs">
            <View className="gap-0.5">
              <Text className="text-sm font-bold text-foreground">
                Log work time
              </Text>
              <Text className="text-xs text-muted-foreground">
                Pick duration, work date, and an optional note
              </Text>
            </View>

            {/* Step 1: Duration */}
            <View className="gap-1.5">
              <View className="flex-row items-center justify-between">
                <Text className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Duration
                </Text>
                {isValidMinutes ? (
                  <Text className="text-xs font-bold text-primary">
                    {formatTotalMinutes(parsedMinutes)}
                  </Text>
                ) : null}
              </View>

              <View className="flex-row items-center gap-2">
                <View className="flex-1 flex-row gap-1 rounded-xl border border-border/70 bg-secondary p-1">
                  {durationPresets.map((preset) => {
                    const selected = minutes === preset.value;
                    return (
                      <Button
                        key={`${preset.value}-${selected ? "on" : "off"}`}
                        variant={selected ? "navy" : "ghost"}
                        size="sm"
                        className={cn(
                          "h-8 flex-1 rounded-lg px-1 shadow-none",
                          !selected && "bg-transparent",
                        )}
                        onPress={() => {
                          setMinutes(preset.value);
                          setJustLoggedBanner(null);
                        }}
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

                <View className="h-10 w-24 flex-row items-center rounded-xl border border-border/80 bg-background px-2.5">
                  <Input
                    accessibilityLabel="Board task minutes"
                    keyboardType="number-pad"
                    value={minutes}
                    onChangeText={(val) => {
                      setMinutes(val);
                      setJustLoggedBanner(null);
                    }}
                    placeholder="30"
                    className="h-full flex-1 border-0 bg-transparent px-0 py-0 text-center text-sm font-bold shadow-none sm:h-full"
                  />
                  <Text className="text-xs font-medium text-muted-foreground">
                    min
                  </Text>
                </View>
              </View>
            </View>

            {/* Step 2: One-Tap Work Date Pills */}
            <View className="gap-1.5">
              <Text className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Work date
              </Text>
              <View className="flex-row items-center gap-1.5">
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ selected: endedAt === todayIso }}
                  onPress={() => {
                    setEndedAt(todayIso);
                    setShowDatePicker(false);
                  }}
                  className={cn(
                    "rounded-full border px-3 py-1.5",
                    endedAt === todayIso
                      ? "border-brand-navy bg-brand-navy"
                      : "border-border/80 bg-secondary/40",
                  )}
                >
                  <Text
                    className={cn(
                      "text-xs font-semibold",
                      endedAt === todayIso ? "text-white" : "text-foreground",
                    )}
                  >
                    Today
                  </Text>
                </Pressable>

                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ selected: endedAt === yesterdayIso }}
                  onPress={() => {
                    setEndedAt(yesterdayIso);
                    setShowDatePicker(false);
                  }}
                  className={cn(
                    "rounded-full border px-3 py-1.5",
                    endedAt === yesterdayIso
                      ? "border-brand-navy bg-brand-navy"
                      : "border-border/80 bg-secondary/40",
                  )}
                >
                  <Text
                    className={cn(
                      "text-xs font-semibold",
                      endedAt === yesterdayIso
                        ? "text-white"
                        : "text-foreground",
                    )}
                  >
                    Yesterday
                  </Text>
                </Pressable>

                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{
                    selected: isCustomDate || showDatePicker,
                  }}
                  onPress={() => setShowDatePicker((prev) => !prev)}
                  className={cn(
                    "flex-row items-center gap-1.5 rounded-full border px-3 py-1.5",
                    isCustomDate || showDatePicker
                      ? "border-primary bg-pastel-info"
                      : "border-border/80 bg-secondary/40",
                  )}
                >
                  <Icon
                    as={CalendarDays}
                    size={12}
                    className={
                      isCustomDate || showDatePicker
                        ? "text-primary"
                        : "text-muted-foreground"
                    }
                  />
                  <Text
                    className={cn(
                      "text-xs font-semibold",
                      isCustomDate || showDatePicker
                        ? "text-primary"
                        : "text-foreground",
                    )}
                  >
                    {isCustomDate ? activeWorkDateLabel : "+ Pick work date"}
                  </Text>
                </Pressable>
              </View>

              {showDatePicker ? (
                <DateTimePickerField
                  mode="date"
                  label="Work date"
                  placeholder="Pick date (last 30 days)"
                  accessibilityLabel="Work date"
                  value={endedAt}
                  minDate={minAllowedWorkDate()}
                  maxDate={todayIso}
                  onChange={(nextDate) => {
                    setEndedAt(nextDate || todayIso);
                    setShowDatePicker(false);
                  }}
                />
              ) : null}
            </View>

            {/* Step 3: Work Note */}
            <View className="gap-1.5">
              <Text className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Note{" "}
                <Text className="font-normal normal-case text-muted-foreground">
                  (optional)
                </Text>
              </Text>
              <Input
                accessibilityLabel="Work note"
                placeholder="What did you work on?"
                value={note}
                onChangeText={setNote}
                className="h-10 rounded-xl border-border/80 bg-background px-3.5 text-sm shadow-none"
              />
            </View>

            {/* Step 4: Bottom Primary Submit Button */}
            <Button
              variant="navy"
              className="h-11 w-full flex-row items-center justify-center gap-2 rounded-xl shadow-xs"
              disabled={timeAction.isPending || !isValidMinutes}
              onPress={() => timeAction.mutate(undefined)}
            >
              <Icon as={Plus} size={16} className="text-white" />
              <Text className="text-sm font-semibold text-white">
                {timeAction.isPending
                  ? "Saving entry..."
                  : isValidMinutes
                    ? `Save ${formatTotalMinutes(parsedMinutes)} · ${activeWorkDateLabel}`
                    : "Save time entry"}
              </Text>
            </Button>
          </Card>
        ) : (
          <View className="rounded-2xl border border-dashed border-border/80 bg-muted/25 p-3.5">
            <Text className="text-xs leading-5 text-muted-foreground">
              Only assigned board members can log time on this task.
            </Text>
          </View>
        )
      ) : null}

      {/* 3. Scannable Logged Entries Cards */}
      <View className="gap-3 border-t border-border/60 pt-4">
        <View className="flex-row items-center justify-between gap-2">
          <Text className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Logged entries ({filteredEntries.length})
          </Text>

          {hasSubtaskLogs ? (
            <View className="flex-row items-center gap-1">
              {(
                [
                  { key: "all" as const, label: "All" },
                  { key: "task" as const, label: "Card" },
                  { key: "subtasks" as const, label: "Subtasks" },
                ] as const
              ).map((item) => {
                const active = logFilter === item.key;
                return (
                  <Pressable
                    key={item.key}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    onPress={() => setLogFilter(item.key)}
                    className={cn(
                      "rounded-full border px-2.5 py-0.5",
                      active
                        ? "border-brand-navy bg-brand-navy"
                        : "border-border/80 bg-card",
                    )}
                  >
                    <Text
                      className={cn(
                        "text-xs font-semibold",
                        active ? "text-white" : "text-muted-foreground",
                      )}
                    >
                      {item.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          ) : null}
        </View>

        {filteredEntries.length > 0 ? (
          <View className="gap-2.5">
            {filteredEntries.map((entry) => {
              const authorInfo = resolveEntryUser(entry, members);
              const avatarUri = resolveMediaUrl(authorInfo.image);
              const when = formatEntryTimeAgo(entry);
              const isFromSubtask = Boolean(entry.subtaskTitle);
              const sourceTitle = isFromSubtask
                ? entry.subtaskTitle!
                : task.title;
              const canDeleteEntry =
                canEdit && (canManage || isMyEntry(entry));

              return (
                <View
                  key={`${entry.sourceTaskId}:${entry.id}`}
                  className="flex-row items-stretch gap-3 rounded-2xl border border-border/75 bg-card p-3.5"
                >
                  {/* Left Colored Source Indicator Bar */}
                  <View
                    className={cn(
                      "w-1 shrink-0 rounded-full",
                      isFromSubtask ? "bg-primary" : "bg-success",
                    )}
                  />

                  {/* Main Card Content */}
                  <View className="min-w-0 flex-1 gap-2">
                    {/* Top Row: Source Task/Subtask Icon + Name on Left, Duration Pill on Right */}
                    <View className="flex-row items-center justify-between gap-2">
                      <View className="min-w-0 flex-1 flex-row items-center gap-1.5">
                        <Icon
                          as={isFromSubtask ? ListChecks : CheckSquare}
                          size={13}
                          className={cn(
                            "shrink-0",
                            isFromSubtask ? "text-primary" : "text-success",
                          )}
                        />
                        <Text
                          numberOfLines={1}
                          className={cn(
                            "min-w-0 flex-1 text-xs font-semibold",
                            isFromSubtask ? "text-primary" : "text-success",
                          )}
                        >
                          {sourceTitle}
                        </Text>
                      </View>

                      <View className="shrink-0 rounded-full bg-pastel-success px-2.5 py-0.5">
                        <Text className="text-xs font-bold text-success">
                          {formatTotalMinutes(entry.working_time)}
                        </Text>
                      </View>
                    </View>

                    {/* Middle Row: Work Note */}
                    <Text
                      numberOfLines={2}
                      className="text-sm font-semibold leading-5 text-foreground"
                    >
                      {entry.work_note?.trim() || "Logged work"}
                    </Text>

                    {/* Bottom Row: Employee Avatar + Timestamp on Left, Delete on Right */}
                    <View className="flex-row items-center justify-between gap-2 pt-0.5">
                      <View className="flex-row items-center gap-2">
                        <Avatar alt={authorInfo.name} className="size-6">
                          {avatarUri ? (
                            <AvatarImage source={{ uri: avatarUri }} />
                          ) : null}
                          <AvatarFallback className="bg-pastel-info">
                            <Text className="text-micro font-bold text-primary">
                              {initialsOf(authorInfo.name)}
                            </Text>
                          </AvatarFallback>
                        </Avatar>

                        {when ? (
                          <Text className="text-xs font-medium text-muted-foreground">
                            {when}
                          </Text>
                        ) : null}
                      </View>

                      {canDeleteEntry ? (
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel="Delete time entry"
                          hitSlop={8}
                          onPress={() =>
                            setPendingDelete({
                              entryId: entry.id,
                              sourceTaskId: entry.sourceTaskId,
                              sourceColumnId: entry.sourceColumnId,
                            })
                          }
                          className="flex-row items-center gap-1 rounded-full px-2 py-0.5 active:bg-destructive/10"
                        >
                          <Icon
                            as={Trash2}
                            size={12}
                            className="text-destructive"
                          />
                          <Text className="text-xs font-semibold text-destructive">
                            Delete
                          </Text>
                        </Pressable>
                      ) : null}
                    </View>
                  </View>
                </View>
              );
            })}
          </View>
        ) : (
          <View className="items-center justify-center rounded-2xl border border-dashed border-border/80 bg-secondary/20 px-4 py-6">
            <Text className="text-center text-xs text-muted-foreground">
              {time.isLoading || subtasksTime.isLoading
                ? "Loading time entries..."
                : logFilter !== "all"
                  ? `No ${logFilter === "task" ? "card" : "subtask"} time entries yet.`
                  : "No time entries logged yet."}
            </Text>
          </View>
        )}
      </View>

      <ConfirmAlertDialog
        open={pendingDelete !== null}
        onOpenChange={(open) => {
          if (!open) setPendingDelete(null);
        }}
        title="Delete time entry?"
        description="This logged time entry will be permanently removed."
        confirmLabel="Delete"
        tone="destructive"
        pending={timeAction.isPending}
        error={timeAction.error}
        onConfirm={() => {
          if (!pendingDelete) return;
          void timeAction.mutateAsync(pendingDelete);
        }}
      />
    </View>
  );
}
