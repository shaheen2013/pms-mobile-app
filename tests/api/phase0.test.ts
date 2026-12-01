import { describe, expect, jest, test } from "@jest/globals";
import { AppState, type AppStateStatus } from "react-native";

import { ApiError } from "@/lib/api/client";
import { collectPages, getNextPageParam } from "@/lib/api/pagination";
import { shouldRetryQuery } from "@/lib/api/query-client";
import { qk } from "@/lib/api/query-keys";
import {
  computeReconnectDelay,
  createReconnectingSocket,
  toWebSocketUrl,
} from "@/lib/ws/socket-client";

describe("Phase 0 infrastructure", () => {
  test("getNextPageParam extracts offset or page from DRF next links", () => {
    expect(
      getNextPageParam({
        count: 40,
        next: "https://hr.mediusware.xyz/pms/tasks/?limit=20&offset=20",
        previous: null,
        results: [],
      }),
    ).toBe(20);

    expect(
      getNextPageParam({
        count: 40,
        next: "https://hr.mediusware.xyz/pms/tasks/?page=3",
        previous: null,
        results: [],
      }),
    ).toBe(3);

    expect(
      getNextPageParam({ count: 5, next: null, previous: null, results: [] }),
    ).toBeUndefined();
  });

  test("collectPages walks DRF pages and throws when exceeding maxPages", async () => {
    const request = jest.fn(async (_op: unknown, opts?: { query?: { offset?: number } }) => {
      const offset = opts?.query?.offset ?? 0;
      if (offset === 0) {
        return {
          count: 3,
          next: "https://hr.mediusware.xyz/roles/?limit=2&offset=2",
          previous: null,
          results: [{ id: 1 }, { id: 2 }],
        };
      }
      return {
        count: 3,
        next: null,
        previous: null,
        results: [{ id: 3 }],
      };
    });

    const all = await collectPages<{ id: number }>(
      { request },
      { method: "GET", path: "/roles/" },
      { query: { limit: 2 } },
    );
    expect(all).toEqual([{ id: 1 }, { id: 2 }, { id: 3 }]);

    const infiniteClient = {
      request: jest.fn(async () => ({
        count: 999,
        next: "https://hr.mediusware.xyz/roles/?offset=20",
        previous: null,
        results: [{ id: 1 }],
      })),
    };
    await expect(
      collectPages(infiniteClient, { method: "GET", path: "/roles/" }, {}, 2),
    ).rejects.toThrow("still had pages after 2");
  });

  test("qk builds hierarchical query keys", () => {
    expect(qk.businessUnits).toEqual(["business-units"]);
    expect(qk.boards.detail(10, 4)).toEqual(["boards", 10, "detail", 4]);
    expect(qk.tasks.detail(99)).toEqual(["tasks", "detail", 99]);
  });

  test("shouldRetryQuery skips 4xx, cancelled, and configuration errors", () => {
    expect(shouldRetryQuery(0, new ApiError("http", 400))).toBe(false);
    expect(shouldRetryQuery(0, new ApiError("http", 401))).toBe(false);
    expect(shouldRetryQuery(0, new ApiError("http", 404))).toBe(false);
    expect(shouldRetryQuery(0, new ApiError("cancelled"))).toBe(false);
    expect(shouldRetryQuery(0, new ApiError("configuration"))).toBe(false);
    expect(shouldRetryQuery(0, new ApiError("http", 502))).toBe(true);
    expect(shouldRetryQuery(1, new ApiError("network"))).toBe(true);
    expect(shouldRetryQuery(2, new ApiError("network"))).toBe(false);
  });

  test("WebSocket helpers and AppState-aware reconnecting socket", () => {
    expect(
      toWebSocketUrl("https://hr.mediusware.xyz", "/ws/notifications/", "a+b"),
    ).toBe("wss://hr.mediusware.xyz/ws/notifications/?token=a%2Bb");
    expect(computeReconnectDelay(0, 2000, 30000, 0)).toBe(2000);
    expect(computeReconnectDelay(4, 2000, 30000, 1)).toBe(30000);

    let listener: ((state: AppStateStatus) => void) | undefined;
    const prevState = AppState.currentState;
    Object.defineProperty(AppState, "currentState", {
      value: "active",
      configurable: true,
    });
    const addSpy = jest
      .spyOn(AppState, "addEventListener")
      .mockImplementation((_type, fn) => {
        listener = fn;
        return { remove: jest.fn() };
      });

    const createdUrls: string[] = [];
    const closeMock = jest.fn();
    class MockWebSocket {
      static OPEN = 1;
      readyState = 1;
      onopen: (() => void) | null = null;
      onmessage: ((e: { data: unknown }) => void) | null = null;
      onerror: (() => void) | null = null;
      onclose: (() => void) | null = null;
      close = closeMock;
      send = jest.fn();
      constructor(url: string) {
        createdUrls.push(url);
      }
    }

    let token = "token-1";
    const onMessage = jest.fn();
    const handle = createReconnectingSocket({
      path: "/ws/notifications/",
      baseUrl: "https://hr.mediusware.xyz",
      getAccessToken: () => token,
      onMessage,
      WebSocketImpl: MockWebSocket as unknown as typeof WebSocket,
    });

    expect(createdUrls).toEqual([
      "wss://hr.mediusware.xyz/ws/notifications/?token=token-1",
    ]);

    listener?.("background");
    expect(closeMock).toHaveBeenCalledTimes(1);

    token = "token-2";
    listener?.("active");
    expect(createdUrls).toEqual([
      "wss://hr.mediusware.xyz/ws/notifications/?token=token-1",
      "wss://hr.mediusware.xyz/ws/notifications/?token=token-2",
    ]);

    handle.stop();
    addSpy.mockRestore();
    Object.defineProperty(AppState, "currentState", {
      value: prevState,
      configurable: true,
    });
  });
});
