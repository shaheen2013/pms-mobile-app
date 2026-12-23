import { useLocalSearchParams } from "expo-router";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import { useMemo, useState } from "react";
import { RefreshControl, ScrollView, View } from "react-native";
import { FeatureScreen } from "@/components/layout/feature-screen";
import { ActivityGroupList } from "@/components/ui/activity-groups";
import { ApiFeedback, LoadMore } from "@/components/ui/api-feedback";
import { useUnitActivityLogs } from "@/lib/api/hooks/use-workspace-tools";
import { useAuthStore } from "@/store/use-auth-store";

export default function UnitActivityScreen() {
  const { projectId } = useLocalSearchParams<{ projectId?: string }>();
  const unitId = Number(useAuthStore((s) => s.selectedWorkspace.id));
  const parsedProjectId = projectId ? Number(projectId) : undefined;
  const scopeKey = `${unitId}:${parsedProjectId ?? ""}`;
  const [actorFilter, setActorFilter] = useState<{ scope: string; value?: string }>({ scope: scopeKey });
  const [actionFilter, setActionFilter] = useState<{ scope: string; value?: string }>({ scope: scopeKey });
  const actor = actorFilter.scope === scopeKey ? actorFilter.value : undefined;
  const action = actionFilter.scope === scopeKey ? actionFilter.value : undefined;
  const setActor = (value?: string) => setActorFilter({ scope: scopeKey, value });
  const setAction = (value?: string) => setActionFilter({ scope: scopeKey, value });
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
        contentContainerClassName="gap-4 px-4 pb-8 pt-5"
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

      <View className="flex-row flex-wrap gap-2">
        <Select value={{value: actor ?? "all", label: actor ?? "Everyone"}} onValueChange={option => setActor(option?.value === "all" ? undefined : option?.value)}><SelectTrigger accessibilityLabel="Filter activity by member" className="rounded-full"><SelectValue placeholder="Everyone" /></SelectTrigger><SelectContent><SelectItem value="all" label="Everyone" />{[...new Set(items.map(item => item.user?.full_name).filter((name): name is string => Boolean(name)))].map(name => <SelectItem key={name} value={name} label={name} />)}</SelectContent></Select>
        <Select value={{value: action ?? "all", label: action ?? "All types"}} onValueChange={option => setAction(option?.value === "all" ? undefined : option?.value)}><SelectTrigger accessibilityLabel="Filter activity by type" className="rounded-full"><SelectValue placeholder="All types" /></SelectTrigger><SelectContent><SelectItem value="all" label="All types" />{[...new Set(items.map(item => item.action))].map(name => <SelectItem key={name} value={name} label={name} />)}</SelectContent></Select>
      </View>
      <ActivityGroupList
        items={items.filter(item => (!actor || item.user?.full_name === actor) && (!action || item.action === action))}
        showEmpty={!activity.isLoading && !activity.isError}
      />

      <LoadMore {...activity} />
      </ScrollView>
    </FeatureScreen>
  );
}
