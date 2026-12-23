import { router, useLocalSearchParams } from "expo-router";
import { Calendar, ChevronRight, Search, Sparkles, Video, X } from "lucide-react-native";
import { useState } from "react";
import { Pressable, RefreshControl, ScrollView, View } from "react-native";
import { FeatureScreen } from "@/components/layout/feature-screen";
import { ApiFeedback, LoadMore } from "@/components/ui/api-feedback";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { Text } from "@/components/ui/text";
import { useBusinessUnitProjects } from "@/lib/api/hooks/use-business-units";
import { useProjectMeetings } from "@/lib/api/hooks/use-workspace-tools";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import { useAuthStore } from "@/store/use-auth-store";

export default function MeetingsScreen() {
  const { projectId: initialProjectId } = useLocalSearchParams<{
    projectId?: string;
  }>();
  const unitId = Number(useAuthStore((s) => s.selectedWorkspace.id));
  const projects = useBusinessUnitProjects(unitId);
  const [selectedProjectState, setSelectedProjectState] = useState<{
    unitId: number;
    id?: string;
  }>({ unitId });
  const selectedProject =
    selectedProjectState.unitId === unitId
      ? selectedProjectState.id
      : undefined;
  const setSelectedProject = (id?: string) =>
    setSelectedProjectState({ unitId, id });

  const validSelected =
    selectedProject &&
    projects.data?.some((p) => String(p.id) === selectedProject)
      ? selectedProject
      : undefined;
  const resolvedProjectId = Number(
    validSelected ?? initialProjectId ?? projects.data?.[0]?.id ?? 0,
  );
  const [search, setSearch] = useState("");
  const meetings = useProjectMeetings(
    unitId,
    resolvedProjectId,
    search,
    resolvedProjectId > 0,
  );
  const items = meetings.data?.pages.flatMap((page) => page.results) ?? [];

  return (
    <FeatureScreen
      title="Meetings"
      subtitle="Notes, AI summaries & key points"
    >
      <ScrollView
        className="flex-1 bg-background"
        contentContainerClassName="gap-4 px-4 pb-8 pt-5"
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={meetings.isRefetching}
            onRefresh={() => void meetings.refetch()}
          />
        }
      >

      <View className="flex-row items-center rounded-2xl border border-border/80 bg-card px-3">
        <Icon as={Search} size={16} className="text-muted-foreground" />
        <Input
          accessibilityLabel="Search meetings"
          placeholder="Search meetings..."
          value={search}
          onChangeText={setSearch}
          className="h-12 flex-1 border-0 bg-transparent px-2 shadow-none"
        />
        {search.length > 0 ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Clear search"
            onPress={() => setSearch("")}
            className="size-6 items-center justify-center rounded-full bg-secondary"
          >
            <Icon as={X} size={12} className="text-muted-foreground" />
          </Pressable>
        ) : null}
      </View>

      <Select value={projects.data?.find(p => p.id === resolvedProjectId) ? { value: String(resolvedProjectId), label: projects.data.find(p => p.id === resolvedProjectId)!.title } : undefined} onValueChange={option => setSelectedProject(option?.value)}><SelectTrigger accessibilityLabel="Filter meetings by project" className="self-start rounded-full"><SelectValue placeholder="Choose project" /></SelectTrigger><SelectContent>{projects.data?.map(project => <SelectItem key={project.id} value={String(project.id)} label={project.title} />)}</SelectContent></Select>

      <ApiFeedback
        error={meetings.error ?? projects.error}
        loading={meetings.isLoading || projects.isLoading}
        skeletonVariant="cards"
      />

      {!meetings.isLoading && items.length === 0 ? (
        <EmptyState
          icon={Video}
          title="No meetings recorded"
          description="Project meetings and AI-generated summaries will appear here."
        />
      ) : null}

      <View className="gap-3">
        {items.map((meeting) => (
          <Card key={meeting.id} className="gap-3 rounded-2xl p-4 shadow-none">
            <View className="flex-row items-start justify-between gap-2">
              <View className="min-w-0 flex-1 gap-1">
                <Text className="text-base font-semibold text-foreground">
                  {meeting.title}
                </Text>
                <View className="flex-row items-center gap-2">
                  <Icon
                    as={Calendar}
                    size={12}
                    className="text-muted-foreground"
                  />
                  <Text className="text-xs text-muted-foreground">
                    {meeting.date}
                    {meeting.duration_minutes
                      ? ` · ${meeting.duration_minutes}m`
                      : ""}
                  </Text>
                </View>
              </View>
              {meeting.summary ? (
                <Badge
                  variant="secondary"
                  className="border-0 bg-pastel-planning"
                >
                  <Icon as={Sparkles} size={11} className="text-planning" />
                  <Text className="text-xs font-semibold text-planning">
                    AI Summary
                  </Text>
                </Badge>
              ) : null}
            </View>
            {meeting.summary ? (
              <Text
                numberOfLines={2}
                className="text-xs leading-5 text-muted-foreground"
              >
                {meeting.summary}
              </Text>
            ) : null}
            <Button
              variant="outline"
              className="h-10 self-end rounded-full border-0 px-3"
              onPress={() =>
                router.push({
                  pathname: "/meetings/[meetingId]",
                  params: {
                    meetingId: String(meeting.id),
                    projectId: String(resolvedProjectId),
                  },
                })
              }
            >
              <Text className="text-xs font-semibold">
                View · {meeting.key_points.length} key points
              </Text>
              <Icon
                as={ChevronRight}
                size={15}
                className="text-muted-foreground"
              />
            </Button>
          </Card>
        ))}
      </View>

      <LoadMore {...meetings} />
      </ScrollView>
    </FeatureScreen>
  );
}
