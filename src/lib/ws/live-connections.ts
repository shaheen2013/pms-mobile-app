import { useEffect, useRef } from "react";
import { useQueryClient, type InfiniteData } from "@tanstack/react-query";
import { useChatStore } from "@/store/use-chat-store";
import { useAuthStore } from "@/store/use-auth-store";
import { useCurrentEmployee } from "../api/hooks/use-business-units";
import { qk } from "../api/query-keys";
import type { ApiMessage } from "../api/communication";
import type { PageResult } from "../api/pages";
import {
  bindCommunicationClient,
  createCommunicationClient,
  type CommunicationEvent,
} from "./communication-client";
import { bindSlackSocket, resumeSlackSubscription } from "./slack-live";
import { createReconnectingSocket } from "./socket-client";

export function applyMessageEvent(
  data: InfiniteData<PageResult<ApiMessage>>,
  event: CommunicationEvent,
  employeeId?: number,
): InfiniteData<PageResult<ApiMessage>> {
  const map = (fn: (message: ApiMessage) => ApiMessage) => ({
    ...data,
    pages: data.pages.map((page) => ({
      ...page,
      results: page.results.map(fn),
    })),
  });
  if (event.type === "message.created" && event.message) {
    const incoming = event.message;
    if (incoming.parent_id != null) return data;
    if (
      data.pages.some((page) =>
        page.results.some((row) => row.id === incoming.id),
      ) ||
      !data.pages.length
    )
      return data;
    return {
      ...data,
      pages: [
        { ...data.pages[0], results: [incoming, ...data.pages[0].results] },
        ...data.pages.slice(1),
      ],
    };
  }
  return map((row) => {
    if (event.type === "message.updated" && event.message?.id === row.id)
      return {
        ...row,
        body: event.message.body,
        edited: event.message.edited,
        files: event.message.files ?? row.files,
      };
    if (event.type === "message.deleted" && event.message_id === row.id)
      return { ...row, is_deleted: true, body: "", files: [] };
    if (
      (event.type === "message.liked" ||
        event.type === "message.like.removed") &&
      event.message_id === row.id &&
      event.sender
    ) {
      const others = (row.liked_by ?? []).filter(
        (person) => person.id !== event.sender!.id,
      );
      const liked = event.type === "message.liked";
      return {
        ...row,
        liked_by: liked
          ? [
              ...others,
              {
                id: event.sender.id,
                full_name: event.sender.name ?? "Member",
                image: null,
              },
            ]
          : others,
        liked_by_me: event.sender.id === employeeId ? liked : row.liked_by_me,
      };
    }
    return row;
  });
}

export function useLiveConnections() {
  const signedIn = useAuthStore((s) => s.signedIn);
  const token = useAuthStore((s) => s.accessToken);
  const workspaceId = useAuthStore((s) => s.selectedWorkspace.id);
  const { data: me } = useCurrentEmployee(signedIn);
  const qc = useQueryClient();

  const employeeIdRef = useRef<number | undefined>(me?.id);
  employeeIdRef.current = me?.id;

  useEffect(() => {
    if (!signedIn || !token) return;
    const getAccessToken = () => useAuthStore.getState().accessToken;
    const currentSession = () => {
      const state = useAuthStore.getState();
      return (
        state.signedIn &&
        state.accessToken === token &&
        state.selectedWorkspace.id === workspaceId
      );
    };

    let notifTimer: ReturnType<typeof setTimeout> | null = null;
    const scheduleNotifRefresh = () => {
      if (notifTimer) return;
      notifTimer = setTimeout(() => {
        notifTimer = null;
        if (currentSession()) {
          void qc.invalidateQueries({
            queryKey: qk.notifications.all,
            refetchType: "active",
          });
        }
      }, 600);
    };

    const notifications = createReconnectingSocket({
      path: "/ws/notifications/",
      getAccessToken,
      onMessage: () => {
        if (!currentSession()) return;
        scheduleNotifRefresh();
      },
      onStatusChange: (status) => {
        if (status === "open") scheduleNotifRefresh();
      },
    });

    const slack = createReconnectingSocket({
      path: "/ws/group-messaging/",
      getAccessToken,
      onMessage: (raw) => {
        if (!currentSession()) return;
        try {
          const event = JSON.parse(raw) as {
            type?: string;
            conversation_id?: number;
          };
          if (event.type === "connected") {
            resumeSlackSubscription();
            void qc.invalidateQueries({
              queryKey: ["slack"],
              refetchType: "active",
            });
          } else if (event.conversation_id) {
            void qc.invalidateQueries({
              predicate: ({ queryKey }) =>
                queryKey[0] === "slack" &&
                (queryKey.length === 1 ||
                  queryKey.includes(event.conversation_id)),
              refetchType: "active",
            });
          }
        } catch {
          /* Ignore malformed frames. */
        }
      },
      onStatusChange: (status) => {
        if (status === "open")
          void qc.invalidateQueries({
            queryKey: ["slack"],
            refetchType: "active",
          });
      },
    });
    bindSlackSocket(slack);

    const communication = createCommunicationClient({
      getAccessToken,
      employeeId: employeeIdRef.current,
    });
    bindCommunicationClient(communication);

    const unsubscribe = communication.subscribe((event) => {
      if (!currentSession()) return;
      const empId = employeeIdRef.current;

      if (event.type === "connected" || event.type === "disconnected") {
        useChatStore.setState({ connected: event.type === "connected" });
        qc.setQueryData(
          qk.communication.presence,
          event.type === "connected" && empId ? { [empId]: "online" } : {},
        );
        if (event.type === "connected")
          void qc.invalidateQueries({
            queryKey: ["communication"],
            refetchType: "active",
          });
      }
      if (event.type === "user.status" && event.sender)
        qc.setQueryData<Record<number, string>>(
          qk.communication.presence,
          (old = {}) => ({
            ...old,
            [event.sender!.id]: event.status ?? "offline",
          }),
        );
      if (event.type.startsWith("message.") && event.channel_id) {
        qc.setQueryData<InfiniteData<PageResult<ApiMessage>>>(
          qk.communication.messages(event.channel_id),
          (data) => data && applyMessageEvent(data, event, empId),
        );
        if (
          event.message?.parent_id != null ||
          event.type === "message.deleted"
        )
          void qc.invalidateQueries({
            queryKey: qk.communication.messages(event.channel_id),
          });
        void qc.invalidateQueries({
          queryKey: ["communication", "thread", event.channel_id],
          refetchType: "active",
        });
      }
      if (
        [
          "message.created",
          "read",
          "channel.added",
          "channel.revoked",
          "member.added",
          "member.remove",
        ].includes(event.type)
      )
        void qc.invalidateQueries({
          predicate: ({ queryKey }) =>
            queryKey[0] === "communication" &&
            queryKey[1] !== "messages" &&
            queryKey[1] !== "thread" &&
            queryKey[1] !== "presence",
          refetchType: "active",
        });
      if (event.type === "channel.revoked") {
        qc.removeQueries({
          queryKey: qk.communication.messages(event.channel_id ?? 0),
        });
        qc.removeQueries({
          queryKey: ["communication", "thread", event.channel_id],
        });
      }
    });

    return () => {
      if (notifTimer) clearTimeout(notifTimer);
      useChatStore.setState({ connected: false });
      unsubscribe();
      bindCommunicationClient(null);
      communication.stop();
      notifications.stop();
      bindSlackSocket(null);
      slack.stop();
    };
  }, [signedIn, token, workspaceId, qc]);
}
