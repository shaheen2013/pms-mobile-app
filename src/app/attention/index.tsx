import { router, useLocalSearchParams } from "expo-router";
import {
  AlertTriangle,
  Calendar,
  ChevronRight,
  CircleCheck,
  Clock,
  Flame,
  FolderKanban,
  ShieldAlert,
  User,
} from "lucide-react-native";
import { useMemo, useState } from "react";
import { Pressable, RefreshControl, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { FeatureScreen } from "@/components/layout/feature-screen";
import { ApiFeedback, LoadMore } from "@/components/ui/api-feedback";
import { EmptyState } from "@/components/ui/empty-state";
import { Icon } from "@/components/ui/icon";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Text } from "@/components/ui/text";
import { BoardAvatars } from "@/features/boards/board-ui";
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

function dedupeTasks(
  pages?: { results: UnitOverviewTaskRow[] }[],
): UnitOverviewTaskRow[] {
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

function priorityPillStyle(priority?: string | null) {
  const val = (priority ?? "normal").toLowerCase();
  if (val === "urgent") {
    return {
      label: "Urgent",
      bg: "bg-destructive/12",
      text: "text-destructive",
    };
  }
  if (val === "high") {
    return {
      label: "High",
      bg: "bg-pastel-warning",
      text: "text-warning",
    };
  }
  if (val === "low") {
    return {
      label: "Low",
      bg: "bg-muted",
      text: "text-muted-foreground",
    };
  }
  return {
    label: "Normal",
    bg: "bg-pastel-info",
    text: "text-primary",
  };
}

function alertMeta(row: UnitOverviewNeedsAttentionRow) {
  if (row.type === "milestone_blocked") {
    return {
      label: "Blocked",
      icon: ShieldAlert,
      iconBg: "bg-destructive/12",
      iconColor: "text-destructive",
      pillBg: "bg-destructive/12",
      pillText: "text-destructive",
    };
  }
  if (row.type === "milestone_overdue") {
    const isCritical = row.severity === "critical";
    return {
      label: "Overdue",
      icon: AlertTriangle,
      iconBg: isCritical ? "bg-destructive/12" : "bg-pastel-warning",
      iconColor: isCritical ? "text-destructive" : "text-warning",
      pillBg: isCritical ? "bg-destructive/12" : "bg-pastel-warning",
      pillText: isCritical ? "text-destructive" : "text-warning",
    };
  }
  return {
    label: "Pending review",
    icon: Clock,
    iconBg: "bg-pastel-warning",
    iconColor: "text-warning",
    pillBg: "bg-pastel-warning",
    pillText: "text-warning",
  };
}

export default function AttentionScreen() {
  const params = useLocalSearchParams<{ tab?: string }>();
  const [tab, setTab] = useState<AttentionTab>(() =>
    resolveTabParam(params.tab),
  );
  const insets = useSafeAreaInsets();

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
    const pStyle = priorityPillStyle(task.priority);
    const contextLabel = [
      task.product.title,
      task.milestone.serial_number
        ? `${task.milestone.serial_number} · ${task.milestone.name}`
        : task.milestone.name,
      task.feature?.name,
    ]
      .filter(Boolean)
      .join(" · ");
    const statusLabel = task.status?.label || task.status?.name;

    return (
      <Pressable
        key={task.id}
        accessibilityRole="button"
        accessibilityLabel={`Open task ${task.title}`}
        onPress={() => handleOpenTask(task)}
        className="overflow-hidden rounded-2xl border border-border/80 bg-card shadow-xs shadow-black/5 active:opacity-90"
      >
        {/* Top Band: Title First + Single-Layer Priority Pill + Context */}
        <View className="gap-2 px-4 pb-3 pt-3.5">
          <View className="flex-row items-start justify-between gap-3">
            <Text
              className="flex-1 text-subhead font-bold leading-5 text-foreground"
              numberOfLines={2}
            >
              {task.title}
            </Text>

            <View className={cn("rounded-full px-2.5 py-0.5", pStyle.bg)}>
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
              {contextLabel}
            </Text>
          </View>
        </View>

        {/* Tinted Footer Strip: Status & Overdue/Due Date on Left, Overlapping Avatars on Right */}
        <View className="flex-row items-center justify-between gap-2 border-t border-border/50 bg-muted/35 px-4 py-2">
          <View className="min-w-0 flex-1 flex-row items-center gap-2">
            {statusLabel ? (
              <View className="rounded-full bg-pastel-info px-2 py-0.5">
                <Text
                  numberOfLines={1}
                  className="bg-transparent text-micro font-semibold text-primary"
                >
                  {statusLabel}
                </Text>
              </View>
            ) : null}

            {task.days_overdue > 0 ? (
              <View className="rounded-full bg-destructive/12 px-2 py-0.5">
                <Text className="bg-transparent text-micro font-semibold text-destructive">
                  {task.days_overdue}d overdue
                </Text>
              </View>
            ) : task.due_date ? (
              <View className="flex-row items-center gap-1">
                <Icon
                  as={Calendar}
                  size={11}
                  className="text-muted-foreground"
                />
                <Text className="text-micro font-medium text-muted-foreground">
                  {formatShortDate(task.due_date)}
                </Text>
              </View>
            ) : (
              <Text className="text-micro font-medium text-muted-foreground">
                No due date
              </Text>
            )}
          </View>

          <View className="flex-row items-center gap-1.5">
            {task.assignees.length > 0 ? (
              <BoardAvatars people={task.assignees} max={3} />
            ) : (
              <Text className="text-micro font-medium text-muted-foreground">
                Unassigned
              </Text>
            )}
            {/* <Icon
              as={ChevronRight}
              size={14}
              className="text-muted-foreground"
            /> */}
          </View>
        </View>
      </Pressable>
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
    const owner = row.action_owner;
    const ownerLabel = owner?.name || row.action_owner_label;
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
      <Pressable
        key={key}
        accessibilityRole="button"
        disabled={!canNavigate}
        onPress={() => handleOpenAlert(row)}
        className="overflow-hidden rounded-2xl border border-border/80 bg-card shadow-xs shadow-black/5 active:opacity-90"
      >
        {/* Top Band: Category Alert Icon + Title + Severity Pill + Context */}
        <View className="gap-2.5 px-4 pb-3 pt-3.5">
          <View className="flex-row items-start gap-3">
            <View
              className={cn(
                "size-10 items-center justify-center rounded-xl",
                meta.iconBg,
              )}
            >
              <Icon as={meta.icon} size={18} className={meta.iconColor} />
            </View>

            <View className="min-w-0 flex-1 gap-1">
              <View className="flex-row items-start justify-between gap-2">
                <Text
                  className="flex-1 text-subhead font-bold leading-5 text-foreground"
                  numberOfLines={2}
                >
                  {row.issue}
                </Text>

                <View className={cn("rounded-full px-2.5 py-0.5", meta.pillBg)}>
                  <Text
                    className={cn(
                      "bg-transparent text-micro font-semibold",
                      meta.pillText,
                    )}
                  >
                    {meta.label}
                  </Text>
                </View>
              </View>

              {subtitle ? (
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
                    {subtitle}
                  </Text>
                </View>
              ) : null}
            </View>
          </View>

          {row.delivery_impact ? (
            <View className="rounded-xl bg-muted/45 px-3 py-2">
              <Text
                className="text-xs leading-4 text-muted-foreground"
                numberOfLines={2}
              >
                {row.delivery_impact}
              </Text>
            </View>
          ) : null}
        </View>

                {/* Tinted Footer Strip: Resolve-By Date on Left, Avatar Preview + Chevron on Right */}
        <View className="flex-row items-center justify-between gap-2 border-t border-border/50 bg-muted/35 px-4 py-2">
          <View className="flex-row items-center gap-1.5">
            <Icon as={Calendar} size={11} className="text-muted-foreground" />
            <Text className="text-micro font-medium text-muted-foreground">
              {row.resolve_by
                ? `Resolve by ${formatShortDate(row.resolve_by)}`
                : "Needs review"}
            </Text>
          </View>

          <View className="flex-row items-center gap-1.5">
            {owner ? (
              <BoardAvatars people={[owner]} max={3} />
            ) : ownerLabel ? (
              <Text
                className="max-w-32 text-micro font-medium text-muted-foreground"
                numberOfLines={1}
              >
                {ownerLabel}
              </Text>
            ) : null}
            {/* {canNavigate ? (
              <Icon
                as={ChevronRight}
                size={14}
                className="text-muted-foreground"
              />
            ) : null} */}
          </View>
        </View>

      </Pressable>
    );
  }



  return (
    <FeatureScreen
      title="Attention"
      subtitle={`${selectedWorkspace.name} · Workspace risks & urgent work`}
    >
      <View className="flex-1 bg-background">
        {/* Sticky Flush Underline Mother Tab Bar */}
        <Tabs
          value={tab}
          onValueChange={(value) => {
            if (
              value === "overdue" ||
              value === "urgent" ||
              value === "alerts"
            ) {
              setTab(value);
            }
          }}
        >
          <TabsList className="h-12 w-full flex-row rounded-none border-b border-border bg-card px-2 py-0">
            {(
              [
                { key: "overdue" as const, label: "Overdue", count: overdueCount },
                { key: "urgent" as const, label: "Urgent", count: urgentCount },
                { key: "alerts" as const, label: "Alerts", count: alertsCount },
              ] as const
            ).map((item) => {
              const selected = tab === item.key;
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
                        selected
                          ? "text-sm font-bold text-foreground"
                          : "text-sm font-medium text-muted-foreground"
                      }
                    >
                      {item.label}
                    </Text>
                    {item.count !== undefined ? (
                      <View
                        className={cn(
                          "min-w-5 items-center justify-center rounded-full px-1.5 py-0.5",
                          selected ? "bg-pastel-info" : "bg-muted",
                        )}
                      >
                        <Text
                          className={cn(
                            "text-micro font-bold leading-none",
                            selected ? "text-primary" : "text-muted-foreground",
                          )}
                        >
                          {item.count > 99 ? "99+" : item.count}
                        </Text>
                      </View>
                    ) : null}
                  </View>
                  {selected ? (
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
          className="flex-1 overflow-hidden"
          contentContainerClassName="gap-3 px-4 pt-3.5"
          contentContainerStyle={{
            paddingBottom: Math.max(insets.bottom, 16) + 24,
          }}
          showsVerticalScrollIndicator={false}
          {...scrollController.scrollViewProps}
          refreshControl={
            <RefreshControl
              refreshing={isRefreshing}
              onRefresh={handleRefresh}
            />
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
