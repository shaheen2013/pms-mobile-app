import { router } from "expo-router";
import {
  Calendar,
  ChevronRight,
  History,
  Video,
  Wrench,
} from "lucide-react-native";
import { Pressable, View } from "react-native";

import { EmptyState } from "@/components/ui/empty-state";
import { Icon } from "@/components/ui/icon";
import { Text } from "@/components/ui/text";
import {
  formatRelativeTimeAgo,
  formatShortDate,
  getInitials,
} from "@/features/milestones/project-ui-helpers";
import type { PmsMeeting, UnitActivityLog } from "@/lib/api/types";

export function ProjectToolsTab({
  projectId,
  canViewMeetings,
  canViewActivity,
  meetings,
  activities,
}: {
  projectId?: number;
  canViewMeetings: boolean;
  canViewActivity: boolean;
  meetings: PmsMeeting[];
  activities: UnitActivityLog[];
}) {
  if (!canViewMeetings && !canViewActivity) {
    return (
      <EmptyState
        icon={Wrench}
        title="No project tools available"
        description="Meetings and activity logs will appear here when enabled for your role."
      />
    );
  }

  const latestMeeting = meetings[0];
  const latestSummaryMeeting = meetings.find((m) => Boolean(m.summary));
  const recentActivities = activities.slice(0, 3);

  return (
    <View className="gap-3.5">
      {canViewMeetings ? (
        <Pressable
          accessibilityRole="button"
          onPress={() =>
            router.push({
              pathname: "/meetings",
              params: { projectId: String(projectId ?? "") },
            })
          }
          className="gap-3 rounded-2xl border border-border/80 bg-card p-4 active:bg-secondary/35"
        >
          <View className="flex-row items-center gap-3">
            <View className="size-11 items-center justify-center rounded-xl bg-pastel-planning">
              <Icon as={Video} size={20} className="text-planning" />
            </View>
            <View className="min-w-0 flex-1 gap-0.5">
              <Text className="text-sm font-bold text-foreground">
                Project Meetings & AI Summaries
              </Text>
              <Text className="text-xs text-muted-foreground">
                Recordings, transcripts, decisions
              </Text>
            </View>
            <Icon
              as={ChevronRight}
              size={16}
              className="text-muted-foreground"
            />
          </View>

          <View className="overflow-hidden rounded-xl border border-border/50 bg-secondary/65">
            {latestMeeting ? (
              <View className="divide-y divide-border/50">
                <View className="flex-row items-center gap-2.5 px-3 py-2.5">
                  <View className="size-7 items-center justify-center rounded-lg bg-pastel-planning">
                    <Icon as={Calendar} size={13} className="text-planning" />
                  </View>
                  <View className="min-w-0 flex-1 gap-0.5">
                    <Text
                      numberOfLines={1}
                      className="text-xs font-semibold text-foreground"
                    >
                      {latestMeeting.title}
                    </Text>
                    <Text className="text-micro text-muted-foreground">
                      {formatShortDate(latestMeeting.date) || latestMeeting.date}
                      {latestMeeting.duration_minutes
                        ? ` · ${latestMeeting.duration_minutes}m`
                        : ""}
                    </Text>
                  </View>
                  <View className="rounded-full bg-pastel-info px-2.5 py-0.5">
                    <Text className="text-micro font-semibold text-foreground">
                      {meetings.length}{" "}
                      {meetings.length === 1 ? "meeting" : "meetings"}
                    </Text>
                  </View>
                </View>

                {latestSummaryMeeting ? (
                  <View className="flex-row items-center gap-2.5 px-3 py-2.5">
                    <View className="size-7 items-center justify-center rounded-lg bg-pastel-planning">
                      <Text className="text-micro font-extrabold text-planning">
                        AI
                      </Text>
                    </View>
                    <View className="min-w-0 flex-1 gap-0.5">
                      <Text
                        numberOfLines={1}
                        className="text-xs font-semibold text-foreground"
                      >
                        Latest summary: {latestSummaryMeeting.title}
                      </Text>
                      <Text
                        numberOfLines={1}
                        className="text-micro text-muted-foreground"
                      >
                        {latestSummaryMeeting.key_points?.length
                          ? `${latestSummaryMeeting.key_points.length} key points`
                          : latestSummaryMeeting.summary}
                      </Text>
                    </View>
                  </View>
                ) : null}
              </View>
            ) : (
              <View className="px-3 py-2.5">
                <Text className="text-xs text-muted-foreground">
                  View recordings, transcripts, and AI meeting summaries.
                </Text>
              </View>
            )}
          </View>
        </Pressable>
      ) : null}

      {canViewActivity ? (
        <Pressable
          accessibilityRole="button"
          onPress={() =>
            router.push({
              pathname: "/activity",
              params: { projectId: String(projectId ?? "") },
            })
          }
          className="gap-3 rounded-2xl border border-border/80 bg-card p-4 active:bg-secondary/35"
        >
          <View className="flex-row items-center gap-3">
            <View className="size-11 items-center justify-center rounded-xl bg-pastel-info">
              <Icon as={History} size={20} className="text-primary" />
            </View>
            <View className="min-w-0 flex-1 gap-0.5">
              <Text className="text-sm font-bold text-foreground">
                Project Activity Logs
              </Text>
              <Text className="text-xs text-muted-foreground">
                Every change, newest first
              </Text>
            </View>
            <Icon
              as={ChevronRight}
              size={16}
              className="text-muted-foreground"
            />
          </View>

          <View className="overflow-hidden rounded-xl border border-border/50 bg-secondary/65">
            {recentActivities.length > 0 ? (
              <>
                <View className="divide-y divide-border/50">
                  {recentActivities.map((log) => {
                    const actorName = log.actor_detail?.name ?? "Team";
                    const titleText =
                      log.title ||
                      log.display_text.replace(/\*\*/g, "") ||
                      log.action;
                    const context =
                      log.content_object_summary?.milestone_name ||
                      log.content_object_summary?.project_name ||
                      log.content_type_name ||
                      "Project";
                    const timeAgo = formatRelativeTimeAgo(log.created_at);
                    return (
                      <View
                        key={log.id}
                        className="flex-row items-center gap-2.5 px-3 py-2.5"
                      >
                        <View className="size-7 items-center justify-center rounded-full bg-pastel-info">
                          <Text className="text-micro font-bold text-primary">
                            {getInitials(actorName)}
                          </Text>
                        </View>
                        <View className="min-w-0 flex-1 gap-0.5">
                          <Text
                            numberOfLines={1}
                            className="text-xs font-semibold text-foreground"
                          >
                            {titleText}
                          </Text>
                          <Text
                            numberOfLines={1}
                            className="text-micro text-muted-foreground"
                          >
                            {[context, timeAgo].filter(Boolean).join(" · ")}
                          </Text>
                        </View>
                      </View>
                    );
                  })}
                </View>
                <View className="border-t border-border/50 px-3 py-2.5">
                  <Text className="text-xs font-bold text-primary">
                    View full log ›
                  </Text>
                </View>
              </>
            ) : (
              <View className="px-3 py-2.5">
                <Text className="text-xs text-muted-foreground">
                  View full project timeline and change history.
                </Text>
              </View>
            )}
          </View>
        </Pressable>
      ) : null}
    </View>
  );
}
