import { router, useLocalSearchParams } from "expo-router";
import { FeatureScreen } from "@/components/layout/feature-screen";
import { ApiFeedback } from "@/components/ui/api-feedback";
import { useSlackAccount, useSlackChannels } from "@/lib/api/hooks/use-slack";
import { SlackChat } from "@/features/slack/slack-chat";

export default function SlackConversationScreen() {
  const params = useLocalSearchParams<{
    conversationId: string;
    connectionId: string;
    projectId: string;
    threadOf?: string;
  }>();
  const conversationId = Number(params.conversationId);
  const connectionId = Number(params.connectionId);
  const threadOf = Number(params.threadOf) || undefined;
  const channels = useSlackChannels(connectionId, "mine");
  const channel = channels.data?.find((c) => c.id === conversationId);
  const account = useSlackAccount(connectionId);
  return (
    <FeatureScreen
      title={
        threadOf ? "Slack thread" : `# ${channel?.name ?? "Slack channel"}`
      }
      subtitle={channel?.connection_name}
    >
      <ApiFeedback
        error={channels.error ?? account.error}
        loading={channels.isLoading || account.isLoading}
        onRetry={() => {
          void channels.refetch();
          void account.refetch();
        }}
      />
      {channels.isSuccess && !channel ? (
        <ApiFeedback empty="You are not invited to this channel, or it is no longer connected." />
      ) : null}
      {channel && account.isSuccess ? (
        <SlackChat
          key={`${conversationId}:${threadOf}`}
          conversationId={conversationId}
          channelName={channel.name}
          threadOf={threadOf}
          canSend={
            !account.data.required ||
            (typeof account.data.connected === "boolean"
              ? account.data.connected
              : account.data.linked)
          }
          slackUserId={account.data.slack_user?.id}
          slackUserEmail={account.data.slack_user?.email}
          openThread={(id) =>
            router.push({
              pathname: "/slack/[conversationId]",
              params: { ...params, threadOf: String(id) },
            })
          }
        />
      ) : null}
    </FeatureScreen>
  );
}
