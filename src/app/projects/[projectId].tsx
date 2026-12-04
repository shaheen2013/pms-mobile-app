import { router, useLocalSearchParams } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { AlertCircle, ArrowLeft, Flag, Zap } from "lucide-react-native";
import { RefreshControl, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";
import { Progress } from "@/components/ui/progress";
import { Text } from "@/components/ui/text";
import { getApiErrorMessage } from "@/lib/api/config";
import { useProjectDashboard } from "@/lib/api/hooks/use-business-units";
import { useAuthStore } from "@/store/use-auth-store";

export default function ProjectDetailScreen() {
  const { projectId } = useLocalSearchParams<{ projectId?: string }>();
  const selectedWorkspace = useAuthStore((s) => s.selectedWorkspace);
  const parsedUnitId = Number(selectedWorkspace.id);
  const parsedProjectId = Number(projectId);

  const unitId =
    Number.isFinite(parsedUnitId) && parsedUnitId > 0 ? parsedUnitId : undefined;
  const validProjectId =
    Number.isFinite(parsedProjectId) && parsedProjectId > 0
      ? parsedProjectId
      : undefined;

  const { data, isLoading, isRefetching, isError, error, refetch } =
    useProjectDashboard(unitId, validProjectId);

  return (
    <View className="flex-1 bg-muted">
      <StatusBar style="light" />
      <View className="mx-auto w-full max-w-2xl flex-1 bg-brand-navy">
        <SafeAreaView
          edges={["top"]}
          className="flex-row items-center gap-3 px-4 py-3"
        >
          <Button
            variant="ghost"
            size="icon"
            className="size-10 rounded-full bg-white/10"
            accessibilityLabel="Go back"
            onPress={() => router.back()}
          >
            <Icon as={ArrowLeft} size={20} className="text-white" />
          </Button>
          <View className="flex-1">
            <Text className="text-base font-bold text-white" numberOfLines={1}>
              {data?.project.title ?? "Project Dashboard"}
            </Text>
            <Text className="text-xs text-blue-200">
              {selectedWorkspace.name}
            </Text>
          </View>
        </SafeAreaView>

        <View className="flex-1 overflow-hidden rounded-t-2xl bg-background">
          <ScrollView
            className="flex-1"
            contentContainerClassName="gap-4 px-5 pb-10 pt-5"
            refreshControl={
              <RefreshControl
                refreshing={isRefetching}
                onRefresh={() => void refetch()}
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
                <View className="flex-row gap-3">
                  <Card className="flex-1 rounded-xl border-0 bg-warning/8 py-0 shadow-none">
                    <CardContent className="gap-1 p-4">
                      <View className="flex-row items-center gap-2">
                        <Icon as={Flag} size={18} className="text-warning" />
                        <Text className="text-xs font-semibold">Milestones</Text>
                      </View>
                      <Text className="text-xl font-bold">
                        {data.milestones.active} / {data.milestones.total}
                      </Text>
                      <Text className="text-[11px] text-muted-foreground">
                        {data.milestones.overdue} overdue
                      </Text>
                    </CardContent>
                  </Card>

                  <Card className="flex-1 rounded-xl border-0 bg-indigo-500/8 py-0 shadow-none">
                    <CardContent className="gap-1 p-4">
                      <View className="flex-row items-center gap-2">
                        <Icon
                          as={Zap}
                          size={18}
                          className="text-indigo-600 dark:text-indigo-400"
                        />
                        <Text className="text-xs font-semibold">Sprints</Text>
                      </View>
                      <Text className="text-xl font-bold">
                        {data.sprints.active} / {data.sprints.total}
                      </Text>
                      <Text className="text-[11px] text-muted-foreground">
                        {data.sprints.running ?? 0} running
                      </Text>
                    </CardContent>
                  </Card>
                </View>

                <View className="gap-2">
                  <Text className="text-sm font-semibold">
                    Active Milestones
                  </Text>
                  {data.milestones.items.length > 0 ? (
                    data.milestones.items.map((item) => {
                      const pct =
                        item.tasks_total > 0
                          ? Math.round((item.tasks_done / item.tasks_total) * 100)
                          : 0;
                      return (
                        <Card key={item.id} className="rounded-2xl py-0 shadow-none">
                          <Button variant="ghost" className="h-auto flex-col items-stretch gap-2.5 p-4" onPress={() => { if (unitId && validProjectId) router.push({ pathname: "/milestones/[milestoneId]", params: { milestoneId: String(item.id), unitId: String(unitId), projectId: String(validProjectId), title: item.name } }); }}>
                            <View className="flex-row items-center justify-between gap-2">
                              <Text
                                className="flex-1 text-sm font-semibold"
                                numberOfLines={1}
                              >
                                {item.name}
                              </Text>
                              <Badge
                                variant="secondary"
                                className="border-0 bg-primary/10"
                              >
                                <Text className="text-[11px] font-semibold text-primary">
                                  {pct}%
                                </Text>
                              </Badge>
                            </View>
                            <Progress value={pct} />
                            <Text className="text-xs text-muted-foreground">
                              {item.tasks_done} / {item.tasks_total} tasks · Due{" "}
                              {item.end_date}
                            </Text>
                          </Button>
                        </Card>
                      );
                    })
                  ) : (
                    <Card className="rounded-2xl py-0 shadow-none">
                      <CardContent className="p-4">
                        <Text className="text-xs text-muted-foreground">
                          No milestones recorded yet.
                        </Text>
                      </CardContent>
                    </Card>
                  )}
                </View>
              </>
            ) : null}
          </ScrollView>
        </View>
      </View>
    </View>
  );
}
