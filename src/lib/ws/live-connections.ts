import { useEffect, useRef } from "react";
import { useQueryClient, type InfiniteData } from "@tanstack/react-query";
import { useChatStore } from "@/store/use-chat-store";
import { refreshSessionToken, useAuthStore } from "@/store/use-auth-store";
import { useNotificationBannerStore } from "@/store/use-notification-banner-store";
import type { Notification } from "../api/types/notifications";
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
  threadParentId?: number,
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
    const expectedParent = threadParentId ?? null;
    if ((incoming.parent_id ?? null) !== expectedParent) return data;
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
        files: event.message.files ?? [],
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
        (person) =>
          person.id !== event.sender!.id &&
          !(event.sender!.id === employeeId && person.id <= 0),
      );
      const liked = event.type === "message.liked";
      return {
        ...row,
        liked_by: liked
          ? [
              ...others,
              {
                id: event.sender.id,
                full_name:
                  event.sender.full_name ?? event.sender.name ?? "Member",
                image: event.sender.image ?? null,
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
  const hasToken = useAuthStore((s) => Boolean(s.accessToken));
  const workspaceId = useAuthStore((s) => s.selectedWorkspace.id);
  const { data: me } = useCurrentEmployee(signedIn);
  const qc = useQueryClient();

  const employeeIdRef = useRef<number | undefined>(me?.id);
  useEffect(() => { employeeIdRef.current = me?.id; }, [me?.id]);

  useEffect(() => {
    if (!signedIn || !hasToken) return;
    const getAccessToken = () => useAuthStore.getState().accessToken;
    const currentSession = () => {
      const state = useAuthStore.getState();
      return (
        state.signedIn &&
        Boolean(state.accessToken) &&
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
            queryKey: qk.notifications.unseenCount,
          });
          void qc.invalidateQueries({
            queryKey: qk.notifications.list,
            refetchType: "active",
          });
        }
      }, 600);
    };

    const notifications = createReconnectingSocket({
      path: "/ws/notifications/",
      getAccessToken,
      refreshAccessToken: refreshSessionToken,
      onMessage: (raw) => {
        if (!currentSession()) return;
        let shouldRefresh = true;
        try {
          const parsed = JSON.parse(raw) as {
            notification?: Notification;
            data?: Notification;
            id?: unknown;
            title?: unknown;
          };
          const incoming =
            parsed?.notification ??
            parsed?.data ??
            (typeof parsed?.id === "number" &&
            typeof parsed?.title === "string"
              ? (parsed as unknown as Notification)
              : null);
          if (incoming) {
            // Respect explicit channel targeting (match web use-notifications-socket.ts).
            if (
              Array.isArray(incoming.channels) &&
              !incoming.channels.includes("websocket")
            ) {
              shouldRefresh = false;
            } else if (typeof incoming.title === "string") {
              useNotificationBannerStore.getState().show({
                ...incoming,
                is_unread: incoming.is_unread ?? true,
                payload: incoming.payload ?? {},
              });
            }
            const summaryType =
              incoming.content_object_summary?.type?.toLowerCase();
            if (summaryType === "task" || summaryType === "milestone") {
              void qc.invalidateQueries({
                queryKey: qk.tasks.all,
                refetchType: "active",
              });
              void qc.invalidateQueries({
                queryKey: ["milestones"],
                refetchType: "active",
              });
              void qc.invalidateQueries({
                queryKey: ["sprints"],
                refetchType: "active",
              });
            }
          }
        } catch {
          /* Ignore non-JSON notification frames. */
        }
        if (shouldRefresh) scheduleNotifRefresh();
      },
      onStatusChange: (status) => {
        if (status === "open") scheduleNotifRefresh();
      },
    });

    const slack = createReconnectingSocket({
      path: "/ws/group-messaging/",
      getAccessToken,
      refreshAccessToken: refreshSessionToken,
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
          } else if (event.type === "unread.changed") {
            void qc.invalidateQueries({
              queryKey: ["slack", "channels"],
              refetchType: "active",
            });
          } else if (event.conversation_id) {
            void qc.invalidateQueries({
              predicate: ({ queryKey }) =>
                queryKey[0] === "slack" &&
                (queryKey.length === 1 ||
                  queryKey[1] === "channels" ||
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
      refreshAccessToken: refreshSessionToken,
      getEmployeeId: () => employeeIdRef.current,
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
        const replyParentId = event.message?.parent_id ?? null;
        qc.setQueryData<InfiniteData<PageResult<ApiMessage>>>(
          qk.communication.messages(event.channel_id),
          (data) => {
            if (!data) return data;
            if (event.type === "message.created" && replyParentId != null) {
              return {
                ...data,
                pages: data.pages.map((page) => ({
                  ...page,
                  results: page.results.map((row) =>
                    row.id === replyParentId
                      ? { ...row, total_replies: (row.total_replies ?? 0) + 1 }
                      : row,
                  ),
                })),
              };
            }
            return applyMessageEvent(data, event, empId);
          },
        );
        if (replyParentId != null) {
          qc.setQueryData<InfiniteData<PageResult<ApiMessage>>>(
            qk.communication.thread(event.channel_id, replyParentId),
            (data) =>
              data && applyMessageEvent(data, event, empId, replyParentId),
          );
        } else if (event.type !== "message.created") {
          // Events like message.liked, message.like.removed, message.deleted, and
          // message.updated may omit parent_id; patch every cached thread for this channel.
          qc.setQueriesData<InfiniteData<PageResult<ApiMessage>>>(
            { queryKey: ["communication", "thread", event.channel_id] },
            (data) => data && applyMessageEvent(data, event, empId),
          );
        }
        if (event.type === "message.deleted") {
          void qc.invalidateQueries({
            queryKey: qk.communication.messages(event.channel_id),
          });
          void qc.invalidateQueries({
            queryKey: ["communication", "thread", event.channel_id],
            refetchType: "active",
          });
        } else if (replyParentId != null) {
          void qc.invalidateQueries({
            queryKey: ["communication", "thread", event.channel_id],
            refetchType: "active",
          });
        }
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
  }, [signedIn, hasToken, workspaceId, qc]);
}
