import { useLocalSearchParams } from "expo-router";
import { useMemo } from "react";
import { RefreshControl, ScrollView } from "react-native";
import { FeatureScreen } from "@/components/layout/feature-screen";
import { ActivityGroupList } from "@/components/ui/activity-groups";
import { ApiFeedback, LoadMore } from "@/components/ui/api-feedback";
import { useUnitActivityLogs } from "@/lib/api/hooks/use-workspace-tools";
import { useAuthStore } from "@/store/use-auth-store";

export default function UnitActivityScreen() {
  const { projectId } = useLocalSearchParams<{ projectId?: string }>();
  const unitId = Number(useAuthStore((s) => s.selectedWorkspace.id));
  const parsedProjectId = projectId ? Number(projectId) : undefined;
  const activity = useUnitActivityLogs(unitId, parsedProjectId);

  const items = useMemo(
    () =>
      (activity.data?.pages.flatMap((page) => page.results) ?? []).map(
        (log) => ({
          id: log.id,
          action: log.action,
          description: log.display_text.replace(/\*\*/g, ""),
          created_at: log.created_at ?? "",
          user: log.actor_detail
            ? {
                id: log.actor_detail.id,
                full_name: log.actor_detail.name,
                image: log.actor_detail.image ?? null,
              }
            : null,
        }),
      ),
    [activity.data],
  );

  return (
    <FeatureScreen
      title="Activity Logs"
      subtitle={
        parsedProjectId
          ? "Recent project activity"
          : "Workspace activity by team member"
      }
    >
      <ScrollView
        className="flex-1 bg-background"
        contentContainerClassName="gap-4 px-5 pb-8 pt-5"
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={activity.isRefetching}
            onRefresh={() => void activity.refetch()}
          />
        }
      >

      <ApiFeedback
        error={activity.error}
        loading={activity.isLoading}
        skeletonVariant="compact"
      />

      <ActivityGroupList
        items={items}
        showEmpty={!activity.isLoading && !activity.isError}
      />

      <LoadMore {...activity} />
      </ScrollView>
    </FeatureScreen>
  );
}
