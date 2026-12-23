import { AppState } from "react-native";

import { getApiBaseUrl } from "../api/config";

export type SocketStatus = "connecting" | "open" | "closed" | "paused" | "error";

export type ReconnectingSocketOptions = {
  path: string;
  getAccessToken: () => string | null | undefined;
  refreshAccessToken?: () => Promise<string | null | undefined>;
  baseUrl?: string;
  onMessage: (data: string) => void;
  onStatusChange?: (status: SocketStatus) => void;
  WebSocketImpl?: typeof WebSocket;
  baseDelayMs?: number;
  maxDelayMs?: number;
};

export type ReconnectingSocketHandle = {
  stop: () => void;
  send: (payload: unknown) => boolean;
};

const DEFAULT_BASE_DELAY_MS = 2_000;
const DEFAULT_MAX_DELAY_MS = 30_000;

export function toWebSocketUrl(
  baseUrl: string,
  path: string,
  token: string,
): string {
  const wsBase = baseUrl.replace(/^http/i, "ws").replace(/\/$/, "");
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  const separator = normalizedPath.includes("?") ? "&" : "?";
  return `${wsBase}${normalizedPath}${separator}token=${encodeURIComponent(token)}`;
}

export function computeReconnectDelay(
  attempt: number,
  baseDelayMs = DEFAULT_BASE_DELAY_MS,
  maxDelayMs = DEFAULT_MAX_DELAY_MS,
  random = Math.random(),
): number {
  const exp = Math.min(maxDelayMs, baseDelayMs * 2 ** Math.min(attempt, 6));
  const jitter = Math.round(exp * 0.2 * random);
  return Math.min(maxDelayMs, exp + jitter);
}

/**
 * AppState-aware reconnecting WebSocket manager for Django Channels.
 * Connects only when the app is active and an access token exists, pauses in
 * the background, and re-reads the latest token on every reconnect attempt.
 */
export function createReconnectingSocket(
  options: ReconnectingSocketOptions,
): ReconnectingSocketHandle {
  const {
    path,
    getAccessToken,
    refreshAccessToken,
    baseUrl = getApiBaseUrl(),
    onMessage,
    onStatusChange,
    WebSocketImpl = WebSocket,
    baseDelayMs = DEFAULT_BASE_DELAY_MS,
    maxDelayMs = DEFAULT_MAX_DELAY_MS,
  } = options;

  let socket: WebSocket | null = null;
  let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  let stopped = false;
  let attempt = 0;
  let authRefreshAttempted = false;
  let appState: string = AppState.currentState ?? "active";
  const isForeground = (state: string) => state === "active" || state === "unknown";

  function clearReconnectTimer() {
    if (reconnectTimer) {
      clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
  }

  function closeSocket() {
    if (!socket) return;
    const current = socket;
    socket = null;
    current.onopen = null;
    current.onmessage = null;
    current.onerror = null;
    current.onclose = null;
    current.close();
  }

  function connect() {
    if (stopped || !isForeground(appState)) {
      onStatusChange?.("paused");
      return;
    }
    const token = getAccessToken();
    if (!token) return;

    clearReconnectTimer();
    closeSocket();
    onStatusChange?.("connecting");

    const url = toWebSocketUrl(baseUrl, path, token);
    const ws = new WebSocketImpl(url);
    socket = ws;

    ws.onopen = () => {
      attempt = 0;
      authRefreshAttempted = false;
      onStatusChange?.("open");
    };

    ws.onmessage = (event) => {
      onMessage(String(event.data));
    };

    ws.onerror = () => {
      onStatusChange?.("error");
    };

    ws.onclose = (event) => {
      if (socket === ws) socket = null;
      onStatusChange?.("closed");
      if (stopped || !isForeground(appState)) return;
      const closeCode = (event as { code?: number } | undefined)?.code;
      const isAuthClose =
        closeCode === 4001 || closeCode === 4003 || closeCode === 1008;
      if (isAuthClose && refreshAccessToken && !authRefreshAttempted) {
        authRefreshAttempted = true;
        void refreshAccessToken()
          .then((nextToken) => {
            if (!stopped && isForeground(appState) && nextToken) {
              attempt = 0;
              connect();
            }
          })
          .catch(() => {
            /* Stop tight reconnect loop when auth refresh fails. */
          });
        return;
      }
      const delay = computeReconnectDelay(attempt, baseDelayMs, maxDelayMs);
      attempt += 1;
      reconnectTimer = setTimeout(connect, delay);
    };
  }

  const subscription = AppState.addEventListener("change", (nextState) => {
    appState = nextState;
    if (stopped) return;
    if (isForeground(nextState)) {
      attempt = 0;
      connect();
    } else {
      clearReconnectTimer();
      closeSocket();
      onStatusChange?.("paused");
    }
  });

  if (isForeground(appState)) {
    connect();
  } else {
    onStatusChange?.("paused");
  }

  return {
    stop() {
      stopped = true;
      clearReconnectTimer();
      closeSocket();
      subscription.remove();
    },
    send(payload: unknown): boolean {
      if (!socket || socket.readyState !== WebSocketImpl.OPEN) return false;
      socket.send(
        typeof payload === "string" ? payload : JSON.stringify(payload),
      );
      return true;
    },
  };
}
