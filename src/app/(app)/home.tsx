import { router } from "expo-router";
import {
  AlertCircle,
  AlertTriangle,
  ChevronRight,
  CircleCheck,
  Clock,
  Clock3,
  FolderKanban,
  Kanban,
  Star,
  Users,
  Zap,
} from "lucide-react-native";
import { Pressable, RefreshControl, ScrollView, View } from "react-native";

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
import {
  favoriteDisplayName,
  favoriteVisualMeta,
  resolveFavoriteHref,
} from "@/features/favorites/favorite-helpers";
import { getApiErrorMessage } from "@/lib/api/config";
import { useBoards, useBoardsOverviewStats } from "@/lib/api/hooks/use-boards-blockers";
import {
  useBusinessUnitDashboard,
  useBusinessUnitProjects,
  useCurrentEmployee,
} from "@/lib/api/hooks/use-business-units";
import { useFavorites } from "@/lib/api/hooks/use-search-favorites";
import { cn } from "@/lib/utils";
import { resolveUserProfile } from "@/lib/user-profile";
import { useAuthStore } from "@/store/use-auth-store";

export default function DashboardScreen() {
  const selectedWorkspace = useAuthStore((s) => s.selectedWorkspace);
  const storedUser = useAuthStore((s) => s.user);
  const email = useAuthStore((s) => s.email);
  const access = useAuthStore((s) => s.access);
  const { data: liveProfile } = useCurrentEmployee();
  const parsedUnitId = Number(selectedWorkspace.id);
  const unitId =
    Number.isFinite(parsedUnitId) && parsedUnitId > 0 ? parsedUnitId : undefined;

  const dashboardQuery = useBusinessUnitDashboard(unitId);
  const projectsQuery = useBusinessUnitProjects(unitId);
  const boardsQuery = useBoards(unitId);
  const boardStatsQuery = useBoardsOverviewStats(unitId);
  const favoritesQuery = useFavorites("", Boolean(unitId));
  const pinnedFavorites =
    favoritesQuery.data?.pages.flatMap((page) => page.results).slice(0, 6) ??
    [];

  const dashboard = dashboardQuery.data;
  const projects = projectsQuery.data ?? [];
  const isInitialLoading =
    (dashboardQuery.isLoading || projectsQuery.isLoading) && !dashboard;
  const isRefreshing =
    dashboardQuery.isRefetching || projectsQuery.isRefetching || boardsQuery.isRefetching || boardStatsQuery.isRefetching;

  const { displayName, initials, roleLabel, avatarUri } = resolveUserProfile(
    liveProfile ?? storedUser,
    access,
    email,
  );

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
    void boardsQuery.refetch();
    void boardStatsQuery.refetch();
  }

  const completionPct = dashboard
    ? Math.min(100, Math.max(0, Math.round(dashboard.tasks.completion_rate)))
    : 0;

  return (
    <View nativeID="tab-panel-home" className="flex-1 bg-background">
      <ScrollView
        className="flex-1 bg-background"
        contentContainerClassName="gap-5 px-5 pb-24 pt-5"
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={isRefreshing} onRefresh={handleRefresh} />
        }
      >
        <WorkspaceSwitcher />

        <Card className="rounded-2xl border-border/70 py-0 shadow-none">
          <CardContent className="flex-row items-center gap-3.5 p-4">
            <Avatar
              alt={displayName}
              className="size-12 border border-border bg-pastel-info"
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
                className="text-xl font-bold tracking-tight text-foreground"
                numberOfLines={1}
              >
                {displayName}
              </Text>
              <Text
                className="text-xs text-muted-foreground"
                numberOfLines={1}
              >
                {roleLabel} · {selectedWorkspace.name}
              </Text>
            </View>
            {dashboard ? (
              <Badge
                variant="secondary"
                className="gap-1 border-0 bg-pastel-info px-2.5 py-1"
              >
                <Icon as={Users} size={13} className="text-primary" />
                <Text className="text-caption font-semibold text-primary">
                  {dashboard.total_active_unit_members}
                </Text>
              </Badge>
            ) : null}
          </CardContent>
        </Card>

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
          <View className="gap-3">
            <View className="flex-row gap-3">
              <Card className="flex-1 rounded-2xl border border-primary/15 bg-primary/6 py-0 shadow-none">
                <Button
                  variant="ghost"
                  className="h-auto flex-col items-start gap-2.5 rounded-2xl p-3.5 sm:h-auto"
                  onPress={() => router.push("/projects")}
                >
                  <View className="w-full flex-row items-center justify-between">
                    <View className="size-9 items-center justify-center rounded-xl bg-primary/12">
                      <Icon as={FolderKanban} size={19} className="text-primary" />
                    </View>
                    <Icon
                      as={ChevronRight}
                      size={15}
                      className="text-muted-foreground"
                    />
                  </View>
                  <View className="gap-0.5">
                    <Text className="text-xl font-bold tracking-tight">
                      {dashboard ? dashboard.total_active_projects : projects.length}
                    </Text>
                    <Text className="text-xs font-medium text-muted-foreground">
                      Active Projects · {dashboard?.total_projects ?? projects.length} total
                    </Text>
                  </View>
                </Button>
              </Card>

              <Card className="flex-1 rounded-2xl border border-warning/20 bg-warning/7 py-0 shadow-none">
                <Button
                  variant="ghost"
                  className="h-auto flex-col items-start gap-2.5 rounded-2xl p-3.5 sm:h-auto"
                  accessibilityLabel="Open boards"
                  onPress={() => router.push("/boards")}
                >
                  <View className="w-full flex-row items-center justify-between">
                    <View className="size-9 items-center justify-center rounded-xl bg-warning/15">
                      <Icon as={Kanban} size={19} className="text-warning" />
                    </View>
                    {(boardStatsQuery.data?.overdue ?? boardStatsQuery.data?.overdue_tasks ?? 0) > 0 ? (
                      <Badge
                        variant="secondary"
                        className="border-0 bg-destructive/12 px-2 py-0.5"
                      >
                        <Text className="text-micro font-semibold text-destructive">
                          {boardStatsQuery.data?.overdue ?? boardStatsQuery.data?.overdue_tasks} overdue
                        </Text>
                      </Badge>
                    ) : null}
                  </View>
                  <View className="gap-0.5">
                    <Text className="text-xl font-bold tracking-tight">
                      {boardsQuery.data?.length ?? (boardsQuery.isLoading ? "..." : "-")}
                    </Text>
                    <Text className="text-xs font-medium text-muted-foreground">
                      Boards · {boardStatsQuery.data?.open_tasks ?? "-"} open tasks
                    </Text>
                  </View>
                </Button>
              </Card>
            </View>

            <View className="flex-row gap-3">
              <Card className="flex-1 rounded-2xl border border-success/20 bg-success/7 py-0 shadow-none">
                <Button
                  variant="ghost"
                  className="h-auto flex-col items-start gap-2.5 rounded-2xl p-3.5 sm:h-auto"
                  onPress={() => router.push("/my-work")}
                >
                  <View className="w-full flex-row items-center justify-between">
                    <View className="size-9 items-center justify-center rounded-xl bg-success/15">
                      <Icon as={CircleCheck} size={19} className="text-success" />
                    </View>
                    {dashboard && dashboard.tasks.overdue > 0 ? (
                      <Badge
                        variant="secondary"
                        className="border-0 bg-destructive/12 px-2 py-0.5"
                      >
                        <Text className="text-micro font-semibold text-destructive">
                          {dashboard.tasks.overdue} overdue
                        </Text>
                      </Badge>
                    ) : null}
                  </View>
                  <View className="gap-0.5">
                    <Text className="text-xl font-bold tracking-tight">
                      {dashboard?.tasks.in_progress ?? 0}
                    </Text>
                    <Text className="text-xs font-medium text-muted-foreground">
                      In Progress · {dashboard?.tasks.total ?? 0} tasks
                    </Text>
                  </View>
                </Button>
              </Card>

              <Card className="flex-1 rounded-2xl border border-planning/20 bg-pastel-planning/60 py-0 shadow-none">
                <CardContent className="gap-2.5 p-3.5">
                  <View className="w-full flex-row items-center justify-between">
                    <View className="size-9 items-center justify-center rounded-xl bg-planning/15">
                      <Icon
                        as={Zap}
                        size={19}
                        className="text-planning"
                      />
                    </View>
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
                  </View>
                  <View className="gap-0.5">
                    <Text className="text-xl font-bold tracking-tight">
                      {dashboard?.total_running_sprints ?? 0}
                    </Text>
                    <Text className="text-xs font-medium text-muted-foreground">
                      Running Sprints · {dashboard?.total_sprints ?? 0} total
                    </Text>
                  </View>
                </CardContent>
              </Card>
            </View>
          </View>
        )}

        {dashboard ? (
          <Card className="rounded-2xl border-border/70 py-0 shadow-none">
            <CardContent className="gap-3.5 p-4">
              <View className="flex-row items-center justify-between">
                <View className="gap-0.5">
                  <Text className="text-sm font-semibold">Task Completion</Text>
                  <Text className="text-xs text-muted-foreground">
                    {dashboard.tasks.done + dashboard.tasks.closed} of{" "}
                    {dashboard.tasks.total} completed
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

              <View className="flex-row flex-wrap items-center justify-between gap-2 pt-0.5">
                <View className="flex-row items-center gap-1.5">
                  <Badge
                    variant="secondary"
                    className="border-0 bg-muted px-2 py-0.5"
                  >
                    <Text className="text-caption font-medium text-muted-foreground">
                      Todo {dashboard.tasks.not_started}
                    </Text>
                  </Badge>
                  <Badge
                    variant="secondary"
                    className="border-0 bg-destructive/10 px-2 py-0.5"
                  >
                    <Text className="text-caption font-medium text-destructive">
                      Urgent {dashboard.tasks.by_priority.urgent}
                    </Text>
                  </Badge>
                </View>

                <View className="flex-row items-center gap-1">
                  <Icon as={Clock3} size={13} className="text-muted-foreground" />
                  <Text className="text-xs font-medium text-muted-foreground">
                    {dashboard.time.logged_hours.toFixed(1)}h /{" "}
                    {dashboard.time.estimated_hours.toFixed(1)}h
                  </Text>
                </View>
              </View>
            </CardContent>
          </Card>
        ) : null}

        <View className="flex-row gap-3">
          <Button
            variant="outline"
            className="h-11 flex-1 justify-start gap-2.5 rounded-xl px-3.5 shadow-none sm:h-11"
            onPress={() => router.push("/boards")}
          >
            <Icon as={Kanban} size={17} className="text-primary" />
            <Text className="text-xs font-semibold">SBU Boards</Text>
          </Button>
          <Button
            variant="outline"
            className="h-11 flex-1 justify-start gap-2.5 rounded-xl px-3.5 shadow-none sm:h-11"
            onPress={() => router.push("/blockers")}
          >
            <Icon as={AlertTriangle} size={17} className="text-warning" />
            <Text className="text-xs font-semibold">Blockers</Text>
          </Button>
        </View>

        <View className="flex-row gap-3">
          <Button
            variant="outline"
            className="h-11 flex-1 justify-start gap-2.5 rounded-xl px-3.5 shadow-none sm:h-11"
            onPress={() => router.push("/hours")}
          >
            <Icon as={Clock} size={17} className="text-brand-primary" />
            <Text className="text-xs font-semibold">Hours & Billing</Text>
          </Button>
          <Button
            variant="outline"
            className="h-11 flex-1 justify-start gap-2.5 rounded-xl px-3.5 shadow-none sm:h-11"
            onPress={() => router.push("/favorites")}
          >
            <Icon as={Star} size={17} className="text-warning" />
            <Text className="text-xs font-semibold">Favorites</Text>
          </Button>
        </View>

        {pinnedFavorites.length > 0 ? (
          <View className="gap-2.5">
            <View className="flex-row items-center justify-between">
              <View className="flex-row items-center gap-1.5">
                <Icon as={Star} size={15} className="text-warning" />
                <Text
                  role="heading"
                  aria-level={2}
                  className="text-base font-bold tracking-tight"
                >
                  Pinned Favorites
                </Text>
              </View>
              <Button
                variant="link"
                className="h-8 px-0"
                onPress={() => router.push("/favorites")}
              >
                <Text className="text-xs font-semibold text-primary">
                  See all
                </Text>
              </Button>
            </View>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerClassName="gap-2.5 pr-1"
            >
              {pinnedFavorites.map((fav) => {
                const href = resolveFavoriteHref(fav);
                const meta = favoriteVisualMeta(fav.content_type);
                const title = favoriteDisplayName(fav);
                return (
                  <Pressable
                    key={fav.id}
                    accessibilityRole="button"
                    accessibilityLabel={`Open pinned favorite ${title}`}
                    disabled={!href}
                    onPress={() => {
                      if (href) router.push(href);
                    }}
                    className="w-44 gap-2 rounded-2xl border border-border/75 bg-card p-3 active:bg-secondary/45"
                  >
                    <View className="flex-row items-center justify-between gap-2">
                      <View
                        className={cn(
                          "size-8 items-center justify-center rounded-xl",
                          meta.iconBg,
                        )}
                      >
                        <Icon
                          as={meta.icon}
                          size={15}
                          className={meta.iconColor}
                        />
                      </View>
                      <View
                        className={cn("rounded-full px-2 py-0.5", meta.pillBg)}
                      >
                        <Text
                          className={cn("text-micro font-bold", meta.pillText)}
                        >
                          {meta.label}
                        </Text>
                      </View>
                    </View>
                    <View className="gap-0.5">
                      <Text
                        numberOfLines={1}
                        className="text-xs font-bold text-foreground"
                      >
                        {title}
                      </Text>
                      {fav.subtitle ? (
                        <Text
                          numberOfLines={1}
                          className="text-micro text-muted-foreground"
                        >
                          {fav.subtitle}
                        </Text>
                      ) : null}
                    </View>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        ) : null}

        <View className="gap-2.5">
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
              <Text className="text-xs font-semibold text-primary">See all</Text>
            </Button>
          </View>

          {recentProjects.length > 0 ? (
            <Card className="gap-0 rounded-2xl border-border/70 py-0 shadow-none">
              {recentProjects.map((project, idx) => (
                <View key={project.id}>
                  {idx > 0 ? <Separator className="mx-4 w-auto" /> : null}
                  <Button
                    variant="ghost"
                    className="h-auto min-h-[64px] justify-start gap-3 rounded-xl px-4 py-3"
                    onPress={() => router.push(`/projects/${project.id}`)}
                  >
                    <View className="size-10 items-center justify-center rounded-xl bg-primary/10">
                      <Icon as={FolderKanban} size={19} className="text-primary" />
                    </View>
                    <View className="flex-1 gap-0.5">
                      <Text className="text-sm font-semibold" numberOfLines={1}>
                        {project.title}
                      </Text>
                      <Text className="text-xs text-muted-foreground">
                        Tap to view milestones & sprints
                      </Text>
                    </View>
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
