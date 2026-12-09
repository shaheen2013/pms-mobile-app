import { useLocalSearchParams } from "expo-router";
import { Calendar, Sparkles } from "lucide-react-native";
import { RefreshControl, ScrollView, View } from "react-native";
import { FeatureScreen } from "@/components/layout/feature-screen";
import { ApiFeedback } from "@/components/ui/api-feedback";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";
import { Text } from "@/components/ui/text";
import {
  useGenerateMeetingSummary,
  useMeetingDetail,
} from "@/lib/api/hooks/use-workspace-tools";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/store/use-auth-store";

export default function MeetingDetailScreen() {
  const { meetingId, projectId } = useLocalSearchParams<{
    meetingId: string;
    projectId: string;
  }>();
  const unitId = Number(useAuthStore((s) => s.selectedWorkspace.id));
  const mId = Number(meetingId);
  const pId = Number(projectId);
  const detail = useMeetingDetail(unitId, pId, mId);
  const generate = useGenerateMeetingSummary(unitId, pId);
  const meeting = detail.data;

  return (
    <FeatureScreen
      title={meeting?.title ?? "Meeting"}
      subtitle={
        meeting
          ? `${meeting.date}${meeting.duration_minutes ? ` · ${meeting.duration_minutes} min` : ""}`
          : undefined
      }
    >
      <ScrollView
        className="flex-1 bg-background"
        contentContainerClassName="gap-4 px-5 pb-8 pt-5"
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={detail.isRefetching}
            onRefresh={() => void detail.refetch()}
          />
        }
      >
      <ApiFeedback
        error={detail.error ?? generate.error}
        loading={detail.isLoading}
        skeletonVariant="cards"
      />

      {meeting ? (
        <>
          <Card className="gap-3 rounded-2xl border-planning/25 bg-pastel-planning/30 p-4 shadow-none">
            <View className="flex-row items-center justify-between gap-2">
              <View className="flex-row items-center gap-2">
                <Icon as={Sparkles} size={16} className="text-planning" />
                <Text className="text-sm font-bold text-foreground">
                  AI summary
                </Text>
              </View>
              {meeting.transcript_file ? (
                <Button
                  variant="outline"
                  size="sm"
                  className="rounded-xl"
                  disabled={generate.isPending}
                  onPress={() => generate.mutate(meeting.id)}
                >
                  <Text className="text-xs font-semibold">
                    {generate.isPending
                      ? "Generating..."
                      : meeting.summary
                        ? "Regenerate"
                        : "Generate summary"}
                  </Text>
                </Button>
              ) : null}
            </View>
            <Text className="text-sm leading-6 text-foreground">
              {meeting.summary?.trim() ||
                "No AI summary generated yet for this meeting."}
            </Text>
          </Card>

          <View className="gap-2.5">
            <View className="flex-row items-center gap-2">
              <Icon
                as={Calendar}
                size={15}
                className="text-muted-foreground"
              />
              <Text className="text-sm font-bold text-foreground">
                Key points ({meeting.key_points.length})
              </Text>
            </View>
            {meeting.key_points.map((kp) => {
              const level = kp.importance_type ?? "medium";
              return (
                <Card key={kp.id} className="gap-2 rounded-2xl p-3.5 shadow-none">
                  <View className="flex-row items-center justify-between gap-2">
                    <Text className="flex-1 text-xs font-bold uppercase tracking-wider text-brand-primary">
                      {kp.topic}
                    </Text>
                    <Badge
                      variant="outline"
                      className={cn(
                        level === "critical"
                          ? "border-destructive/30 bg-destructive/10"
                          : level === "high"
                            ? "border-warning/30 bg-pastel-warning"
                            : "border-border bg-secondary",
                      )}
                    >
                      <Text
                        className={cn(
                          "text-xs font-semibold capitalize",
                          level === "critical"
                            ? "text-destructive"
                            : level === "high"
                              ? "text-warning"
                              : "text-muted-foreground",
                        )}
                      >
                        {level}
                      </Text>
                    </Badge>
                  </View>
                  <Text className="text-sm leading-5 text-foreground">
                    {kp.key_point}
                  </Text>
                  {kp.quote ? (
                    <Text className="border-l-2 border-border pl-2.5 text-xs italic text-muted-foreground">
                      &ldquo;{kp.quote}&rdquo;
                    </Text>
                  ) : null}
                </Card>
              );
            })}
          </View>
        </>
      ) : null}
      </ScrollView>
    </FeatureScreen>
  );
}
