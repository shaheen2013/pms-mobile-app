import { router } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import {
  Check,
  ChevronRight,
  Hash,
  Lock,
  MessageSquare,
  Search,
  Settings2,
  X,
} from "lucide-react-native";
import { useMemo, useState } from "react";
import { Pressable, RefreshControl, ScrollView, View } from "react-native";
import { ApiFeedback } from "@/components/ui/api-feedback";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  SheetScrollView,
} from "@/components/ui/dialog";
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
import { useBusinessUnitProjects } from "@/lib/api/hooks/use-business-units";
import { useChannels } from "@/lib/api/hooks/use-communication";
import {
  useSlackAction,
  useSlackChannels,
  useSlackProjects,
  useSlackWorkspaces,
} from "@/lib/api/hooks/use-slack";
import { slackApi } from "@/lib/api/slack";
import type { SlackWorkspace } from "@/lib/api/types/slack";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/store/use-auth-store";

type InboxTab = "channels" | "slack";

const SLACK_BENEFITS = [
  "Read and reply to Slack channels",
  "Get all notifications in one place",
  "Choose which channels to sync",
] as const;

export default function InboxScreen() {
  const [tab, setTab] = useState<InboxTab>("channels");
  const [selectedProjectId, setSelectedProjectId] = useState<number>();
  const unitId = Number(useAuthStore((s) => s.selectedWorkspace.id));
  const projects = useBusinessUnitProjects(unitId);

  const activeProject = useMemo(
    () =>
      projects.data?.find((p) => p.id === selectedProjectId) ??
      projects.data?.find((p) => p.active) ??
      projects.data?.[0],
    [projects.data, selectedProjectId],
  );
  const channels = useChannels(activeProject?.id);
  const unreadChannelCount = useMemo(
    () =>
      (channels.data ?? []).filter((ch) => (ch.unread_count ?? 0) > 0).length,
    [channels.data],
  );

    return (
    <View nativeID="tab-panel-inbox" className="flex-1 bg-background">
      {/* Sticky Flush Underline Mother Tab Bar */}
      <Tabs value={tab} onValueChange={(v) => setTab(v as InboxTab)}>
        <TabsList className="h-12 w-full flex-row rounded-none border-b border-border bg-card px-2 py-0">
          {/* 1. Channels */}
          <TabsTrigger
            value="channels"
            className="relative h-full flex-1 rounded-none border-0 bg-transparent px-1 shadow-none dark:border-transparent dark:bg-transparent"
          >
            <View className="flex-row items-center justify-center gap-1.5">
              <Text
                numberOfLines={1}
                className={
                  tab === "channels"
                    ? "text-sm font-bold text-foreground"
                    : "text-sm font-medium text-muted-foreground"
                }
              >
                Channels
              </Text>
              {unreadChannelCount > 0 ? (
                <View
                  className={cn(
                    "min-w-5 items-center justify-center rounded-full px-1.5 py-0.5",
                    tab === "channels" ? "bg-pastel-info" : "bg-muted",
                  )}
                >
                  <Text
                    className={cn(
                      "text-micro font-bold leading-none",
                      tab === "channels"
                        ? "text-primary"
                        : "text-muted-foreground",
                    )}
                  >
                    {unreadChannelCount > 99 ? "99+" : unreadChannelCount}
                  </Text>
                </View>
              ) : null}
            </View>
            {tab === "channels" ? (
              <View
                pointerEvents="none"
                className="absolute inset-x-0 bottom-0 h-[2.5px] bg-primary"
              />
            ) : null}
          </TabsTrigger>

          {/* 2. Slack */}
          <TabsTrigger
            value="slack"
            className="relative h-full flex-1 rounded-none border-0 bg-transparent px-1 shadow-none dark:border-transparent dark:bg-transparent"
          >
            <View className="flex-row items-center justify-center gap-1.5">
              <Text
                numberOfLines={1}
                className={
                  tab === "slack"
                    ? "text-sm font-bold text-foreground"
                    : "text-sm font-medium text-muted-foreground"
                }
              >
                Slack
              </Text>
            </View>
            {tab === "slack" ? (
              <View
                pointerEvents="none"
                className="absolute inset-x-0 bottom-0 h-[2.5px] bg-primary"
              />
            ) : null}
          </TabsTrigger>
        </TabsList>
      </Tabs>

      {tab === "channels" ? (
        <View className="flex-1 pt-2.5">
          <ChannelList
            selectedProjectId={activeProject?.id}
            onSelectProjectId={setSelectedProjectId}
          />
        </View>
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
            className="overflow-hidden rounded-2xl border-border/75 bg-card py-0 shadow-none"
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
                  "size-11 items-center justify-center rounded-xl",
                  isPrivate ? "bg-pastel-warning" : "bg-pastel-info",
                )}
              >
                <Icon
                  as={isPrivate ? Lock : Hash}
                  size={18}
                  className={isPrivate ? "text-warning" : "text-primary"}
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
  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteLink, setInviteLink] = useState("");
  const [inviteError, setInviteError] = useState<string | null>(null);
  const action = useSlackAction();

  const project =
    list.find((p) => p.id === selectedProjectId) ??
    list.find((p) => p.invited_channel_count > 0) ??
    list[0];
  const projectId = Number(project?.id) || 0;
  const workspaces = useSlackWorkspaces(projectId);

  const hasWorkspaces = (workspaces.data?.length ?? 0) > 0;
  const showConnectHero =
    !projects.isLoading &&
    !projects.isError &&
    !workspaces.isLoading &&
    !workspaces.isError &&
    (list.length === 0 || !hasWorkspaces);

  async function handleConnectWorkspace() {
    if (!project?.can_manage || projectId <= 0) {
      router.push("/slack");
      return;
    }
    try {
      const auth = await action.mutateAsync(() => slackApi.install(projectId));
      const authorizeUrl = (auth as { authorize_url?: string })?.authorize_url;
      if (authorizeUrl && /^https:\/\//.test(authorizeUrl)) {
        await WebBrowser.openBrowserAsync(authorizeUrl);
      } else {
        router.push("/slack");
      }
    } catch {
      router.push("/slack");
    }
  }

  async function handleOpenInviteLink() {
    const trimmed = inviteLink.trim();
    if (!trimmed) {
      setInviteError("Paste a Slack invite link to continue.");
      return;
    }
    if (!/^https?:\/\//i.test(trimmed)) {
      setInviteError("Enter a valid https:// Slack invite link.");
      return;
    }
    setInviteError(null);
    setInviteOpen(false);
    setInviteLink("");
    await WebBrowser.openBrowserAsync(trimmed);
  }

  return (
    <ScrollView
      className="flex-1"
      keyboardShouldPersistTaps="handled"
      contentContainerClassName={cn(
        "gap-3.5 px-4 pb-10 pt-2",
        showConnectHero && "flex-grow justify-center pb-20",
      )}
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
      {hasWorkspaces ? (
        <>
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
                    className="h-10 rounded-full border-border/80 bg-card px-3.5 py-0 shadow-none"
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
              className="h-10 gap-1.5 rounded-full border-border/80 bg-card px-3.5 shadow-none"
              accessibilityLabel="Manage Slack workspaces"
              onPress={() => router.push("/slack")}
            >
              <Icon as={Settings2} size={14} className="text-primary" />
              <Text className="text-xs font-semibold text-foreground">
                Manage
              </Text>
            </Button>
          </View>

          <View className="h-11 flex-row items-center gap-2 rounded-2xl border border-border/80 bg-card px-3.5">
            <Icon as={Search} size={15} className="text-muted-foreground" />
            <Input
              accessibilityLabel="Search Slack channels"
              placeholder="Filter Slack channels..."
              value={search}
              onChangeText={setSearch}
              className="h-full flex-1 border-0 bg-transparent px-0 py-0 text-sm shadow-none sm:h-full"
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
        </>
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

      {showConnectHero ? (
        <View className="items-center gap-5 px-3 py-4">
          <View className="size-16 items-center justify-center rounded-2xl bg-pastel-info">
            <Icon as={MessageSquare} size={28} className="text-primary" />
          </View>

          <View className="items-center gap-1.5">
            <Text className="text-center text-lg font-bold tracking-tight text-foreground">
              Connect your Slack workspace
            </Text>
            <Text className="max-w-xs text-center text-xs leading-5 text-muted-foreground">
              See the channels you&apos;re invited to and reply without leaving
              Inbox.
            </Text>
          </View>

          <View className="w-full max-w-xs gap-2.5">
            {SLACK_BENEFITS.map((benefit) => (
              <View key={benefit} className="flex-row items-center gap-3">
                <View className="size-6 items-center justify-center rounded-full bg-pastel-info">
                  <Icon as={Check} size={13} className="text-primary" />
                </View>
                <Text className="flex-1 text-xs font-medium text-foreground">
                  {benefit}
                </Text>
              </View>
            ))}
          </View>

          <View className="w-full max-w-xs gap-2.5 pt-1">
            <Button
              variant="navy"
              className="h-12 w-full rounded-full"
              disabled={action.isPending}
              onPress={() => void handleConnectWorkspace()}
            >
              <Text className="text-sm font-semibold text-white">
                {action.isPending
                  ? "Connecting..."
                  : "Connect Slack workspace"}
              </Text>
            </Button>

            <Button
              variant="outline"
              className="h-12 w-full rounded-full border-border/80 bg-card shadow-none"
              onPress={() => {
                setInviteError(null);
                setInviteOpen(true);
              }}
            >
              <Text className="text-sm font-semibold text-brand-navy dark:text-foreground">
                I have an invite link
              </Text>
            </Button>
          </View>

          <Text className="text-center text-micro text-muted-foreground">
            You approve access in Slack and can disconnect any time.
          </Text>
        </View>
      ) : null}

      <Dialog open={inviteOpen} onOpenChange={setInviteOpen}>
        <DialogContent variant="sheet" className="gap-3 px-5 pt-3">
          <View className="mx-auto h-1 w-10 rounded-full bg-border" />
          <DialogHeader className="pr-10 text-left">
            <DialogTitle className="text-lg font-bold">
              Join Slack workspace
            </DialogTitle>
            <DialogDescription>
              Paste your Slack invite URL or open Slack settings to link an
              existing workspace.
            </DialogDescription>
          </DialogHeader>

          <SheetScrollView contentContainerClassName="gap-3 pb-2">
            <Input
              accessibilityLabel="Slack invite link"
              placeholder="https://join.slack.com/t/..."
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="url"
              value={inviteLink}
              onChangeText={setInviteLink}
              className="h-11 rounded-xl"
            />
            {inviteError ? (
              <Text className="text-xs font-medium text-destructive">
                {inviteError}
              </Text>
            ) : null}
          </SheetScrollView>

          <View className="flex-row gap-2 border-t border-border/50 pt-2.5">
            <Button
              variant="outline"
              className="flex-1 rounded-xl"
              onPress={() => {
                setInviteOpen(false);
                router.push("/slack");
              }}
            >
              <Text className="text-xs font-semibold">Manage Slack</Text>
            </Button>
            <Button
              variant="navy"
              className="flex-1 rounded-xl"
              onPress={() => void handleOpenInviteLink()}
            >
              <Text className="text-xs font-semibold text-white">
                Open invite
              </Text>
            </Button>
          </View>
        </DialogContent>
      </Dialog>
    </ScrollView>
  );
}
