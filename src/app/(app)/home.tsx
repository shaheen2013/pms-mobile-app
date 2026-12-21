import { router } from "expo-router";
import { useState } from "react";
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



export default function DashboardScreen() {
  const [tasksExpanded, setTasksExpanded] = useState(false);

  const selectedWorkspace = useAuthStore((s) => s.selectedWorkspace);
  const storedUser = useAuthStore((s) => s.user);
  const email = useAuthStore((s) => s.email);
  const access = useAuthStore((s) => s.access);
  const { data: liveProfile } = useCurrentEmployee();
  const parsedUnitId = Number(selectedWorkspace.id);
  const unitId =
    Number.isFinite(parsedUnitId) && parsedUnitId > 0 ? parsedUnitId : undefined;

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
    (roleLabel !== "Team member" ? roleLabel : "") || roleName?.trim() || (isSuperuser ? "Superuser" : "") || roleLabel;

  const recentProjects =
    dashboard?.recent_projects && dashboard.recent_projects.length > 0
      ? dashboard.recent_projects.slice(0, 4)
      : projects.slice(0, 4).map((p) => ({
          id: p.id,
          title: p.title,
          active: p.active,
          created_at: "",
        }));

  function handleRefresh() {
    void dashboardQuery.refetch();
    void unitOverviewQuery.refetch();
    void projectsQuery.refetch();
    void boardsQuery.refetch();
    void boardStatsQuery.refetch();
    void myTasksQuery.refetch();
  }

  const completionPct = dashboard
    ? Math.min(100, Math.max(0, Math.round(dashboard.tasks.completion_rate)))
    : 0;

  const allMyTasks = myTasksQuery.data?.pages.flatMap((p) => p.results) ?? [];
  const activeMyTasks = allMyTasks.filter((t) => !isCompletedTask(t));
  const workspaceMyTasks = unitId
    ? activeMyTasks.filter((t) => t.unit_id === unitId)
    : activeMyTasks;
  const priorityTasks = (
    workspaceMyTasks.length > 0 ? workspaceMyTasks : activeMyTasks
  )
    .slice()
    .sort(
      (a, b) =>
        (PRIORITY_RANK[a.priority] ?? 9) - (PRIORITY_RANK[b.priority] ?? 9),
    )
    .slice(0, 3);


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
    overdueCount > 0
      ? "overdue"
      : urgentCount > 0
        ? "urgent"
        : "alerts";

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
        <Card className="overflow-hidden rounded-2xl border-border/70 bg-card py-0 gap-0 shadow-none">
          {/* Top Half: Workspace Name, Member Count & Switch Action */}
          <WorkspaceSwitcher memberCount={dashboard?.total_active_unit_members} />

          <Separator className="bg-border/60" />

          {/* Bottom Half: Avatar, Full Name & Role */}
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


        {/* 1. Compact Context Header (Workspace + Borderless Greeting) */}
        {/* <View className="gap-3.5">
          <WorkspaceSwitcher />

          <View className="flex-row items-center gap-3 px-0.5">
            <Avatar
              alt={displayName}
              className="size-11 border border-border bg-pastel-info"
            >
              {avatarUri ? <AvatarImage source={{ uri: avatarUri }} /> : null}
              <AvatarFallback className="bg-pastel-info">
                <Text className="text-sm font-bold text-primary">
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
                {dynamicRoleLabel} · {selectedWorkspace.name}
                {dashboard
                  ? ` · ${dashboard.total_active_unit_members} members`
                  : ""}
              </Text>
            </View>
          </View>
        </View> */}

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
            {/* 2. High-Priority Action Banner (Surfaces Overdue & Urgent Tasks First) */}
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

            {/* 3. Single-Row Deduplicated Quick Tools (Blockers, Hours, Favorites) */}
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
  {/* Tappable Header Bar */}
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
      {/* <Badge
        variant="secondary"
        className="border-0 bg-primary/10 px-2 py-0.5"
      >
        <Text className="text-caption font-semibold text-primary">
          {priorityTasks.length}
        </Text>
      </Badge> */}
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

  {/* Expandable Task List */}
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
                {idx > 0 ? <Separator className="mx-4 w-auto" /> : null}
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
                  {/* Slim Left Priority Bar */}
                  <View className={`h-8 w-1 rounded-full ${barColor}`} />

                  {/* Task Title + Sprint & Status/Due Date */}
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
                        {task.due_date ? `Due ${task.due_date}` : task.status_name}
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

          {/* Footer Link to Full My Work Page */}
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
        <CardContent className="flex-row items-center gap-3 p-4">
          <Icon as={CircleCheck} size={18} className="text-success" />
          <Text className="text-xs font-medium text-muted-foreground">
            {myTasksQuery.isLoading
              ? "Loading your tasks..."
              : "All caught up! No active tasks assigned."}
          </Text>
        </CardContent>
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
                        {dashboard.time.logged_hours.toFixed(1)}h /{" "}
                        {dashboard.time.estimated_hours.toFixed(1)}h logged
                      </Text>
                    </View>
                  </View>
                </CardContent>
              </Card>
            ) : null}

            {/* 5. Workspace Overview Grid (Consistent Interactive Affordances) */}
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
                            {dashboard ? dashboard.total_active_projects : projects.length}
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
                          {boardsQuery.data?.length ?? (boardsQuery.isLoading ? "..." : "-")}{" "}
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

        {/* 6. Scannable Recent Projects List */}
        <View className="gap-2">
          <View className="flex-row items-center justify-between">
            <Text
              role="heading"
              aria-level={2}
              className="text-base font-bold tracking-tight"
            >
              Recent Projects
            </Text>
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

          {recentProjects.length > 0 ? (
            <Card className="gap-0 rounded-2xl border-border/70 py-0 shadow-none">
              {recentProjects.map((project, idx) => (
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
                      className={
                        project.active
                          ? "border-0 bg-success/12 px-2 py-0.5"
                          : "border-0 bg-muted px-2 py-0.5"
                      }
                    >
                      <Text
                        className={
                          project.active
                            ? "text-caption font-semibold text-success"
                            : "text-caption font-medium text-muted-foreground"
                        }
                      >
                        {project.active ? "Active" : "Inactive"}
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
                    ? "Loading projects..."
                    : "No projects found in this workspace."}
                </Text>
              </CardContent>
            </Card>
          )}
        </View>
      </ScrollView>
    </View>
  );
}
