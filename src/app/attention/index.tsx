import { router, useLocalSearchParams } from "expo-router";
import {
  AlertTriangle,
  Calendar,
  ChevronRight,
  CircleCheck,
  Clock,
  Flame,
  ShieldAlert,
  User,
} from "lucide-react-native";
import { useMemo, useState } from "react";
import { RefreshControl, ScrollView, View } from "react-native";

import { FeatureScreen } from "@/components/layout/feature-screen";
import { ApiFeedback, LoadMore } from "@/components/ui/api-feedback";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Icon } from "@/components/ui/icon";
import {
  getPriorityMeta,
  PriorityPill,
  StatusPill,
} from "@/components/ui/semantic-pills";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Text } from "@/components/ui/text";
import { useInfiniteScroll } from "@/hooks/use-infinite-scroll";
import { useBusinessUnitDashboard } from "@/lib/api/hooks/use-business-units";
import {
  useUnitNeedsAttention,
  useUnitOverview,
  useUnitOverviewTasks,
} from "@/lib/api/hooks/use-unit-overview";
import type {
  UnitOverviewNeedsAttentionRow,
  UnitOverviewTaskRow,
} from "@/lib/api/types";
import { yesterdayIsoDate } from "@/lib/api/unit-overview";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/store/use-auth-store";

type AttentionTab = "overdue" | "urgent" | "alerts";

function resolveTabParam(raw?: string): AttentionTab {
  if (raw === "urgent" || raw === "alerts") return raw;
  return "overdue";
}

function formatShortDate(raw?: string | null): string {
  if (!raw) return "";
  const trimmed = raw.trim().slice(0, 10);
  const parsed = new Date(`${trimmed}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return trimmed;
  return parsed.toLocaleDateString([], { month: "short", day: "numeric" });
}

function dedupeTasks(pages?: { results: UnitOverviewTaskRow[] }[]): UnitOverviewTaskRow[] {
  if (!pages) return [];
  const seen = new Set<number>();
  const out: UnitOverviewTaskRow[] = [];
  for (const page of pages) {
    for (const row of page.results ?? []) {
      if (seen.has(row.id)) continue;
      seen.add(row.id);
      out.push(row);
    }
  }
  return out;
}

function alertMeta(row: UnitOverviewNeedsAttentionRow) {
  if (row.type === "milestone_blocked") {
    return {
      label: "Blocked",
      icon: ShieldAlert,
      iconBg: "bg-destructive/12",
      iconColor: "text-destructive",
      pillClass: "border-destructive/30 bg-destructive/10",
      pillText: "text-destructive",
    };
  }
  if (row.type === "milestone_overdue") {
    return {
      label: "Overdue",
      icon: AlertTriangle,
      iconBg: row.severity === "critical" ? "bg-destructive/12" : "bg-pastel-warning",
      iconColor: row.severity === "critical" ? "text-destructive" : "text-warning",
      pillClass:
        row.severity === "critical"
          ? "border-destructive/30 bg-destructive/10"
          : "border-warning/35 bg-pastel-warning/75",
      pillText: row.severity === "critical" ? "text-destructive" : "text-warning",
    };
  }
  return {
    label: "Pending review",
    icon: Clock,
    iconBg: "bg-pastel-warning",
    iconColor: "text-warning",
    pillClass: "border-warning/35 bg-pastel-warning/75",
    pillText: "text-warning",
  };
}

export default function AttentionScreen() {
  const params = useLocalSearchParams<{ tab?: string }>();
  const [tab, setTab] = useState<AttentionTab>(() => resolveTabParam(params.tab));

  const selectedWorkspace = useAuthStore((s) => s.selectedWorkspace);
  const parsedUnitId = Number(selectedWorkspace.id);
  const unitId =
    Number.isFinite(parsedUnitId) && parsedUnitId > 0 ? parsedUnitId : undefined;

  const overdueQueryParams = useMemo(
    () => ({ due_before: yesterdayIsoDate() }),
    [],
  );
  const urgentQueryParams = useMemo(() => ({ priority: "urgent" }), []);

  const overviewQuery = useUnitOverview(unitId);
  const dashboardQuery = useBusinessUnitDashboard(unitId);
  const overdueQuery = useUnitOverviewTasks(unitId, overdueQueryParams, true);
  const urgentQuery = useUnitOverviewTasks(unitId, urgentQueryParams, true);
  const alertsQuery = useUnitNeedsAttention(unitId, true);

  const overdueTasks = useMemo(
    () => dedupeTasks(overdueQuery.data?.pages),
    [overdueQuery.data?.pages],
  );
  const urgentTasks = useMemo(
    () => dedupeTasks(urgentQuery.data?.pages),
    [urgentQuery.data?.pages],
  );
  const alerts = useMemo(
    () => alertsQuery.data?.pages.flatMap((page) => page.results ?? []) ?? [],
    [alertsQuery.data?.pages],
  );

  const overdueCount =
    overdueQuery.data?.pages[0]?.count ??
    overviewQuery.data?.cards?.overdue_tasks?.total ??
    dashboardQuery.data?.tasks?.overdue;
  const urgentCount =
    urgentQuery.data?.pages[0]?.count ??
    dashboardQuery.data?.tasks?.by_priority?.urgent;
  const alertsCount = alertsQuery.data?.pages[0]?.count;

  const activeQuery =
    tab === "overdue"
      ? overdueQuery
      : tab === "urgent"
        ? urgentQuery
        : alertsQuery;
  const scrollController = useInfiniteScroll(activeQuery);

  const isRefreshing =
    overviewQuery.isRefetching ||
    dashboardQuery.isRefetching ||
    overdueQuery.isRefetching ||
    urgentQuery.isRefetching ||
    alertsQuery.isRefetching;

  function handleRefresh() {
    void overviewQuery.refetch();
    void dashboardQuery.refetch();
    void overdueQuery.refetch();
    void urgentQuery.refetch();
    void alertsQuery.refetch();
  }

  function handleOpenTask(task: UnitOverviewTaskRow) {
    if (!unitId) return;
    if (task.feature?.id) {
      router.push({
        pathname: "/tasks/[taskId]",
        params: {
          taskId: String(task.id),
          unitId: String(unitId),
          projectId: String(task.product.id),
          milestoneId: String(task.milestone.id),
          sprintId: String(task.feature.id),
        },
      });
      return;
    }
    router.push({
      pathname: "/milestones/[milestoneId]",
      params: {
        milestoneId: String(task.milestone.id),
        unitId: String(unitId),
        projectId: String(task.product.id),
        title: task.milestone.name,
      },
    });
  }

  function handleOpenAlert(row: UnitOverviewNeedsAttentionRow) {
    if (row.type === "time_pending_review") {
      router.push({
        pathname: "/hours",
        params: { tab: "pending" },
      });
      return;
    }
    if (!unitId || !row.project?.id || !row.milestone?.id) return;
    router.push({
      pathname: "/milestones/[milestoneId]",
      params: {
        milestoneId: String(row.milestone.id),
        unitId: String(unitId),
        projectId: String(row.project.id),
        title: row.milestone.name,
      },
    });
  }

  function renderTaskCard(task: UnitOverviewTaskRow) {
    const priorityMeta = getPriorityMeta(task.priority);
    const contextLabel = [
      task.product.title,
      task.milestone.serial_number
        ? `${task.milestone.serial_number} · ${task.milestone.name}`
        : task.milestone.name,
      task.feature?.name,
    ]
      .filter(Boolean)
      .join(" · ");

    return (
      <Card
        key={task.id}
        className="overflow-hidden rounded-2xl border-border/70 py-0 shadow-none"
      >
        <Button
          variant="ghost"
          className="h-auto flex-row items-center gap-3 rounded-2xl px-3.5 py-3.5"
          onPress={() => handleOpenTask(task)}
        >
          <View className={cn("h-11 w-1 rounded-full", priorityMeta.bar)} />

          <View className="min-w-0 flex-1 gap-1.5">
            <Text
              className="text-sm font-semibold text-foreground"
              numberOfLines={2}
            >
              {task.title}
            </Text>

            <Text
              className="text-xs text-muted-foreground"
              numberOfLines={1}
            >
              {contextLabel}
            </Text>

            <View className="flex-row flex-wrap items-center gap-1.5 pt-0.5">
              {task.status?.label || task.status?.name ? (
                <StatusPill label={task.status.label || task.status.name} />
              ) : null}

              <PriorityPill priority={task.priority} />

              {task.days_overdue > 0 ? (
                <Badge
                  variant="secondary"
                  className="border border-destructive/30 bg-destructive/10 px-2 py-0.5"
                >
                  <Text className="text-micro font-bold text-destructive">
                    {task.days_overdue}d overdue
                  </Text>
                </Badge>
              ) : task.due_date ? (
                <View className="flex-row items-center gap-1 rounded-full bg-secondary px-2 py-0.5">
                  <Icon as={Calendar} size={11} className="text-muted-foreground" />
                  <Text className="text-micro font-medium text-muted-foreground">
                    {formatShortDate(task.due_date)}
                  </Text>
                </View>
              ) : null}

              {task.assignees.length > 0 ? (
                <View className="flex-row items-center gap-1">
                  <Icon as={User} size={11} className="text-muted-foreground" />
                  <Text
                    className="text-micro font-medium text-muted-foreground"
                    numberOfLines={1}
                  >
                    {task.assignees.length === 1
                      ? task.assignees[0].name
                      : `${task.assignees.length} assignees`}
                  </Text>
                </View>
              ) : null}
            </View>
          </View>

          <Icon
            as={ChevronRight}
            size={16}
            className="text-muted-foreground"
          />
        </Button>
      </Card>
    );
  }

  function renderAlertCard(row: UnitOverviewNeedsAttentionRow, index: number) {
    const meta = alertMeta(row);
    const subtitleParts =
      row.type === "time_pending_review"
        ? [
            row.products ? `${row.products} products` : null,
            row.hours ? `${row.hours.toFixed(1)}h pending` : null,
          ]
        : [
            row.project?.title,
            row.milestone
              ? row.milestone.serial_number
                ? `${row.milestone.serial_number} · ${row.milestone.name}`
                : row.milestone.name
              : null,
          ];
    const subtitle = subtitleParts.filter(Boolean).join(" · ");
    const ownerText = row.action_owner?.name || row.action_owner_label;
    const canNavigate =
      row.type === "time_pending_review" ||
      Boolean(row.project?.id && row.milestone?.id);

    const key = [
      row.type,
      row.project?.id ?? "all",
      row.milestone?.id ?? "none",
      index,
    ].join("-");

    return (
      <Card
        key={key}
        className="overflow-hidden rounded-2xl border-border/70 py-0 shadow-none"
      >
        <Button
          variant="ghost"
          disabled={!canNavigate}
          className="h-auto flex-row items-start gap-3 rounded-2xl px-3.5 py-3.5"
          onPress={() => handleOpenAlert(row)}
        >
          <View
            className={cn(
              "mt-0.5 size-9 items-center justify-center rounded-xl",
              meta.iconBg,
            )}
          >
            <Icon as={meta.icon} size={17} className={meta.iconColor} />
          </View>

          <View className="min-w-0 flex-1 gap-1.5">
            <View className="flex-row flex-wrap items-center gap-1.5">
              <Badge
                variant="secondary"
                className={cn("border px-2 py-0.5", meta.pillClass)}
              >
                <Text className={cn("text-micro font-bold", meta.pillText)}>
                  {meta.label}
                </Text>
              </Badge>
              {row.resolve_by ? (
                <Text className="text-micro font-medium text-muted-foreground">
                  Resolve by {formatShortDate(row.resolve_by)}
                </Text>
              ) : null}
            </View>

            <Text
              className="text-sm font-semibold text-foreground"
              numberOfLines={2}
            >
              {row.issue}
            </Text>

            {subtitle ? (
              <Text className="text-xs text-muted-foreground" numberOfLines={1}>
                {subtitle}
              </Text>
            ) : null}

            {row.delivery_impact ? (
              <Text className="text-xs text-muted-foreground" numberOfLines={2}>
                {row.delivery_impact}
              </Text>
            ) : null}

            {ownerText ? (
              <View className="flex-row items-center gap-1 pt-0.5">
                <Icon as={User} size={11} className="text-muted-foreground" />
                <Text
                  className="text-micro font-medium text-muted-foreground"
                  numberOfLines={1}
                >
                  {ownerText}
                </Text>
              </View>
            ) : null}
          </View>

          {canNavigate ? (
            <Icon
              as={ChevronRight}
              size={16}
              className="mt-1 text-muted-foreground"
            />
          ) : null}
        </Button>
      </Card>
    );
  }

  return (
    <FeatureScreen
      title="Attention"
      subtitle={`${selectedWorkspace.name} · Workspace risks & urgent work`}
    >
      <View className="flex-1 bg-background">
        <View className="z-10 border-b border-border/60 bg-background px-4 pb-3 pt-4">
          <Tabs
            value={tab}
            onValueChange={(value) => {
              if (value === "overdue" || value === "urgent" || value === "alerts") {
                setTab(value);
              }
            }}
          >
            <TabsList className="h-11 w-full rounded-full bg-secondary p-1">
              <TabsTrigger
                value="overdue"
                className={cn(
                  "h-9 flex-1 rounded-full px-2",
                  tab === "overdue" && "bg-brand-navy",
                )}
              >
                <Text
                  className={cn(
                    "text-xs font-semibold",
                    tab === "overdue" ? "text-white" : "text-muted-foreground",
                  )}
                  numberOfLines={1}
                >
                  {overdueCount !== undefined ? `Overdue ${overdueCount}` : "Overdue"}
                </Text>
              </TabsTrigger>
              <TabsTrigger
                value="urgent"
                className={cn(
                  "h-9 flex-1 rounded-full px-2",
                  tab === "urgent" && "bg-brand-navy",
                )}
              >
                <Text
                  className={cn(
                    "text-xs font-semibold",
                    tab === "urgent" ? "text-white" : "text-muted-foreground",
                  )}
                  numberOfLines={1}
                >
                  {urgentCount !== undefined ? `Urgent ${urgentCount}` : "Urgent"}
                </Text>
              </TabsTrigger>
              <TabsTrigger
                value="alerts"
                className={cn(
                  "h-9 flex-1 rounded-full px-2",
                  tab === "alerts" && "bg-brand-navy",
                )}
              >
                <Text
                  className={cn(
                    "text-xs font-semibold",
                    tab === "alerts" ? "text-white" : "text-muted-foreground",
                  )}
                  numberOfLines={1}
                >
                  {alertsCount !== undefined ? `Alerts ${alertsCount}` : "Alerts"}
                </Text>
              </TabsTrigger>
            </TabsList>
          </Tabs>
        </View>

        <ScrollView
          className="flex-1 overflow-hidden"
          contentContainerClassName="gap-3 px-4 pb-8 pt-3.5"
          showsVerticalScrollIndicator={false}
          {...scrollController.scrollViewProps}
          refreshControl={
            <RefreshControl refreshing={isRefreshing} onRefresh={handleRefresh} />
          }
        >
          {tab === "overdue" ? (
            overdueQuery.isLoading || overdueQuery.isError ? (
              <ApiFeedback
                loading={overdueQuery.isLoading}
                error={overdueQuery.error}
                skeletonVariant="cards"
                onRetry={() => void overdueQuery.refetch()}
              />
            ) : overdueTasks.length > 0 ? (
              <>
                {overdueTasks.map(renderTaskCard)}
                <LoadMore
                  hasNextPage={Boolean(overdueQuery.hasNextPage)}
                  isFetchingNextPage={overdueQuery.isFetchingNextPage}
                  fetchNextPage={overdueQuery.fetchNextPage}
                />
              </>
            ) : (
              <EmptyState
                icon={CircleCheck}
                title="No overdue tasks"
                description="All open tasks in this workspace are currently on schedule."
              />
            )
          ) : null}

          {tab === "urgent" ? (
            urgentQuery.isLoading || urgentQuery.isError ? (
              <ApiFeedback
                loading={urgentQuery.isLoading}
                error={urgentQuery.error}
                skeletonVariant="cards"
                onRetry={() => void urgentQuery.refetch()}
              />
            ) : urgentTasks.length > 0 ? (
              <>
                {urgentTasks.map(renderTaskCard)}
                <LoadMore
                  hasNextPage={Boolean(urgentQuery.hasNextPage)}
                  isFetchingNextPage={urgentQuery.isFetchingNextPage}
                  fetchNextPage={urgentQuery.fetchNextPage}
                />
              </>
            ) : (
              <EmptyState
                icon={Flame}
                title="No urgent tasks"
                description="There are no open urgent-priority tasks in this workspace right now."
              />
            )
          ) : null}

          {tab === "alerts" ? (
            alertsQuery.isLoading || alertsQuery.isError ? (
              <ApiFeedback
                loading={alertsQuery.isLoading}
                error={alertsQuery.error}
                skeletonVariant="cards"
                onRetry={() => void alertsQuery.refetch()}
              />
            ) : alerts.length > 0 ? (
              <>
                {alerts.map((row, index) => renderAlertCard(row, index))}
                <LoadMore
                  hasNextPage={Boolean(alertsQuery.hasNextPage)}
                  isFetchingNextPage={alertsQuery.isFetchingNextPage}
                  fetchNextPage={alertsQuery.fetchNextPage}
                />
              </>
            ) : (
              <EmptyState
                icon={CircleCheck}
                title="No active alerts"
                description="No blocked milestones, overdue milestones, or pending time reviews need attention."
              />
            )
          ) : null}
        </ScrollView>
      </View>
    </FeatureScreen>
  );
}
