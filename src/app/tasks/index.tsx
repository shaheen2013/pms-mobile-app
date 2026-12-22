import { router, useLocalSearchParams } from "expo-router";
import {
  Calendar,
  ChevronRight,
  CircleCheck,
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
import { useUnitOverviewTasks } from "@/lib/api/hooks/use-unit-overview";
import type { UnitOverviewTaskRow } from "@/lib/api/types";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/store/use-auth-store";

type WorkspaceTaskTab = "in_progress" | "all";

function resolveTaskTab(raw?: string): WorkspaceTaskTab {
  return raw === "all" ? "all" : "in_progress";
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

export default function WorkspaceTasksScreen() {
  const params = useLocalSearchParams<{ tab?: string }>();
  const [tab, setTab] = useState<WorkspaceTaskTab>(() =>
    resolveTaskTab(params.tab),
  );

  const selectedWorkspace = useAuthStore((s) => s.selectedWorkspace);
  const parsedUnitId = Number(selectedWorkspace.id);
  const unitId =
    Number.isFinite(parsedUnitId) && parsedUnitId > 0 ? parsedUnitId : undefined;

  const inProgressParams = useMemo(() => ({ category: "1" }), []);
  const allParams = useMemo(() => ({ include_completed: "true" }), []);

  const dashboardQuery = useBusinessUnitDashboard(unitId);
  const inProgressQuery = useUnitOverviewTasks(unitId, inProgressParams, true);
  const allQuery = useUnitOverviewTasks(unitId, allParams, true);

  const inProgressTasks = useMemo(
    () => dedupeTasks(inProgressQuery.data?.pages),
    [inProgressQuery.data?.pages],
  );
  const allTasks = useMemo(
    () => dedupeTasks(allQuery.data?.pages),
    [allQuery.data?.pages],
  );

  const inProgressCount =
    inProgressQuery.data?.pages[0]?.count ??
    dashboardQuery.data?.tasks?.in_progress;
  const allCount =
    allQuery.data?.pages[0]?.count ?? dashboardQuery.data?.tasks?.total;

  const activeQuery = tab === "in_progress" ? inProgressQuery : allQuery;
  const visibleTasks = tab === "in_progress" ? inProgressTasks : allTasks;
  const scrollController = useInfiniteScroll(activeQuery);

  const isRefreshing =
    dashboardQuery.isRefetching ||
    inProgressQuery.isRefetching ||
    allQuery.isRefetching;

  function handleRefresh() {
    void dashboardQuery.refetch();
    void inProgressQuery.refetch();
    void allQuery.refetch();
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

            <Text className="text-xs text-muted-foreground" numberOfLines={1}>
              {contextLabel}
            </Text>

            <View className="flex-row flex-wrap items-center gap-1.5 pt-0.5">
              {task.status?.label || task.status?.name ? (
                <StatusPill label={task.status.label || task.status.name} />
              ) : null}

              <PriorityPill priority={task.priority} />

              {task.days_overdue > 0 && !task.is_completed ? (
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
                  <Icon
                    as={Calendar}
                    size={11}
                    className="text-muted-foreground"
                  />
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

  return (
    <FeatureScreen
      title="Workspace Tasks"
      subtitle={`${selectedWorkspace.name} · All team tasks`}
    >
      <View className="flex-1 bg-background">
        <View className="z-10 border-b border-border/60 bg-background px-4 pb-3 pt-4">
          <Tabs
            value={tab}
            onValueChange={(value) => {
              if (value === "in_progress" || value === "all") setTab(value);
            }}
          >
            <TabsList className="h-11 w-full rounded-full bg-secondary p-1">
              <TabsTrigger
                value="in_progress"
                className={cn(
                  "h-9 flex-1 rounded-full px-2",
                  tab === "in_progress" && "bg-brand-navy",
                )}
              >
                <Text
                  className={cn(
                    "text-xs font-semibold",
                    tab === "in_progress"
                      ? "text-white"
                      : "text-muted-foreground",
                  )}
                  numberOfLines={1}
                >
                  {inProgressCount !== undefined
                    ? `In Progress ${inProgressCount}`
                    : "In Progress"}
                </Text>
              </TabsTrigger>
              <TabsTrigger
                value="all"
                className={cn(
                  "h-9 flex-1 rounded-full px-2",
                  tab === "all" && "bg-brand-navy",
                )}
              >
                <Text
                  className={cn(
                    "text-xs font-semibold",
                    tab === "all" ? "text-white" : "text-muted-foreground",
                  )}
                  numberOfLines={1}
                >
                  {allCount !== undefined ? `All ${allCount}` : "All"}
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
            <RefreshControl
              refreshing={isRefreshing}
              onRefresh={handleRefresh}
            />
          }
        >
          {activeQuery.isLoading || activeQuery.isError ? (
            <ApiFeedback
              loading={activeQuery.isLoading}
              error={activeQuery.error}
              skeletonVariant="cards"
              onRetry={() => void activeQuery.refetch()}
            />
          ) : visibleTasks.length > 0 ? (
            <>
              {visibleTasks.map(renderTaskCard)}
              <LoadMore
                hasNextPage={Boolean(activeQuery.hasNextPage)}
                isFetchingNextPage={activeQuery.isFetchingNextPage}
                fetchNextPage={activeQuery.fetchNextPage}
              />
            </>
          ) : (
            <EmptyState
              icon={CircleCheck}
              title={
                tab === "in_progress"
                  ? "No tasks in progress"
                  : "No workspace tasks"
              }
              description={
                tab === "in_progress"
                  ? "No tasks are currently marked as in progress in this workspace."
                  : "No tasks were found in this workspace."
              }
            />
          )}
        </ScrollView>
      </View>
    </FeatureScreen>
  );
}
