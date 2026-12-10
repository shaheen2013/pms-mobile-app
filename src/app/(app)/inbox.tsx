import { router } from "expo-router";
import {
  ArrowRight,
  Bell,
  Hash,
  MessageSquare,
  SlidersHorizontal,
  Sparkles,
} from "lucide-react-native";
import { useState } from "react";
import { ScrollView, View } from "react-native";
import { ApiFeedback } from "@/components/ui/api-feedback";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Text } from "@/components/ui/text";
import { ChannelList } from "@/features/communication/channel-list";
import { NotificationList } from "@/features/notifications/notification-list";
import { useUnseenCount } from "@/lib/api/hooks/use-notifications";
import { useSlackProjects } from "@/lib/api/hooks/use-slack";
import { cn } from "@/lib/utils";
import { useChatStore } from "@/store/use-chat-store";

type InboxTab = "notifications" | "channels" | "slack";

export default function InboxScreen() {
  const [tab, setTab] = useState<InboxTab>("notifications");
  const unseen = useUnseenCount();
  const unreadCount = unseen.data ?? 0;
  const connected = useChatStore((s) => s.connected);

  return (
    <View nativeID="tab-panel-inbox" className="flex-1 bg-background">
      <View className="gap-3 border-b border-border/60 bg-background px-5 pb-3.5 pt-4">
        <View className="flex-row items-center justify-between gap-2">
          <View className="flex-1 gap-0.5">
            <View className="flex-row items-center gap-2">
              <Text
                role="heading"
                aria-level={1}
                className="text-2xl font-bold tracking-tight text-foreground"
              >
                Inbox
              </Text>
              {connected ? (
                <View className="flex-row items-center gap-1 rounded-full bg-pastel-success px-2 py-0.5">
                  <View className="size-1.5 rounded-full bg-success" />
                  <Text className="text-micro font-bold text-success">
                    Live
                  </Text>
                </View>
              ) : null}
            </View>
            <Text className="text-xs text-muted-foreground">
              Updates, project channels & Slack conversations
            </Text>
          </View>

          <Button
            variant="outline"
            size="icon"
            className="size-10 rounded-xl border-border/80 bg-card shadow-none"
            accessibilityLabel="Notification preferences"
            onPress={() => router.push("/notification-preferences")}
          >
            <Icon
              as={SlidersHorizontal}
              size={17}
              className="text-foreground"
            />
          </Button>
        </View>

        <Tabs value={tab} onValueChange={(v) => setTab(v as InboxTab)}>
          <TabsList className="w-full">
            <TabsTrigger value="notifications" className="flex-1 px-1.5">
              <View className="flex-row items-center gap-1.5">
                <Icon
                  as={Bell}
                  size={13}
                  className={
                    tab === "notifications"
                      ? "text-white"
                      : "text-muted-foreground"
                  }
                />
                <Text numberOfLines={1} className="text-xs">
                  Updates
                </Text>
                {unreadCount > 0 ? (
                  <View
                    className={cn(
                      "rounded-full px-1.5 py-0.5",
                      tab === "notifications"
                        ? "bg-white/20"
                        : "bg-pastel-info",
                    )}
                  >
                    <Text
                      className={cn(
                        "text-micro font-bold",
                        tab === "notifications"
                          ? "text-white"
                          : "text-brand-primary",
                      )}
                    >
                      {unreadCount > 99 ? "99+" : unreadCount}
                    </Text>
                  </View>
                ) : null}
              </View>
            </TabsTrigger>

            <TabsTrigger value="channels" className="flex-1 px-1.5">
              <View className="flex-row items-center gap-1.5">
                <Icon
                  as={Hash}
                  size={13}
                  className={
                    tab === "channels" ? "text-white" : "text-muted-foreground"
                  }
                />
                <Text numberOfLines={1} className="text-xs">
                  Channels
                </Text>
              </View>
            </TabsTrigger>

            <TabsTrigger value="slack" className="flex-1 px-1.5">
              <View className="flex-row items-center gap-1.5">
                <Icon
                  as={MessageSquare}
                  size={13}
                  className={
                    tab === "slack" ? "text-white" : "text-muted-foreground"
                  }
                />
                <Text numberOfLines={1} className="text-xs">
                  Slack
                </Text>
              </View>
            </TabsTrigger>
          </TabsList>
        </Tabs>
      </View>

      {tab === "notifications" ? (
        <NotificationList />
      ) : tab === "channels" ? (
        <ChannelList />
      ) : (
        <InboxSlackPanel />
      )}
    </View>
  );
}

function InboxSlackPanel() {
  const projects = useSlackProjects();
  const list = projects.data ?? [];

  return (
    <ScrollView
      className="flex-1"
      contentContainerClassName="gap-4 px-5 pb-10 pt-4"
      showsVerticalScrollIndicator={false}
    >
      <Card className="gap-4 rounded-2xl border-border/70 p-5 shadow-none">
        <View className="flex-row items-start gap-3.5">
          <View className="size-12 items-center justify-center rounded-2xl bg-brand-navy">
            <Icon as={MessageSquare} size={22} className="text-white" />
          </View>
          <View className="flex-1 gap-1">
            <Text className="text-base font-bold text-foreground">
              Connected Slack workspaces
            </Text>
            <Text className="text-xs leading-5 text-muted-foreground">
              Open invited Slack channels, reply in threads, and sync team
              conversations in real time.
            </Text>
          </View>
        </View>

        <ApiFeedback
          error={projects.error}
          loading={projects.isLoading}
          skeletonVariant="compact"
        />

        {list.length > 0 ? (
          <View className="gap-2">
            <View className="flex-row items-center gap-1.5">
              <Icon as={Sparkles} size={13} className="text-brand-primary" />
              <Text className="text-xs font-semibold text-muted-foreground">
                {list.length} {list.length === 1 ? "project" : "projects"}{" "}
                available
              </Text>
            </View>
            <View className="flex-row flex-wrap gap-1.5">
              {list.slice(0, 6).map((proj) => (
                <Badge
                  key={proj.id}
                  variant="secondary"
                  className="border-0 bg-pastel-info px-2.5 py-1"
                >
                  <Text className="text-xs font-semibold text-brand-primary">
                    {proj.name}
                  </Text>
                </Badge>
              ))}
            </View>
          </View>
        ) : null}

        <Button
          variant="navy"
          className="h-11 rounded-xl"
          onPress={() => router.push("/slack")}
        >
          <Text className="text-sm font-semibold text-white">Open Slack</Text>
          <Icon as={ArrowRight} size={16} className="text-white" />
        </Button>
      </Card>
    </ScrollView>
  );
}
