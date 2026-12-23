import {
  afterEach,
  beforeEach,
  describe,
  expect,
  jest,
  test,
} from "@jest/globals";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, waitFor } from "@testing-library/react-native";
import type { PropsWithChildren } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";

import BoardTaskScreen from "@/features/boards/task-screen";
import { resolveFavoriteHref } from "@/features/favorites/favorite-helpers";
import { apiClient } from "@/lib/api/authenticated-client";
import type { FavoriteItem } from "@/lib/api/types";
import { useAuthStore } from "@/store/use-auth-store";

jest.mock("@/lib/api/authenticated-client", () => ({
  apiClient: { request: jest.fn() },
  bindApiClientAuth: jest.fn(),
  cancelAuthenticatedRequests: jest.fn(),
}));

let mockParams: Record<string, string> = {};
jest.mock("expo-router", () => ({
  router: { push: jest.fn(), back: jest.fn(), setParams: jest.fn() },
  useLocalSearchParams: () => mockParams,
}));

const request = jest.mocked(apiClient.request);
let client: QueryClient;

function Wrapper({ children }: PropsWithChildren) {
  return (
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 390, height: 844 },
        insets: { top: 0, left: 0, right: 0, bottom: 0 },
      }}
    >
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    </SafeAreaProvider>
  );
}

beforeEach(() => {
  client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  });
  jest.clearAllMocks();
  useAuthStore.setState({
    selectedWorkspace: { id: "7", name: "Test SBU", initials: "TS" },
  });
});

afterEach(async () => {
  await cleanup();
  client.clear();
});

const baseFav: FavoriteItem = {
  id: 1,
  content_type: "pms.boardtask",
  target_id: 55,
  name: "stra",
  subtitle: "test d",
  custom_name: "",
  position: 0,
  unit_id: 7,
  project_id: null,
  milestone_id: null,
  sprint_id: null,
  board_id: 12,
  channel_id: null,
  doc_page_id: null,
  created_at: "2026-12-23T00:00:00Z",
};

describe("Favorites routing & BoardTask columnId resolution", () => {
  test("resolveFavoriteHref includes unitId across boardtask, project, and channel routes", () => {
    expect(resolveFavoriteHref(baseFav)).toEqual({
      pathname: "/boards/[boardId]/tasks/[taskId]",
      params: { boardId: "12", taskId: "55", unitId: "7" },
    });

    expect(
      resolveFavoriteHref({
        ...baseFav,
        content_type: "pms.project",
        project_id: 10,
        board_id: null,
      }),
    ).toEqual({
      pathname: "/projects/[projectId]",
      params: { projectId: "10", unitId: "7" },
    });

    expect(
      resolveFavoriteHref({
        ...baseFav,
        content_type: "communication.channel",
        channel_id: 3,
        project_id: 10,
        board_id: null,
      }),
    ).toEqual({
      pathname: "/channels/[channelId]",
      params: { channelId: "3", projectId: "10", unitId: "7" },
    });
  });

  test("BoardTaskScreen resolves columnId automatically when opened without columnId param", async () => {
    mockParams = { unitId: "7", boardId: "12", taskId: "55" };
    request.mockImplementation(async (op) => {
      if (op.path === "/business-unit/{unitId}/memberships/permission/") {
        return { is_active: true, is_superuser: true, role: null };
      }
      if (op.path === "/business-unit/{unitId}/sbu-boards/{boardId}/") {
        return {
          id: 12,
          name: "test d",
          my_role: "owner",
          columns: [{ id: 99, name: "Todo", category: 0, position: 0 }],
          members: [],
        };
      }
      if (op.path === "/business-unit/{unitId}/{boardId}/columns/") {
        return [{ id: 99, name: "Todo", category: 0, position: 0 }];
      }
      if (
        op.path ===
        "/business-unit/{unitId}/{boardId}/columns/{columnId}/tasks/"
      ) {
        return [
          {
            id: 55,
            column: 99,
            title: "stra",
            description: "Task body loaded from favorites",
            priority: "high",
            assignee_ids: [],
          },
        ];
      }
      if (
        op.path ===
        "/business-unit/{unitId}/{boardId}/columns/{columnId}/tasks/{taskId}/"
      ) {
        return {
          id: 55,
          column: 99,
          title: "stra",
          description: "Task body loaded from favorites",
          priority: "high",
          assignee_ids: [],
        };
      }
      if (op.path.endsWith("/comments/") || op.path.endsWith("/activity/")) {
        return { results: [], next: null };
      }
      return [];
    });

    const screen = await render(<BoardTaskScreen />, { wrapper: Wrapper });
    await waitFor(() => {
      expect(screen.getByText("stra")).toBeTruthy();
      expect(screen.getByText("Task body loaded from favorites")).toBeTruthy();
    });
  });

  test("BoardTaskScreen shows clear error when favorited task no longer exists on board", async () => {
    mockParams = { unitId: "7", boardId: "12", taskId: "999" };
    request.mockImplementation(async (op) => {
      if (op.path === "/business-unit/{unitId}/memberships/permission/") {
        return { is_active: true, is_superuser: true, role: null };
      }
      if (op.path === "/business-unit/{unitId}/sbu-boards/{boardId}/") {
        return { id: 12, name: "test d", my_role: "owner", columns: [], members: [] };
      }
      if (op.path === "/business-unit/{unitId}/{boardId}/columns/") {
        return [];
      }
      return [];
    });

    const screen = await render(<BoardTaskScreen />, { wrapper: Wrapper });
    await screen.findByText(
      "This task could not be found. It may have been moved or deleted.",
    );
  });
});
