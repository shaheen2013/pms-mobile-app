import { router } from "expo-router";
import {
  Bell,
  ChevronRight,
  Hash,
  Lock,
  MessageSquare,
  Search,
  Settings2,
  SlidersHorizontal,
  X,
} from "lucide-react-native";
import { useState } from "react";
import { Pressable, RefreshControl, ScrollView, View } from "react-native";
import { ApiFeedback } from "@/components/ui/api-feedback";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Text } from "@/components/ui/text";
import { ChannelList } from "@/features/communication/channel-list";
import { NotificationList } from "@/features/notifications/notification-list";
import { useUnseenCount } from "@/lib/api/hooks/use-notifications";
import {
  useSlackChannels,
  useSlackProjects,
  useSlackWorkspaces,
} from "@/lib/api/hooks/use-slack";
import type { SlackWorkspace } from "@/lib/api/types/slack";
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
      <View className="gap-2.5 border-b border-border/60 bg-background px-4 pb-3 pt-3">
        <View className="flex-row items-center justify-between gap-2">
          <View className="flex-row items-center gap-2">
            <Text
              role="heading"
              aria-level={1}
              className="text-xl font-bold tracking-tight text-foreground"
            >
              Inbox
            </Text>
            {connected ? (
              <View className="flex-row items-center gap-1 rounded-full bg-pastel-success px-2 py-0.5">
                <View className="size-1.5 rounded-full bg-success" />
                <Text className="text-micro font-bold text-success">Live</Text>
              </View>
            ) : null}
          </View>

          <Button
            variant="outline"
            size="icon"
            className="size-9 rounded-xl border-border/80 bg-card shadow-none"
            accessibilityLabel="Notification preferences"
            onPress={() => router.push("/notification-preferences")}
          >
            <Icon
              as={SlidersHorizontal}
              size={16}
              className="text-foreground"
            />
          </Button>
        </View>

        <Tabs value={tab} onValueChange={(v) => setTab(v as InboxTab)}>
          <TabsList className="h-10 w-full rounded-xl p-1">
            <TabsTrigger
              value="notifications"
              className="flex-[1.35] rounded-lg px-2"
            >
              <View className="flex-row items-center justify-center gap-1">
                <Icon
                  as={Bell}
                  size={12}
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
                          : "text-primary",
                      )}
                    >
                      {unreadCount > 99 ? "99+" : unreadCount}
                    </Text>
                  </View>
                ) : null}
              </View>
            </TabsTrigger>

            <TabsTrigger value="channels" className="flex-1 rounded-lg px-2">
              <View className="flex-row items-center justify-center gap-1">
                <Icon
                  as={Hash}
                  size={12}
                  className={
                    tab === "channels" ? "text-white" : "text-muted-foreground"
                  }
                />
                <Text numberOfLines={1} className="text-xs">
                  Channels
                </Text>
              </View>
            </TabsTrigger>

            <TabsTrigger
              value="slack"
              className="flex-[0.9] rounded-lg px-2"
            >
              <View className="flex-row items-center justify-center gap-1">
                <Icon
                  as={MessageSquare}
                  size={12}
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
        <NotificationList embedded />
      ) : tab === "channels" ? (
        <ChannelList />
      ) : (
        <InboxSlackPanel />
      )}
    </View>
  );
}

function InboxSlackWorkspaceSection({
  workspace,
  projectId,
  search,
}: {
  workspace: SlackWorkspace;
  projectId: number;
  search: string;
}) {
  const channels = useSlackChannels(workspace.id, "mine");
  const query = search.trim().toLowerCase();
  const visible = (channels.data ?? []).filter(
    (ch) =>
      ch.is_connected &&
      ch.is_invited &&
      !ch.is_archived &&
      (!query || ch.name.toLowerCase().includes(query)),
  );

  return (
    <View className="gap-2">
      <View className="flex-row items-center justify-between gap-2 px-0.5">
        <View className="flex-1 flex-row items-center gap-2">
          <Text
            numberOfLines={1}
            className="shrink text-xs font-bold uppercase tracking-wider text-muted-foreground"
          >
            {workspace.display_name}
          </Text>
          <Badge
            variant="secondary"
            className={cn(
              "border-0 px-2 py-0.5",
              workspace.status === "active"
                ? "bg-pastel-success"
                : "bg-pastel-warning",
            )}
          >
            <Text
              className={cn(
                "text-micro font-semibold capitalize",
                workspace.status === "active" ? "text-success" : "text-warning",
              )}
            >
              {workspace.status}
            </Text>
          </Badge>
        </View>
      </View>

      <ApiFeedback
        error={channels.error}
        loading={channels.isLoading}
        skeletonVariant="compact"
        onRetry={() => void channels.refetch()}
      />

      {visible.map((channel) => {
        const isPrivate = channel.kind === "private";
        return (
          <Card
            key={channel.id}
            className="overflow-hidden rounded-2xl border-border/70 bg-card py-0 shadow-none"
          >
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Open Slack channel ${channel.name}`}
              onPress={() =>
                router.push({
                  pathname: "/slack/[conversationId]",
                  params: {
                    conversationId: String(channel.id),
                    connectionId: String(workspace.id),
                    projectId: String(projectId),
                  },
                })
              }
              className="flex-row items-center gap-3 p-3.5 active:bg-secondary/40"
            >
              <View
                className={cn(
                  "size-10 items-center justify-center rounded-xl",
                  isPrivate ? "bg-pastel-planning" : "bg-pastel-info",
                )}
              >
                <Icon
                  as={isPrivate ? Lock : Hash}
                  size={18}
                  className={isPrivate ? "text-planning" : "text-primary"}
                />
              </View>
              <View className="min-w-0 flex-1 gap-0.5">
                <Text
                  numberOfLines={1}
                  className="text-sm font-bold text-foreground"
                >
                  {channel.name}
                </Text>
                <Text className="text-caption capitalize text-muted-foreground">
                  {channel.kind} · {workspace.display_name}
                </Text>
              </View>
              <Icon
                as={ChevronRight}
                size={16}
                className="text-muted-foreground"
              />
            </Pressable>
          </Card>
        );
      })}

      {!channels.isLoading && !channels.isError && visible.length === 0 ? (
        <Card className="rounded-2xl border-dashed border-border/70 p-4 shadow-none">
          <Text className="text-center text-xs text-muted-foreground">
            {query
              ? `No Slack channels matching "${search.trim()}".`
              : "No invited Slack channels in this workspace yet."}
          </Text>
        </Card>
      ) : null}
    </View>
  );
}

function InboxSlackPanel() {
  const projects = useSlackProjects();
  const list = projects.data ?? [];
  const [selectedProjectId, setSelectedProjectId] = useState<string>();
  const [search, setSearch] = useState("");
  const project =
    list.find((p) => p.id === selectedProjectId) ??
    list.find((p) => p.invited_channel_count > 0) ??
    list[0];
  const projectId = Number(project?.id) || 0;
  const workspaces = useSlackWorkspaces(projectId);

  return (
    <ScrollView
      className="flex-1"
      contentContainerClassName="gap-3.5 px-4 pb-10 pt-3"
      showsVerticalScrollIndicator={false}
      refreshControl={
        <RefreshControl
          refreshing={projects.isRefetching || workspaces.isRefetching}
          onRefresh={() => {
            void projects.refetch();
            if (projectId > 0) void workspaces.refetch();
          }}
        />
      }
    >
      <View className="flex-row items-center gap-2">
        {project ? (
          <View className="flex-1">
            <Select
              value={{ value: project.id, label: project.name }}
              onValueChange={(option) => {
                if (option) setSelectedProjectId(option.value);
              }}
            >
              <SelectTrigger
                accessibilityLabel="Select Slack project"
                className="h-10 rounded-xl border-border/80 bg-card py-0 shadow-none"
              >
                <SelectValue placeholder="Select project" />
              </SelectTrigger>
              <SelectContent>
                {list.map((p) => (
                  <SelectItem key={p.id} value={p.id} label={p.name} />
                ))}
              </SelectContent>
            </Select>
          </View>
        ) : (
          <View className="flex-1" />
        )}

        <Button
          variant="outline"
          size="sm"
          className="h-10 gap-1.5 rounded-xl border-border/80 bg-card px-3 shadow-none"
          accessibilityLabel="Manage Slack workspaces"
          onPress={() => router.push("/slack")}
        >
          <Icon as={Settings2} size={14} className="text-primary" />
          <Text className="text-xs font-semibold text-foreground">Manage</Text>
        </Button>
      </View>

      {(workspaces.data?.length ?? 0) > 0 ? (
        <View className="flex-row items-center rounded-xl border border-border/80 bg-card px-3">
          <Icon as={Search} size={15} className="text-muted-foreground" />
          <Input
            accessibilityLabel="Search Slack channels"
            placeholder="Filter Slack channels..."
            value={search}
            onChangeText={setSearch}
            className="h-10 flex-1 border-0 bg-transparent px-2 shadow-none"
          />
          {search.length > 0 ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Clear Slack search"
              onPress={() => setSearch("")}
              className="size-6 items-center justify-center rounded-full bg-secondary"
            >
              <Icon as={X} size={12} className="text-muted-foreground" />
            </Pressable>
          ) : null}
        </View>
      ) : null}

      <ApiFeedback
        error={projects.error ?? workspaces.error}
        loading={projects.isLoading || (projectId > 0 && workspaces.isLoading)}
        skeletonVariant="cards"
        onRetry={() => {
          void projects.refetch();
          if (projectId > 0) void workspaces.refetch();
        }}
      />

      {workspaces.data?.map((workspace) => (
        <InboxSlackWorkspaceSection
          key={workspace.id}
          workspace={workspace}
          projectId={projectId}
          search={search}
        />
      ))}

      {!projects.isLoading &&
      !projects.isError &&
      !workspaces.isLoading &&
      !workspaces.isError &&
      (list.length === 0 || (workspaces.data?.length ?? 0) === 0) ? (
        <View className="gap-3 pt-2">
          <EmptyState
            icon={MessageSquare}
            title="No Slack workspaces connected"
            description="Connect or link a Slack workspace to view invited channels and reply directly from Inbox."
          />
          <Button
            variant="navy"
            className="h-11 rounded-xl"
            onPress={() => router.push("/slack")}
          >
            <Text className="text-sm font-semibold text-white">Open Slack</Text>
          </Button>
        </View>
      ) : null}
    </ScrollView>
  );
}
