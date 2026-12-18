import { useQuery } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { StatusBar } from "expo-status-bar";
import {
  ArrowLeft,
  Hash,
  Lock,
  MoreVertical,
  Search,
  Star,
} from "lucide-react-native";
import { useMemo, useState } from "react";
import { View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { FeatureScreen } from "@/components/layout/feature-screen";
import { KeyboardSafeView } from "@/components/layout/keyboard-safe-view";
import { ApiFeedback } from "@/components/ui/api-feedback";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  SheetScrollView,
  useSheetScroll,
} from "@/components/ui/dialog";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { Text } from "@/components/ui/text";
import { ChatTimeline } from "@/features/communication/chat-timeline";
import { resolveMediaUrl } from "@/lib/api/config";
import {
  useChannelActions,
  useChannelMembers,
  useChannels,
} from "@/lib/api/hooks/use-communication";
import {
  useFavorites,
  useToggleFavorite,
} from "@/lib/api/hooks/use-search-favorites";
import { qk } from "@/lib/api/query-keys";
import type { Channel, ChannelMember } from "@/lib/api/types/communication";
import { cn } from "@/lib/utils";

function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export default function ChannelScreen() {
  const params = useLocalSearchParams<{
    channelId: string;
    projectId: string;
    unitId?: string;
    parentId?: string;
    channelName?: string;
    memberCount?: string;
    unreadCount?: string;
  }>();
  const channelId = Number(params.channelId);
  const projectId = Number(params.projectId);
  const parentId = Number(params.parentId) || undefined;
  const channels = useChannels(projectId);
  const channel = channels.data?.find((c) => c.id === channelId);
  const members = useChannelMembers(projectId, channelId);
  const everyone = useChannelMembers(
    projectId,
    channels.data?.find((c) => c.is_default)?.id ?? 0,
  );
  const actions = useChannelActions(projectId, channelId);
  const presence = useQuery<Record<number, string>>({
    queryKey: qk.communication.presence,
    queryFn: () => ({}),
    staleTime: Infinity,
  });

  const favoritesQuery = useFavorites("", channelId > 0);
  const toggleFav = useToggleFavorite();
  const [starredOverride, setStarredOverride] = useState<boolean | null>(null);
  const starred =
    starredOverride ??
    channel?.is_favorite ??
    (favoritesQuery.data?.pages
      .flatMap((p) => p.results)
      .some(
        (f) =>
          (f.content_type.split(".").pop() ?? "")
            .toLowerCase()
            .includes("channel") &&
          (f.channel_id ?? f.target_id) === channelId,
      ) ??
      false);

  const [settings, setSettings] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [error, setError] = useState<unknown>();

  const resolvedMembers = useMemo(
    () => members.data ?? everyone.data ?? [],
    [everyone.data, members.data],
  );
  const displayChannelName =
    channel?.name ?? params.channelName ?? "Channel";
  const displayMemberCount =
    channel?.member_count ??
    (Number(params.memberCount) || resolvedMembers.length);
  const initialUnreadCount = useMemo(() => {
    const fromParam = Number(params.unreadCount);
    if (Number.isFinite(fromParam) && fromParam > 0) return fromParam;
    return channel?.unread_count ?? 0;
  }, [channel?.unread_count, params.unreadCount]);

  if (
    !Number.isInteger(channelId) ||
    channelId <= 0 ||
    !Number.isInteger(projectId) ||
    projectId <= 0
  ) {
    return (
      <FeatureScreen title="Channel">
        <ApiFeedback error={new Error("This channel link is incomplete.")} />
      </FeatureScreen>
    );
  }

  return (
    <View className="flex-1 bg-muted dark:bg-background">
      <StatusBar style="light" />
      <View className="mx-auto w-full max-w-2xl flex-1 bg-header-surface">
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

          <View className="min-w-0 flex-1 gap-0.5">
            <View className="flex-row items-center gap-1.5">
              {channel?.visibility === "private" ? (
                <Icon as={Lock} size={14} className="text-amber-300" />
              ) : (
                <Icon as={Hash} size={15} className="text-blue-200" />
              )}
              <Text
                className="flex-1 text-base font-bold text-white"
                numberOfLines={1}
              >
                {parentId ? "Thread" : displayChannelName}
              </Text>
            </View>

            <View className="flex-row items-center gap-1.5">
              {resolvedMembers.length > 0 ? (
                <View className="flex-row items-center">
                  {resolvedMembers.slice(0, 3).map((m, idx) => {
                    const avatar = resolveMediaUrl(m.avatar_url);
                    return (
                      <Avatar
                        key={m.id}
                        alt={m.name}
                        className={cn(
                          "size-4 border border-header-surface",
                          idx > 0 && "-ml-1.5",
                        )}
                      >
                        {avatar ? <AvatarImage source={{ uri: avatar }} /> : null}
                        <AvatarFallback className="bg-blue-200/80">
                          <Text className="text-micro font-bold text-brand-navy">
                            {initialsOf(m.name).slice(0, 1)}
                          </Text>
                        </AvatarFallback>
                      </Avatar>
                    );
                  })}
                </View>
              ) : null}
              <Text className="text-xs text-blue-200">
                {displayMemberCount}{" "}
                {displayMemberCount === 1 ? "member" : "members"}
              </Text>
            </View>
          </View>

          <View className="flex-row items-center gap-1.5">
            {!parentId ? (
              <Button
                variant="navyGhost"
                size="icon"
                className="size-10"
                accessibilityLabel="Search messages"
                onPress={() => setSearchOpen((prev) => !prev)}
              >
                <Icon as={Search} size={18} className="text-white" />
              </Button>
            ) : null}
            <Button
              variant="navyGhost"
              size="icon"
              className="size-10"
              accessibilityLabel="Channel details"
              onPress={() => {
                setName(channel?.name ?? displayChannelName);
                setDescription(channel?.description ?? "");
                setError(undefined);
                setSettings(true);
              }}
            >
              <Icon as={MoreVertical} size={18} className="text-white" />
            </Button>
          </View>
        </SafeAreaView>

        <KeyboardSafeView className="flex-1 overflow-hidden rounded-t-3xl bg-background dark:border-t dark:border-border/50">
          {channels.isError || (channels.isSuccess && !channel) ? (
            <ApiFeedback
              error={
                channels.error ??
                new Error("This channel is unavailable or access was revoked.")
              }
              onRetry={() => void channels.refetch()}
            />
          ) : channels.isLoading ? (
            <ApiFeedback loading />
          ) : (
            <ChatTimeline
              key={`${channelId}:${parentId ?? "channel"}`}
              channelId={channelId}
              channelName={displayChannelName}
              initialUnreadCount={parentId ? 0 : initialUnreadCount}
              parentId={parentId}
              members={resolvedMembers}
              presence={presence.data ?? {}}
              searchOpen={!parentId && searchOpen}
              onCloseSearch={() => setSearchOpen(false)}
              onThread={
                parentId
                  ? undefined
                  : (id) =>
                      router.push({
                        pathname: "/channels/[channelId]",
                        params: { ...params, parentId: String(id) },
                      })
              }
            />
          )}
        </KeyboardSafeView>
      </View>

      <Dialog open={settings} onOpenChange={setSettings}>
        <DialogContent variant="sheet" className="gap-3 px-5 pt-3">
          <ChannelDetailsSheetBody
            channel={channel}
            channelId={channelId}
            displayChannelName={displayChannelName}
            members={members.data}
            everyone={everyone.data}
            presence={presence.data ?? {}}
            starred={starred}
            toggleStarPending={toggleFav.isPending}
            onToggleStar={() => {
              toggleFav.mutate(
                {
                  content_type: "communication.channel",
                  target_id: channelId,
                  name: displayChannelName,
                },
                {
                  onSuccess: (res) => setStarredOverride(res.is_favorite),
                },
              );
            }}
            name={name}
            setName={setName}
            description={description}
            setDescription={setDescription}
            error={error}
            setError={setError}
            actions={actions}
            membersError={members.error}
            everyoneError={everyone.error}
            onClose={() => setSettings(false)}
          />
        </DialogContent>
      </Dialog>
    </View>
  );
}

function ChannelDetailsSheetBody({
  channel,
  displayChannelName,
  members,
  everyone,
  presence,
  starred,
  toggleStarPending,
  onToggleStar,
  name,
  setName,
  description,
  setDescription,
  error,
  setError,
  actions,
  membersError,
  everyoneError,
  onClose,
}: {
  channel?: Channel;
  channelId: number;
  displayChannelName: string;
  members?: ChannelMember[];
  everyone?: ChannelMember[];
  presence: Record<number, string>;
  starred: boolean;
  toggleStarPending: boolean;
  onToggleStar: () => void;
  name: string;
  setName: (v: string) => void;
  description: string;
  setDescription: (v: string) => void;
  error: unknown;
  setError: (e: unknown) => void;
  actions: ReturnType<typeof useChannelActions>;
  membersError: unknown;
  everyoneError: unknown;
  onClose: () => void;
}) {
  const { onInputFocus } = useSheetScroll();

  return (
    <>
      <View className="mx-auto h-1 w-10 rounded-full bg-border" />
      <DialogHeader className="flex-row items-center justify-between pr-10 text-left">
        <DialogTitle className="text-lg font-bold">
          Channel details
        </DialogTitle>
        <Button
          variant="outline"
          size="sm"
          className="h-8 gap-1 rounded-full px-3 shadow-none"
          disabled={toggleStarPending}
          onPress={onToggleStar}
        >
          <Icon
            as={Star}
            size={13}
            className={starred ? "text-warning" : "text-muted-foreground"}
            fill={starred ? "#D97706" : "none"}
          />
          <Text className="text-xs font-semibold">
            {starred ? "Starred" : "Star"}
          </Text>
        </Button>
      </DialogHeader>

      <SheetScrollView contentContainerClassName="gap-3 pb-3">
        <ApiFeedback error={error ?? actions.error ?? membersError} />
        <Input
          accessibilityLabel="Channel name"
          value={name}
          onChangeText={setName}
          onFocus={onInputFocus}
          editable={!!channel?.can_manage && !channel.is_default}
        />
        <Input
          accessibilityLabel="Channel description"
          value={description}
          onChangeText={setDescription}
          onFocus={onInputFocus}
          placeholder={`Description for #${displayChannelName}`}
          editable={!!channel?.can_manage && !channel.is_default}
        />
        {channel?.can_manage && !channel.is_default ? (
          <View className="flex-row gap-2">
            <Button
              variant="navy"
              className="flex-1 rounded-xl"
              disabled={actions.isPending}
              onPress={() => {
                if (!name.trim()) {
                  setError(new Error("Enter a channel name."));
                  return;
                }
                setError(undefined);
                actions.mutate(
                  {
                    kind: "update",
                    input: { name: name.trim(), description },
                  },
                  { onSuccess: onClose },
                );
              }}
            >
              <Text className="text-white">Save changes</Text>
            </Button>
            <Button
              variant="destructive"
              className="rounded-xl"
              disabled={actions.isPending}
              onPress={() =>
                actions.mutate(
                  { kind: "delete" },
                  {
                    onSuccess: () => {
                      onClose();
                      router.back();
                    },
                  },
                )
              }
            >
              <Text>Delete</Text>
            </Button>
          </View>
        ) : (
          <Text className="text-xs text-muted-foreground">
            {channel?.is_default
              ? "The default channel cannot be edited or deleted."
              : "Only channel managers can change channel settings."}
          </Text>
        )}

        <Text className="pt-1 text-xs font-bold uppercase tracking-wider text-muted-foreground">
          Members
        </Text>
        {members?.map((member) => (
          <View key={member.id} className="flex-row items-center gap-2">
            <Text className="flex-1 text-sm text-foreground">
              {member.name}
              {member.employee_id && presence[member.employee_id]
                ? ` · ${presence[member.employee_id]}`
                : ""}
            </Text>
            {channel?.can_manage &&
            channel.visibility === "private" &&
            member.membership_id != null ? (
              <Button
                variant="outline"
                size="sm"
                disabled={actions.isPending}
                onPress={() => {
                  if (member.membership_id == null) return;
                  actions.mutate({
                    kind: "remove-member",
                    membershipId: member.membership_id,
                  });
                }}
              >
                <Text>Remove</Text>
              </Button>
            ) : null}
          </View>
        ))}

        {channel?.can_manage && channel.visibility === "private" ? (
          <>
            <Text className="pt-1 text-xs font-bold uppercase tracking-wider text-muted-foreground">
              Add members
            </Text>
            <ApiFeedback error={everyoneError} />
            {everyone
              ?.filter((person) => !members?.some((m) => m.id === person.id))
              .map((person) => (
                <Button
                  key={person.id}
                  variant="outline"
                  disabled={actions.isPending}
                  onPress={() =>
                    actions.mutate({
                      kind: "add-member",
                      userId: person.id,
                    })
                  }
                >
                  <Text>{person.name}</Text>
                </Button>
              ))}
          </>
        ) : null}
      </SheetScrollView>
    </>
  );
}
