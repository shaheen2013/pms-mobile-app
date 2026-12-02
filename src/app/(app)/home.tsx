import { router } from "expo-router";
import {
  AlertCircle,
  ChevronRight,
  CircleCheck,
  Clock3,
  Flag,
  FolderKanban,
  Zap,
} from "lucide-react-native";
import { RefreshControl, ScrollView, View } from "react-native";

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
  useBusinessUnitDashboard,
  useBusinessUnitProjects,
} from "@/lib/api/hooks/use-business-units";
import { useAuthStore } from "@/store/use-auth-store";

export default function DashboardScreen() {
  const selectedWorkspace = useAuthStore((s) => s.selectedWorkspace);
  const user = useAuthStore((s) => s.user);
  const parsedUnitId = Number(selectedWorkspace.id);
  const unitId =
    Number.isFinite(parsedUnitId) && parsedUnitId > 0 ? parsedUnitId : undefined;

  const dashboardQuery = useBusinessUnitDashboard(unitId);
  const projectsQuery = useBusinessUnitProjects(unitId);

  const dashboard = dashboardQuery.data;
  const projects = projectsQuery.data ?? [];
  const isRefreshing =
    dashboardQuery.isRefetching || projectsQuery.isRefetching;

  const firstName =
    (typeof user?.full_name === "string" && user.full_name.trim().split(" ")[0]) ||
    (typeof user?.name === "string" && user.name.trim().split(" ")[0]) ||
    "";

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
    void projectsQuery.refetch();
  }

  return (
    <View nativeID="tab-panel-home" className="flex-1 bg-background">
      <ScrollView
        className="flex-1 bg-background"
        contentContainerClassName="gap-5 px-5 pb-24 pt-4"
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={isRefreshing} onRefresh={handleRefresh} />
        }
      >
        <WorkspaceSwitcher />

        <View className="gap-1">
          <Text
            role="heading"
            aria-level={1}
            className="text-[23px] font-bold tracking-tight"
          >
            {firstName ? `Welcome back, ${firstName}` : "Workspace Overview"}
          </Text>
          <Text className="text-xs text-muted-foreground">
            Live metrics for {selectedWorkspace.name}
          </Text>
        </View>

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

        <View className="gap-3">
          <View className="flex-row gap-3">
            <Card className="flex-1 rounded-xl border-0 bg-primary/8 py-0 shadow-none">
              <Button
                variant="ghost"
                className="h-20 justify-start gap-3 rounded-xl px-3 sm:h-20"
                onPress={() => router.push("/projects")}
              >
                <View className="size-10 items-center justify-center rounded-xl bg-primary/12">
                  <Icon as={FolderKanban} size={22} className="text-primary" />
                </View>
                <View className="flex-1 gap-0.5">
                  <Text className="text-sm font-semibold">Projects</Text>
                  <Text className="text-xs text-muted-foreground">
                    {dashboard
                      ? `${dashboard.total_active_projects} active · ${dashboard.total_projects} total`
                      : `${projects.length} projects`}
                  </Text>
                </View>
              </Button>
            </Card>

            <Card className="flex-1 rounded-xl border-0 bg-warning/8 py-0 shadow-none">
              <Button
                variant="ghost"
                className="h-20 justify-start gap-3 rounded-xl px-3 sm:h-20"
                onPress={() => router.push("/milestones")}
              >
                <View className="size-10 items-center justify-center rounded-xl bg-warning/15">
                  <Icon as={Flag} size={22} className="text-warning" />
                </View>
                <View className="flex-1 gap-0.5">
                  <Text className="text-sm font-semibold">Milestones</Text>
                  <Text className="text-xs text-muted-foreground">
                    {dashboard
                      ? `${dashboard.total_active_milestones} active · ${dashboard.total_overdue_milestones} overdue`
                      : "Loading..."}
                  </Text>
                </View>
              </Button>
            </Card>
          </View>

          <View className="flex-row gap-3">
            <Card className="flex-1 rounded-xl border-0 bg-success/8 py-0 shadow-none">
              <Button
                variant="ghost"
                className="h-20 justify-start gap-3 rounded-xl px-3 sm:h-20"
                onPress={() => router.push("/my-work")}
              >
                <View className="size-10 items-center justify-center rounded-xl bg-success/15">
                  <Icon as={CircleCheck} size={22} className="text-success" />
                </View>
                <View className="flex-1 gap-0.5">
                  <Text className="text-sm font-semibold">Tasks</Text>
                  <Text className="text-xs text-muted-foreground">
                    {dashboard
                      ? `${dashboard.tasks.in_progress} active · ${dashboard.tasks.overdue} overdue`
                      : "Loading..."}
                  </Text>
                </View>
              </Button>
            </Card>

            <Card className="flex-1 rounded-xl border-0 bg-indigo-500/8 py-0 shadow-none">
              <View className="h-20 flex-row items-center gap-3 px-3">
                <View className="size-10 items-center justify-center rounded-xl bg-indigo-500/12">
                  <Icon
                    as={Zap}
                    size={22}
                    className="text-indigo-600 dark:text-indigo-400"
                  />
                </View>
                <View className="flex-1 gap-0.5">
                  <Text className="text-sm font-semibold">Sprints</Text>
                  <Text className="text-xs text-muted-foreground">
                    {dashboard
                      ? `${dashboard.total_running_sprints} running · ${dashboard.total_sprints} total`
                      : "Loading..."}
                  </Text>
                </View>
              </View>
            </Card>
          </View>
        </View>

        {dashboard ? (
          <Card className="rounded-2xl py-0 shadow-none">
            <CardContent className="gap-3.5 p-4">
              <View className="flex-row items-center justify-between">
                <Text className="text-sm font-semibold">Task Completion</Text>
                <Badge variant="secondary" className="border-0 bg-primary/10">
                  <Text className="text-xs font-semibold text-primary">
                    {Math.round(dashboard.tasks.completion_rate)}%
                  </Text>
                </Badge>
              </View>
              <Progress
                value={Math.min(100, Math.max(0, dashboard.tasks.completion_rate))}
              />
              <View className="flex-row items-center justify-between">
                <Text className="text-xs text-muted-foreground">
                  {dashboard.tasks.done + dashboard.tasks.closed} of{" "}
                  {dashboard.tasks.total} completed
                </Text>
                <View className="flex-row items-center gap-1.5">
                  <Icon as={Clock3} size={13} className="text-muted-foreground" />
                  <Text className="text-xs text-muted-foreground">
                    {dashboard.time.logged_hours}h / {dashboard.time.estimated_hours}h
                  </Text>
                </View>
              </View>
            </CardContent>
          </Card>
        ) : null}

        <View className="gap-2">
          <View className="flex-row items-center justify-between">
            <Text
              role="heading"
              aria-level={2}
              className="text-sm font-semibold"
            >
              Recent Projects
            </Text>
            <Button
              variant="link"
              className="h-8 px-0"
              onPress={() => router.push("/projects")}
            >
              <Text className="text-xs font-semibold">See all</Text>
            </Button>
          </View>

          {recentProjects.length > 0 ? (
            <Card className="gap-0 rounded-2xl py-0 shadow-none">
              {recentProjects.map((project, idx) => (
                <View key={project.id}>
                  {idx > 0 ? <Separator className="mx-4 w-auto" /> : null}
                  <Button
                    variant="ghost"
                    className="h-auto min-h-16 justify-start gap-3 rounded-xl px-4 py-3"
                    onPress={() => router.push(`/projects/${project.id}`)}
                  >
                    <View className="size-9 items-center justify-center rounded-lg bg-primary/10">
                      <Icon as={FolderKanban} size={18} className="text-primary" />
                    </View>
                    <View className="flex-1 gap-0.5">
                      <Text className="text-sm font-semibold" numberOfLines={1}>
                        {project.title}
                      </Text>
                      <Text className="text-xs text-muted-foreground">
                        {project.active ? "Active project" : "Inactive"}
                      </Text>
                    </View>
                    <Icon
                      as={ChevronRight}
                      size={17}
                      className="text-muted-foreground"
                    />
                  </Button>
                </View>
              ))}
            </Card>
          ) : (
            <Card className="rounded-2xl py-0 shadow-none">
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
