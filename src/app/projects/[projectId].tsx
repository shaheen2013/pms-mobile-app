import { router, useLocalSearchParams } from "expo-router";
import { StatusBar } from "expo-status-bar";
import {
  AlertCircle,
  ArrowLeft,
  Calendar,
  ChevronRight,
  Compass,
  FileText,
  Flag,
  FolderOpen,
  History,
  Pencil,
  Plus,
  Star,
  Swords,
  Trash2,
  Video,
  Zap,
} from "lucide-react-native";
import { useState } from "react";
import { Pressable, RefreshControl, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { ApiFeedback } from "@/components/ui/api-feedback";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ConfirmAlertDialog } from "@/components/ui/confirm-action";
import { EmptyState } from "@/components/ui/empty-state";
import { Icon } from "@/components/ui/icon";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Text } from "@/components/ui/text";
import {
  MilestoneFormSheet,
  type MilestoneFormSeed,
} from "@/features/milestones/milestone-sprint-sheets";
import { getApiErrorMessage } from "@/lib/api/config";
import { useProjectDashboard } from "@/lib/api/hooks/use-business-units";
import { useTaskPermissions } from "@/lib/api/hooks/use-permissions";
import {
  useCreateMilestone,
  useDeleteMilestone,
  useProjectMilestones,
  useUpdateMilestone,
} from "@/lib/api/hooks/use-pms";
import {
  useFavorites,
  useToggleFavorite,
} from "@/lib/api/hooks/use-search-favorites";
import {
  useCompetitors,
  useDiscoveryLogs,
  useProjectBriefs,
  useProjectDocuments,
} from "@/lib/api/hooks/use-workspace-tools";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/store/use-auth-store";

type ProjectTab = "milestones" | "knowledge" | "more";

export default function ProjectDetailScreen() {
  const { projectId } = useLocalSearchParams<{ projectId?: string }>();
  const selectedWorkspace = useAuthStore((s) => s.selectedWorkspace);
  const parsedUnitId = Number(selectedWorkspace.id);
  const parsedProjectId = Number(projectId);
  const [tab, setTab] = useState<ProjectTab>("milestones");

  const unitId =
    Number.isFinite(parsedUnitId) && parsedUnitId > 0 ? parsedUnitId : undefined;
  const validProjectId =
    Number.isFinite(parsedProjectId) && parsedProjectId > 0
      ? parsedProjectId
      : undefined;

  const { data, isLoading, isRefetching, isError, error, refetch } =
    useProjectDashboard(unitId, validProjectId);
  const milestonesQuery = useProjectMilestones(unitId, validProjectId);
  const createMilestone = useCreateMilestone(unitId ?? 0, validProjectId ?? 0);
  const updateMilestone = useUpdateMilestone(unitId ?? 0, validProjectId ?? 0);
  const deleteMilestone = useDeleteMilestone(unitId ?? 0, validProjectId ?? 0);
  const toggleFav = useToggleFavorite();
  const favoritesQuery = useFavorites("", Boolean(validProjectId));
  const [starredOverride, setStarredOverride] = useState<boolean | null>(null);
  const starred =
    starredOverride ??
    (favoritesQuery.data?.pages
      .flatMap((p) => p.results)
      .some(
        (f) =>
          (f.content_type.split(".").pop() ?? "").toLowerCase() === "project" &&
          (f.project_id ?? f.target_id) === validProjectId,
      ) ??
      false);
  const [focusMode, setFocusMode] = useState<"milestones" | "sprints">(
    "milestones",
  );
  const [milestoneFilter, setMilestoneFilter] = useState<
    "all" | "active" | "overdue"
  >("all");
  const [sprintFilter, setSprintFilter] = useState<"all" | "active">("all");
  const [milestoneSheetOpen, setMilestoneSheetOpen] = useState(false);
  const [editingMilestone, setEditingMilestone] =
    useState<MilestoneFormSeed | null>(null);
  const [deletingMilestone, setDeletingMilestone] =
    useState<{ id: number; name: string } | null>(null);

  const perms = useTaskPermissions(unitId ?? 0, validProjectId ?? 0);
  const canAddMilestone = perms.can("pms.add_milestone");
  const canEditMilestone = perms.can("pms.change_milestone");
  const canDeleteMilestone = perms.can("pms.delete_milestone");
  const canViewBrief = perms.can("pms.view_projectbrief");
  const canViewDiscovery = perms.can("pms.view_discoverylog");
  const canViewCompetitor = perms.can("pms.view_competitorresearch");
  const canViewDocuments = perms.can("pms.view_documents");
  const canViewMeetings = perms.can("pms.view_meeting");
  const canViewActivity = perms.can("pms.view_notification");

  const knowledgeEnabled =
    tab === "knowledge" && Boolean(unitId && validProjectId);
  const briefs = useProjectBriefs(
    unitId ?? 0,
    validProjectId ?? 0,
    knowledgeEnabled && canViewBrief,
  );
  const discovery = useDiscoveryLogs(
    unitId ?? 0,
    validProjectId ?? 0,
    knowledgeEnabled && canViewDiscovery,
  );
  const competitors = useCompetitors(
    unitId ?? 0,
    validProjectId ?? 0,
    knowledgeEnabled && canViewCompetitor,
  );
  const documents = useProjectDocuments(
    unitId ?? 0,
    validProjectId ?? 0,
    knowledgeEnabled && canViewDocuments,
  );

  return (
    <View className="flex-1 bg-muted dark:bg-background">
      <StatusBar style="light" />
      <View className="mx-auto w-full max-w-2xl flex-1 bg-header-surface">
        <SafeAreaView
          edges={["top"]}
          className="flex-row items-center gap-3 px-4 py-3"
        >
          <Button
            variant="navyGhost"
            size="icon"
            className="size-10"
            accessibilityLabel="Go back"
            onPress={() => router.back()}
          >
            <Icon as={ArrowLeft} size={20} className="text-white" />
          </Button>
          <View className="flex-1">
            <Text className="text-base font-bold text-white" numberOfLines={1}>
              {data?.project?.title ?? "Project Dashboard"}
            </Text>
            <Text className="text-xs text-blue-200">
              {selectedWorkspace.name}
            </Text>
          </View>
          {validProjectId ? (
            <Button
              variant="navyGhost"
              size="icon"
              className="size-10"
              accessibilityLabel={starred ? "Unstar project" : "Star project"}
              disabled={toggleFav.isPending}
              onPress={() => {
                toggleFav.mutate(
                  {
                    content_type: "pms.project",
                    target_id: validProjectId,
                    name: data?.project?.title ?? "Project",
                  },
                  {
                    onSuccess: (res) => setStarredOverride(res.is_favorite),
                  },
                );
              }}
            >
              <Icon
                as={Star}
                size={18}
                className={starred ? "text-amber-300" : "text-white"}
                fill={starred ? "#fcd34d" : "none"}
              />
            </Button>
          ) : null}
        </SafeAreaView>

        <View className="flex-1 overflow-hidden rounded-t-2xl bg-background">
          <ScrollView
            className="flex-1"
            contentContainerClassName="gap-4 px-5 pb-10 pt-5"
            refreshControl={
              <RefreshControl
                refreshing={isRefetching || milestonesQuery.isRefetching}
                onRefresh={() => {
                  void refetch();
                  void milestonesQuery.refetch();
                }}
              />
            }
          >
            {isError ? (
              <Card className="rounded-2xl border-destructive/30 bg-destructive/5 py-0 shadow-none">
                <CardContent className="gap-3 p-4">
                  <View className="flex-row items-center gap-2">
                    <Icon
                      as={AlertCircle}
                      size={18}
                      className="text-destructive"
                    />
                    <Text className="flex-1 text-sm text-destructive">
                      {getApiErrorMessage(
                        error,
                        "Unable to load project dashboard.",
                      )}
                    </Text>
                  </View>
                  <Button
                    variant="outline"
                    size="sm"
                    onPress={() => void refetch()}
                  >
                    <Text>Retry</Text>
                  </Button>
                </CardContent>
              </Card>
            ) : null}

            <Tabs
              value={tab}
              onValueChange={(value) => setTab(value as ProjectTab)}
            >
              <TabsList>
                <TabsTrigger value="milestones">
                  <Text>Milestones</Text>
                </TabsTrigger>
                <TabsTrigger value="knowledge">
                  <Text>Knowledge</Text>
                </TabsTrigger>
                <TabsTrigger value="more">
                  <Text>Tools</Text>
                </TabsTrigger>
              </TabsList>

              <TabsContent value="milestones" className="mt-4 gap-4">
                {isLoading && !data ? (
                  <View className="gap-3">
                    <View className="flex-row gap-3">
                      <Card className="h-24 flex-1 rounded-2xl border-border/50 bg-muted/40 py-0 shadow-none" />
                      <Card className="h-24 flex-1 rounded-2xl border-border/50 bg-muted/40 py-0 shadow-none" />
                    </View>
                    <Card className="h-24 rounded-2xl border-border/50 bg-muted/40 py-0 shadow-none" />
                    <Card className="h-24 rounded-2xl border-border/50 bg-muted/40 py-0 shadow-none" />
                  </View>
                ) : null}

                {data ? (
                  <>
                    <View className="flex-row gap-2.5">
                      <Pressable
                        accessibilityRole="button"
                        accessibilityState={{
                          selected: focusMode === "milestones",
                        }}
                        onPress={() => setFocusMode("milestones")}
                        className={cn(
                          "flex-1 gap-1 rounded-2xl border px-3.5 py-2.5",
                          focusMode === "milestones"
                            ? "border-warning bg-pastel-warning/90"
                            : "border-warning/20 bg-pastel-warning/45",
                        )}
                      >
                        <View className="flex-row items-center justify-between gap-1.5">
                          <View className="flex-row items-center gap-1.5">
                            <View className="size-6 items-center justify-center rounded-lg bg-warning/15">
                              <Icon
                                as={Flag}
                                size={13}
                                className="text-warning"
                              />
                            </View>
                            <Text className="text-xs font-bold text-foreground">
                              Milestones
                            </Text>
                          </View>
                          {focusMode === "milestones" ? (
                            <View className="size-2 rounded-full bg-warning" />
                          ) : null}
                        </View>
                        <View className="flex-row items-baseline justify-between gap-1">
                          <Text className="text-lg font-bold tracking-tight text-foreground">
                            {data.milestones.active}
                            <Text className="text-xs font-medium text-muted-foreground">
                              /{data.milestones.total}
                            </Text>
                          </Text>
                          <Text className="text-micro font-semibold text-warning">
                            {data.milestones.overdue} overdue
                          </Text>
                        </View>
                      </Pressable>

                      <Pressable
                        accessibilityRole="button"
                        accessibilityState={{
                          selected: focusMode === "sprints",
                        }}
                        onPress={() => setFocusMode("sprints")}
                        className={cn(
                          "flex-1 gap-1 rounded-2xl border px-3.5 py-2.5",
                          focusMode === "sprints"
                            ? "border-primary bg-pastel-info/90"
                            : "border-pastel-info-border bg-pastel-info/45",
                        )}
                      >
                        <View className="flex-row items-center justify-between gap-1.5">
                          <View className="flex-row items-center gap-1.5">
                            <View className="size-6 items-center justify-center rounded-lg bg-primary/15">
                              <Icon
                                as={Zap}
                                size={13}
                                className="text-primary"
                              />
                            </View>
                            <Text className="text-xs font-bold text-foreground">
                              Sprints
                            </Text>
                          </View>
                          {focusMode === "sprints" ? (
                            <View className="size-2 rounded-full bg-primary" />
                          ) : null}
                        </View>
                        <View className="flex-row items-baseline justify-between gap-1">
                          <Text className="text-lg font-bold tracking-tight text-foreground">
                            {data.sprints.active}
                            <Text className="text-xs font-medium text-muted-foreground">
                              /{data.sprints.total}
                            </Text>
                          </Text>
                          <Text className="text-micro font-semibold text-primary">
                            {data.sprints.running ?? 0} running
                          </Text>
                        </View>
                      </Pressable>
                    </View>

                    {focusMode === "milestones" ? (
                    <View className="gap-3">
                      <View className="flex-row items-center justify-between gap-2">
                        <View className="flex-row items-center gap-1.5">
                          {(
                            [
                              { key: "all", label: "All" },
                              { key: "active", label: "Active" },
                              { key: "overdue", label: "Overdue" },
                            ] as const
                          ).map((mode) => (
                            <Pressable
                              key={mode.key}
                              accessibilityRole="button"
                              onPress={() => setMilestoneFilter(mode.key)}
                              className={cn(
                                "rounded-full border px-2.5 py-1",
                                milestoneFilter === mode.key
                                  ? mode.key === "overdue"
                                    ? "border-destructive bg-destructive"
                                    : "border-brand-navy bg-brand-navy"
                                  : "border-border/80 bg-card",
                              )}
                            >
                              <Text
                                className={cn(
                                  "text-xs font-semibold",
                                  milestoneFilter === mode.key
                                    ? "text-white"
                                    : "text-foreground",
                                )}
                              >
                                {mode.label}
                              </Text>
                            </Pressable>
                          ))}
                        </View>

                        {canAddMilestone && unitId && validProjectId ? (
                          <Button
                            variant="navy"
                            size="sm"
                            className="h-8 gap-1 rounded-xl px-2.5 py-0 shadow-none"
                            onPress={() => {
                              setEditingMilestone(null);
                              setMilestoneSheetOpen(true);
                            }}
                          >
                            <Icon as={Plus} size={13} className="text-white" />
                            <Text className="text-xs font-semibold text-white">
                              Milestone
                            </Text>
                          </Button>
                        ) : null}
                      </View>

                      {(() => {
                        const todayIso = new Date().toISOString().slice(0, 10);
                        const fullList = milestonesQuery.data;
                        const source =
                          fullList && fullList.length > 0
                            ? fullList
                                .filter((m) => {
                                  if (milestoneFilter === "active")
                                    return m.is_active;
                                  if (milestoneFilter === "overdue")
                                    return (
                                      Boolean(m.end_date) &&
                                      m.end_date < todayIso &&
                                      m.progress_percent < 100
                                    );
                                  return true;
                                })
                                .map((m) => ({
                                  id: m.id,
                                  name: m.name,
                                  description: m.description,
                                  start_date: m.start_date,
                                  end_date: m.end_date,
                                  estimated_hours: m.estimated_hours,
                                  status: m.status ?? undefined,
                                  is_active: m.is_active,
                                  order: m.order,
                                  tasks_done: m.completed_task_count,
                                  tasks_total: m.total_task_count,
                                  sprints_count: m.total_sprint_count,
                                  pct: Math.min(
                                    100,
                                    Math.max(0, Math.round(m.progress_percent)),
                                  ),
                                }))
                            : data.milestones.items
                                .filter((item) => {
                                  if (milestoneFilter === "active")
                                    return item.is_active;
                                  if (milestoneFilter === "overdue")
                                    return (
                                      Boolean(item.end_date) &&
                                      item.end_date < todayIso &&
                                      item.tasks_done < item.tasks_total
                                    );
                                  return true;
                                })
                                .map((item) => ({
                                  id: item.id,
                                  name: item.name,
                                  description: "",
                                  start_date: null as string | null,
                                  end_date: item.end_date,
                                  estimated_hours: "0",
                                  status: undefined as string | undefined,
                                  is_active: true,
                                  order: 0,
                                  tasks_done: item.tasks_done,
                                  tasks_total: item.tasks_total,
                                  sprints_count: undefined as number | undefined,
                                  pct:
                                    item.tasks_total > 0
                                      ? Math.round(
                                          (item.tasks_done / item.tasks_total) *
                                            100,
                                        )
                                      : 0,
                                }));

                        if (source.length === 0) {
                          return (
                            <EmptyState
                              icon={Flag}
                              title={
                                milestoneFilter === "overdue"
                                  ? "No overdue milestones"
                                  : "No milestones found"
                              }
                              description="Switch the filter or create a new milestone to organize sprints."
                            />
                          );
                        }

                        return source.map((item) => (
                          <Pressable
                            key={item.id}
                            accessibilityRole="button"
                            onPress={() => {
                              if (unitId && validProjectId)
                                router.push({
                                  pathname: "/milestones/[milestoneId]",
                                  params: {
                                    milestoneId: String(item.id),
                                    unitId: String(unitId),
                                    projectId: String(validProjectId),
                                    title: item.name,
                                  },
                                });
                            }}
                            className="gap-2.5 rounded-2xl border border-border/75 bg-card p-3.5 active:bg-secondary/45"
                          >
                            <View className="flex-row items-start justify-between gap-2">
                              <View className="min-w-0 flex-1 gap-0.5">
                                <Text
                                  className="text-sm font-bold text-foreground"
                                  numberOfLines={1}
                                >
                                  {item.name}
                                </Text>
                                {item.description ? (
                                  <Text
                                    className="text-xs text-muted-foreground"
                                    numberOfLines={1}
                                  >
                                    {item.description}
                                  </Text>
                                ) : null}
                              </View>
                              <View className="flex-row items-center gap-1">
                                <Badge
                                  variant="secondary"
                                  className="border-0 bg-pastel-info px-2 py-0.5"
                                >
                                  <Text className="text-micro font-bold text-primary">
                                    {item.pct}%
                                  </Text>
                                </Badge>
                                {canEditMilestone ? (
                                  <Pressable
                                    accessibilityRole="button"
                                    accessibilityLabel={`Edit milestone ${item.name}`}
                                    onPress={(e) => {
                                      e.stopPropagation();
                                      setEditingMilestone({
                                        id: item.id,
                                        name: item.name,
                                        description: item.description,
                                        start_date: item.start_date,
                                        end_date: item.end_date,
                                        estimated_hours: item.estimated_hours,
                                        status: item.status,
                                        is_active: item.is_active,
                                        order: item.order,
                                      });
                                      setMilestoneSheetOpen(true);
                                    }}
                                    className="size-7 items-center justify-center rounded-full bg-secondary/70 active:bg-secondary"
                                  >
                                    <Icon
                                      as={Pencil}
                                      size={13}
                                      className="text-muted-foreground"
                                    />
                                  </Pressable>
                                ) : null}
                                {canDeleteMilestone ? (
                                  <Pressable
                                    accessibilityRole="button"
                                    accessibilityLabel={`Delete milestone ${item.name}`}
                                    onPress={(e) => {
                                      e.stopPropagation();
                                      setDeletingMilestone({
                                        id: item.id,
                                        name: item.name,
                                      });
                                    }}
                                    className="size-7 items-center justify-center rounded-full bg-destructive/10 active:bg-destructive/20"
                                  >
                                    <Icon
                                      as={Trash2}
                                      size={13}
                                      className="text-destructive"
                                    />
                                  </Pressable>
                                ) : null}
                              </View>
                            </View>

                            <Progress value={item.pct} />

                            <View className="flex-row items-center justify-between gap-2">
                              <View className="flex-row items-center gap-2">
                                <Text className="text-xs font-medium text-muted-foreground">
                                  {item.tasks_done}/{item.tasks_total} tasks
                                </Text>
                                {item.sprints_count !== undefined ? (
                                  <View className="flex-row items-center gap-1 rounded-full bg-pastel-info/80 px-2 py-0.5">
                                    <Icon
                                      as={Zap}
                                      size={10}
                                      className="text-primary"
                                    />
                                    <Text className="text-micro font-bold text-primary">
                                      {item.sprints_count}{" "}
                                      {item.sprints_count === 1
                                        ? "sprint"
                                        : "sprints"}
                                    </Text>
                                  </View>
                                ) : null}
                              </View>
                              <View className="flex-row items-center gap-1">
                                {item.end_date ? (
                                  <>
                                    <Icon
                                      as={Calendar}
                                      size={12}
                                      className="text-muted-foreground"
                                    />
                                    <Text className="text-xs text-muted-foreground">
                                      {item.end_date}
                                    </Text>
                                  </>
                                ) : null}
                                <Icon
                                  as={ChevronRight}
                                  size={14}
                                  className="text-muted-foreground"
                                />
                              </View>
                            </View>
                          </Pressable>
                        ));
                      })()}
                    </View>
                    ) : (
                    <View className="gap-3">
                      <View className="flex-row items-center justify-between gap-2">
                        <View className="flex-row items-center gap-1.5">
                          {(
                            [
                              { key: "all", label: "All Sprints" },
                              { key: "active", label: "Active Only" },
                            ] as const
                          ).map((mode) => (
                            <Pressable
                              key={mode.key}
                              accessibilityRole="button"
                              onPress={() => setSprintFilter(mode.key)}
                              className={cn(
                                "rounded-full border px-2.5 py-1",
                                sprintFilter === mode.key
                                  ? "border-primary bg-primary"
                                  : "border-border/80 bg-card",
                              )}
                            >
                              <Text
                                className={cn(
                                  "text-xs font-semibold",
                                  sprintFilter === mode.key
                                    ? "text-white"
                                    : "text-foreground",
                                )}
                              >
                                {mode.label}
                              </Text>
                            </Pressable>
                          ))}
                        </View>
                        <Text className="text-xs font-semibold text-muted-foreground">
                          {data.sprints.total} total
                        </Text>
                      </View>

                      {(() => {
                        const milestonesWithSprints = (
                          milestonesQuery.data ?? []
                        )
                          .filter((m) =>
                            sprintFilter === "active"
                              ? m.active_sprint_count > 0 ||
                                (m.sprints ?? []).some((s) => s.is_active)
                              : m.total_sprint_count > 0 ||
                                (m.sprints?.length ?? 0) > 0,
                          )
                          .sort(
                            (a, b) =>
                              b.total_sprint_count - a.total_sprint_count,
                          );

                        if (milestonesWithSprints.length === 0) {
                          return (
                            <EmptyState
                              icon={Zap}
                              title="No sprints found"
                              description="Open any milestone to add and manage sprints."
                            />
                          );
                        }

                        return milestonesWithSprints.map((milestone) => {
                          const embedded = (milestone.sprints ?? []).filter(
                            (s) =>
                              sprintFilter === "active" ? s.is_active : true,
                          );
                          const count =
                            sprintFilter === "active"
                              ? milestone.active_sprint_count
                              : milestone.total_sprint_count;

                          return (
                            <View
                              key={milestone.id}
                              className="overflow-hidden rounded-2xl border border-border/75 bg-card"
                            >
                              <Pressable
                                accessibilityRole="button"
                                onPress={() => {
                                  if (unitId && validProjectId)
                                    router.push({
                                      pathname: "/milestones/[milestoneId]",
                                      params: {
                                        milestoneId: String(milestone.id),
                                        unitId: String(unitId),
                                        projectId: String(validProjectId),
                                        title: milestone.name,
                                      },
                                    });
                                }}
                                className="flex-row items-center justify-between gap-2 border-b border-border/60 bg-secondary/35 px-3.5 py-2.5 active:bg-secondary/60"
                              >
                                <View className="min-w-0 flex-1 flex-row items-center gap-2">
                                  <Icon
                                    as={Flag}
                                    size={13}
                                    className="text-warning"
                                  />
                                  <Text
                                    numberOfLines={1}
                                    className="flex-1 text-xs font-bold text-foreground"
                                  >
                                    {milestone.name}
                                  </Text>
                                </View>
                                <View className="flex-row items-center gap-1.5">
                                  <View className="flex-row items-center gap-1 rounded-full bg-pastel-info px-2 py-0.5">
                                    <Icon
                                      as={Zap}
                                      size={10}
                                      className="text-primary"
                                    />
                                    <Text className="text-micro font-bold text-primary">
                                      {count}{" "}
                                      {count === 1 ? "sprint" : "sprints"}
                                    </Text>
                                  </View>
                                  <Icon
                                    as={ChevronRight}
                                    size={14}
                                    className="text-muted-foreground"
                                  />
                                </View>
                              </Pressable>

                              {embedded.length > 0 ? (
                                <View className="divide-y divide-border/60">
                                  {embedded.map((sp) => (
                                    <Pressable
                                      key={sp.id}
                                      accessibilityRole="button"
                                      onPress={() => {
                                        if (unitId && validProjectId)
                                          router.push({
                                            pathname:
                                              "/milestones/[milestoneId]",
                                            params: {
                                              milestoneId: String(milestone.id),
                                              sprintId: String(sp.id),
                                              unitId: String(unitId),
                                              projectId: String(validProjectId),
                                              title: milestone.name,
                                            },
                                          });
                                      }}
                                      className="flex-row items-center justify-between gap-2.5 px-3.5 py-2.5 active:bg-secondary/40"
                                    >
                                      <View className="min-w-0 flex-1 flex-row items-center gap-2">
                                        <View
                                          className={cn(
                                            "size-2 rounded-full",
                                            sp.is_active
                                              ? "bg-success"
                                              : "bg-muted-foreground/40",
                                          )}
                                        />
                                        <Text
                                          numberOfLines={1}
                                          className="flex-1 text-xs font-semibold text-foreground"
                                        >
                                          {sp.name}
                                        </Text>
                                      </View>
                                      <View className="flex-row items-center gap-1.5">
                                        {sp.end_date ? (
                                          <Text className="text-micro text-muted-foreground">
                                            {sp.end_date}
                                          </Text>
                                        ) : null}
                                        <Icon
                                          as={ChevronRight}
                                          size={13}
                                          className="text-muted-foreground"
                                        />
                                      </View>
                                    </Pressable>
                                  ))}
                                </View>
                              ) : (
                                <Pressable
                                  accessibilityRole="button"
                                  onPress={() => {
                                    if (unitId && validProjectId)
                                      router.push({
                                        pathname: "/milestones/[milestoneId]",
                                        params: {
                                          milestoneId: String(milestone.id),
                                          unitId: String(unitId),
                                          projectId: String(validProjectId),
                                          title: milestone.name,
                                        },
                                      });
                                  }}
                                  className="flex-row items-center justify-between px-3.5 py-2.5 active:bg-secondary/40"
                                >
                                  <Text className="text-xs text-muted-foreground">
                                    Tap to view all {count} sprints in{" "}
                                    {milestone.name}
                                  </Text>
                                  <Icon
                                    as={ChevronRight}
                                    size={13}
                                    className="text-muted-foreground"
                                  />
                                </Pressable>
                              )}
                            </View>
                          );
                        });
                      })()}
                    </View>
                    )}
                  </>
                ) : null}
              </TabsContent>

              <TabsContent value="knowledge" className="mt-4 gap-3.5">
                <ApiFeedback
                  error={
                    briefs.error ??
                    discovery.error ??
                    competitors.error ??
                    documents.error
                  }
                  loading={
                    briefs.isLoading ||
                    discovery.isLoading ||
                    competitors.isLoading ||
                    documents.isLoading
                  }
                  skeletonVariant="cards"
                />

                {canViewBrief ? (
                  <Card className="gap-2.5 rounded-2xl p-4 shadow-none">
                    <View className="flex-row items-center gap-2">
                      <Icon
                        as={FileText}
                        size={16}
                        className="text-primary"
                      />
                      <Text className="text-sm font-bold">
                        Product Briefs ({briefs.data?.results.length ?? 0})
                      </Text>
                    </View>
                    {(briefs.data?.results ?? []).length === 0 ? (
                      <Text className="text-xs text-muted-foreground">
                        No product briefs added yet.
                      </Text>
                    ) : (
                      briefs.data?.results.map((b) => (
                        <View
                          key={b.id}
                          className="gap-1 rounded-xl bg-secondary/45 p-3"
                        >
                          <Text className="text-xs font-bold text-foreground">
                            {b.title || b.section || `Brief #${b.id}`}
                          </Text>
                          {b.content || b.description ? (
                            <Text
                              numberOfLines={3}
                              className="text-xs leading-5 text-muted-foreground"
                            >
                              {b.content ?? b.description}
                            </Text>
                          ) : null}
                        </View>
                      ))
                    )}
                  </Card>
                ) : null}

                {canViewDiscovery ? (
                  <Card className="gap-2.5 rounded-2xl p-4 shadow-none">
                    <View className="flex-row items-center gap-2">
                      <Icon as={Compass} size={16} className="text-planning" />
                      <Text className="text-sm font-bold">
                        Discovery Logs ({discovery.data?.results.length ?? 0})
                      </Text>
                    </View>
                    {(discovery.data?.results ?? []).length === 0 ? (
                      <Text className="text-xs text-muted-foreground">
                        No discovery logs recorded yet.
                      </Text>
                    ) : (
                      discovery.data?.results.map((d) => (
                        <View
                          key={d.id}
                          className="gap-1 rounded-xl bg-secondary/45 p-3"
                        >
                          <Text className="text-xs font-bold text-foreground">
                            {d.title || `Discovery #${d.id}`}
                          </Text>
                          {d.findings || d.summary || d.description ? (
                            <Text
                              numberOfLines={3}
                              className="text-xs leading-5 text-muted-foreground"
                            >
                              {d.findings ?? d.summary ?? d.description}
                            </Text>
                          ) : null}
                        </View>
                      ))
                    )}
                  </Card>
                ) : null}

                {canViewCompetitor ? (
                  <Card className="gap-2.5 rounded-2xl p-4 shadow-none">
                    <View className="flex-row items-center gap-2">
                      <Icon as={Swords} size={16} className="text-warning" />
                      <Text className="text-sm font-bold">
                        Competitors ({competitors.data?.results.length ?? 0})
                      </Text>
                    </View>
                    {(competitors.data?.results ?? []).length === 0 ? (
                      <Text className="text-xs text-muted-foreground">
                        No competitors tracked yet.
                      </Text>
                    ) : (
                      competitors.data?.results.map((c) => (
                        <View
                          key={c.id}
                          className="gap-1 rounded-xl bg-secondary/45 p-3"
                        >
                          <Text className="text-xs font-bold text-foreground">
                            {c.name || c.title || `Competitor #${c.id}`}
                          </Text>
                          {c.notes || c.strengths ? (
                            <Text
                              numberOfLines={2}
                              className="text-xs text-muted-foreground"
                            >
                              {c.notes ?? c.strengths}
                            </Text>
                          ) : null}
                        </View>
                      ))
                    )}
                  </Card>
                ) : null}

                {canViewDocuments ? (
                  <Card className="gap-2.5 rounded-2xl p-4 shadow-none">
                    <View className="flex-row items-center gap-2">
                      <Icon as={FolderOpen} size={16} className="text-success" />
                      <Text className="text-sm font-bold">
                        Documents ({documents.data?.results.length ?? 0})
                      </Text>
                    </View>
                    {(documents.data?.results ?? []).length === 0 ? (
                      <Text className="text-xs text-muted-foreground">
                        No documents uploaded yet.
                      </Text>
                    ) : (
                      documents.data?.results.map((doc) => (
                        <View
                          key={doc.id}
                          className="gap-1 rounded-xl bg-secondary/45 p-3"
                        >
                          <Text className="text-xs font-bold text-foreground">
                            {doc.document_title ||
                              doc.title ||
                              doc.file_title ||
                              `Document #${doc.id}`}
                          </Text>
                          {doc.note ? (
                            <Text
                              numberOfLines={2}
                              className="text-xs text-muted-foreground"
                            >
                              {doc.note}
                            </Text>
                          ) : null}
                        </View>
                      ))
                    )}
                  </Card>
                ) : null}
              </TabsContent>

              <TabsContent value="more" className="mt-4 gap-3">
                {canViewMeetings ? (
                  <Button
                    variant="outline"
                    className="h-14 justify-between rounded-2xl px-4 shadow-none"
                    onPress={() =>
                      router.push({
                        pathname: "/meetings",
                        params: { projectId: String(validProjectId ?? "") },
                      })
                    }
                  >
                    <View className="flex-row items-center gap-3">
                      <Icon as={Video} size={18} className="text-planning" />
                      <Text className="text-sm font-semibold">
                        Project Meetings & AI Summaries
                      </Text>
                    </View>
                    <Icon
                      as={ChevronRight}
                      size={16}
                      className="text-muted-foreground"
                    />
                  </Button>
                ) : null}

                {canViewActivity ? (
                  <Button
                    variant="outline"
                    className="h-14 justify-between rounded-2xl px-4 shadow-none"
                    onPress={() =>
                      router.push({
                        pathname: "/activity",
                        params: { projectId: String(validProjectId ?? "") },
                      })
                    }
                  >
                    <View className="flex-row items-center gap-3">
                      <Icon
                        as={History}
                        size={18}
                        className="text-primary"
                      />
                      <Text className="text-sm font-semibold">
                        Project Activity Logs
                      </Text>
                    </View>
                    <Icon
                      as={ChevronRight}
                      size={16}
                      className="text-muted-foreground"
                    />
                  </Button>
                ) : null}
              </TabsContent>
            </Tabs>
          </ScrollView>
        </View>
      </View>

      <MilestoneFormSheet
        open={milestoneSheetOpen}
        onOpenChange={(open) => {
          setMilestoneSheetOpen(open);
          if (!open) setEditingMilestone(null);
        }}
        initial={editingMilestone}
        nextOrder={(milestonesQuery.data?.length ?? 0) + 1}
        pending={createMilestone.isPending || updateMilestone.isPending}
        error={createMilestone.error ?? updateMilestone.error}
        onSubmit={(input) => {
          if (editingMilestone) {
            updateMilestone.mutate(
              { milestoneId: editingMilestone.id, input },
              {
                onSuccess: () => {
                  setMilestoneSheetOpen(false);
                  setEditingMilestone(null);
                },
              },
            );
          } else {
            createMilestone.mutate(input, {
              onSuccess: () => setMilestoneSheetOpen(false),
            });
          }
        }}
      />

      <ConfirmAlertDialog
        open={!!deletingMilestone}
        onOpenChange={(open) => {
          if (!open) setDeletingMilestone(null);
        }}
        title="Delete milestone?"
        description={
          deletingMilestone
            ? `"${deletingMilestone.name}" and its sprints will be deleted.`
            : undefined
        }
        confirmLabel="Delete milestone"
        pending={deleteMilestone.isPending}
        error={deleteMilestone.error}
        onConfirm={() => {
          if (!deletingMilestone) return;
          deleteMilestone.mutate(deletingMilestone.id, {
            onSuccess: () => setDeletingMilestone(null),
          });
        }}
      />
    </View>
  );
}
