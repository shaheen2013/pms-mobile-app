import { apiClient } from "./authenticated-client";
import type { ApiRequestClient } from "./pagination";
import { requestAll, requestPage } from "./pages";
import { appendUpload } from "./uploads";
import type {
  SlackAccountStatus,
  SlackAuthStart,
  SlackChannel,
  SlackChannelConnectResult,
  SlackInstallStatus,
  SlackInvitee,
  SlackMentionOption,
  SlackMessage,
  SlackOutboxEvent,
  SlackPerson,
  SlackProject,
  SlackSendInput,
  SlackWorkspace,
} from "./types/slack";

export function createSlackApi(client: ApiRequestClient = apiClient) {
  const base = "/group-messaging";
  const request = async <T>(
    method: string,
    path: string,
    body?: unknown,
    query?: Record<string, string | number | boolean>,
    signal?: AbortSignal,
  ): Promise<T> =>
    (await client.request(
      { method, path },
      {
        body,
        query,
        signal,
        timeoutMs: body instanceof FormData ? 120_000 : undefined,
      },
    )) as T;
  return {
    async projects(signal?: AbortSignal) {
      return (
        await request<{ projects: SlackProject[] }>(
          "GET",
          `${base}/projects/`,
          undefined,
          undefined,
          signal,
        )
      ).projects;
    },
    workspaces(project: number, signal?: AbortSignal) {
      return requestAll<SlackWorkspace>(
        { method: "GET", path: `${base}/connections/` },
        { query: { project, provider: "slack", limit: 100 }, signal },
        client,
      );
    },
    install(projectId: number) {
      return request<SlackAuthStart>("POST", `${base}/slack/install/`, {
        project_id: projectId,
      });
    },
    installStatus(stateId: string, signal?: AbortSignal) {
      return request<SlackInstallStatus>(
        "GET",
        `${base}/slack/install/${encodeURIComponent(stateId)}/`,
        undefined,
        undefined,
        signal,
      );
    },
    sync(connectionId: number) {
      return request("POST", `${base}/connections/${connectionId}/sync/`, {});
    },
    disconnect(connectionId: number) {
      return request("DELETE", `${base}/connections/${connectionId}/`);
    },
    account(connectionId: number, signal?: AbortSignal) {
      return request<SlackAccountStatus>(
        "GET",
        `${base}/connections/${connectionId}/slack-account/`,
        undefined,
        undefined,
        signal,
      );
    },
    linkAccount(connectionId: number) {
      return request<SlackAuthStart>(
        "POST",
        `${base}/connections/${connectionId}/slack-account/`,
        {},
      );
    },
    unlinkAccount(connectionId: number) {
      return request(
        "DELETE",
        `${base}/connections/${connectionId}/slack-account/`,
      );
    },
    channels(
      connectionId: number,
      scope: "all" | "mine",
      signal?: AbortSignal,
    ) {
      return requestAll<SlackChannel>(
        {
          method: "GET",
          path: `${base}/connections/${connectionId}/channels/`,
        },
        {
          query: {
            limit: 200,
            ...(scope === "mine" ? { connected: true, mine: true } : {}),
          },
          signal,
        },
        client,
      );
    },
    async invitees(channelId: number, signal?: AbortSignal) {
      return (
        await request<{ users: SlackInvitee[] }>(
          "GET",
          `${base}/conversations/${channelId}/members/`,
          undefined,
          undefined,
          signal,
        )
      ).users;
    },
    async saveInvitees(channelId: number, userRefs: string[]) {
      return (
        await request<{ users: SlackInvitee[] }>(
          "PUT",
          `${base}/conversations/${channelId}/members/`,
          { user_refs: userRefs },
        )
      ).users;
    },
    connectChannels(connectionId: number, channelIds: string[]) {
      return request<SlackChannelConnectResult>(
        "POST",
        `${base}/connections/${connectionId}/channels/connect/`,
        { channel_ids: channelIds },
      );
    },
    disconnectChannels(connectionId: number, channelIds: string[]) {
      return request(
        "POST",
        `${base}/connections/${connectionId}/channels/disconnect/`,
        { channel_ids: channelIds },
      );
    },
    messages(
      conversationId: number,
      next: string | null,
      threadOf?: number,
      signal?: AbortSignal,
    ) {
      return requestPage<SlackMessage>(
        { method: "GET", path: `${base}/messages/` },
        {
          query: {
            ...(threadOf
              ? { thread_of: threadOf }
              : { conversation: conversationId }),
            limit: 30,
            offset: 0,
          },
          signal,
        },
        next,
        client,
      );
    },
    send(input: SlackSendInput & { clientKey: string }) {
      const form = new FormData();
      form.append("conversation_ids", String(input.conversationId));
      form.append("text", input.text);
      if (input.replyTo) form.append("reply_to", String(input.replyTo));
      if (input.mentions?.length)
        form.append("mentions", JSON.stringify(input.mentions));
      form.append("idempotency_key", input.clientKey);
      input.files.forEach((file) => appendUpload(form, "attachments", file));
      return request<SlackMessage[]>("POST", `${base}/messages/`, form);
    },
    edit(id: number, text: string) {
      return request<SlackMessage>("PATCH", `${base}/messages/${id}/`, {
        text,
      });
    },
    deleteMessage(id: number) {
      return request("DELETE", `${base}/messages/${id}/`);
    },
    attachment(messageId: number, attachmentId: number) {
      return request<Blob>(
        "GET",
        `${base}/messages/${messageId}/attachments/${attachmentId}/download/`,
      );
    },
    mentions(conversation: number, q: string, signal?: AbortSignal) {
      return request<SlackMentionOption[]>(
        "GET",
        `${base}/mentions/`,
        undefined,
        { conversation, q },
        signal,
      );
    },
    people(project: number, q: string, signal?: AbortSignal) {
      return requestAll<SlackPerson>(
        { method: "GET", path: `${base}/people/` },
        { query: { project, q, limit: 100 }, signal },
        client,
      );
    },
    linkPerson(id: number, linkedUserRef: string) {
      return request<SlackPerson>("PATCH", `${base}/people/${id}/`, {
        linked_user_ref: linkedUserRef,
      });
    },
    refreshPerson(id: number) {
      return request<SlackPerson>("POST", `${base}/people/${id}/refresh/`, {});
    },
    outbox(project: number, status: "dead" | "pending", signal?: AbortSignal) {
      return requestAll<SlackOutboxEvent>(
        { method: "GET", path: `${base}/outbox/` },
        { query: { project, status, limit: 100 }, signal },
        client,
      );
    },
    retryEvent(id: number) {
      return request<SlackOutboxEvent>(
        "POST",
        `${base}/outbox/${id}/retry/`,
        {},
      );
    },
    runOutbox(projectId: number) {
      return request("POST", `${base}/outbox/run/`, { project_id: projectId });
    },
  };
}
export const slackApi = createSlackApi();
