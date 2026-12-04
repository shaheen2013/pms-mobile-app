import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { slackApi } from "../slack";
import type { SlackSendInput } from "../types/slack";

export function useSlackProjects() {
  return useQuery({
    queryKey: ["slack", "projects"],
    queryFn: ({ signal }) => slackApi.projects(signal),
  });
}
export function useSlackWorkspaces(projectId: number) {
  return useQuery({
    queryKey: ["slack", "workspaces", projectId],
    queryFn: ({ signal }) => slackApi.workspaces(projectId, signal),
    enabled: projectId > 0,
  });
}
export function useSlackChannels(connectionId: number, scope: "all" | "mine") {
  return useQuery({
    queryKey: ["slack", "channels", connectionId, scope],
    queryFn: ({ signal }) => slackApi.channels(connectionId, scope, signal),
    enabled: connectionId > 0,
  });
}
export function useSlackAccount(connectionId: number) {
  return useQuery({
    queryKey: ["slack", "account", connectionId],
    queryFn: ({ signal }) => slackApi.account(connectionId, signal),
    enabled: connectionId > 0,
  });
}
export function useSlackMessages(conversationId: number, threadOf?: number) {
  return useInfiniteQuery({
    queryKey: ["slack", "messages", conversationId, threadOf ?? null],
    initialPageParam: null as string | null,
    queryFn: ({ pageParam, signal }) =>
      slackApi.messages(conversationId, pageParam, threadOf, signal),
    getNextPageParam: (page) => page.next ?? undefined,
    enabled: conversationId > 0,
  });
}
export function useSlackSend() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: SlackSendInput & { clientKey: string }) =>
      slackApi.send(input),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["slack", "messages"] });
    },
  });
}
export function useSlackAction() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (action: () => Promise<unknown>) => action(),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["slack"] });
    },
  });
}
