import { router } from "expo-router";
import { AlertCircle, ChevronRight, Flag, Zap } from "lucide-react-native";
import { useState } from "react";
import { RefreshControl, ScrollView, View } from "react-native";

import { PageHeading } from "@/components/layout/page";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";
import { Progress } from "@/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Text } from "@/components/ui/text";
import { getApiErrorMessage } from "@/lib/api/config";
import { useBusinessUnitProjects } from "@/lib/api/hooks/use-business-units";
import { useProjectMilestones } from "@/lib/api/hooks/use-pms";
import { useAuthStore } from "@/store/use-auth-store";

export default function MilestonesScreen() {
  const selectedWorkspace = useAuthStore((s) => s.selectedWorkspace);
  const parsedUnitId = Number(selectedWorkspace.id);
  const unitId =
    Number.isFinite(parsedUnitId) && parsedUnitId > 0 ? parsedUnitId : undefined;

  const projectsQuery = useBusinessUnitProjects(unitId);
  const projects = projectsQuery.data ?? [];
  const [pickedProjectId, setPickedProjectId] = useState<number | undefined>();

  const activeProject =
    projects.find((p) => p.id === pickedProjectId) ??
    projects.find((p) => p.active) ??
    projects[0];

  const milestonesQuery = useProjectMilestones(unitId, activeProject?.id);
  const milestones = milestonesQuery.data ?? [];
  const activeCount = milestones.filter((m) => m.is_active).length;

  return (
    <View nativeID="tab-panel-milestones" className="flex-1 bg-background">
      <ScrollView
        className="flex-1 bg-background"
        contentContainerClassName="gap-4 px-5 pb-24 pt-5"
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={milestonesQuery.isRefetching || projectsQuery.isRefetching}
            onRefresh={() => {
              void projectsQuery.refetch();
              void milestonesQuery.refetch();
            }}
          />
        }
      >
        <PageHeading
          title="Milestones"
          description="Track delivery goals, sprints, and progress."
        />

        {projects.length > 0 && activeProject ? (
          <Select
            value={{
              value: String(activeProject.id),
              label: activeProject.title,
            }}
            onValueChange={(option) => {
              if (option) setPickedProjectId(Number(option.value));
            }}
          >
            <SelectTrigger
              className="h-14 w-full rounded-xl border-border/80 bg-card px-4 shadow-none sm:h-14"
              accessibilityLabel="Select project"
            >
              <View className="gap-0.5">
                <Text className="text-[10px] text-muted-foreground">Project</Text>
                <SelectValue
                  placeholder="Select project"
                  className="text-sm font-semibold"
                />
              </View>
            </SelectTrigger>
            <SelectContent className="rounded-xl">
              {projects.map((p) => (
                <SelectItem key={p.id} value={String(p.id)} label={p.title} />
              ))}
            </SelectContent>
          </Select>
        ) : null}

        <Card className="flex-row items-center gap-4 rounded-2xl border-primary/15 bg-primary/5 p-4 shadow-none">
          <View className="size-11 items-center justify-center rounded-xl bg-primary/12">
            <Icon as={Flag} size={22} className="text-primary" />
          </View>
          <View className="flex-1 gap-0.5">
            <Text className="text-lg font-bold">
              {activeCount} active milestones
            </Text>
            <Text className="text-xs text-muted-foreground">
              {milestones.length} total in {activeProject?.title ?? "project"}
            </Text>
          </View>
        </Card>

        {milestonesQuery.isError ? (
          <Card className="rounded-2xl border-destructive/30 bg-destructive/5 py-0 shadow-none">
            <CardContent className="gap-3 p-4">
              <View className="flex-row items-center gap-2">
                <Icon as={AlertCircle} size={18} className="text-destructive" />
                <Text className="flex-1 text-sm text-destructive">
                  {getApiErrorMessage(
                    milestonesQuery.error,
                    "Unable to load milestones.",
                  )}
                </Text>
              </View>
              <Button
                variant="outline"
                size="sm"
                onPress={() => void milestonesQuery.refetch()}
              >
                <Text>Retry</Text>
              </Button>
            </CardContent>
          </Card>
        ) : null}

        {milestonesQuery.isLoading && milestones.length === 0 ? (
          <View className="gap-3">
            <Card className="h-28 rounded-2xl border-border/50 bg-muted/40 py-0 shadow-none" />
            <Card className="h-28 rounded-2xl border-border/50 bg-muted/40 py-0 shadow-none" />
          </View>
        ) : null}

        <View className="gap-3">
          {milestones.map((m) => {
            const pct = Math.min(100, Math.max(0, Math.round(m.progress_percent)));
            return (
              <Card
                key={m.id}
                className="rounded-2xl border-border/70 py-0 shadow-none"
              >
                <Button
                  variant="ghost"
                  className="h-auto flex-col items-stretch gap-3 rounded-2xl p-4"
                  onPress={() => {
                    if (!unitId || !activeProject) return;
                    router.push({
                      pathname: "/milestones/[milestoneId]",
                      params: {
                        milestoneId: String(m.id),
                        unitId: String(unitId),
                        projectId: String(activeProject.id),
                        title: m.name,
                      },
                    });
                  }}
                >
                  <View className="flex-row items-center justify-between gap-2">
                    <View className="flex-1 flex-row items-center gap-2">
                      {m.serial_number ? (
                        <Badge
                          variant="secondary"
                          className="border-0 bg-muted px-2 py-0.5"
                        >
                          <Text className="text-[10px] font-semibold text-muted-foreground">
                            {m.serial_number}
                          </Text>
                        </Badge>
                      ) : null}
                      <Text
                        className="flex-1 text-sm font-semibold"
                        numberOfLines={1}
                      >
                        {m.name}
                      </Text>
                    </View>
                    <Badge
                      variant="secondary"
                      className="border-0 bg-primary/10 px-2 py-0.5"
                    >
                      <Text className="text-[11px] font-semibold text-primary">
                        {pct}%
                      </Text>
                    </Badge>
                  </View>

                  <Progress value={pct} />

                  <View className="flex-row items-center justify-between">
                    <View className="flex-row items-center gap-3">
                      <Text className="text-xs text-muted-foreground">
                        {m.completed_task_count}/{m.total_task_count} tasks
                      </Text>
                      <View className="flex-row items-center gap-1">
                        <Icon
                          as={Zap}
                          size={12}
                          className="text-muted-foreground"
                        />
                        <Text className="text-xs text-muted-foreground">
                          {m.total_sprint_count} sprints
                        </Text>
                      </View>
                    </View>
                    <View className="flex-row items-center gap-1">
                      <Text className="text-xs text-muted-foreground">
                        Due {m.end_date}
                      </Text>
                      <Icon
                        as={ChevronRight}
                        size={15}
                        className="text-muted-foreground"
                      />
                    </View>
                  </View>
                </Button>
              </Card>
            );
          })}

          {!milestonesQuery.isLoading &&
          !milestonesQuery.isError &&
          milestones.length === 0 ? (
            <Card className="rounded-2xl py-0 shadow-none">
              <CardContent className="items-center p-6">
                <Text className="text-sm text-muted-foreground">
                  No milestones found for this project.
                </Text>
              </CardContent>
            </Card>
          ) : null}
        </View>
      </ScrollView>
    </View>
  );
}
