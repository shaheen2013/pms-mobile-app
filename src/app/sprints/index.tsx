import { router, useLocalSearchParams } from "expo-router";
import { Calendar, ChevronRight, Layers, Zap } from "lucide-react-native";
import { useMemo, useState } from "react";
import { RefreshControl, ScrollView, View } from "react-native";

import { FeatureScreen } from "@/components/layout/feature-screen";
import { ApiFeedback } from "@/components/ui/api-feedback";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Icon } from "@/components/ui/icon";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Text } from "@/components/ui/text";
import {
  formatDateRange,
  getSprintCategoryLabel,
  getSprintCategoryTone,
  getToneClasses,
} from "@/features/milestones/project-ui-helpers";
import { useBusinessUnitDashboard } from "@/lib/api/hooks/use-business-units";
import {
  useWorkspaceSprints,
  type WorkspaceSprintItem,
} from "@/lib/api/hooks/use-workspace-sprints";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/store/use-auth-store";

type SprintTab = "running" | "all";

function resolveSprintTab(raw?: string): SprintTab {
  return raw === "all" ? "all" : "running";
}

export default function WorkspaceSprintsScreen() {
  const params = useLocalSearchParams<{ tab?: string }>();
  const [tab, setTab] = useState<SprintTab>(() => resolveSprintTab(params.tab));

  const selectedWorkspace = useAuthStore((s) => s.selectedWorkspace);
  const parsedUnitId = Number(selectedWorkspace.id);
  const unitId =
    Number.isFinite(parsedUnitId) && parsedUnitId > 0 ? parsedUnitId : undefined;

  const dashboardQuery = useBusinessUnitDashboard(unitId);
  const sprintsQuery = useWorkspaceSprints(unitId);

  const allSprints = useMemo(
    () => sprintsQuery.data ?? [],
    [sprintsQuery.data],
  );
  const runningSprints = useMemo(
    () => allSprints.filter((item) => item.isRunning),
    [allSprints],
  );

  const visibleSprints = tab === "running" ? runningSprints : allSprints;
  const runningCount = sprintsQuery.data
    ? runningSprints.length
    : dashboardQuery.data?.total_running_sprints;
  const allCount = sprintsQuery.data
    ? allSprints.length
    : dashboardQuery.data?.total_sprints;

  function handleRefresh() {
    void dashboardQuery.refetch();
    void sprintsQuery.refetch();
  }

  function renderSprintCard(item: WorkspaceSprintItem) {
    const tone = getToneClasses(getSprintCategoryTone(item.category));
    const categoryLabel = getSprintCategoryLabel(item.category);
    const pct = Math.min(
      100,
      Math.max(0, Math.round(item.sprint.progress_percent ?? 0)),
    );
    const dateRange = formatDateRange(item.sprint.start_date, item.sprint.end_date);
    const context = [
      item.project.title,
      item.milestone.serial_number
        ? `${item.milestone.serial_number} · ${item.milestone.name}`
        : item.milestone.name,
    ].join(" · ");

    return (
      <Card
        key={`${item.project.id}-${item.milestone.id}-${item.sprint.id}`}
        className="overflow-hidden rounded-2xl border-border/70 py-0 shadow-none"
      >
        <Button
          variant="ghost"
          className="h-auto flex-row items-center gap-3 rounded-2xl px-3.5 py-3.5"
          onPress={() => {
            if (!unitId) return;
            router.push({
              pathname: "/milestones/[milestoneId]",
              params: {
                milestoneId: String(item.milestone.id),
                unitId: String(unitId),
                projectId: String(item.project.id),
                sprintId: String(item.sprint.id),
                title: item.milestone.name,
              },
            });
          }}
        >
          <View className="size-9 items-center justify-center rounded-xl bg-planning/15">
            <Icon as={Zap} size={17} className="text-planning" />
          </View>

          <View className="min-w-0 flex-1 gap-1.5">
            <View className="flex-row items-center justify-between gap-2">
              <Text
                className="flex-1 text-sm font-semibold text-foreground"
                numberOfLines={1}
              >
                {item.sprint.name}
              </Text>
              <Badge
                variant="secondary"
                className={cn("border-0 px-2 py-0.5", tone.pillBg)}
              >
                <Text className={cn("text-micro font-bold", tone.pillText)}>
                  {categoryLabel}
                </Text>
              </Badge>
            </View>

            <Text className="text-xs text-muted-foreground" numberOfLines={1}>
              {context}
            </Text>

            <Progress value={pct} className="h-1.5" />

            <View className="flex-row flex-wrap items-center justify-between gap-2">
              <View className="flex-row items-center gap-3">
                <View className="flex-row items-center gap-1">
                  <Icon as={Layers} size={11} className="text-muted-foreground" />
                  <Text className="text-micro font-medium text-muted-foreground">
                    {item.sprint.complete_task_count ?? 0}/{item.sprint.total_task_count ?? 0} tasks
                  </Text>
                </View>
                {dateRange ? (
                  <View className="flex-row items-center gap-1">
                    <Icon as={Calendar} size={11} className="text-muted-foreground" />
                    <Text className="text-micro font-medium text-muted-foreground">
                      {dateRange}
                    </Text>
                  </View>
                ) : null}
              </View>
              <Text className="text-micro font-semibold text-foreground">
                {pct}%
              </Text>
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
      title="Sprints"
      subtitle={`${selectedWorkspace.name} · Cross-project sprint tracker`}
    >
      <View className="flex-1 bg-background">
        <View className="z-10 border-b border-border/60 bg-background px-4 pb-3 pt-4">
          <Tabs
            value={tab}
            onValueChange={(value) => {
              if (value === "running" || value === "all") setTab(value);
            }}
          >
            <TabsList className="h-11 w-full rounded-full bg-secondary p-1">
              <TabsTrigger
                value="running"
                className={cn(
                  "h-9 flex-1 rounded-full px-2",
                  tab === "running" && "bg-brand-navy",
                )}
              >
                <Text
                  className={cn(
                    "text-xs font-semibold",
                    tab === "running" ? "text-white" : "text-muted-foreground",
                  )}
                  numberOfLines={1}
                >
                  {runningCount !== undefined ? `Running ${runningCount}` : "Running"}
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
          refreshControl={
            <RefreshControl
              refreshing={sprintsQuery.isRefetching || dashboardQuery.isRefetching}
              onRefresh={handleRefresh}
            />
          }
        >
          {sprintsQuery.isLoading || sprintsQuery.isError ? (
            <ApiFeedback
              loading={sprintsQuery.isLoading}
              error={sprintsQuery.error}
              skeletonVariant="cards"
              onRetry={() => void sprintsQuery.refetch()}
            />
          ) : visibleSprints.length > 0 ? (
            visibleSprints.map(renderSprintCard)
          ) : (
            <EmptyState
              icon={Zap}
              title={
                tab === "running" ? "No running sprints" : "No sprints found"
              }
              description={
                tab === "running"
                  ? "There are no active running sprints in this workspace right now."
                  : "No sprints have been created across this workspace's projects yet."
              }
            />
          )}
        </ScrollView>
      </View>
    </FeatureScreen>
  );
}
