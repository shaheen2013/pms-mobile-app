import {
  afterEach,
  beforeEach,
  describe,
  expect,
  jest,
  test,
} from "@jest/globals";
import {
  act,
  cleanup,
  fireEvent,
  render,
  renderHook,
  waitFor,
} from "@testing-library/react-native";
import {
  QueryClient,
  QueryClientProvider,
  notifyManager,
} from "@tanstack/react-query";
import type { PropsWithChildren } from "react";
import { useState } from "react";
import { router } from "expo-router";
import { PortalHost } from "@rn-primitives/portal";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";
import BoardTaskDetailScreen from "@/app/boards/[boardId]/tasks/[taskId]";
import TaskDetailScreen from "@/app/tasks/[taskId]";
import { NotificationList } from "@/features/notifications/notification-list";
import { TaskFields } from "@/features/tasks/task-fields";
import { apiClient } from "@/lib/api/authenticated-client";
import { ApiError } from "@/lib/api/client";
import { useTaskComments } from "@/lib/api/hooks/use-pms";
import {
  useNotificationPreferences,
  useUpdateNotificationPreferences,
} from "@/lib/api/hooks/use-notifications";
import { useAuthStore } from "@/store/use-auth-store";

jest.mock("@/lib/api/authenticated-client", () => ({
  apiClient: { request: jest.fn() },
  bindApiClientAuth: jest.fn(),
  cancelAuthenticatedRequests: jest.fn(),
}));
jest.mock("expo-router", () => ({
  router: { push: jest.fn(), back: jest.fn(), setParams: jest.fn() },
  useLocalSearchParams: () => mockParams,
}));
// Jest has no native layout measurements. Preserve the real select controls
// while rendering its portal in place; native positioning is a device check.
jest.mock("@rn-primitives/select", () => {
  const actual = jest.requireActual<typeof import("@rn-primitives/select")>(
    "@rn-primitives/select",
  );
  return {
    ...actual,
    Portal: ({ children }: PropsWithChildren) =>
      actual.useRootContext().open ? children : null,
  };
});
let mockParams: Record<string, string> = {};
const request = jest.mocked(apiClient.request);
let client: QueryClient;
function Wrapper({ children }: PropsWithChildren) {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider
        initialMetrics={{
          frame: { x: 0, y: 0, width: 390, height: 844 },
          insets: { top: 0, right: 0, bottom: 0, left: 0 },
        }}
      >
        <QueryClientProvider client={client}>
          {children}
          <PortalHost />
        </QueryClientProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
beforeEach(() => {
  client = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: Infinity },
      mutations: { retry: false },
    },
  });
  jest.clearAllMocks();
  notifyManager.setScheduler(queueMicrotask);
});
afterEach(async () => {
  await cleanup();
  client.clear();
});

describe("Phase 4 user flows with real Reusables controls and mocked API", () => {
  test("opening a real notification marks it read and opens the scoped task", async () => {
    let unread = true;
    const row = {
      id: 6,
      title: "Review task",
      display_message: "Ada assigned a task",
      is_unread: true,
      created_at: "2026-12-04T10:00:00Z",
      object_id: 99,
      content_object_summary: {
        id: 2,
        type: "task",
        business_unit_id: 1,
        project_id: 3,
        milestone_id: 4,
        sprint_id: 5,
      },
    };
    request.mockImplementation(async (op) => {
      if (op.path === "/pms/notifications/")
        return { results: [{ ...row, is_unread: unread }], next: null };
      if (op.path.includes("mark_read")) {
        unread = false;
        return { ...row, is_unread: false };
      }
      throw new Error(`Unexpected test operation ${op.path}`);
    });
    const screen = await render(<NotificationList />, { wrapper: Wrapper });
    await screen.findByText("Review task");
    await fireEvent.press(screen.getByLabelText("Unread: Review task"));
    await waitFor(() =>
      expect(router.push).toHaveBeenCalledWith({
        pathname: "/tasks/[taskId]",
        params: {
          taskId: "99",
          unitId: "1",
          projectId: "3",
          milestoneId: "4",
          sprintId: "5",
        },
      }),
    );
    await waitFor(() =>
      expect(request).toHaveBeenCalledWith(
        expect.objectContaining({
          method: "POST",
          path: "/pms/notifications/{id}/mark_read/",
        }),
        expect.objectContaining({ path: { id: 6 }, body: {} }),
      ),
    );
  });
  test("failed mark-all-read shows the API error and keeps unread rows", async () => {
    request.mockImplementation(async (op) => {
      if (op.path === "/pms/notifications/")
        return {
          results: [
            {
              id: 6,
              title: "Still unread",
              message: "Check this",
              is_unread: true,
              created_at: "2026-12-04T10:00:00Z",
            },
          ],
          next: null,
        };
      throw new ApiError("http", 403, { detail: "Permission denied" });
    });
    const screen = await render(<NotificationList />, { wrapper: Wrapper });
    await screen.findByText("Still unread");
    await fireEvent.press(screen.getByText("Mark all read"));
    await screen.findByText("Permission denied");
    expect(screen.getByLabelText("Unread: Still unread")).toBeTruthy();
  });
  test("notification preferences write for the current client user type", async () => {
    useAuthStore.setState({ userType: "client_user" });
    request.mockImplementation(async (op) =>
      op.method === "GET"
        ? [{ id: 7, event: "task_created", is_enabled: true, group: "tasks" }]
        : {},
    );
    const { result } = await renderHook(
      () => ({
        query: useNotificationPreferences(),
        update: useUpdateNotificationPreferences(),
      }),
      { wrapper: Wrapper },
    );
    await waitFor(() => expect(result.current.query.isSuccess).toBe(true));
    await act(() =>
      result.current.update.mutateAsync({ ids: [7], enabled: false }),
    );
    expect(request).toHaveBeenCalledWith(
      expect.objectContaining({ method: "PATCH" }),
      expect.objectContaining({
        query: { user_type: "client_user" },
        body: { is_enabled: false },
      }),
    );
  });
  test("task form blocks invalid input and preserves project membership ids", async () => {
    request.mockResolvedValue([
      {
        id: 77,
        unit_member: { member: { id: 5, full_name: "Ada", image: null } },
      },
    ]);
    const save = jest.fn();
    const screen = await render(
      <TaskFields unitId={1} projectId={2} pending={false} onSave={save} />,
      { wrapper: Wrapper },
    );
    await fireEvent.press(screen.getByText("Create task"));
    await screen.findByText("Enter a task title.");
    expect(save).not.toHaveBeenCalled();
    await fireEvent.changeText(
      screen.getByLabelText("Task title"),
      "Mobile task",
    );
    await fireEvent.press(await screen.findByLabelText("Select assignees"));
    await fireEvent.press(await screen.findByLabelText("Assign Ada"));
    await fireEvent.press(screen.getByText("Done"));
    await fireEvent.press(screen.getByText("Create task"));
    expect(save).toHaveBeenCalledWith(
      expect.objectContaining({
        title: "Mobile task",
        assignees: [77],
        priority: "normal",
        start_date: null,
        due_date: null,
      }),
    );
  });
  test("task fields can be embedded and expose validation to a parent submit action", async () => {
    request.mockResolvedValue([]);
    const onSubmitReady = jest.fn<(submit: () => void) => void>();
    const screen = await render(
      <TaskFields
        unitId={1}
        projectId={2}
        pending={false}
        embedded
        onSubmitReady={onSubmitReady}
        onSave={jest.fn()}
      />,
      { wrapper: Wrapper },
    );
    expect(screen.getByLabelText("Task title")).toBeTruthy();
    expect(screen.queryByText("Create task")).toBeNull();
    await waitFor(() => expect(onSubmitReady).toHaveBeenCalled());
    await act(() => onSubmitReady.mock.calls[0][0]());
    expect(screen.getByText("Enter a task title.")).toBeTruthy();
  });
  test("embedded task fields do not loop when the parent stores the submit handler", async () => {
    request.mockResolvedValue([]);
    function Parent() {
      const [, setSubmit] = useState<(() => void) | null>(null);
      return (
        <TaskFields
          unitId={1}
          projectId={2}
          pending={false}
          embedded
          onSubmitReady={(submit) => setSubmit(() => submit)}
          onSave={jest.fn()}
        />
      );
    }

    const screen = await render(<Parent />, { wrapper: Wrapper });
    expect(screen.getByLabelText("Task title")).toBeTruthy();
  });
  test("task comment hook loads another cursor page without losing the first page", async () => {
    request.mockImplementation(async (_op, options) =>
      options?.query?.cursor === "second"
        ? { results: [{ id: 2, body: "Older" }], next: null }
        : {
            results: [{ id: 1, body: "Newest" }],
            next: "/comments/?cursor=second",
          },
    );
    const { result } = await renderHook(
      () => ({
        ...useTaskComments({
          unitId: 1,
          projectId: 2,
          milestoneId: 3,
          sprintId: 4,
          taskId: 5,
        }),
      }),
      { wrapper: Wrapper },
    );
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    await act(async () => {
      await result.current.fetchNextPage();
    });
    await waitFor(() =>
      expect(
        result.current.data?.pages
          .flatMap((page) => page.results)
          .map((row) => row.id),
      ).toEqual([1, 2]),
    );
  });
  test("moving a board card updates its route before subsequent column-scoped requests", async () => {
    mockParams = { boardId: "4", taskId: "8", columnId: "1", unitId: "1" };
    useAuthStore.setState({
      selectedWorkspace: { id: "1", name: "Test unit", initials: "T" },
    });
    let column = 1;
    const columns = [
      { id: 1, name: "Todo", category: 0 },
      { id: 2, name: "Done", category: 3 },
    ];
    const card = () => ({
      id: 8,
      column,
      title: "Ship card",
      description: "",
      priority: "normal",
      assignee_ids: [55],
      tracked_time: "30",
      created_at: "2026-12-04T10:00:00Z",
    });
    request.mockImplementation(async (op, options) => {
      if (op.path.includes("update_task")) {
        column = Number((options?.body as { column: number }).column);
        return card();
      }
      if (op.path.includes("memberships/permission")) {
        return { is_active: true, role: { is_ownership: true, permissions: [] } };
      }
      if (op.path.includes("sbu-boards"))
        return {
          id: 4,
          name: "Team",
          my_role: "owner",
          columns,
          members: [
            { id: 55, user: { id: 7, full_name: "Ada" }, role: "editor" },
          ],
        };
      if (op.path.endsWith("/columns/")) return columns;
      if (
        op.path.includes("comments") ||
        op.path.includes("activity") ||
        op.path.includes("time-entries") ||
        op.path.includes("subtasks")
      )
        return [];
      if (op.path.endsWith("/tasks/{taskId}/")) return card();
      throw new Error(`Unexpected board operation ${op.path}`);
    });
    jest.mocked(router.setParams).mockImplementation((params) => {
      mockParams = { ...mockParams, ...params } as Record<string, string>;
    });
    const screen = await render(<BoardTaskDetailScreen />, {
      wrapper: Wrapper,
    });
    const doneButton = await screen.findByRole("button", { name: "Done" });
    await waitFor(() => expect(doneButton).toBeEnabled());
    await fireEvent.press(doneButton);
    await waitFor(() =>
      expect(router.setParams).toHaveBeenCalledWith({ columnId: "2" }),
    );
    await screen.rerender(<BoardTaskDetailScreen />);
    await waitFor(() =>
      expect(
        request.mock.calls.some(
          ([op, options]) =>
            op.method === "GET" &&
            op.path.endsWith("/tasks/{taskId}/") &&
            options?.path?.columnId === 2,
        ),
      ).toBe(true),
    );
  });

  test("board task detail shows clean description view and enters edit mode on tap", async () => {
    mockParams = { unitId: "1", boardId: "4", columnId: "1", taskId: "8" };
    request.mockImplementation(async (op) => {
      if (op.path.includes("memberships/permission"))
        return { is_active: true, role: { permissions: [] } };
      if (op.path === "/business-unit/me/") return { id: 7, email: "ada@test" };
      if (op.path.endsWith("sbu-boards/{boardId}/"))
        return {
          id: 4,
          name: "Team",
          my_role: "editor",
          columns: [
            { id: 1, name: "To do", category: 0, color: "#64748b", position: 0 },
          ],
          members: [
            { id: 55, user: { id: 7, full_name: "Ada" }, role: "editor" },
          ],
        };
      if (op.path.endsWith("/columns/"))
        return [
          { id: 1, name: "To do", category: 0, color: "#64748b", position: 0 },
        ];
      if (
        op.path.includes("comments") ||
        op.path.includes("activity") ||
        op.path.includes("time-entries") ||
        op.path.includes("subtasks")
      )
        return [];
      if (op.path.endsWith("/tasks/{taskId}/"))
        return {
          id: 8,
          title: "Polish UI",
          description: "Make mobile task view clean",
          column: 1,
          priority: "high",
          assignee_ids: [55],
          tracked_time: 45,
          created_at: "2026-12-01T00:00:00Z",
          updated_at: "2026-12-01T00:00:00Z",
        };
      return [];
    });

    const screen = await render(<BoardTaskDetailScreen />, {
      wrapper: Wrapper,
    });
    expect(await screen.findByText("Make mobile task view clean")).toBeTruthy();
    expect(screen.queryByLabelText("Task title")).toBeNull();
    expect(screen.getByText("Log time")).toBeTruthy();

    await fireEvent.press(screen.getByLabelText("Edit title and description inline"));
    expect(await screen.findByLabelText("Card title")).toBeTruthy();
    expect(screen.getByLabelText("Card description")).toBeTruthy();
    expect(screen.queryByText("Log time")).toBeNull();
    await fireEvent.press(screen.getByText("Cancel"));
    expect(screen.queryByLabelText("Card title")).toBeNull();
    expect(screen.getByText("Log time")).toBeTruthy();
  });

  test("sprint task detail resolves status label from statuses when status_name is missing", async () => {
    const prevWebSocket = (globalThis as { WebSocket?: unknown }).WebSocket;
    (globalThis as { WebSocket?: unknown }).WebSocket = class MockWebSocket {
      readyState = 3;
      onopen: (() => void) | null = null;
      onmessage: (() => void) | null = null;
      onerror: (() => void) | null = null;
      onclose: (() => void) | null = null;
      close() {}
      send() {}
    };
    mockParams = {
      unitId: "1",
      projectId: "2",
      milestoneId: "3",
      sprintId: "4",
      taskId: "99",
    };
    request.mockImplementation(async (op) => {
      if (op.path.includes("memberships/permission")) {
        return {
          is_active: true,
          role: {
            name: "SBU Head",
            permissions: [{ condition: "business_unit.business_unit_head" }],
          },
        };
      }
      if (op.path === "/business-unit/me/") {
        return { id: 7, email: "head@test", full_name: "SBU Head" };
      }
      if (op.path.endsWith("/statuses/")) {
        return [
          { id: 10, name: "todo", label: "To Do", color: "#64748b", category: 0, position: 0 },
          { id: 11, name: "in_progress", label: "In Progress", color: "#3b82f6", category: 1, position: 1 },
        ];
      }
      if (op.path.endsWith("/tasks/{taskId}/")) {
        return {
          id: 99,
          title: "Fix AI Content Generation",
          description: "Rich description",
          status: 11,
          status_name: "",
          status_color: "#3b82f6",
          sprint_status_name: "",
          sprint_status_color: "",
          original_status: 11,
          original_status_name: "",
          original_status_color: "",
          sprint: 4,
          sprint_name: "Sprint-9",
          parent: null,
          parent_name: null,
          priority: "high",
          estimated_time: null,
          subtasks_estimated_time: null,
          total_working_time: 120,
          subtask_total_working_time: null,
          start_date: null,
          due_date: null,
          position: 0,
          created_by: null,
          assignees: [],
          watchers: [],
          tags: [],
          subtasks: [],
        };
      }
      if (
        op.path.includes("comments") ||
        op.path.includes("activity") ||
        op.path.includes("tracktime")
      ) {
        return { next: null, previous: null, results: [] };
      }
      return [];
    });

    try {
      const screen = await render(<TaskDetailScreen />, { wrapper: Wrapper });
      expect(await screen.findByText("In Progress")).toBeTruthy();
      expect(screen.queryByText("Status")).toBeNull();
      await fireEvent.press(screen.getByLabelText("Task actions"));
      expect(await screen.findByText("Delete task")).toBeTruthy();
    } finally {
      (globalThis as { WebSocket?: unknown }).WebSocket = prevWebSocket;
    }
  });
});
