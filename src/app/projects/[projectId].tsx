import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { StatusBar } from "expo-status-bar";
import {
  AlertCircle,
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  Calendar,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  ExternalLink,
  Flag,
  MoreVertical,
  Pencil,
  Plus,
  Settings,
  Star,
  Trash2,
  Wrench,
  Zap,
} from "lucide-react-native";
import { useCallback, useMemo, useState } from "react";

import { Pressable, RefreshControl, ScrollView, View } from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ConfirmAlertDialog } from "@/components/ui/confirm-action";
import {
  Dialog,
  DialogContent,
  DialogTitle,
} from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { Icon } from "@/components/ui/icon";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Text } from "@/components/ui/text";
import {
  MilestoneFormSheet,
  type MilestoneFormSeed,
} from "@/features/milestones/milestone-sprint-sheets";
import {
  formatRelativeDueText,
  formatShortDate,
  getMilestoneStatusInfo,
  getTodayIsoDate,
  getToneClasses,
} from "@/features/milestones/project-ui-helpers";
import { ProjectKnowledgeTab } from "@/features/projects/project-knowledge-tab";
import { ProjectOverviewSheet } from "@/features/projects/project-overview-sheet";
import { ProjectToolsTab } from "@/features/projects/project-tools-tab";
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
  useProjectMeetings,
  useUnitActivityLogs,
} from "@/lib/api/hooks/use-workspace-tools";
import type { MilestoneSprint } from "@/lib/api/types";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/store/use-auth-store";

type ProjectTab = "milestones" | "knowledge";

interface MilestoneCardModel {
  id: number;
  name: string;
  description: string;
  start_date: string | null;
  end_date: string | null;
  estimated_hours: string;
  status?: string;
  is_active: boolean;
  order: number;
  tasks_done: number;
  tasks_total: number;
  sprints_count?: number;
  sprints?: MilestoneSprint[];
  pct: number;
}

export default function ProjectDetailScreen() {
  const { projectId } = useLocalSearchParams<{ projectId?: string }>();
  const selectedWorkspace = useAuthStore((s) => s.selectedWorkspace);
  const parsedUnitId = Number(selectedWorkspace.id);
  const parsedProjectId = Number(projectId);
  const [tab, setTab] = useState<ProjectTab>("milestones");
  const insets = useSafeAreaInsets();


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
  const [expandedMilestoneIds, setExpandedMilestoneIds] = useState<
    Record<number, boolean>
  >({});
  const [milestoneSheetOpen, setMilestoneSheetOpen] = useState(false);
  const [editingMilestone, setEditingMilestone] =
    useState<MilestoneFormSeed | null>(null);
  const [deletingMilestone, setDeletingMilestone] = useState<{
    id: number;
    name: string;
  } | null>(null);
  const [actionMilestone, setActionMilestone] =
    useState<MilestoneCardModel | null>(null);
  const [overviewOpen, setOverviewOpen] = useState(false);
  const [toolsSheetOpen, setToolsSheetOpen] = useState(false);

  useFocusEffect(
  useCallback(() => {
    return () => {
      setToolsSheetOpen(false);
    };
  }, []),
);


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
  const toolsEnabled = toolsSheetOpen && Boolean(unitId && validProjectId);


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
  const meetingsPreview = useProjectMeetings(
    unitId ?? 0,
    validProjectId ?? 0,
    "",
    toolsEnabled && canViewMeetings,
  );
  const activityPreview = useUnitActivityLogs(
    unitId ?? 0,
    validProjectId,
    toolsEnabled && canViewActivity,
  );

  const allMilestones = useMemo<MilestoneCardModel[]>(() => {
    const fullList = milestonesQuery.data;
    if (fullList && fullList.length > 0) {
      return fullList.map((m) => ({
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
        sprints: m.sprints,
        pct: Math.min(100, Math.max(0, Math.round(m.progress_percent))),
      }));
    }
    return (data?.milestones.items ?? []).map((item) => ({
      id: item.id,
      name: item.name,
      description: "",
      start_date: null,
      end_date: item.end_date,
      estimated_hours: "0",
      status: undefined,
      is_active: item.is_active,
      order: 0,
      tasks_done: item.tasks_done,
      tasks_total: item.tasks_total,
      sprints_count: undefined,
      sprints: undefined,
      pct:
        item.tasks_total > 0
          ? Math.round((item.tasks_done / item.tasks_total) * 100)
          : 0,
    }));
  }, [data?.milestones.items, milestonesQuery.data]);

  const milestoneCounts = useMemo(() => {
    const todayIso = getTodayIsoDate();
    let active = 0;
    let overdue = 0;
    for (const m of allMilestones) {
      if (m.is_active) active += 1;
      if (m.end_date && m.end_date < todayIso && m.pct < 100) overdue += 1;
    }
    return {
      all: allMilestones.length || (data?.milestones.total ?? 0),
      active: allMilestones.length > 0 ? active : (data?.milestones.active ?? 0),
      overdue:
        allMilestones.length > 0 ? overdue : (data?.milestones.overdue ?? 0),
    };
  }, [allMilestones, data?.milestones]);

  const filteredMilestones = useMemo(() => {
    const todayIso = getTodayIsoDate();
    return allMilestones.filter((m) => {
      if (milestoneFilter === "active") return m.is_active;
      if (milestoneFilter === "overdue") {
        return Boolean(m.end_date) && m.end_date! < todayIso && m.pct < 100;
      }
      return true;
    });
  }, [allMilestones, milestoneFilter]);

  function openMilestoneDetail(milestoneId: number, title: string, sprintId?: number) {
    if (!unitId || !validProjectId) return;
    router.push({
      pathname: "/milestones/[milestoneId]",
      params: {
        milestoneId: String(milestoneId),
        ...(sprintId ? { sprintId: String(sprintId) } : {}),
        unitId: String(unitId),
        projectId: String(validProjectId),
        title,
      },
    });
  }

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
            <Text className="text-xs text-blue-200" numberOfLines={1}>
              {selectedWorkspace.name}
            </Text>
          </View>
          <View className="flex-row items-center gap-1.5">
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

  <Button
    variant="navyGhost"
    size="icon"
    className="size-10"
    accessibilityLabel="Project tools"
    onPress={() => setToolsSheetOpen(true)}
  >
    <Icon as={Wrench} size={18} className="text-white" />
  </Button>

  <Button
    variant="navyGhost"
    size="icon"
    className="size-10"
    accessibilityLabel="Project settings and overview"
    onPress={() => setOverviewOpen(true)}
  >
    <Icon as={Settings} size={18} className="text-white" />
  </Button>
</View>

        </SafeAreaView>

        <View className="flex-1 overflow-hidden rounded-t-3xl bg-background">
          <ScrollView
            className="flex-1"
            contentContainerClassName="gap-4 px-4 pt-0"
            contentContainerStyle={{ paddingBottom: Math.max(insets.bottom, 16) + 24 }}
            showsVerticalScrollIndicator={false}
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
              <TabsList className="-mx-4 h-12 w-auto flex-row rounded-none border-b border-border bg-card px-2 py-0">
  {/* 1. Milestones */}
  <TabsTrigger
    value="milestones"
    className="relative h-full flex-1 rounded-none border-0 bg-transparent px-1 shadow-none dark:border-transparent dark:bg-transparent"
  >
    <View className="flex-row items-center gap-1.5">
      <Text
        numberOfLines={1}
        className={
          tab === "milestones"
            ? "text-sm font-bold text-foreground"
            : "text-sm font-medium text-muted-foreground"
        }
      >
        Milestones
      </Text>
      <View
        className={cn(
          "min-w-5 items-center justify-center rounded-full px-1.5 py-0.5",
          tab === "milestones" ? "bg-pastel-info" : "bg-muted",
        )}
      >
        <Text
          className={cn(
            "text-micro font-bold leading-none",
            tab === "milestones" ? "text-primary" : "text-muted-foreground",
          )}
        >
          {milestoneCounts.all > 99 ? "99+" : milestoneCounts.all}
        </Text>
      </View>
    </View>
    {tab === "milestones" ? (
      <View
        pointerEvents="none"
        className="absolute inset-x-0 bottom-0 h-[2.5px] bg-primary"
      />
    ) : null}
  </TabsTrigger>

  {/* 2. Knowledge */}
  <TabsTrigger
    value="knowledge"
    className="relative h-full flex-1 rounded-none border-0 bg-transparent px-1 shadow-none dark:border-transparent dark:bg-transparent"
  >
    <View className="flex-row items-center gap-1.5">
      <Text
        numberOfLines={1}
        className={
          tab === "knowledge"
            ? "text-sm font-bold text-foreground"
            : "text-sm font-medium text-muted-foreground"
        }
      >
        Knowledge
      </Text>
      {(() => {
        const knowledgeCount =
          (briefs.data?.results?.length ?? 0) +
          (discovery.data?.results?.length ?? 0) +
          (competitors.data?.results?.length ?? 0) +
          (documents.data?.results?.length ?? 0);
        return knowledgeCount > 0 ? (
          <View
            className={cn(
              "min-w-5 items-center justify-center rounded-full px-1.5 py-0.5",
              tab === "knowledge" ? "bg-pastel-info" : "bg-muted",
            )}
          >
            <Text
              className={cn(
                "text-micro font-bold leading-none",
                tab === "knowledge" ? "text-primary" : "text-muted-foreground",
              )}
            >
              {knowledgeCount > 99 ? "99+" : knowledgeCount}
            </Text>
          </View>
        ) : null;
      })()}
    </View>
    {tab === "knowledge" ? (
      <View
        pointerEvents="none"
        className="absolute inset-x-0 bottom-0 h-[2.5px] bg-primary"
      />
    ) : null}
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
                    {/* Two KPI Summary Cards (Radio-Tile Style) */}
<View className="flex-row gap-2.5">
  <Pressable
    accessibilityRole="button"
    accessibilityState={{ selected: focusMode === "milestones" }}
    onPress={() => setFocusMode("milestones")}
    className={cn(
      "flex-1 justify-between rounded-2xl border p-3.5 shadow-xs shadow-black/5 active:opacity-85",
      focusMode === "milestones"
        ? "border-warning bg-pastel-warning/85"
        : "border-border/80 bg-pastel-warning/45",
    )}
  >
    <View className="flex-row items-center justify-between">
      <View className="flex-row items-center gap-1.5">
        <Icon as={Flag} size={15} className="text-warning" />
        <Text className="text-xs font-semibold text-muted-foreground">
          Milestones
        </Text>
      </View>

      <View
        className={cn(
          "size-4 items-center justify-center rounded-full border bg-card/80",
          focusMode === "milestones" ? "border-warning" : "border-border",
        )}
      >
        {focusMode === "milestones" ? (
          <View className="size-2 rounded-full bg-warning" />
        ) : null}
      </View>
    </View>

    <View className="mt-3 gap-0.5">
      <Text className="text-2xl font-bold tracking-tight text-foreground">
        {data.milestones.total}
      </Text>
      <Text
        numberOfLines={1}
        className="text-caption font-medium text-muted-foreground"
      >
        {data.milestones.overdue} overdue
      </Text>
    </View>
  </Pressable>

  <Pressable
    accessibilityRole="button"
    accessibilityState={{ selected: focusMode === "sprints" }}
    onPress={() => setFocusMode("sprints")}
    className={cn(
      "flex-1 justify-between rounded-2xl border p-3.5 shadow-xs shadow-black/5 active:opacity-85",
      focusMode === "sprints"
        ? "border-primary bg-pastel-info/70"
        : "border-border/80 bg-pastel-info/35",
    )}
  >
    <View className="flex-row items-center justify-between">
      <View className="flex-row items-center gap-1.5">
        <Icon as={Zap} size={15} className="text-primary" />
        <Text className="text-xs font-semibold text-muted-foreground">
          Sprints
        </Text>
      </View>

      <View
        className={cn(
          "size-4 items-center justify-center rounded-full border bg-card/80",
          focusMode === "sprints" ? "border-primary" : "border-border",
        )}
      >
        {focusMode === "sprints" ? (
          <View className="size-2 rounded-full bg-primary" />
        ) : null}
      </View>
    </View>

    <View className="mt-3 gap-0.5">
      <Text className="text-2xl font-bold tracking-tight text-foreground">
        {data.sprints.total}
      </Text>
      <Text
        numberOfLines={1}
        className="text-caption font-medium text-muted-foreground"
      >
        {data.sprints.running ?? 0} running
      </Text>
    </View>
  </Pressable>
</View>


                    {focusMode === "milestones" ? (
                      <View className="gap-3">
                        {/* Section Header + Milestone CTA */}
<View className="flex-row items-center justify-between gap-2 pt-0.5">
  <Text className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
    Milestones ({filteredMilestones.length})
  </Text>

  {canAddMilestone && unitId && validProjectId ? (
    <Button
      variant="navy"
      size="sm"
      className="h-9 gap-1 rounded-full px-3.5 py-0 shadow-none"
      onPress={() => {
        setEditingMilestone(null);
        setMilestoneSheetOpen(true);
      }}
    >
      <Icon as={Plus} size={14} className="text-white" />
      <Text className="text-xs font-semibold text-white">Milestone</Text>
    </Button>
  ) : null}
</View>

{/* Filter Chips Row */}
<View className="flex-row items-center gap-2">
  {(
    [
      { key: "all", label: "All", count: milestoneCounts.all },
      { key: "active", label: "Active", count: milestoneCounts.active },
      { key: "overdue", label: "Overdue", count: milestoneCounts.overdue },
    ] as const
  ).map((mode) => {
    const selected = milestoneFilter === mode.key;
    return (
      <Pressable
        key={mode.key}
        accessibilityRole="button"
        accessibilityState={{ selected }}
        onPress={() => setMilestoneFilter(mode.key)}
        className={cn(
          "h-9 flex-row items-center gap-1.5 rounded-full border px-3.5",
          selected
            ? "border-brand-navy bg-brand-navy"
            : "border-border/80 bg-card",
        )}
      >
        <Text
          className={cn(
            "text-xs",
            selected
              ? "font-semibold text-white"
              : "font-medium text-foreground",
          )}
        >
          {mode.label}
        </Text>
        <View
          className={cn(
            "min-w-5 items-center justify-center rounded-full px-1.5 py-0.5",
            selected ? "bg-white/20" : "bg-muted/80",
          )}
        >
          <Text
            className={cn(
              "text-micro font-bold leading-none",
              selected ? "text-white" : "text-muted-foreground",
            )}
          >
            {mode.count}
          </Text>
        </View>
      </Pressable>
    );
  })}
</View>


                        {filteredMilestones.length === 0 ? (
                          <EmptyState
                            icon={Flag}
                            title={
                              milestoneFilter === "overdue"
                                ? "No overdue milestones"
                                : "No milestones found"
                            }
                            description="Switch the filter or create a new milestone to organize sprints."
                          />
                        ) : (
                          filteredMilestones.map((item) => {
                            const statusInfo = getMilestoneStatusInfo({
                              status: item.status,
                              is_active: item.is_active,
                              end_date: item.end_date,
                              pct: item.pct,
                              sprints_count: item.sprints_count,
                            });
                            const tone = getToneClasses(statusInfo.tone);
                            const dateLabel = formatShortDate(item.end_date);
                            const relLabel = formatRelativeDueText(
                              item.end_date,
                              statusInfo.label === "Done",
                            );
                            const dueText = [dateLabel, relLabel]
                              .filter(Boolean)
                              .join(" · ");
                            const sprintsCount = item.sprints_count ?? 0;
                            const isExpanded = Boolean(
                              expandedMilestoneIds[item.id],
                            );
                            const hasEmbeddedSprints =
                              (item.sprints?.length ?? 0) > 0;

                            return (
                              <View
  key={item.id}
  className="overflow-hidden rounded-2xl border border-border/80 bg-card shadow-xs shadow-black/5"
>
  <Pressable
    accessibilityRole="button"
    onPress={() => openMilestoneDetail(item.id, item.name)}
    className="active:opacity-90"
  >
    {/* Band 1: Title, Description, Status Pill & ⋮ */}
    <View className="flex-row items-start justify-between gap-2 px-4 pt-3.5">
      <View className="min-w-0 flex-1 gap-0.5">
        <Text
          className="text-subhead font-bold text-foreground"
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
        <View className={cn("rounded-full px-2.5 py-0.5", tone.pillBg)}>
          <Text
            className={cn(
              "bg-transparent text-micro font-bold",
              tone.pillText,
            )}
          >
            {statusInfo.label}
          </Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Actions for ${item.name}`}
          hitSlop={8}
          onPress={(e) => {
            e.stopPropagation();
            setActionMilestone(item);
          }}
          className="size-7 items-center justify-center rounded-full active:bg-secondary"
        >
          <Icon
            as={MoreVertical}
            size={15}
            className="text-muted-foreground"
          />
        </Pressable>
      </View>
    </View>

    {/* Band 2: Task Count + Percentage + Clean Full-Width Bar (No 0% Dot) */}
    <View className="gap-2 px-4 pb-3.5 pt-3">
      <View className="flex-row items-center justify-between">
        <View className="flex-row items-center gap-1.5">
          <Icon
            as={CheckCircle2}
            size={13}
            className="text-muted-foreground"
          />
          <Text className="text-caption font-medium text-muted-foreground">
            {item.tasks_done}/{item.tasks_total} tasks
          </Text>
        </View>
        <Text className="text-xs font-bold text-primary">{item.pct}%</Text>
      </View>

      <View className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
        {item.pct > 0 ? (
          <View
            style={{ width: `${Math.min(100, item.pct)}%` }}
            className="h-full rounded-full bg-primary"
          />
        ) : null}
      </View>
    </View>

    {/* Band 3: Tinted Footer Strip (Due Date + Sprints Toggle) */}
    <View className="flex-row items-center justify-between border-t border-border/50 bg-muted/35 px-4 py-2">
      {dueText ? (
        <View className="min-w-0 flex-1 flex-row items-center gap-1.5 pr-2">
          <Icon
            as={Calendar}
            size={12}
            className={
              statusInfo.isOverdue ? "text-warning" : "text-muted-foreground"
            }
          />
          <Text
            numberOfLines={1}
            className={cn(
              "text-micro font-semibold",
              statusInfo.isOverdue
                ? "text-warning"
                : "font-medium text-muted-foreground",
            )}
          >
            {dueText}
          </Text>
        </View>
      ) : (
        <Text className="text-micro font-medium text-muted-foreground">
          No due date
        </Text>
      )}

      {sprintsCount > 0 ? (
        <Pressable
          accessibilityRole="button"
          hitSlop={6}
          onPress={(e) => {
            e.stopPropagation();
            if (hasEmbeddedSprints) {
              setExpandedMilestoneIds((prev) => ({
                ...prev,
                [item.id]: !prev[item.id],
              }));
            } else {
              openMilestoneDetail(item.id, item.name);
            }
          }}
          className="flex-row items-center gap-1 rounded-full bg-pastel-info px-2.5 py-0.5 active:opacity-80"
        >
          <Icon as={Zap} size={11} className="text-primary" />
          <Text className="text-micro font-bold text-primary">
            {sprintsCount} {sprintsCount === 1 ? "sprint" : "sprints"}
          </Text>
          <Icon
            as={isExpanded ? ChevronUp : ChevronDown}
            size={11}
            className="text-primary"
          />
        </Pressable>
      ) : (
        <Text className="text-micro font-medium text-muted-foreground">
          No sprints
        </Text>
      )}
    </View>
  </Pressable>

  {/* Inline Expanded Sprint Preview (Preserved) */}
  {isExpanded && hasEmbeddedSprints ? (
    <View className="divide-y divide-border/50 border-t border-border/60 bg-secondary/35">
      {item.sprints!.slice(0, 4).map((sp) => (
        <Pressable
          key={sp.id}
          accessibilityRole="button"
          onPress={() => openMilestoneDetail(item.id, item.name, sp.id)}
          className="flex-row items-center justify-between gap-2 px-3.5 py-2.5 active:bg-secondary/60"
        >
          <View className="min-w-0 flex-1 flex-row items-center gap-2">
            <View
              className={cn(
                "size-2 rounded-full",
                sp.is_active ? "bg-primary" : "bg-muted-foreground/45",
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
                {formatShortDate(sp.end_date)}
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
      {item.sprints!.length > 4 ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => openMilestoneDetail(item.id, item.name)}
          className="px-3.5 py-2"
        >
          <Text className="text-xs font-bold text-primary">
            View all {item.sprints!.length} sprints ›
          </Text>
        </Pressable>
      ) : null}
    </View>
  ) : null}
</View>

                              
                            );
                          })
                        )}
                      </View>
                    ) : (
                      <View className="gap-3">
  {(() => {
    const dashboardData = data!;
    const allMilestoneGroups = (milestonesQuery.data ?? [])
      .filter((m) => m.total_sprint_count > 0 || (m.sprints?.length ?? 0) > 0)
      .sort((a, b) => b.total_sprint_count - a.total_sprint_count);

    const activeMilestoneGroups = (milestonesQuery.data ?? [])
      .filter(
        (m) =>
          m.active_sprint_count > 0 ||
          (m.sprints ?? []).some((s) => s.is_active),
      )
      .sort((a, b) => b.active_sprint_count - a.active_sprint_count);

    const totalAllCount = allMilestoneGroups.reduce(
      (sum, m) => sum + (m.total_sprint_count || m.sprints?.length || 0),
      0,
    );
    const totalActiveCount = activeMilestoneGroups.reduce(
      (sum, m) =>
        sum +
        (m.active_sprint_count ||
          (m.sprints ?? []).filter((s) => s.is_active).length),
      0,
    );

    const milestonesWithSprints =
      sprintFilter === "active" ? activeMilestoneGroups : allMilestoneGroups;

    return (
      <>
        {/* Section Header */}
        <View className="flex-row items-center justify-between pt-0.5">
          <Text className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Sprints by milestone
          </Text>
          <Text className="text-xs text-muted-foreground">
            {sprintFilter === "active" ? totalActiveCount : totalAllCount} shown
          </Text>
        </View>

        {/* Filter Pills with Count Badges */}
        <View className="flex-row items-center gap-2">
          {(
            [
              {
                key: "all" as const,
                label: "All",
                count: totalAllCount || dashboardData.sprints.total,
              },
              {
                key: "active" as const,
                label: "Active",
                count: totalActiveCount || (dashboardData.sprints.running ?? 0),
              },
            ] as const
          ).map((mode) => {
            const selected = sprintFilter === mode.key;
            return (
              <Pressable
                key={mode.key}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                onPress={() => setSprintFilter(mode.key)}
                className={cn(
                  "h-9 flex-row items-center gap-1.5 rounded-full border px-3.5",
                  selected
                    ? "border-brand-navy bg-brand-navy"
                    : "border-border/80 bg-card",
                )}
              >
                <Text
                  className={cn(
                    "text-xs",
                    selected
                      ? "font-semibold text-white"
                      : "font-medium text-foreground",
                  )}
                >
                  {mode.label}
                </Text>
                <View
                  className={cn(
                    "min-w-5 items-center justify-center rounded-full px-1.5 py-0.5",
                    selected ? "bg-white/20" : "bg-muted/80",
                  )}
                >
                  <Text
                    className={cn(
                      "text-micro font-bold leading-none",
                      selected ? "text-white" : "text-muted-foreground",
                    )}
                  >
                    {mode.count}
                  </Text>
                </View>
              </Pressable>
            );
          })}
        </View>

        {milestonesWithSprints.length === 0 ? (
          <EmptyState
            icon={Zap}
            title={
              sprintFilter === "active"
                ? "No active sprints"
                : "No sprints found"
            }
            description={
              sprintFilter === "active"
                ? "Switch to All to inspect upcoming or completed sprints."
                : "Open any milestone to add and manage sprints."
            }
          />
        ) : (
          milestonesWithSprints.map((milestone) => {
            const embedded = (milestone.sprints ?? []).filter((s) =>
              sprintFilter === "active" ? s.is_active : true,
            );
            const count =
              sprintFilter === "active"
                ? milestone.active_sprint_count
                : milestone.total_sprint_count;

            return (
              <View
                key={milestone.id}
                className="overflow-hidden rounded-2xl border border-border/80 bg-card shadow-xs shadow-black/5"
              >
                {/* Milestone Group Header */}
                <Pressable
                  accessibilityRole="button"
                  onPress={() =>
                    openMilestoneDetail(milestone.id, milestone.name)
                  }
                    className="flex-row items-center justify-between gap-2 bg-muted/35 px-4 py-3 active:bg-secondary/60"
                >
                  <View className="min-w-0 flex-1 flex-row items-center gap-2">
                    <View className="size-6 items-center justify-center rounded-lg bg-pastel-warning">
                      <Icon as={Flag} size={12} className="text-warning" />
                    </View>
                    <Text
                      numberOfLines={1}
                      className="flex-1 text-xs font-bold text-foreground"
                    >
                      {milestone.name}
                    </Text>
                  </View>

                  <View className="flex-row items-center gap-1.5">
                    <View className="flex-row items-center gap-1 rounded-full bg-pastel-info px-2.5 py-0.5">
                      <Icon as={Zap} size={10} className="text-primary" />
                      <Text className="text-micro font-bold text-primary">
                        {count} {count === 1 ? "sprint" : "sprints"}
                      </Text>
                    </View>
                    <Icon
                      as={ChevronRight}
                      size={14}
                      className="text-muted-foreground"
                    />
                  </View>
                </Pressable>

                {/* Sprint Rows */}
                {embedded.length > 0 ? (
                  <View className="divide-y divide-border/50">
                    {embedded.map((sp) => (
                      <Pressable
                        key={sp.id}
                        accessibilityRole="button"
                        onPress={() =>
                          openMilestoneDetail(
                            milestone.id,
                            milestone.name,
                            sp.id,
                          )
                        }
                        className="flex-row items-center justify-between gap-3 px-4 py-3 active:bg-secondary/40"
                      >
                        <View className="min-w-0 flex-1 gap-1">
                          <Text
                            numberOfLines={1}
                            className="text-xs font-semibold text-foreground"
                          >
                            {sp.name}
                          </Text>
                          <View className="flex-row items-center gap-1">
                            <Icon
                              as={Calendar}
                              size={11}
                              className="text-muted-foreground"
                            />
                            <Text className="text-micro text-muted-foreground">
                              {sp.end_date
                                ? `Due ${formatShortDate(sp.end_date)}`
                                : "No due date"}
                            </Text>
                          </View>
                        </View>

                        <View className="flex-row items-center gap-2">
                          <View
                            className={cn(
                              "rounded-full px-2 py-0.5",
                              sp.is_active ? "bg-pastel-success" : "bg-muted",
                            )}
                          >
                            <Text
                              className={cn(
                                "bg-transparent text-micro font-semibold",
                                sp.is_active
                                  ? "text-success"
                                  : "text-muted-foreground",
                              )}
                            >
                              {sp.is_active ? "Active" : "Inactive"}
                            </Text>
                          </View>
                          <Icon
                            as={ChevronRight}
                            size={14}
                            className="text-muted-foreground"
                          />
                        </View>
                      </Pressable>
                    ))}
                  </View>
                ) : null}
              </View>
            );
          })
        )}
      </>
    );
  })()}
</View>

)}</>
                ) : null}
              </TabsContent>

              <TabsContent value="knowledge" className="mt-4">
                <ProjectKnowledgeTab
                  canViewBrief={canViewBrief}
                  canViewDiscovery={canViewDiscovery}
                  canViewCompetitor={canViewCompetitor}
                  canViewDocuments={canViewDocuments}
                  briefs={briefs.data?.results ?? []}
                  discovery={discovery.data?.results ?? []}
                  competitors={competitors.data?.results ?? []}
                  documents={documents.data?.results ?? []}
                  loading={
                    briefs.isLoading ||
                    discovery.isLoading ||
                    competitors.isLoading ||
                    documents.isLoading
                  }
                  error={
                    briefs.error ??
                    discovery.error ??
                    competitors.error ??
                    documents.error
                  }
                />
              </TabsContent>

              <TabsContent value="more" className="mt-4">
                <ProjectToolsTab
                  projectId={validProjectId}
                  canViewMeetings={canViewMeetings}
                  canViewActivity={canViewActivity}
                  meetings={
                    meetingsPreview.data?.pages.flatMap((p) => p.results) ?? []
                  }
                  activities={
                    activityPreview.data?.pages.flatMap((p) => p.results) ?? []
                  }
                />
              </TabsContent>
            </Tabs>
          </ScrollView>
        </View>
      </View>

      {/* Milestone Actions Bottom Sheet (⋮) */}
      <Dialog
        open={!!actionMilestone}
        onOpenChange={(open) => !open && setActionMilestone(null)}
      >
        {actionMilestone ? (
          <DialogContent variant="sheet" className="gap-3 px-5 pb-6 pt-3">
            <View className="mx-auto h-1 w-10 rounded-full bg-border" />
            <View className="gap-0.5 pr-10">
              <Text className="text-xs font-medium text-muted-foreground">
                Milestone actions
              </Text>
              <DialogTitle className="text-lg font-bold text-foreground">
                {actionMilestone.name}
              </DialogTitle>
            </View>
            <View className="divide-y divide-border/50 rounded-2xl border border-border/80 bg-card">
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  const m = actionMilestone;
                  setActionMilestone(null);
                  openMilestoneDetail(m.id, m.name);
                }}
                className="flex-row items-center gap-3 px-4 py-3.5 active:bg-secondary/50"
              >
                <Icon as={ExternalLink} size={17} className="text-primary" />
                <Text className="text-sm font-semibold text-foreground">
                  Open milestone & sprints
                </Text>
              </Pressable>

              {canEditMilestone ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    const m = actionMilestone;
                    setActionMilestone(null);
                    setEditingMilestone({
                      id: m.id,
                      name: m.name,
                      description: m.description,
                      start_date: m.start_date,
                      end_date: m.end_date,
                      estimated_hours: m.estimated_hours,
                      status: m.status,
                      is_active: m.is_active,
                      order: m.order,
                    });
                    setMilestoneSheetOpen(true);
                  }}
                  className="flex-row items-center gap-3 px-4 py-3.5 active:bg-secondary/50"
                >
                  <Icon
                    as={Pencil}
                    size={17}
                    className="text-muted-foreground"
                  />
                  <Text className="text-sm font-semibold text-foreground">
                    Edit milestone
                  </Text>
                </Pressable>
              ) : null}

              {canDeleteMilestone ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    const m = actionMilestone;
                    setActionMilestone(null);
                    setDeletingMilestone({ id: m.id, name: m.name });
                  }}
                  className="flex-row items-center gap-3 px-4 py-3.5 active:bg-destructive/10"
                >
                  <Icon as={Trash2} size={17} className="text-destructive" />
                  <Text className="text-sm font-semibold text-destructive">
                    Delete milestone
                  </Text>
                </Pressable>
              ) : null}
            </View>
          </DialogContent>
        ) : null}
      </Dialog>

      <ProjectOverviewSheet
        open={overviewOpen}
        onOpenChange={setOverviewOpen}
        dashboard={data}
        workspaceName={selectedWorkspace.name}
      />

      {/* Project Tools Bottom Sheet */}
<Dialog open={toolsSheetOpen} onOpenChange={setToolsSheetOpen}>
  <DialogContent variant="sheet" className="max-h-[82%] gap-3 px-5 pb-6 pt-3">
    <View className="mx-auto h-1 w-10 rounded-full bg-border" />
    <View className="gap-0.5 pr-10">
      <Text className="text-xs font-medium text-muted-foreground">
        {data?.project?.title ?? "Project"}
      </Text>
      <DialogTitle className="text-lg font-bold text-foreground">
        Project tools
      </DialogTitle>
    </View>

    <ScrollView
      showsVerticalScrollIndicator={false}
      contentContainerStyle={{ paddingBottom: Math.max(insets.bottom, 12) }}
    >
      <ProjectToolsTab
        projectId={validProjectId}
        canViewMeetings={canViewMeetings}
        canViewActivity={canViewActivity}
        meetings={
          meetingsPreview.data?.pages.flatMap((p) => p.results) ?? []
        }
        activities={
          activityPreview.data?.pages.flatMap((p) => p.results) ?? []
        }
      />
    </ScrollView>
  </DialogContent>
</Dialog>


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
