import type { ReconnectingSocketHandle } from "./socket-client";

let socket: ReconnectingSocketHandle | null = null;
let watched: number | null = null;
export function bindSlackSocket(handle: ReconnectingSocketHandle | null) {
  socket = handle;
}
export function resumeSlackSubscription() {
  if (watched != null)
    socket?.send({ type: "subscribe", conversation_id: watched });
}
export function watchSlackConversation(id: number | null) {
  if (watched === id) return;
  if (watched != null)
    socket?.send({ type: "unsubscribe", conversation_id: watched });
  watched = id;
  resumeSlackSubscription();
}
