import type { ApiMessage } from "../api/communication";
import {
  createReconnectingSocket,
  type ReconnectingSocketOptions,
  type SocketStatus,
} from "./socket-client";

export type CommunicationEvent = {
  type: string;
  channel_id?: number;
  client_id?: string | null;
  message_id?: number;
  message?: ApiMessage;
  sender?: {
    id: number;
    name?: string;
    full_name?: string;
    image?: string | null;
  };
  status?: "online" | "offline";
  unread_count?: number;
};
type Draft = {
  channelId: number;
  clientId: string;
  body: string;
  parentId: number | null;
  fileIds: number[];
  mentionIds?: number[];
};
type Pending = {
  draft: Draft;
  resolve: () => void;
  reject: (error: Error) => void;
  timer: ReturnType<typeof setTimeout>;
};

export function createCommunicationClient(
  options: Pick<
    ReconnectingSocketOptions,
    "getAccessToken" | "refreshAccessToken" | "baseUrl" | "WebSocketImpl"
  > & { employeeId?: number; getEmployeeId?: () => number | undefined },
) {
  const listeners = new Set<(event: CommunicationEvent) => void>();
  const pending = new Map<string, Pending>();
  let status: SocketStatus = "connecting";
  function failPending() {
    for (const item of pending.values()) {
      clearTimeout(item.timer);
      item.reject(
        new Error(
          "Connection interrupted. Your draft is saved; retry when connected.",
        ),
      );
    }
    pending.clear();
  }
  const socket = createReconnectingSocket({
    ...options,
    path: "/ws/communication/",
    onStatusChange: (next) => {
      status = next;
      if (next === "closed" || next === "paused") failPending();
      listeners.forEach((fn) =>
        fn({ type: next === "open" ? "connected" : "disconnected" }),
      );
    },
    onMessage: (raw) => {
      let event: CommunicationEvent;
      try {
        event = JSON.parse(raw) as CommunicationEvent;
      } catch {
        return;
      }
      if (!event || typeof event.type !== "string") return;
      const matches = [...pending.values()].filter(({ draft }) => {
        if (event.channel_id !== draft.channelId) return false;
        if (event.type === "ack")
          return event.client_id === draft.clientId || event.client_id == null;
        const currentEmployeeId = options.getEmployeeId?.() ?? options.employeeId;
        return (
          event.type === "message.created" &&
          !!event.message &&
          typeof currentEmployeeId === "number" &&
          event.message.sender?.id === currentEmployeeId &&
          event.message.body === draft.body &&
          (event.message.parent_id ?? null) === draft.parentId
        );
      });
      if (matches.length === 1) {
        const item = matches[0];
        clearTimeout(item.timer);
        pending.delete(item.draft.clientId);
        item.resolve();
      }
      listeners.forEach((fn) => fn(event));
    },
  });
  return {
    subscribe(fn: (event: CommunicationEvent) => void) {
      listeners.add(fn);
      return () => {
        listeners.delete(fn);
      };
    },
    getStatus: () => status,
    frame: socket.send,
    send(draft: Draft): Promise<void> {
      if (pending.has(draft.clientId))
        return Promise.reject(new Error("This message is already being sent."));
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          pending.delete(draft.clientId);
          reject(
            new Error(
              "The server did not confirm the message. Your draft is saved.",
            ),
          );
        }, 10_000);
        pending.set(draft.clientId, { draft, resolve, reject, timer });
        if (
          !socket.send({
            action: "send",
            channel_id: draft.channelId,
            client_id: draft.clientId,
            body: draft.body,
            ...(draft.parentId === null ? {} : { parent_id: draft.parentId }),
            file_ids: draft.fileIds,
            ...(draft.mentionIds?.length
              ? { mention_ids: draft.mentionIds }
              : {}),
          })
        ) {
          clearTimeout(timer);
          pending.delete(draft.clientId);
          reject(
            new Error("Not connected. Check your connection and try again."),
          );
        }
      });
    },
    stop() {
      socket.stop();
      failPending();
      listeners.clear();
    },
  };
}

export type CommunicationClient = ReturnType<typeof createCommunicationClient>;
let current: CommunicationClient | null = null;
export function bindCommunicationClient(client: CommunicationClient | null) {
  current = client;
}
export function getCommunicationClient() {
  return current;
}
