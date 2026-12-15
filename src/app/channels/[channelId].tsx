import { useQuery } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { Search } from "lucide-react-native";
import { useState } from "react";
import { ScrollView, View } from "react-native";
import { FeatureScreen } from "@/components/layout/feature-screen";
import { ApiFeedback } from "@/components/ui/api-feedback";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { Text } from "@/components/ui/text";
import { ChatTimeline } from "@/features/communication/chat-timeline";
import {
  useChannelActions,
  useChannelMembers,
  useChannels,
} from "@/lib/api/hooks/use-communication";
import { qk } from "@/lib/api/query-keys";

export default function ChannelScreen() {
  const params = useLocalSearchParams<{
    channelId: string;
    projectId: string;
    parentId?: string;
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
  const presence = useQuery<Record<number, string>>({ queryKey: qk.communication.presence, queryFn: () => ({}), staleTime: Infinity });
  const [settings, setSettings] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [error, setError] = useState<unknown>();
  if (
    !Number.isInteger(channelId) ||
    channelId <= 0 ||
    !Number.isInteger(projectId) ||
    projectId <= 0
  )
    return (
      <FeatureScreen title="Channel">
        <ApiFeedback error={new Error("This channel link is incomplete.")} />
      </FeatureScreen>
    );
  return (
    <FeatureScreen
      title={parentId ? "Thread" : `# ${channel?.name ?? "Channel"}`}
      subtitle={
        channel
          ? `${channel.visibility} · ${channel.member_count} members`
          : undefined
      }
      actions={
        channel ? (
          <View className="flex-row items-center gap-1.5">
            {!parentId ? (
              <Button
                variant="navyGhost"
                size="icon"
                className="size-9 rounded-full"
                accessibilityLabel="Search messages"
                onPress={() => setSearchOpen((prev) => !prev)}
              >
                <Icon as={Search} size={17} className="text-white" />
              </Button>
            ) : null}
            <Button
              variant="navyGhost"
              size="sm"
              className="h-9 rounded-full px-3.5"
              onPress={() => {
                setName(channel.name);
                setDescription(channel.description);
                setSettings(true);
              }}
            >
              <Text className="text-xs font-semibold text-white">Details</Text>
            </Button>
          </View>
        ) : undefined
      }
    >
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
          parentId={parentId}
          members={members.data ?? everyone.data ?? []}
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
      <Dialog open={settings} onOpenChange={setSettings}>
        <DialogContent variant="sheet" className="gap-3 px-5 pb-6 pt-3">
          <View className="mx-auto h-1 w-10 rounded-full bg-border" />
          <DialogHeader className="pr-10 text-left">
            <DialogTitle className="text-lg font-bold">
              Channel details
            </DialogTitle>
          </DialogHeader>
          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerClassName="gap-3"
          >
            <ApiFeedback error={error ?? actions.error ?? members.error} />
            <Input
              accessibilityLabel="Channel name"
              value={name}
              onChangeText={setName}
              editable={!!channel?.can_manage && !channel.is_default}
            />
            <Input
              accessibilityLabel="Channel description"
              value={description}
              onChangeText={setDescription}
              editable={!!channel?.can_manage && !channel.is_default}
            />
            {channel?.can_manage && !channel.is_default ? (
              <>
                <Button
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
                      { onSuccess: () => setSettings(false) },
                    );
                  }}
                >
                  <Text>Save changes</Text>
                </Button>
                <Button
                  variant="destructive"
                  disabled={actions.isPending}
                  onPress={() =>
                    actions.mutate(
                      { kind: "delete" },
                      {
                        onSuccess: () => {
                          setSettings(false);
                          router.back();
                        },
                      },
                    )
                  }
                >
                  <Text>Delete channel</Text>
                </Button>
              </>
            ) : (
              <Text className="text-xs text-muted-foreground">
                {channel?.is_default ? "The default channel cannot be edited or deleted." : "Only channel managers can change channel settings."}
              </Text>
            )}
            <Text className="font-semibold">Members</Text>
            {members.data?.map((member) => (
              <View key={member.id} className="flex-row items-center gap-2">
                <Text className="flex-1 text-sm">{member.name}{member.employee_id && presence.data?.[member.employee_id] ? ` · ${presence.data[member.employee_id]}` : ""}</Text>
                {channel?.can_manage && channel.visibility === "private" &&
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
                <Text className="font-semibold">Add members</Text>
                <ApiFeedback error={everyone.error} />
                {everyone.data
                  ?.filter(
                    (person) => !members.data?.some((m) => m.id === person.id),
                  )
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
          </ScrollView>
        </DialogContent>
      </Dialog>
    </FeatureScreen>
  );
}
