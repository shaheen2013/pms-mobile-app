import { router } from "expo-router";
import { useMemo, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  ChevronRight,
  CircleCheck,
  Clock,
  Clock3,
  Flame,
  FolderKanban,
  Kanban,
  Star,
  ChevronDown,
  Zap,
} from "lucide-react-native";
import { RefreshControl, ScrollView, View } from "react-native";
import { useMyTasks } from "@/lib/api/hooks/use-pms";
import type { MyTask } from "@/lib/api/types";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { DashboardSkeleton } from "@/components/ui/app-skeletons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";
import { Progress } from "@/components/ui/progress";
import { Separator } from "@/components/ui/separator";
import { Text } from "@/components/ui/text";
import { WorkspaceSwitcher } from "@/features/dashboard/components/workspace-switcher";
import { getApiErrorMessage } from "@/lib/api/config";

import {
  useBoards,
  useBoardsOverviewStats,
} from "@/lib/api/hooks/use-boards-blockers";
import {
  useBusinessUnitDashboard,
  useBusinessUnitProjects,
  useCurrentEmployee,
} from "@/lib/api/hooks/use-business-units";
import { useUnitPermissions } from "@/lib/api/hooks/use-permissions";
import { useUnitOverview } from "@/lib/api/hooks/use-unit-overview";
import { resolveUserProfile } from "@/lib/user-profile";
import { useAuthStore } from "@/store/use-auth-store";

const PRIORITY_RANK: Record<string, number> = {
  urgent: 0,
  high: 1,
  normal: 2,
  low: 3,
};

function isCompletedTask(task: MyTask): boolean {
  const status = (task.status_name ?? "").toLowerCase();
  return (
    status.includes("done") ||
    status.includes("complete") ||
    status.includes("closed")
  );
}

function isProjectActive(project: unknown): boolean {
  if (!project || typeof project !== "object") return false;
  const p = project as {
    active?: boolean | string | number | null;
    is_active?: boolean | string | number | null;
    status?: string | null;
  };

  if (typeof p.active === "boolean") return p.active;
  if (typeof p.is_active === "boolean") return p.is_active;
  if (p.active === 1 || p.active === "true") return true;
  if (p.active === 0 || p.active === "false") return false;
  if (p.is_active === 1 || p.is_active === "true") return true;
  if (p.is_active === 0 || p.is_active === "false") return false;

  if (typeof p.status === "string") {
    const st = p.status.trim().toLowerCase();
    if (st === "active" || st === "in_progress" || st === "open") return true;
    if (st === "inactive" || st === "archived" || st === "closed") return false;
  }

  return false;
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

    for (const idVal of [
      obj.id,
      obj.user_id,
      obj.employee_id,
      obj.member_id,
      obj.user?.id,
      obj.member?.id,
      obj.employee?.id,
    ]) {
      const num = Number(idVal);
      if (Number.isFinite(num) && num > 0 && self.ids.has(num)) {
        return true;
      }
    }

    for (const em of [
      obj.email,
      obj.user?.email,
      obj.member?.email,
      obj.employee?.email,
    ]) {
      if (typeof em === "string" && self.emails.has(em.trim().toLowerCase())) {
        return true;
      }
    }

    for (const nm of [
      obj.full_name,
      obj.name,
      obj.user?.full_name,
      obj.member?.full_name,
      obj.employee?.full_name,
    ]) {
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

function resolveTaskUnitId(task: MyTask): number {
  const raw = task as MyTask & {
    business_unit_id?: number | string | null;
    business_unit?: number | { id?: number | string } | null;
  };
  return Number(
    raw.unit_id ??
      raw.business_unit_id ??
      (typeof raw.business_unit === "object"
        ? raw.business_unit?.id
        : raw.business_unit),
  );
}

export default function DashboardScreen() {
  const [tasksExpanded, setTasksExpanded] = useState(false);

  const selectedWorkspace = useAuthStore((s) => s.selectedWorkspace);
  const storedUser = useAuthStore((s) => s.user);
  const email = useAuthStore((s) => s.email);
  const access = useAuthStore((s) => s.access);
  const { data: liveProfile } = useCurrentEmployee();
  const parsedUnitId = Number(selectedWorkspace.id);
  const unitId =
    Number.isFinite(parsedUnitId) && parsedUnitId > 0
      ? parsedUnitId
      : undefined;

  const dashboardQuery = useBusinessUnitDashboard(unitId);
  const unitOverviewQuery = useUnitOverview(unitId);
  const projectsQuery = useBusinessUnitProjects(unitId);
  const boardsQuery = useBoards(unitId);
  const boardStatsQuery = useBoardsOverviewStats(unitId);

  const myTasksQuery = useMyTasks();
  const { roleName, isSuperuser } = useUnitPermissions(unitId ?? 0);

  const dashboard = dashboardQuery.data;
  const unitOverview = unitOverviewQuery.data;
  const projects = projectsQuery.data ?? [];
  const isInitialLoading =
    (dashboardQuery.isLoading || projectsQuery.isLoading) && !dashboard;
  const isRefreshing =
    dashboardQuery.isRefetching ||
    unitOverviewQuery.isRefetching ||
    projectsQuery.isRefetching ||
    boardsQuery.isRefetching ||
    boardStatsQuery.isRefetching ||
    myTasksQuery.isRefetching;

  const { displayName, initials, roleLabel, avatarUri } = resolveUserProfile(
    liveProfile ?? storedUser,
    access,
    email,
  );
  const dynamicRoleLabel =
    (roleLabel !== "Team member" ? roleLabel : "") ||
    roleName?.trim() ||
    (isSuperuser ? "Superuser" : "") ||
    roleLabel;

  const selfIdentity = useMemo<SelfIdentity>(() => {
    const ids = new Set<number>();
    const emails = new Set<string>();
    const names = new Set<string>();

    const rawEmp = liveProfile as
      | (typeof liveProfile & {
          user_id?: number | string;
          user?: { id?: number | string; email?: string; full_name?: string };
        })
      | undefined;

    for (const idVal of [
      rawEmp?.id,
      rawEmp?.user_id,
      rawEmp?.user?.id,
      storedUser?.id,
    ]) {
      const num = Number(idVal);
      if (Number.isFinite(num) && num > 0) ids.add(num);
    }

    for (const em of [
      rawEmp?.email,
      rawEmp?.user?.email,
      storedUser?.email,
      email,
    ]) {
      if (typeof em === "string" && em.trim()) {
        emails.add(em.trim().toLowerCase());
      }
    }

    for (const nm of [
      rawEmp?.full_name,
      rawEmp?.user?.full_name,
      (storedUser as { full_name?: string; name?: string } | null)?.full_name,
      (storedUser as { name?: string } | null)?.name,
    ]) {
      if (typeof nm === "string" && nm.trim()) {
        names.add(nm.trim().toLowerCase());
      }
    }

    return { ids, emails, names };
  }, [email, liveProfile, storedUser]);

  const availableProjectIds = useMemo(() => {
    const ids = new Set<number>();
    for (const project of projects) {
      if (isUserAvailableInProject(project, selfIdentity)) {
        const pid = Number(project.id);
        if (Number.isFinite(pid) && pid > 0) {
          ids.add(pid);
        }
      }
    }
    return ids;
  }, [projects, selfIdentity]);

  // Check all database project sources for this workspace and include every active project
  const activeProjectsList = useMemo(() => {
    const seen = new Set<number>();
    const list: { id: number; title: string; active: boolean }[] = [];

    const rawDash = dashboard as
      | (typeof dashboard & {
          projects?: unknown[];
          active_projects?: unknown[];
        })
      | undefined;

    const candidateSources: unknown[][] = [
      Array.isArray(projects) ? projects : [],
      Array.isArray(rawDash?.projects) ? rawDash.projects : [],
      Array.isArray(rawDash?.active_projects) ? rawDash.active_projects : [],
      Array.isArray(dashboard?.recent_projects)
        ? dashboard.recent_projects
        : [],
    ];

    for (const source of candidateSources) {
      for (const item of source) {
        if (!item || typeof item !== "object") continue;
        const p = item as {
          id?: number | string;
          title?: string;
          name?: string;
        };
        const pid = Number(p.id);
        if (!Number.isFinite(pid) || pid <= 0 || seen.has(pid)) continue;
        if (!isProjectActive(p)) continue;

        seen.add(pid);
        const title =
          (typeof p.title === "string" && p.title.trim()) ||
          (typeof p.name === "string" && p.name.trim()) ||
          `Project #${pid}`;
        list.push({ id: pid, title, active: true });
      }
    }

    return list;
  }, [dashboard, projects]);

  function handleRefresh() {
    void dashboardQuery.refetch();
    void unitOverviewQuery.refetch();
    void projectsQuery.refetch();
    void boardsQuery.refetch();
    void boardStatsQuery.refetch();
    void myTasksQuery.refetch();
  }

  const rawCompletion = Number(dashboard?.tasks?.completion_rate ?? 0);
  const completionPct = Number.isFinite(rawCompletion)
    ? Math.min(100, Math.max(0, Math.round(rawCompletion)))
    : 0;

  // Only show accessible, assigned active tasks belonging to projects the user is still a member of in this workspace
  const priorityTasks = useMemo(() => {
    if (unitId && projectsQuery.isLoading && !projectsQuery.data) {
      return [];
    }

    const flat = myTasksQuery.data?.pages.flatMap((p) => p.results) ?? [];
    const seen = new Set<number>();
    const accessibleActive: MyTask[] = [];

    for (const task of flat) {
      if (seen.has(task.id)) continue;
      seen.add(task.id);

      if (isCompletedTask(task)) continue;

      const raw = task as MyTask & {
        is_accessible?: boolean;
        can_access?: boolean;
        is_removed?: boolean;
      };
      if (raw.is_removed === true) continue;
      if (raw.is_accessible === false || raw.can_access === false) continue;

      // 1. Scope strictly to the active workspace
      const taskUnitId = resolveTaskUnitId(task);
      if (
        unitId &&
        Number.isFinite(taskUnitId) &&
        taskUnitId > 0 &&
        taskUnitId !== unitId
      ) {
        continue;
      }

      // 2. Verify the user is still a member of that project
      const taskProjectId = resolveTaskProjectId(task);
      if (
        projectsQuery.isSuccess &&
        Number.isFinite(taskProjectId) &&
        taskProjectId > 0 &&
        !availableProjectIds.has(taskProjectId)
      ) {
        continue;
      }

      // 3. Verify the user is assigned to this task
      if (!isTaskAssignedToMe(task, selfIdentity)) {
        continue;
      }

      accessibleActive.push(task);
    }

    return accessibleActive
      .sort(
        (a, b) =>
          (PRIORITY_RANK[a.priority] ?? 9) - (PRIORITY_RANK[b.priority] ?? 9),
      )
      .slice(0, 3);
  }, [
    availableProjectIds,
    myTasksQuery.data?.pages,
    projectsQuery.data,
    projectsQuery.isLoading,
    projectsQuery.isSuccess,
    selfIdentity,
    unitId,
  ]);

  const overdueCount =
    unitOverview?.cards?.overdue_tasks?.total ??
    dashboard?.tasks?.overdue ??
    boardStatsQuery.data?.overdue ??
    boardStatsQuery.data?.overdue_tasks ??
    0;
  const urgentCount = dashboard?.tasks?.by_priority?.urgent ?? 0;
  const atRiskMilestoneCount =
    unitOverview?.cards?.at_risk_milestones?.total ?? 0;
  const pendingReviewEntries =
    unitOverview?.cards?.pending_approval?.entries ?? 0;
  const attentionParts = [
    overdueCount > 0 ? `${overdueCount} overdue` : null,
    urgentCount > 0 ? `${urgentCount} urgent` : null,
    atRiskMilestoneCount > 0 ? `${atRiskMilestoneCount} at risk` : null,
  ].filter(Boolean);
  if (attentionParts.length === 0 && pendingReviewEntries > 0) {
    attentionParts.push(`${pendingReviewEntries} pending review`);
  }
  const hasAttentionItems = attentionParts.length > 0;
  const attentionInitialTab =
    overdueCount > 0 ? "overdue" : urgentCount > 0 ? "urgent" : "alerts";

  return (
    <View nativeID="tab-panel-home" className="flex-1 bg-background">
      <ScrollView
        className="flex-1 bg-background"
        contentContainerClassName="gap-4 px-5 pb-5 pt-5"
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={isRefreshing} onRefresh={handleRefresh} />
        }
      >
        {/* 1. Unified Workspace & Profile Card */}
        <Card className="gap-0 overflow-hidden rounded-2xl border-border/70 bg-card py-0 shadow-none">
          <WorkspaceSwitcher
            memberCount={dashboard?.total_active_unit_members}
          />

          <Separator className="bg-border/60" />

          <CardContent className="flex-row items-center gap-3.5 p-4">
            <Avatar
              alt={displayName}
              className="size-12 border-0 bg-pastel-info"
            >
              {avatarUri ? <AvatarImage source={{ uri: avatarUri }} /> : null}
              <AvatarFallback className="bg-pastel-info">
                <Text className="text-base font-bold text-primary">
                  {initials}
                </Text>
              </AvatarFallback>
            </Avatar>

            <View className="min-w-0 flex-1 gap-0.5">
              <Text
                role="heading"
                aria-level={1}
                className="text-lg font-bold tracking-tight text-foreground"
                numberOfLines={1}
              >
                {displayName}
              </Text>
              <Text
                className="text-xs text-muted-foreground"
                numberOfLines={1}
              >
                {dynamicRoleLabel}
              </Text>
            </View>
          </CardContent>
        </Card>

        {/* Error Banner */}
        {dashboardQuery.isError && !dashboard ? (
          <Card className="rounded-2xl border-destructive/30 bg-destructive/5 py-0 shadow-none">
            <CardContent className="gap-3 p-4">
              <View className="flex-row items-center gap-2.5">
                <Icon as={AlertCircle} size={18} className="text-destructive" />
                <Text className="flex-1 text-sm font-medium text-destructive">
                  {getApiErrorMessage(
                    dashboardQuery.error,
                    "Unable to load workspace dashboard.",
                  )}
                </Text>
              </View>
              <Button variant="outline" size="sm" onPress={handleRefresh}>
                <Text>Retry</Text>
              </Button>
            </CardContent>
          </Card>
        ) : null}

        {isInitialLoading ? (
          <DashboardSkeleton />
        ) : (
          <View className="gap-4">
            {/* 2. High-Priority Action Banner */}
            {hasAttentionItems ? (
              <Card className="rounded-2xl border-destructive/8 bg-destructive/4 py-0 shadow-none">
                <Button
                  variant="ghost"
                  className="h-auto flex-row items-center justify-between gap-3 rounded-2xl p-3.5 sm:h-auto"
                  onPress={() =>
                    router.push({
                      pathname: "/attention",
                      params: { tab: attentionInitialTab },
                    })
                  }
                >
                  <View className="flex-1 flex-row items-center gap-3">
                    <View className="size-9 items-center justify-center rounded-xl bg-destructive/9">
                      <Icon as={Flame} size={18} className="text-destructive" />
                    </View>
                    <View className="min-w-0 flex-1 gap-0.5">
                      <Text className="text-sm font-bold text-foreground">
                        Attention
                      </Text>
                      <Text
                        className="text-xs font-medium text-destructive"
                        numberOfLines={1}
                      >
                        {attentionParts.join(" · ")}
                      </Text>
                    </View>
                  </View>
                  <View className="flex-row items-center gap-1 rounded-full bg-destructive/0 px-0 py-0">
                    <Icon
                      as={ChevronRight}
                      size={18}
                      className="text-destructive"
                    />
                  </View>
                </Button>
              </Card>
            ) : null}

            {/* 3. Single-Row Deduplicated Quick Tools */}
            <View className="flex-row gap-2.5">
              <Button
                variant="outline"
                className="h-10 flex-1 justify-center gap-1.5 rounded-xl px-2.5 shadow-none sm:h-10"
                onPress={() => router.push("/blockers")}
              >
                <Icon as={AlertTriangle} size={15} className="text-warning" />
                <Text className="text-xs font-semibold" numberOfLines={1}>
                  Blockers
                </Text>
              </Button>
              <Button
                variant="outline"
                className="h-10 flex-1 justify-center gap-1.5 rounded-xl px-2.5 shadow-none sm:h-10"
                onPress={() => router.push("/hours")}
              >
                <Icon as={Clock} size={15} className="text-warning" />
                <Text className="text-xs font-semibold" numberOfLines={1}>
                  Hours
                </Text>
              </Button>
              <Button
                variant="outline"
                className="h-10 flex-1 justify-center gap-1.5 rounded-xl px-2.5 shadow-none sm:h-10"
                onPress={() => router.push("/favorites")}
              >
                <Icon as={Star} size={15} className="text-warning" />
                <Text className="text-xs font-semibold" numberOfLines={1}>
                  Favorites
                </Text>
              </Button>
            </View>

            {/* Expandable My Tasks Today Section (Collapsed by Default) */}
            <Card className="gap-0 overflow-hidden rounded-2xl border-border/70 py-0 shadow-none">
              <Button
                variant="ghost"
                className="h-auto flex-row items-center justify-between rounded-none px-4 py-3.5"
                onPress={() => setTasksExpanded((prev) => !prev)}
              >
                <View className="flex-row items-center gap-2.5">
                  <Text
                    role="heading"
                    aria-level={2}
                    className="text-base font-bold tracking-tight text-foreground"
                  >
                    My Tasks Today
                  </Text>
                </View>

                <View className="flex-row items-center gap-1">
                  <Text className="text-xs font-medium text-muted-foreground">
                    {tasksExpanded ? "Hide" : "Show"}
                  </Text>
                  <Icon
                    as={ChevronDown}
                    size={16}
                    className={`text-muted-foreground ${tasksExpanded ? "rotate-180" : ""}`}
                  />
                </View>
              </Button>

              {tasksExpanded ? (
                <View>
                  <Separator className="bg-border/60" />

                  {priorityTasks.length > 0 ? (
                    <View>
                      {priorityTasks.map((task, idx) => {
                        const isUrgent = task.priority === "urgent";
                        const isHigh = task.priority === "high";
                        const barColor = isUrgent
                          ? "bg-destructive"
                          : isHigh
                            ? "bg-warning"
                            : "bg-primary/40";

                        return (
                          <View key={task.id}>
                            {idx > 0 ? (
                              <Separator className="mx-4 w-auto" />
                            ) : null}
                            <Button
                              variant="ghost"
                              className="h-auto justify-start gap-3 rounded-none px-4 py-3.5"
                              onPress={() =>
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
                              }
                            >
                              <View
                                className={`h-8 w-1 rounded-full ${barColor}`}
                              />

                              <View className="flex-1 gap-1">
                                <Text
                                  className="text-sm font-semibold text-foreground"
                                  numberOfLines={1}
                                >
                                  {task.title}
                                </Text>

                                <View className="flex-row items-center gap-2">
                                  <Text
                                    className="flex-1 text-xs text-muted-foreground"
                                    numberOfLines={1}
                                  >
                                    {task.sprint_name}
                                  </Text>

                                  <Text className="text-xs font-medium text-muted-foreground">
                                    {task.due_date
                                      ? `Due ${task.due_date}`
                                      : task.status_name}
                                  </Text>
                                </View>
                              </View>

                              <Icon
                                as={ChevronRight}
                                size={16}
                                className="text-muted-foreground"
                              />
                            </Button>
                          </View>
                        );
                      })}

                      <Separator className="bg-border/60" />

                      <Button
                        variant="ghost"
                        className="h-auto rounded-none py-2.5"
                        onPress={() => router.push("/my-work")}
                      >
                        <Text className="text-xs font-semibold text-primary">
                          See all tasks
                        </Text>
                      </Button>
                    </View>
                  ) : (
                    <View>
                      <CardContent className="flex-row items-center gap-3 p-4">
                        <Icon
                          as={CircleCheck}
                          size={18}
                          className="text-success"
                        />
                        <Text className="flex-1 text-xs font-medium text-muted-foreground">
                          {myTasksQuery.isLoading || projectsQuery.isLoading
                            ? "Loading your tasks..."
                            : "All caught up! No active tasks in your projects."}
                        </Text>
                      </CardContent>

                      {!myTasksQuery.isLoading && !projectsQuery.isLoading ? (
                        <>
                          <Separator className="bg-border/60" />
                          <Button
                            variant="ghost"
                            className="h-auto rounded-none py-2.5"
                            onPress={() => router.push("/my-work")}
                          >
                            <Text className="text-xs font-semibold text-primary">
                              See all in My Work
                            </Text>
                          </Button>
                        </>
                      ) : null}
                    </View>
                  )}
                </View>
              ) : null}
            </Card>

            {/* 4. Task Progress & Time Summary */}
            {dashboard ? (
              <Card className="rounded-2xl border-border/70 py-0 shadow-none">
                <CardContent className="gap-3 p-4">
                  <View className="flex-row items-center justify-between">
                    <View className="gap-0.5">
                      <Text className="text-sm font-semibold">
                        Overall Progress
                      </Text>
                      <Text className="text-xs text-muted-foreground">
                        {dashboard.tasks.done + dashboard.tasks.closed} of{" "}
                        {dashboard.tasks.total} tasks completed
                      </Text>
                    </View>
                    <Badge
                      variant="secondary"
                      className="border-0 bg-primary/10 px-2.5 py-1"
                    >
                      <Text className="text-xs font-bold text-primary">
                        {completionPct}%
                      </Text>
                    </Badge>
                  </View>

                  <Progress value={completionPct} />

                  <View className="flex-row items-center justify-between pt-0.5">
                    <Badge
                      variant="secondary"
                      className="border-0 bg-muted px-2 py-0.5"
                    >
                      <Text className="text-caption font-medium text-muted-foreground">
                        Todo {dashboard.tasks.not_started}
                      </Text>
                    </Badge>

                    <View className="flex-row items-center gap-1">
                      <Icon
                        as={Clock3}
                        size={13}
                        className="text-muted-foreground"
                      />
                      <Text className="text-xs font-medium text-muted-foreground">
                        {(Number.isFinite(Number(dashboard.time?.logged_hours))
                          ? Number(dashboard.time.logged_hours)
                          : 0
                        ).toFixed(1)}
                        h /{" "}
                        {(Number.isFinite(
                          Number(dashboard.time?.estimated_hours),
                        )
                          ? Number(dashboard.time.estimated_hours)
                          : 0
                        ).toFixed(1)}
                        h logged
                      </Text>
                    </View>
                  </View>
                </CardContent>
              </Card>
            ) : null}

            {/* 5. Workspace Overview Grid */}
            <View className="gap-2.5">
              <Text
                role="heading"
                aria-level={2}
                className="text-base font-bold tracking-tight"
              >
                Workspace Overview
              </Text>

              <View className="gap-2.5">
                <View className="flex-row gap-2.5">
                  <Card className="flex-1 rounded-2xl border border-success/20 bg-success/7 py-0 shadow-none">
                    <Button
                      variant="ghost"
                      className="h-auto flex-col items-start gap-2 rounded-2xl p-3.5 sm:h-auto"
                      accessibilityLabel="Open in progress workspace tasks"
                      onPress={() =>
                        router.push({
                          pathname: "/tasks",
                          params: { tab: "in_progress" },
                        })
                      }
                    >
                      <View className="w-full flex-row items-center justify-between">
                        <View className="size-8 items-center justify-center rounded-xl bg-success/15">
                          <Icon
                            as={CircleCheck}
                            size={17}
                            className="text-success"
                          />
                        </View>
                        <Icon
                          as={ChevronRight}
                          size={15}
                          className="text-muted-foreground"
                        />
                      </View>

                      <View className="gap-1">
                        <View className="flex-row items-baseline gap-1">
                          <Text className="text-2xl font-bold tracking-tight text-foreground">
                            {dashboard?.tasks.in_progress ?? 0}
                          </Text>
                          <Text className="text-sm font-medium text-muted-foreground">
                            / {dashboard?.tasks.total ?? 0}
                          </Text>
                        </View>
                        <Text className="text-xs font-medium text-muted-foreground">
                          In Progress
                        </Text>
                      </View>
                    </Button>
                  </Card>

                  <Card className="flex-1 rounded-2xl border border-planning/20 bg-pastel-planning/60 py-0 shadow-none">
                    <Button
                      variant="ghost"
                      className="h-auto flex-col items-start gap-2 rounded-2xl p-3.5 sm:h-auto"
                      accessibilityLabel="Open running sprints"
                      onPress={() =>
                        router.push({
                          pathname: "/sprints",
                          params: { tab: "running" },
                        })
                      }
                    >
                      <View className="w-full flex-row items-center justify-between">
                        <View className="size-8 items-center justify-center rounded-xl bg-planning/15">
                          <Icon
                            as={Zap}
                            size={17}
                            className="text-planning"
                          />
                        </View>
                        <View className="flex-row items-center gap-1.5">
                          {dashboard && dashboard.total_running_sprints > 0 ? (
                            <Badge
                              variant="secondary"
                              className="border-0 bg-planning/15 px-2 py-0.5"
                            >
                              <Text className="text-micro font-semibold text-planning">
                                Live
                              </Text>
                            </Badge>
                          ) : null}
                          <Icon
                            as={ChevronRight}
                            size={15}
                            className="text-muted-foreground"
                          />
                        </View>
                      </View>

                      <View className="gap-1">
                        <View className="flex-row items-baseline gap-1">
                          <Text className="text-2xl font-bold tracking-tight text-foreground">
                            {dashboard?.total_running_sprints ?? 0}
                          </Text>
                          <Text className="text-sm font-medium text-muted-foreground">
                            / {dashboard?.total_sprints ?? 0}
                          </Text>
                        </View>
                        <Text className="text-xs font-medium text-muted-foreground">
                          Running Sprints
                        </Text>
                      </View>
                    </Button>
                  </Card>
                </View>

                <View className="flex-row gap-2.5">
                  <Card className="flex-1 rounded-2xl border border-primary/15 bg-primary/6 py-0 shadow-none">
                    <Button
                      variant="ghost"
                      className="h-auto flex-col items-start gap-2 rounded-2xl p-3.5 sm:h-auto"
                      onPress={() => router.push("/projects")}
                    >
                      <View className="w-full flex-row items-center justify-between">
                        <View className="size-8 items-center justify-center rounded-xl bg-primary/12">
                          <Icon
                            as={FolderKanban}
                            size={17}
                            className="text-primary"
                          />
                        </View>
                        <Icon
                          as={ChevronRight}
                          size={15}
                          className="text-muted-foreground"
                        />
                      </View>

                      <View className="gap-1">
                        <View className="flex-row items-baseline gap-1">
                          <Text className="text-2xl font-bold tracking-tight text-foreground">
                            {dashboard
                              ? dashboard.total_active_projects
                              : projects.length}
                          </Text>
                          <Text className="text-sm font-medium text-muted-foreground">
                            / {dashboard?.total_projects ?? projects.length}
                          </Text>
                        </View>
                        <Text className="text-xs font-medium text-muted-foreground">
                          Active Projects
                        </Text>
                      </View>
                    </Button>
                  </Card>

                  <Card className="flex-1 rounded-2xl border border-warning/20 bg-warning/7 py-0 shadow-none">
                    <Button
                      variant="ghost"
                      className="h-auto flex-col items-start gap-2 rounded-2xl p-3.5 sm:h-auto"
                      accessibilityLabel="Open boards"
                      onPress={() => router.push("/boards")}
                    >
                      <View className="w-full flex-row items-center justify-between">
                        <View className="size-8 items-center justify-center rounded-xl bg-warning/15">
                          <Icon
                            as={Kanban}
                            size={17}
                            className="text-warning"
                          />
                        </View>
                        <Icon
                          as={ChevronRight}
                          size={15}
                          className="text-muted-foreground"
                        />
                      </View>

                      <View className="gap-1">
                        <View className="flex-row items-baseline gap-1">
                          <Text className="text-2xl font-bold tracking-tight text-foreground">
                            {boardStatsQuery.data?.open_tasks ?? "-"}
                          </Text>
                          <Text className="text-sm font-medium text-muted-foreground">
                            open
                          </Text>
                        </View>
                        <Text className="text-xs font-medium text-muted-foreground">
                          of{" "}
                          {boardsQuery.data?.length ??
                            (boardsQuery.isLoading ? "..." : "-")}{" "}
                          {boardsQuery.data?.length === 1 ? "Board" : "Boards"}
                        </Text>
                      </View>
                    </Button>
                  </Card>
                </View>
              </View>
            </View>
          </View>
        )}

        {/* 6. All Active Projects List */}
        <View className="gap-2">
          <View className="flex-row items-center justify-between">
            <View className="flex-row items-center gap-2">
              <Text
                role="heading"
                aria-level={2}
                className="text-base font-bold tracking-tight"
              >
                Active Projects
              </Text>
              {activeProjectsList.length > 0 ? (
                <View className="min-w-5 items-center justify-center overflow-hidden rounded-[999px] bg-pastel-info px-2 py-0.5">
                  <Text className="text-micro font-bold leading-none text-primary">
                    {activeProjectsList.length}
                  </Text>
                </View>
              ) : null}
            </View>
            <Button
              variant="link"
              className="h-8 px-0"
              onPress={() => router.push("/projects")}
            >
              <Text className="text-xs font-semibold text-primary">
                See all
              </Text>
            </Button>
          </View>

          {activeProjectsList.length > 0 ? (
            <Card className="gap-0 rounded-2xl border-border/70 py-0 shadow-none">
              {activeProjectsList.map((project, idx) => (
                <View key={project.id}>
                  {idx > 0 ? <Separator className="mx-4 w-auto" /> : null}
                  <Button
                    variant="ghost"
                    className="h-auto min-h-[54px] justify-start gap-3 rounded-xl px-4 py-2.5"
                    onPress={() => router.push(`/projects/${project.id}`)}
                  >
                    <View className="size-9 items-center justify-center rounded-xl bg-primary/10">
                      <Icon
                        as={FolderKanban}
                        size={17}
                        className="text-primary"
                      />
                    </View>
                    <Text
                      className="flex-1 text-sm font-semibold"
                      numberOfLines={1}
                    >
                      {project.title}
                    </Text>
                    <Badge
                      variant="secondary"
                      className="border-0 bg-success/12 px-2 py-0.5"
                    >
                      <Text className="text-caption font-semibold text-success">
                        Active
                      </Text>
                    </Badge>
                    <Icon
                      as={ChevronRight}
                      size={16}
                      className="text-muted-foreground"
                    />
                  </Button>
                </View>
              ))}
            </Card>
          ) : (
            <Card className="rounded-2xl border-border/70 py-0 shadow-none">
              <CardContent className="p-4">
                <Text className="text-xs text-muted-foreground">
                  {dashboardQuery.isLoading || projectsQuery.isLoading
                    ? "Loading active projects..."
                    : "No active projects found in this workspace."}
                </Text>
              </CardContent>
            </Card>
          )}
        </View>
      </ScrollView>
    </View>
  );
}
