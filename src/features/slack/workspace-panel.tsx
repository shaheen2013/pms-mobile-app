import { router } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { View } from "react-native";
import { ApiFeedback } from "@/components/ui/api-feedback";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { ConfirmAlertDialog } from "@/components/ui/confirm-action";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Text } from "@/components/ui/text";
import {
  useSlackAccount,
  useSlackAction,
  useSlackChannels,
} from "@/lib/api/hooks/use-slack";
import { slackApi } from "@/lib/api/slack";
import type {
  SlackAuthStart,
  SlackChannel,
  SlackWorkspace,
} from "@/lib/api/types/slack";

export function SlackWorkspacePanel({
  workspace,
  projectId,
  authorize,
}: {
  workspace: SlackWorkspace;
  projectId: number;
  authorize: (result: SlackAuthStart) => Promise<void>;
}) {
  const [manage, setManage] = useState(false);
  const channels = useSlackChannels(workspace.id, manage ? "all" : "mine");
  const account = useSlackAccount(workspace.id);
  const action = useSlackAction();
  const [inviteChannel, setInviteChannel] = useState<SlackChannel>();
  const invitees = useQuery({
    queryKey: ["slack", "invitees", inviteChannel?.id],
    queryFn: ({ signal }) => {
      if (!inviteChannel) return Promise.resolve([]);
      return slackApi.invitees(inviteChannel.id, signal);
    },
    enabled: !!inviteChannel,
  });
  const [invited, setInvited] = useState<string[] | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [inviteSearch, setInviteSearch] = useState("");
  const refs =
    invited ?? invitees.data?.filter((u) => u.invited).map((u) => u.id) ?? [];
  return (
    <Card className="gap-3 rounded-xl p-4 shadow-none">
      <Text className="font-semibold">{workspace.display_name}</Text>
      <Text className="text-xs text-muted-foreground">
        {workspace.status}
        {workspace.last_error ? ` · ${workspace.last_error}` : ""}
      </Text>
      <ApiFeedback
        error={action.error ?? channels.error ?? account.error}
        loading={channels.isLoading}
        onRetry={() => void channels.refetch()}
      />
      <Button
        variant="outline"
        disabled={action.isPending}
        onPress={() =>
          action.mutate(() =>
            account.data?.linked
              ? slackApi.unlinkAccount(workspace.id)
              : slackApi.linkAccount(workspace.id).then(authorize),
          )
        }
      >
        <Text>
          {account.data?.linked
            ? "Unlink my Slack account"
            : "Link my Slack account"}
        </Text>
      </Button>
      {workspace.can_manage ? (
        <View className="flex-row flex-wrap gap-2">
          <Button
            variant={manage ? "secondary" : "outline"}
            size="sm"
            onPress={() => setManage(!manage)}
          >
            <Text>{manage ? "Invited channels" : "Manage channels"}</Text>
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={action.isPending}
            onPress={() => action.mutate(() => slackApi.sync(workspace.id))}
          >
            <Text>Sync</Text>
          </Button>
          <Button
            variant="destructive"
            size="sm"
            onPress={() => setConfirm(true)}
          >
            <Text>Disconnect</Text>
          </Button>
        </View>
      ) : null}
      {channels.data?.map((channel) => (
        <View
          key={channel.id}
          className="gap-2 rounded-xl border border-border p-3"
        >
          <Text className="text-sm font-semibold"># {channel.name}</Text>
          <Text className="text-xs text-muted-foreground">
            {channel.kind}
            {channel.is_archived ? " · archived" : ""}
            {channel.needs_invite ? " · invitation needed" : ""}
          </Text>
          <View className="flex-row flex-wrap gap-2">
            {channel.is_connected &&
            channel.is_invited &&
            !channel.is_archived ? (
              <Button
                size="sm"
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
              >
                <Text>Open</Text>
              </Button>
            ) : null}
            {manage && workspace.can_manage ? (
              <>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={action.isPending || channel.is_archived}
                  onPress={() =>
                    action.mutate(() =>
                      channel.is_connected
                        ? slackApi.disconnectChannels(workspace.id, [
                            channel.external_id,
                          ])
                        : slackApi.connectChannels(workspace.id, [
                            channel.external_id,
                          ]),
                    )
                  }
                >
                  <Text>
                    {channel.is_connected ? "Disconnect channel" : "Connect"}
                  </Text>
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onPress={() => {
                    setInvited(null);
                    setInviteSearch("");
                    setInviteChannel(channel);
                  }}
                >
                  <Text>Invite people</Text>
                </Button>
              </>
            ) : null}
          </View>
        </View>
      ))}
      {!channels.isLoading && !channels.isError && !channels.data?.length ? (
        <ApiFeedback
          empty={
            manage
              ? "No channels found. Try syncing the workspace."
              : "No invited channels in this workspace."
          }
        />
      ) : null}
      <Dialog
        open={!!inviteChannel}
        onOpenChange={(open) => {
          if (!open) setInviteChannel(undefined);
        }}
      >
        <DialogContent className="max-h-[80%] rounded-2xl">
          <DialogHeader>
            <DialogTitle>Invite to #{inviteChannel?.name}</DialogTitle>
          </DialogHeader>
          <Input
            placeholder="Find a person"
            value={inviteSearch}
            onChangeText={setInviteSearch}
          />
          <ApiFeedback
            error={invitees.error ?? action.error}
            loading={invitees.isLoading}
          />
          {invitees.data
            ?.filter((person) =>
              person.name.toLowerCase().includes(inviteSearch.toLowerCase()),
            )
            .map((person) => (
              <View key={person.id} className="flex-row items-center gap-3">
                <Checkbox
                  accessibilityLabel={`Invite ${person.name}`}
                  checked={refs.includes(person.id)}
                  onCheckedChange={(checked) =>
                    setInvited(
                      checked
                        ? [...refs, person.id]
                        : refs.filter((id) => id !== person.id),
                    )
                  }
                />
                <Text className="flex-1 text-sm">{person.name}</Text>
              </View>
            ))}
          <Button
            disabled={
              action.isPending || invitees.isLoading || invitees.isError
            }
            onPress={() =>
              action.mutate(
                () => {
                  if (!inviteChannel) return Promise.resolve();
                  return slackApi.saveInvitees(inviteChannel.id, refs);
                },
                { onSuccess: () => setInviteChannel(undefined) },
              )
            }
          >
            <Text>Save invitations</Text>
          </Button>
        </DialogContent>
      </Dialog>
      <ConfirmAlertDialog
        open={confirm}
        onOpenChange={setConfirm}
        title="Disconnect workspace?"
        description="Its channels will become unavailable in this product."
        confirmLabel="Disconnect workspace"
        pending={action.isPending}
        error={action.error}
        onConfirm={() =>
          action.mutate(() => slackApi.disconnect(workspace.id), {
            onSuccess: () => setConfirm(false),
          })
        }
      />
    </Card>
  );
}
