import { router, useLocalSearchParams } from "expo-router";
import { StatusBar } from "expo-status-bar";
import {
  AlertCircle,
  ArrowLeft,
  ChevronRight,
  Compass,
  FileText,
  Flag,
  FolderOpen,
  History,
  Swords,
  Video,
  Zap,
} from "lucide-react-native";
import { useState } from "react";
import { RefreshControl, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { ApiFeedback } from "@/components/ui/api-feedback";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Text } from "@/components/ui/text";
import { getApiErrorMessage } from "@/lib/api/config";
import { useProjectDashboard } from "@/lib/api/hooks/use-business-units";
import { useTaskPermissions } from "@/lib/api/hooks/use-permissions";
import {
  useCompetitors,
  useDiscoveryLogs,
  useProjectBriefs,
  useProjectDocuments,
} from "@/lib/api/hooks/use-workspace-tools";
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
  const perms = useTaskPermissions(unitId ?? 0, validProjectId ?? 0);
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
    <View className="flex-1 bg-muted">
      <StatusBar style="light" />
      <View className="mx-auto w-full max-w-2xl flex-1 bg-brand-navy">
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
                    <View className="flex-row gap-3">
                      <Card className="flex-1 rounded-xl border-0 bg-warning/8 py-0 shadow-none">
                        <CardContent className="gap-1 p-4">
                          <View className="flex-row items-center gap-2">
                            <Icon as={Flag} size={18} className="text-warning" />
                            <Text className="text-xs font-semibold">
                              Milestones
                            </Text>
                          </View>
                          <Text className="text-xl font-bold">
                            {data.milestones.active} / {data.milestones.total}
                          </Text>
                          <Text className="text-caption text-muted-foreground">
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
                            <Text className="text-xs font-semibold">
                              Sprints
                            </Text>
                          </View>
                          <Text className="text-xl font-bold">
                            {data.sprints.active} / {data.sprints.total}
                          </Text>
                          <Text className="text-caption text-muted-foreground">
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
                              ? Math.round(
                                  (item.tasks_done / item.tasks_total) * 100,
                                )
                              : 0;
                          return (
                            <Card
                              key={item.id}
                              className="rounded-2xl py-0 shadow-none"
                            >
                              <Button
                                variant="ghost"
                                className="h-auto flex-col items-stretch gap-2.5 p-4"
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
                              >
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
                                    <Text className="text-caption font-semibold text-primary">
                                      {pct}%
                                    </Text>
                                  </Badge>
                                </View>
                                <Progress value={pct} />
                                <Text className="text-xs text-muted-foreground">
                                  {item.tasks_done} / {item.tasks_total} tasks ·
                                  Due {item.end_date}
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
                        className="text-brand-primary"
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
                        className="text-brand-primary"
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
    </View>
  );
}
