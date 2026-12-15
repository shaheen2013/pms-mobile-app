import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
  type InfiniteData,
} from "@tanstack/react-query";
import {
  addChannelMember,
  createChannel,
  deleteChannel,
  fetchChannelMembers,
  fetchChannels,
  fetchMessages,
  removeChannelMember,
  searchChannelMessages,
  updateChannel,
  type ApiMessage,
} from "../communication";
import type { PageResult } from "../pages";
import { qk } from "../query-keys";
import type { BusinessUnitEmployeeProfile } from "../types/business-units";
import type {
  CreateChannelInput,
  UpdateChannelInput,
} from "../types/communication";
import { getCommunicationClient } from "@/lib/ws/communication-client";
import { applyMessageEvent } from "@/lib/ws/live-connections";

export function useChannels(projectId: number | undefined) {
  return useQuery({
    queryKey: qk.communication.channels(projectId ?? 0),
    queryFn: ({ signal }) => fetchChannels(projectId!, signal),
    enabled: !!projectId && projectId > 0,
  });
}

export function useChannelMembers(projectId: number, channelId: number) {
  return useQuery({
    queryKey: ["communication", "members", projectId, channelId],
    queryFn: ({ signal }) => fetchChannelMembers(projectId, channelId, signal),
    enabled: projectId > 0 && channelId > 0,
  });
}

export function useMessages(channelId: number, parentId?: number) {
  return useInfiniteQuery({
    queryKey: parentId
      ? qk.communication.thread(channelId, parentId)
      : qk.communication.messages(channelId),
    initialPageParam: null as string | null,
    queryFn: ({ pageParam, signal }) =>
      fetchMessages(channelId, pageParam, parentId, signal),
    getNextPageParam: (page) => page.next ?? undefined,
    enabled: channelId > 0,
  });
}

export function useSearchChannelMessages(channelId: number, search: string) {
  const trimmed = search.trim();
  return useQuery({
    queryKey: ["communication", "search", channelId, trimmed],
    queryFn: ({ signal }) => searchChannelMessages(channelId, trimmed, signal),
    enabled: channelId > 0 && trimmed.length > 0,
  });
}

export function useChannelActions(projectId: number, channelId?: number) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (
      action:
        | { kind: "create"; input: CreateChannelInput }
        | { kind: "update"; input: UpdateChannelInput }
        | { kind: "delete" }
        | { kind: "add-member"; userId: number }
        | { kind: "remove-member"; membershipId: number },
    ): Promise<unknown> => {
      switch (action.kind) {
        case "create":
          return createChannel(projectId, action.input);
        case "update":
          return updateChannel(projectId, channelId!, action.input);
        case "delete":
          return deleteChannel(projectId, channelId!);
        case "add-member":
          return addChannelMember(projectId, channelId!, action.userId);
        case "remove-member":
          return removeChannelMember(
            projectId,
            channelId!,
            action.membershipId,
          );
      }
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["communication"] });
    },
  });
}

export function useSendMessage(channelId: number, parentId?: number) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      clientId,
      body,
      fileIds,
      mentionIds,
    }: {
      clientId: string;
      body: string;
      fileIds: number[];
      mentionIds?: number[];
    }) => {
      const client = getCommunicationClient();
      if (!client)
        throw new Error("Not connected. Check your connection and try again.");
      return client.send({
        channelId,
        parentId: parentId ?? null,
        clientId,
        body,
        fileIds,
        mentionIds,
      });
    },
    onSuccess: () => {
      void qc.invalidateQueries({
        queryKey: ["communication", "messages", channelId],
      });
      void qc.invalidateQueries({
        queryKey: ["communication", "thread", channelId],
      });
    },
  });
}

export function useToggleMessageLike(channelId: number, parentId?: number) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (message: ApiMessage) => {
      if (
        !getCommunicationClient()?.frame({
          action: message.liked_by_me ? "like_remove" : "like",
          channel_id: channelId,
          message_id: message.id,
        })
      ) {
        throw new Error("Not connected. Please try again.");
      }
    },
    onMutate: (message) => {
      const messagesKey = qk.communication.messages(channelId);
      const threadKey = parentId
        ? qk.communication.thread(channelId, parentId)
        : undefined;

      void qc.cancelQueries({ queryKey: messagesKey });
      if (threadKey) void qc.cancelQueries({ queryKey: threadKey });

      const previousMessages =
        qc.getQueryData<InfiniteData<PageResult<ApiMessage>>>(messagesKey);
      const previousThread = threadKey
        ? qc.getQueryData<InfiniteData<PageResult<ApiMessage>>>(threadKey)
        : undefined;

      const me = qc.getQueryData<BusinessUnitEmployeeProfile>(qk.businessUnitMe);
      const employeeId = me?.id ?? 0;
      const nextLiked = !message.liked_by_me;
      const syntheticEvent = {
        type: nextLiked ? "message.liked" : "message.like.removed",
        channel_id: channelId,
        message_id: message.id,
        sender: {
          id: employeeId,
          name: me?.full_name ?? "You",
        },
      };

      if (previousMessages) {
        qc.setQueryData<InfiniteData<PageResult<ApiMessage>>>(
          messagesKey,
          (data) =>
            data ? applyMessageEvent(data, syntheticEvent, employeeId) : data,
        );
      }
      if (threadKey && previousThread) {
        qc.setQueryData<InfiniteData<PageResult<ApiMessage>>>(
          threadKey,
          (data) =>
            data
              ? applyMessageEvent(data, syntheticEvent, employeeId, parentId)
              : data,
        );
      }

      return { previousMessages, previousThread, messagesKey, threadKey };
    },
    onError: (_error, _message, context) => {
      if (!context) return;
      if (context.previousMessages !== undefined) {
        qc.setQueryData(context.messagesKey, context.previousMessages);
      }
      if (context.threadKey && context.previousThread !== undefined) {
        qc.setQueryData(context.threadKey, context.previousThread);
      }
    },
  });
}
