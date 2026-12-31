import { router, useLocalSearchParams } from "expo-router";
import {
  ArrowDownAZ,
  ArrowDownWideNarrow,
  ArrowUpNarrowWide,
  Calendar,
  CalendarArrowDown,
  CalendarArrowUp,
  Check,
  ChevronDown,
  ChevronRight,
  CircleCheck,
  Clock,
  Clock3,
  FolderKanban,
  ListChecks,
  Lock,
  MessageSquare,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react-native";
import { useMemo, useState } from "react";
import {
  LayoutAnimation,
  Pressable,
  RefreshControl,
  ScrollView,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { LoadMore } from "@/components/ui/api-feedback";
import { CardListSkeleton } from "@/components/ui/app-skeletons";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  SheetScrollView,
} from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Text } from "@/components/ui/text";
import {
  CreateTaskDialog,
  type CreatedTaskContext,
} from "@/features/dashboard/components/create-task-dialog";
import {
  getTaskStatusTone,
  getToneClasses,
} from "@/features/milestones/project-ui-helpers";
import { useInfiniteScroll } from "@/hooks/use-infinite-scroll";
import { getApiErrorMessage } from "@/lib/api/config";
import {
  useBusinessUnitProjects,
  useCurrentEmployee,
} from "@/lib/api/hooks/use-business-units";
import { useMyTasksMilestoneStatusMap } from "@/lib/api/hooks/use-milestone-statuses";
import { useMyTasks } from "@/lib/api/hooks/use-pms";
import type { MyTask, TaskPriority } from "@/lib/api/types";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/store/use-auth-store";

type TaskSortKey =
  | "earliest_due"
  | "latest_due"
  | "highest_priority"
  | "lowest_priority"
  | "newest_first"
  | "oldest_first"
  | "title_asc";

const SORT_OPTIONS: {
  key: TaskSortKey;
  label: string;
  description: string;
  icon: typeof CalendarArrowUp;
}[] = [
  {
    key: "earliest_due",
    label: "Earliest due",
    description: "Tasks due soonest appear first",
    icon: CalendarArrowUp,
  },
  {
    key: "latest_due",
    label: "Latest due",
    description: "Tasks due furthest out appear first",
    icon: CalendarArrowDown,
  },
  {
    key: "highest_priority",
    label: "Highest priority",
    description: "Urgent → High → Normal → Low",
    icon: ArrowDownWideNarrow,
  },
  {
    key: "lowest_priority",
    label: "Lowest priority",
    description: "Low → Normal → High → Urgent",
    icon: ArrowUpNarrowWide,
  },
  {
    key: "newest_first",
    label: "Latest first",
    description: "Most recently created tasks first",
    icon: Clock,
  },
  {
    key: "oldest_first",
    label: "Oldest first",
    description: "Oldest created tasks first",
    icon: Clock3,
  },
  {
    key: "title_asc",
    label: "Title (A → Z)",
    description: "Alphabetical order by task name",
    icon: ArrowDownAZ,
  },
];

const PRIORITY_RANK: Record<string, number> = {
  urgent: 4,
  high: 3,
  normal: 2,
  low: 1,
};

const PRIORITIES: { value: "all" | TaskPriority; label: string }[] = [
  { value: "all", label: "All" },
  { value: "urgent", label: "Urgent" },
  { value: "high", label: "High" },
  { value: "normal", label: "Normal" },
  { value: "low", label: "Low" },
];

function todayKey(): string {
  const today = new Date();
  const month = String(today.getMonth() + 1).padStart(2, "0");
  const day = String(today.getDate()).padStart(2, "0");
  return `${today.getFullYear()}-${month}-${day}`;
}

function loggedTimeLabel(minutes?: number | null): string {
  const total = Math.round(Number(minutes) || 0);
  if (total >= 60) {
    const hours = Math.floor(total / 60);
    const remaining = total % 60;
    return remaining ? `${hours}h ${remaining}m` : `${hours}h`;
  }
  return `${total}m`;
}

function dateOnly(raw?: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim().slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(trimmed) ? trimmed : null;
}

function taskDueLabel(dueDate: string, today: string): string {
  const normalized = dateOnly(dueDate) ?? dueDate;
  if (normalized === today) return "Today";
  const difference =
    (new Date(`${today}T00:00:00`).getTime() -
      new Date(`${normalized}T00:00:00`).getTime()) /
    86_400_000;
  if (difference > 0) return `${Math.round(difference)}d overdue`;
  const date = new Date(`${normalized}T00:00:00`);
  return Number.isNaN(date.getTime())
    ? normalized
    : date.toLocaleDateString([], { month: "short", day: "numeric" });
}

function priorityPillStyle(priority?: string | null, muted = false) {
  const val = (priority ?? "normal").toLowerCase();
  const label =
    val === "urgent"
      ? "Urgent"
      : val === "high"
        ? "High"
        : val === "low"
          ? "Low"
          : "Normal";

  if (muted) {
    return {
      label,
      bg: "bg-muted",
      text: "text-muted-foreground",
    };
  }

  if (val === "urgent") {
    return {
      label,
      bg: "bg-destructive/12",
      text: "text-destructive",
    };
  }
  if (val === "high") {
    return {
      label,
      bg: "bg-pastel-warning",
      text: "text-warning",
    };
  }
  if (val === "low") {
    return {
      label,
      bg: "bg-muted",
      text: "text-muted-foreground",
    };
  }
  return {
    label,
    bg: "bg-pastel-info",
    text: "text-primary",
  };
}

interface SelfIdentity {
  ids: Set<number>;
  emails: Set<string>;
  names: Set<string>;
}

function matchesSelfRecord(entry: unknown, self: SelfIdentity): boolean {
  if (entry == null) return false;

  if (typeof entry === "number" || typeof entry === "string") {
    const num = Number(entry);
    if (Number.isFinite(num) && num > 0 && self.ids.has(num)) return true;
    if (typeof entry === "string") {
      const lower = entry.trim().toLowerCase();
      if (lower && (self.emails.has(lower) || self.names.has(lower))) {
        return true;
      }
    }
    return false;
  }

  if (typeof entry === "object") {
    const obj = entry as {
      id?: number | string;
      user_id?: number | string;
      employee_id?: number | string;
      member_id?: number | string;
      email?: string;
      full_name?: string;
      name?: string;
      user?: { id?: number | string; email?: string; full_name?: string };
      member?: { id?: number | string; email?: string; full_name?: string };
      employee?: { id?: number | string; email?: string; full_name?: string };
    };

    const idCandidates = [
      obj.id,
      obj.user_id,
      obj.employee_id,
      obj.member_id,
      obj.user?.id,
      obj.member?.id,
      obj.employee?.id,
    ];
    for (const idVal of idCandidates) {
      const num = Number(idVal);
      if (Number.isFinite(num) && num > 0 && self.ids.has(num)) {
        return true;
      }
    }

    const emailCandidates = [
      obj.email,
      obj.user?.email,
      obj.member?.email,
      obj.employee?.email,
    ];
    for (const em of emailCandidates) {
      if (typeof em === "string" && self.emails.has(em.trim().toLowerCase())) {
        return true;
      }
    }

    const nameCandidates = [
      obj.full_name,
      obj.name,
      obj.user?.full_name,
      obj.member?.full_name,
      obj.employee?.full_name,
    ];
    for (const nm of nameCandidates) {
      if (typeof nm === "string" && self.names.has(nm.trim().toLowerCase())) {
        return true;
      }
    }
  }

  return false;
}

function isUserAvailableInProject(
  project: unknown,
  self: SelfIdentity,
): boolean {
  if (!project || typeof project !== "object") return false;
  const p = project as {
    is_member?: boolean;
    members?: unknown[];
    team_members?: unknown[];
    assignees?: unknown[];
  };

  if (typeof p.is_member === "boolean") {
    return p.is_member;
  }

  const memberLists = [p.members, p.team_members, p.assignees].filter(
    Array.isArray,
  ) as unknown[][];

  if (
    memberLists.length > 0 &&
    (self.ids.size > 0 || self.emails.size > 0 || self.names.size > 0)
  ) {
    return memberLists.some((list) =>
      list.some((member) => matchesSelfRecord(member, self)),
    );
  }

  return true;
}

function isTaskAssignedToMe(task: MyTask, self: SelfIdentity): boolean {
  if (self.ids.size === 0 && self.emails.size === 0 && self.names.size === 0) {
    return true;
  }

  const raw = task as MyTask & {
    is_assigned_to_me?: boolean;
    assigned_to_me?: boolean;
    assignee_id?: number | string | null;
    assignee_ids?: (number | string)[];
    assignee?: unknown;
    assigned_to?: unknown;
    assignees?: unknown[];
    members?: unknown[];
  };

  if (typeof raw.is_assigned_to_me === "boolean") {
    return raw.is_assigned_to_me;
  }
  if (typeof raw.assigned_to_me === "boolean") {
    return raw.assigned_to_me;
  }

  const candidateRecords: unknown[] = [];
  if (Array.isArray(raw.assignees)) candidateRecords.push(...raw.assignees);
  if (Array.isArray(raw.assigned_to)) candidateRecords.push(...raw.assigned_to);
  else if (raw.assigned_to != null) candidateRecords.push(raw.assigned_to);
  if (raw.assignee != null) candidateRecords.push(raw.assignee);
  if (raw.assignee_id != null) candidateRecords.push(raw.assignee_id);
  if (Array.isArray(raw.assignee_ids)) {
    candidateRecords.push(...raw.assignee_ids);
  }
  if (Array.isArray(raw.members)) candidateRecords.push(...raw.members);

  if (candidateRecords.length === 0) {
    return true;
  }

  return candidateRecords.some((entry) => matchesSelfRecord(entry, self));
}

function resolveTaskProjectId(task: MyTask): number {
  const raw = task as MyTask & {
    project?: number | { id?: number | string } | null;
  };
  return Number(
    raw.project_id ??
      (typeof raw.project === "object" ? raw.project?.id : raw.project),
  );
}

export default function MyWorkScreen() {
  const params = useLocalSearchParams<{ filter?: string }>();
  const filter =
    params.filter === "active" || params.filter === "completed"
      ? params.filter
      : "all";
  const insets = useSafeAreaInsets();
  const selectedWorkspace = useAuthStore((s) => s.selectedWorkspace);
  const authUser = useAuthStore((s) => s.user);
  const me = useCurrentEmployee();
  const activeUnitId = Number(selectedWorkspace?.id);
  const projectsQuery = useBusinessUnitProjects(activeUnitId);

  const selfIdentity = useMemo<SelfIdentity>(() => {
    const ids = new Set<number>();
    const emails = new Set<string>();
    const names = new Set<string>();

    const rawEmp = me.data as
      | (typeof me.data & {
          user_id?: number | string;
          user?: { id?: number | string; email?: string; full_name?: string };
        })
      | undefined;

    for (const idVal of [
      rawEmp?.id,
      rawEmp?.user_id,
      rawEmp?.user?.id,
      authUser?.id,
    ]) {
      const num = Number(idVal);
      if (Number.isFinite(num) && num > 0) ids.add(num);
    }

    for (const em of [
      rawEmp?.email,
      rawEmp?.user?.email,
      authUser?.email,
    ]) {
      if (typeof em === "string" && em.trim()) {
        emails.add(em.trim().toLowerCase());
      }
    }

    for (const nm of [
      rawEmp?.full_name,
      rawEmp?.user?.full_name,
      (authUser as { full_name?: string; name?: string } | null)?.full_name,
      (authUser as { name?: string } | null)?.name,
    ]) {
      if (typeof nm === "string" && nm.trim()) {
        names.add(nm.trim().toLowerCase());
      }
    }

    return { ids, emails, names };
  }, [authUser, me.data]);

  const availableProjectIds = useMemo(() => {
    const ids = new Set<number>();
    for (const project of projectsQuery.data ?? []) {
      if (isUserAvailableInProject(project, selfIdentity)) {
        const pid = Number(project.id);
        if (Number.isFinite(pid) && pid > 0) {
          ids.add(pid);
        }
      }
    }
    return ids;
  }, [projectsQuery.data, selfIdentity]);

  const [priorityFilter, setPriorityFilter] = useState<"all" | TaskPriority>(
    "all",
  );
  const [search, setSearch] = useState("");
  const [showPriorityFilter, setShowPriorityFilter] = useState(false);
  const [completedExpanded, setCompletedExpanded] = useState(false);
  const [sortBy, setSortBy] = useState<TaskSortKey>("earliest_due");
  const [sortSheetOpen, setSortSheetOpen] = useState(false);
  const [createdBanner, setCreatedBanner] = useState<CreatedTaskContext | null>(
    null,
  );

  const query = useMyTasks();
  const tasksScroll = useInfiniteScroll(query);

  // Scope to the selected workspace; keep historical/removed tasks so they render in read-only grayscale
  const allTasks = useMemo(() => {
    const flat = query.data?.pages.flatMap((page) => page.results) ?? [];
    const seen = new Set<number>();
    const deduped: MyTask[] = [];
    for (const task of flat) {
      if (seen.has(task.id)) continue;
      seen.add(task.id);

      const rawUnitId = Number(
        (
          task as MyTask & {
            business_unit_id?: number | string | null;
            business_unit?: number | { id?: number | string } | null;
          }
        ).unit_id ??
          (
            task as MyTask & {
              business_unit_id?: number | string | null;
            }
          ).business_unit_id ??
          (typeof (
            task as MyTask & {
              business_unit?: number | { id?: number | string } | null;
            }
          ).business_unit === "object"
            ? (
                task as MyTask & {
                  business_unit?: { id?: number | string } | null;
                }
              ).business_unit?.id
            : (
                task as MyTask & {
                  business_unit?: number | string | null;
                }
              ).business_unit),
      );

      if (
        Number.isFinite(activeUnitId) &&
        activeUnitId > 0 &&
        Number.isFinite(rawUnitId) &&
        rawUnitId > 0 &&
        rawUnitId !== activeUnitId
      ) {
        continue;
      }

      deduped.push(task);
    }
    return deduped;
  }, [activeUnitId, query.data?.pages]);

  const milestoneStatusMap = useMyTasksMilestoneStatusMap(allTasks);
  const isCompletedTask = milestoneStatusMap.resolve;

  const isTaskAccessible = useMemo(
    () => (task: MyTask) => {
      const raw = task as MyTask & {
        is_accessible?: boolean;
        can_access?: boolean;
        is_removed?: boolean;
      };
      if (raw.is_removed === true) return false;
      if (raw.is_accessible === false || raw.can_access === false) return false;

      const taskProjectId = resolveTaskProjectId(task);
      if (
        projectsQuery.isSuccess &&
        Number.isFinite(taskProjectId) &&
        taskProjectId > 0 &&
        !availableProjectIds.has(taskProjectId)
      ) {
        return false;
      }

      if (!isTaskAssignedToMe(task, selfIdentity)) {
        return false;
      }

      return true;
    },
    [availableProjectIds, projectsQuery.isSuccess, selfIdentity],
  );

  const today = todayKey();

  const totalCount = allTasks.length;
  const activeCount = useMemo(
    () => allTasks.filter((task) => !isCompletedTask(task).isCompleted).length,
    [allTasks, isCompletedTask],
  );
  const completedCount = totalCount - activeCount;

  const filtered = useMemo(() => {
    const normalizedSearch = search.trim().toLowerCase();
    return allTasks.filter((task) => {
      const resolvedStatus = isCompletedTask(task);
      if (filter === "completed" && !resolvedStatus.isCompleted) return false;
      if (filter === "active" && resolvedStatus.isCompleted) return false;
      if (priorityFilter !== "all" && task.priority !== priorityFilter) {
        return false;
      }
      if (
        normalizedSearch &&
        ![
          task.title,
          (task as MyTask & { project_title?: string }).project_title ?? "",
          task.sprint_name,
          resolvedStatus.label,
          task.status_name,
          task.due_date ?? "",
        ]
          .join(" ")
          .toLowerCase()
          .includes(normalizedSearch)
      ) {
        return false;
      }
      return true;
    });
  }, [allTasks, filter, isCompletedTask, priorityFilter, search]);

  const compareTasks = (a: MyTask, b: MyTask) => {
    const dueA = dateOnly(a.due_date) ?? "9999-12-31";
    const dueB = dateOnly(b.due_date) ?? "9999-12-31";
    const rankA = PRIORITY_RANK[(a.priority ?? "normal").toLowerCase()] ?? 2;
    const rankB = PRIORITY_RANK[(b.priority ?? "normal").toLowerCase()] ?? 2;

    switch (sortBy) {
      case "latest_due":
        return dueB.localeCompare(dueA);
      case "highest_priority":
        return rankB !== rankA ? rankB - rankA : dueA.localeCompare(dueB);
      case "lowest_priority":
        return rankA !== rankB ? rankA - rankB : dueA.localeCompare(dueB);
      case "newest_first":
        return b.id - a.id;
      case "oldest_first":
        return a.id - b.id;
      case "title_asc":
        return (a.title ?? "").localeCompare(b.title ?? "");
      case "earliest_due":
      default:
        return dueA.localeCompare(dueB);
    }
  };

  const completedTasks = filtered
    .filter((task) => isCompletedTask(task).isCompleted)
    .sort(compareTasks);
  const activeTasks = filtered.filter(
    (task) => !isCompletedTask(task).isCompleted,
  );

  const overdueTasks = activeTasks
    .filter((task) => {
      const due = dateOnly(task.due_date);
      return Boolean(due && due < today);
    })
    .sort(compareTasks);
  const dueTodayTasks = activeTasks
    .filter((task) => dateOnly(task.due_date) === today)
    .sort(compareTasks);
  const upcomingTasks = activeTasks
    .filter((task) => {
      const due = dateOnly(task.due_date);
      return Boolean(due && due > today);
    })
    .sort(compareTasks);
  const noDueDateTasks = activeTasks
    .filter((task) => !dateOnly(task.due_date))
    .sort(compareTasks);

  const activeSortOption =
    SORT_OPTIONS.find((opt) => opt.key === sortBy) ?? SORT_OPTIONS[0];

  function renderTask(task: MyTask, overdue = false) {
    const accessible = isTaskAccessible(task);
    const pStyle = priorityPillStyle(task.priority, !accessible);
    const checklist = task.checklist_progress;
    const rawTask = task as MyTask & {
      project_title?: string | null;
      project_name?: string | null;
    };
    const projectLabel = rawTask.project_title || rawTask.project_name || null;
    const contextBreadcrumb = [projectLabel, task.sprint_name]
      .filter(Boolean)
      .join(" · ");
    const resolvedStatus = isCompletedTask(task);
    const statusLabel = resolvedStatus.label || task.status_name;
    const statusTone = getToneClasses(
      getTaskStatusTone(statusLabel, resolvedStatus.milestoneCategory),
    );

    return (
      <Pressable
        key={task.id}
        disabled={!accessible}
        accessibilityRole={accessible ? "button" : undefined}
        accessibilityState={{ disabled: !accessible }}
        accessibilityLabel={
          accessible
            ? `Open task ${task.title}`
            : `Previous task ${task.title} (access removed)`
        }
        onPress={
          accessible
            ? () =>
                router.push({
                  pathname: "/tasks/[taskId]",
                  params: {
                    taskId: String(task.id),
                    unitId: String(task.unit_id),
                    projectId: String(task.project_id),
                    milestoneId: String(task.milestone_id),
                    sprintId: String(task.sprint),
                  },
                })
            : undefined
        }
        className={cn(
          "overflow-hidden rounded-2xl border shadow-xs shadow-black/5",
          accessible
            ? "border-border/80 bg-card active:opacity-90"
            : "border-border/60 bg-muted/45 opacity-65",
        )}
      >
        {/* Top Band: Title First + Single-Layer Priority Pill + Project/Sprint Context */}
        <View className="gap-2 px-4 pb-3 pt-3.5">
          <View className="flex-row items-start justify-between gap-3">
            <Text
              className={cn(
                "flex-1 text-subhead font-bold leading-5",
                accessible ? "text-foreground" : "text-muted-foreground",
              )}
              numberOfLines={2}
            >
              {task.title}
            </Text>

            <View
              className={cn(
                "overflow-hidden rounded-[999px] px-2.5 py-0.5",
                pStyle.bg,
              )}
            >
              <Text
                className={cn(
                  "bg-transparent text-micro font-semibold",
                  pStyle.text,
                )}
              >
                {pStyle.label}
              </Text>
            </View>
          </View>

          {contextBreadcrumb ? (
            <View className="flex-row items-center gap-1.5">
              <Icon
                as={FolderKanban}
                size={12}
                className="text-muted-foreground"
              />
              <Text
                className="flex-1 text-xs text-muted-foreground"
                numberOfLines={1}
              >
                {contextBreadcrumb}
              </Text>
            </View>
          ) : null}
        </View>

        {/* Tinted Footer Strip: Status & Due Date on Left, Checklist / Comments / Hours / Removed Badge on Right */}
        <View
          className={cn(
            "flex-row items-center justify-between gap-2 border-t px-4 py-2",
            accessible
              ? "border-border/50 bg-muted/35"
              : "border-border/40 bg-muted/60",
          )}
        >
          <View className="min-w-0 flex-1 flex-row items-center gap-2">
            {statusLabel ? (
              <View
                className={cn(
                  "overflow-hidden rounded-[999px] px-2 py-0.5",
                  !accessible ? "bg-muted" : statusTone.pillBg,
                )}
              >
                <Text
                  numberOfLines={1}
                  className={cn(
                    "bg-transparent text-micro font-semibold",
                    !accessible
                      ? "text-muted-foreground"
                      : statusTone.pillText,
                  )}
                >
                  {statusLabel}
                </Text>
              </View>
            ) : null}

            {task.due_date ? (
              overdue && accessible ? (
                <View className="overflow-hidden rounded-[999px] bg-destructive/12 px-2 py-0.5">
                  <Text className="bg-transparent text-micro font-semibold text-destructive">
                    {taskDueLabel(task.due_date, today)}
                  </Text>
                </View>
              ) : (
                <View className="flex-row items-center gap-1">
                  <Icon
                    as={Calendar}
                    size={11}
                    className="text-muted-foreground"
                  />
                  <Text className="text-micro font-medium text-muted-foreground">
                    {taskDueLabel(task.due_date, today)}
                  </Text>
                </View>
              )
            ) : (
              <Text className="text-micro font-medium text-muted-foreground">
                No due date
              </Text>
            )}
          </View>

          <View className="flex-row items-center gap-2.5">
            {!accessible ? (
              <View className="flex-row items-center gap-1 overflow-hidden rounded-[999px] bg-muted px-2 py-0.5">
                <Icon
                  as={Lock}
                  size={10}
                  className="text-muted-foreground"
                />
                <Text className="text-micro font-semibold text-muted-foreground">
                  Removed
                </Text>
              </View>
            ) : null}

            {checklist && checklist.total > 0 ? (
              <View className="flex-row items-center gap-1">
                <Icon
                  as={ListChecks}
                  size={11}
                  className="text-muted-foreground"
                />
                <Text className="text-micro font-medium text-muted-foreground">
                  {checklist.completed}/{checklist.total}
                </Text>
              </View>
            ) : null}

            {task.comment_count ? (
              <View className="flex-row items-center gap-1">
                <Icon
                  as={MessageSquare}
                  size={11}
                  className="text-muted-foreground"
                />
                <Text className="text-micro font-medium text-muted-foreground">
                  {task.comment_count}
                </Text>
              </View>
            ) : null}

            {task.total_working_time ? (
              <View className="flex-row items-center gap-1">
                <Icon
                  as={Clock3}
                  size={11}
                  className="text-muted-foreground"
                />
                <Text
                  className={cn(
                    "text-micro font-semibold",
                    accessible ? "text-foreground" : "text-muted-foreground",
                  )}
                >
                  {loggedTimeLabel(task.total_working_time)}
                </Text>
              </View>
            ) : null}
          </View>
        </View>
      </Pressable>
    );
  }

  function renderGroup(title: string, tasks: MyTask[], overdue = false) {
    if (tasks.length === 0) return null;
    return (
      <View key={title} className="gap-2.5">
        {/* Uniform Section Label & Neutral Default Pill Count Badge */}
        <View className="flex-row items-center gap-2 px-0.5">
          <Text className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
            {title}
          </Text>
          <View className="min-w-5 items-center justify-center overflow-hidden rounded-[999px] bg-muted px-2 py-0.5">
            <Text className="text-micro font-bold leading-none text-muted-foreground">
              {tasks.length}
            </Text>
          </View>
        </View>

        <View className="gap-2.5">
          {tasks.map((task) => renderTask(task, overdue))}
        </View>
      </View>
    );
  }

  return (
    <View nativeID="tab-panel-my-work" className="flex-1 bg-background">
      {/* Sticky Flush Underline Mother Tab Bar */}
      <Tabs
        value={filter}
        onValueChange={(value) => router.setParams({ filter: value })}
      >
        <TabsList className="h-12 w-full flex-row rounded-none border-b border-border bg-card px-2 py-0">
          {(
            [
              { key: "all" as const, label: "All", count: totalCount },
              { key: "active" as const, label: "Active", count: activeCount },
              {
                key: "completed" as const,
                label: "Completed",
                count: completedCount,
              },
            ] as const
          ).map((item) => {
            const active = filter === item.key;
            return (
              <TabsTrigger
                key={item.key}
                value={item.key}
                className="relative h-full flex-1 rounded-none border-0 bg-transparent px-1 shadow-none dark:border-transparent dark:bg-transparent"
              >
                <View className="flex-row items-center justify-center gap-1.5">
                  <Text
                    numberOfLines={1}
                    className={
                      active
                        ? "text-sm font-bold text-foreground"
                        : "text-sm font-medium text-muted-foreground"
                    }
                  >
                    {item.label}
                  </Text>
                  <View
                    className={cn(
                      "min-w-5 items-center justify-center overflow-hidden rounded-[999px] px-1.5 py-0.5",
                      active ? "bg-pastel-info" : "bg-muted",
                    )}
                  >
                    <Text
                      className={cn(
                        "text-micro font-bold leading-none",
                        active ? "text-primary" : "text-muted-foreground",
                      )}
                    >
                      {item.count > 99 ? "99+" : item.count}
                    </Text>
                  </View>
                </View>
                {active ? (
                  <View
                    pointerEvents="none"
                    className="absolute inset-x-0 bottom-0 h-[2.5px] bg-primary"
                  />
                ) : null}
              </TabsTrigger>
            );
          })}
        </TabsList>
      </Tabs>

      <ScrollView
        className="flex-1 bg-background"
        keyboardShouldPersistTaps="handled"
        contentContainerClassName="gap-3.5 px-4 pt-3.5"
        contentContainerStyle={{
          paddingBottom: Math.max(insets.bottom, 16) + 84,
        }}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={query.isRefetching || projectsQuery.isRefetching}
            onRefresh={() => {
              void projectsQuery.refetch();
              void query.refetch();
            }}
          />
        }
        {...tasksScroll.scrollViewProps}
      >
        {/* Search Input + Priority Filter Toggle */}
        <View className="flex-row items-center gap-2">
          <View className="h-11 flex-1 flex-row items-center gap-2 rounded-2xl border border-border/80 bg-card px-3.5">
            <Icon as={Search} size={15} className="text-muted-foreground" />
            <Input
              value={search}
              onChangeText={setSearch}
              placeholder="Search my tasks"
              accessibilityLabel="Search my tasks"
              className="h-full flex-1 border-0 bg-transparent px-0 py-0 text-sm shadow-none sm:h-full"
              returnKeyType="search"
            />
            {search.length > 0 ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Clear task search"
                onPress={() => setSearch("")}
                className="size-6 items-center justify-center rounded-full bg-secondary"
              >
                <Icon as={X} size={12} className="text-muted-foreground" />
              </Pressable>
            ) : null}
          </View>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Toggle priority filters"
            accessibilityState={{ selected: showPriorityFilter }}
            onPress={() => {
              LayoutAnimation.configureNext(
                LayoutAnimation.Presets.easeInEaseOut,
              );
              setShowPriorityFilter((visible) => !visible);
            }}
            className={cn(
              "relative size-11 items-center justify-center rounded-2xl border",
              showPriorityFilter || priorityFilter !== "all"
                ? "border-brand-navy bg-brand-navy"
                : "border-border/80 bg-card",
            )}
          >
            <Icon
              as={SlidersHorizontal}
              size={16}
              className={
                showPriorityFilter || priorityFilter !== "all"
                  ? "text-white"
                  : "text-foreground"
              }
            />
            {priorityFilter !== "all" ? (
              <View className="absolute right-2 top-2 size-2 rounded-full bg-primary" />
            ) : null}
          </Pressable>
        </View>

        {/* Clean Capsule Priority Filter Pills */}
        {showPriorityFilter ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerClassName="flex-row items-center gap-2 pr-1"
          >
            {PRIORITIES.map((item) => {
              const active = priorityFilter === item.value;
              return (
                <Pressable
                  key={item.value}
                  accessibilityRole="button"
                  accessibilityLabel={`Filter priority ${item.label}`}
                  accessibilityState={{ selected: active }}
                  onPress={() => setPriorityFilter(item.value)}
                  className={cn(
                    "rounded-full border px-3.5 py-1.5",
                    active
                      ? "border-brand-navy bg-brand-navy"
                      : "border-border/80 bg-card",
                  )}
                >
                  <Text
                    className={cn(
                      "text-xs font-semibold",
                      active ? "text-white" : "text-foreground",
                    )}
                  >
                    {item.label}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        ) : null}

        {/* Newly Created Task Toast Banner */}
        {createdBanner ? (
          <View className="flex-row items-center gap-3 rounded-2xl border border-success/30 bg-pastel-success/55 p-3.5">
            <Icon as={CircleCheck} size={18} className="text-success" />
            <View className="min-w-0 flex-1 gap-0.5">
              <Text
                className="text-xs font-bold text-foreground"
                numberOfLines={1}
              >
                {createdBanner.task?.title
                  ? `Created: ${createdBanner.task.title}`
                  : "Task created"}
              </Text>
              <Text
                className="text-micro text-muted-foreground"
                numberOfLines={1}
              >
                {[createdBanner.projectTitle, createdBanner.sprintName]
                  .filter(Boolean)
                  .join(" · ") || "Saved to selected sprint"}
              </Text>
            </View>
            {createdBanner.task?.id ? (
              <Button
                size="sm"
                variant="outline"
                className="h-8 rounded-full border-border/80 bg-card px-3"
                onPress={() => {
                  const target = createdBanner;
                  setCreatedBanner(null);
                  router.push({
                    pathname: "/tasks/[taskId]",
                    params: {
                      taskId: String(target.task!.id),
                      unitId: String(target.unitId),
                      projectId: String(target.projectId),
                      milestoneId: String(target.milestoneId),
                      sprintId: String(target.sprintId),
                    },
                  });
                }}
              >
                <Text className="text-xs font-semibold text-primary">Open</Text>
              </Button>
            ) : null}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Dismiss created task notice"
              hitSlop={8}
              onPress={() => setCreatedBanner(null)}
            >
              <Icon as={X} size={15} className="text-muted-foreground" />
            </Pressable>
          </View>
        ) : null}

        {query.isError ? (
          <View className="gap-3 rounded-2xl border border-destructive/30 bg-destructive/10 p-4">
            <Text className="text-sm text-destructive">
              {getApiErrorMessage(query.error, "Unable to load your tasks.")}
            </Text>
            <Button
              variant="outline"
              size="sm"
              className="self-start rounded-xl bg-card"
              onPress={() => void query.refetch()}
            >
              <Text>Retry</Text>
            </Button>
          </View>
        ) : null}

        {(query.isLoading || projectsQuery.isLoading) &&
        allTasks.length === 0 ? (
          <CardListSkeleton count={3} />
        ) : null}

        {/* Summary Count & Dynamic Bottom Sheet Sort Trigger Row */}
        {filtered.length > 0 ? (
          <View className="flex-row items-center justify-between px-0.5">
            {filter !== "completed" ? (
              <View className="flex-row items-center gap-2">
                <View className="overflow-hidden rounded-[999px] bg-muted px-2.5 py-0.5">
                  <Text className="bg-transparent text-micro font-semibold text-muted-foreground">
                    {overdueTasks.length} overdue
                  </Text>
                </View>
                <View className="overflow-hidden rounded-[999px] bg-muted px-2.5 py-0.5">
                  <Text className="bg-transparent text-micro font-semibold text-muted-foreground">
                    {dueTodayTasks.length} due today
                  </Text>
                </View>
              </View>
            ) : (
              <Text className="text-xs font-medium text-muted-foreground">
                {completedTasks.length} completed
              </Text>
            )}

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Open task sort options"
              onPress={() => setSortSheetOpen(true)}
              className="flex-row items-center gap-1.5 rounded-full border border-border/80 bg-card px-3 py-1 active:bg-secondary/50"
            >
              <Icon
                as={activeSortOption.icon}
                size={12}
                className="text-primary"
              />
              <Text className="text-micro font-semibold text-foreground">
                {activeSortOption.label}
              </Text>
              <Icon
                as={ChevronDown}
                size={12}
                className="text-muted-foreground"
              />
            </Pressable>
          </View>
        ) : null}

        {/* Task Groups */}
        <View className="gap-4">
          {filter === "completed" ? (
            <View className="gap-2.5">
              {completedTasks.map((task) => renderTask(task))}
            </View>
          ) : (
            <>
              {renderGroup("Overdue", overdueTasks, true)}
              {renderGroup("Today", dueTodayTasks)}
              {renderGroup("Upcoming", upcomingTasks)}
              {renderGroup("No due date", noDueDateTasks)}

              {filter === "all" && completedTasks.length > 0 ? (
                <View className="overflow-hidden rounded-2xl border border-border/80 bg-card shadow-xs shadow-black/5">
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ expanded: completedExpanded }}
                    onPress={() => {
                      LayoutAnimation.configureNext(
                        LayoutAnimation.Presets.easeInEaseOut,
                      );
                      setCompletedExpanded((expanded) => !expanded);
                    }}
                    className="h-12 flex-row items-center gap-2.5 px-4 active:bg-secondary/40"
                  >
                    <Icon
                      as={CircleCheck}
                      size={17}
                      className="text-success"
                    />
                    <Text className="flex-1 text-sm font-bold text-foreground">
                      Completed
                    </Text>
                    <View className="min-w-5 items-center justify-center overflow-hidden rounded-[999px] bg-muted px-2 py-0.5">
                      <Text className="text-micro font-bold leading-none text-muted-foreground">
                        {completedTasks.length}
                      </Text>
                    </View>
                    <Icon
                      as={completedExpanded ? ChevronDown : ChevronRight}
                      size={16}
                      className="text-muted-foreground"
                    />
                  </Pressable>
                  {completedExpanded ? (
                    <View className="gap-2.5 border-t border-border/60 bg-muted/20 p-3">
                      {completedTasks.map((task) => renderTask(task))}
                    </View>
                  ) : null}
                </View>
              ) : null}
            </>
          )}

          <LoadMore {...query} label="Load more tasks" />

          {!query.isLoading &&
          !projectsQuery.isLoading &&
          !query.isError &&
          filtered.length === 0 ? (
            <EmptyState
              icon={CircleCheck}
              title="All clear for now"
              description={
                filter === "completed"
                  ? "Complete a task and it will appear here."
                  : search.trim() || priorityFilter !== "all"
                    ? "No tasks match your current filters."
                    : selectedWorkspace?.name
                      ? `No assigned or previous tasks found in ${selectedWorkspace.name}.`
                      : "No assigned or previous tasks found in this view."
              }
            />
          ) : null}
        </View>
      </ScrollView>

      {/* Bottom Sheet for Task Sorting Options */}
      <Dialog open={sortSheetOpen} onOpenChange={setSortSheetOpen}>
        <DialogContent variant="sheet" className="gap-3 px-5 pt-3">
          <View className="mx-auto h-1 w-10 rounded-full bg-border" />
          <DialogHeader className="border-b border-border/70 pb-3 pr-10 text-left">
            <DialogTitle className="text-lg font-bold tracking-tight text-foreground">
              Sort tasks
            </DialogTitle>
            <Text className="text-xs text-muted-foreground">
              Choose how tasks are ordered within each group
            </Text>
          </DialogHeader>

          <SheetScrollView
            showsVerticalScrollIndicator={false}
            contentContainerClassName="gap-1.5 pb-2"
          >
            {SORT_OPTIONS.map((option) => {
              const selected = sortBy === option.key;
              return (
                <Pressable
                  key={option.key}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  onPress={() => {
                    LayoutAnimation.configureNext(
                      LayoutAnimation.Presets.easeInEaseOut,
                    );
                    setSortBy(option.key);
                    setSortSheetOpen(false);
                  }}
                  className={cn(
                    "flex-row items-center gap-3 rounded-2xl border px-3.5 py-3 active:bg-secondary/40",
                    selected
                      ? "border-primary/45 bg-pastel-info/45"
                      : "border-border/75 bg-card",
                  )}
                >
                  <View
                    className={cn(
                      "size-9 items-center justify-center rounded-xl",
                      selected ? "bg-brand-navy" : "bg-muted/70",
                    )}
                  >
                    <Icon
                      as={option.icon}
                      size={16}
                      className={
                        selected ? "text-white" : "text-muted-foreground"
                      }
                    />
                  </View>

                  <View className="min-w-0 flex-1 gap-0.5">
                    <Text
                      className={cn(
                        "text-sm",
                        selected
                          ? "font-bold text-primary"
                          : "font-semibold text-foreground",
                      )}
                    >
                      {option.label}
                    </Text>
                    <Text
                      numberOfLines={1}
                      className="text-micro text-muted-foreground"
                    >
                      {option.description}
                    </Text>
                  </View>

                  {selected ? (
                    <View className="size-6 items-center justify-center rounded-full bg-pastel-info">
                      <Icon as={Check} size={13} className="text-primary" />
                    </View>
                  ) : null}
                </Pressable>
              );
            })}
          </SheetScrollView>
        </DialogContent>
      </Dialog>

      <CreateTaskDialog
        floating
        defaultAssignSelf
        onCreated={(created) => {
          setCreatedBanner(created);
        }}
      />
    </View>
  );
}
