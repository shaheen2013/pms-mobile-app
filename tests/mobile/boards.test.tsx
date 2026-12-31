import {
  afterEach,
  beforeEach,
  describe,
  expect,
  jest,
  test,
} from "@jest/globals";
import {
  cleanup,
  fireEvent,
  render,
  renderHook,
  waitFor,
  act,
} from "@testing-library/react-native";
import {
  QueryClient,
  QueryClientProvider,
  notifyManager,
} from "@tanstack/react-query";
import { PortalHost } from "@rn-primitives/portal";
import type { PropsWithChildren } from "react";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { router } from "expo-router";
import BoardScreen from "@/app/boards/[boardId]";
import { AppTabBar } from "@/components/navigation/app-tab-bar";
import {
  BOARD_DESCRIPTION_PREVIEW_LENGTH,
  boardDescriptionPreview,
} from "@/features/boards/board-description";
import { BoardForm } from "@/features/boards/board-form";
import { BoardsScreen } from "@/features/boards/boards-screen";
import { BoardTaskProperties } from "@/features/boards/task-properties";
import { BoardTaskComments } from "@/features/boards/task-comments";
import {
  COMMENT_REACTION_META,
  formatCommentBody,
} from "@/components/ui/comment-ui";
import { BoardTaskForm } from "@/features/boards/task-form";
import {
  applyOptimisticMove,
  computeBackendPosition,
  computeDropTarget,
} from "@/features/boards/kanban-dnd";
import {
  boardProgress,
  DEFAULT_BOARD_COLUMNS,
  doneRuleProblem,
} from "@/features/boards/permissions";
import {
  normalizeScopedBoardTags,
  useBoardOverviewTasks,
} from "@/features/boards/queries";
import { sortBoardTasks } from "@/features/boards/board-sort";
import { apiClient } from "@/lib/api/authenticated-client";
import {
  normalizeBoardActivity,
  normalizeBoardComment,
} from "@/lib/api/boards";
import { ApiError } from "@/lib/api/client";
import type {
  Board,
  BoardColumn,
  BoardTask,
  SprintTaskComment,
} from "@/lib/api/types";
import { useAuthStore } from "@/store/use-auth-store";

jest.mock("@/lib/api/authenticated-client", () => ({
  apiClient: { request: jest.fn() },
  bindApiClientAuth: jest.fn(),
  cancelAuthenticatedRequests: jest.fn(),
}));
jest.mock("expo-router", () => ({
  router: { push: jest.fn(), back: jest.fn(), setParams: jest.fn() },
  useLocalSearchParams: () => ({ boardId: "4", unitId: "1" }),
}));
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
let client: QueryClient;
const request = jest.mocked(apiClient.request);
const columns: BoardColumn[] = DEFAULT_BOARD_COLUMNS.map((column, index) => ({
  ...column,
  id: index + 1,
  board: 4,
  position: index,
  is_default: true,
  task_count: index === 3 ? 1 : 2,
}));
const member = {
  id: 55,
  role: "editor" as const,
  user: { id: 7, full_name: "Ada", email: "ada@example.test", image: null },
};
const board: Board = {
  id: 4,
  name: "Product delivery",
  description: "Launch the app",
  visibility: "private",
  my_role: "owner",
  members: [member],
  columns,
  created_by: member.user,
  created_at: "2026-12-01T00:00:00Z",
  updated_at: "2026-12-01T00:00:00Z",
};
function task(id: number, title: string, assignee: number): BoardTask {
  return {
    id,
    title,
    column: 1,
    description: "",
    position: id,
    estimated_time: 0,
    assignee_ids: [assignee],
    priority: "low",
    tracked_time: 0,
    created_at: "2026-12-01T00:00:00Z",
    updated_at: "2026-12-01T00:00:00Z",
  };
}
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
  useAuthStore.setState({
    selectedWorkspace: { id: "1", name: "Engineering", initials: "E" },
  });
  request.mockImplementation(async (op, options) => {
    if (op.path.includes("memberships/permission"))
      return {
        is_active: true,
        role: {
          permissions: [
            "pms.add_board",
            "pms.change_board",
            "pms.delete_board",
          ].map((condition) => ({ condition })),
        },
      };
    if (op.path === "/business-unit/me/") return member.user;
    if (op.path.includes("overview/stats"))
      return { open_tasks: 7, overdue: 2, blocked: 1 };
    if (op.path.includes("overview/tasks"))
      return {
        results: [],
        next: null,
        previous: null,
        count: 0,
        counts: { all_open: 7, overdue: 2, blocked: 1, assigned_to_me: 3 },
      };
    if (op.path === "/pms/{unitId}/members/") return [member.user];
    if (op.path.endsWith("sbu-boards/"))
      return op.method === "POST"
        ? { ...board, ...(options?.body as object) }
        : [board];
    if (op.path.endsWith("sbu-boards/{boardId}/")) return board;
    if (op.path.endsWith("/columns/")) return columns;
    if (op.path.endsWith("/tasks/"))
      return options?.path?.columnId === 1
        ? [task(8, "My assigned task", 55), task(9, "Different membership", 7)]
        : [];
    throw new Error(`Unexpected board request: ${op.method} ${op.path}`);
  });
});
afterEach(async () => {
  await cleanup();
  client.clear();
});

describe("Mobile Board matches the web workflow", () => {
  test("In review and Done require assignees and logged time", () => {
    expect(DEFAULT_BOARD_COLUMNS.map((column) => column.category)).toEqual([
      0, 1, 2, 3,
    ]);
    expect(
      doneRuleProblem({ category: 2 }, { assignee_ids: [], tracked_time: 0 }),
    ).toContain("In review");
    expect(
      doneRuleProblem({ category: 3 }, { assignee_ids: [], tracked_time: 0 }),
    ).toContain("an assignee and logged time");
    expect(
      doneRuleProblem({ category: 4 }, { assignee_ids: [], tracked_time: 0 }),
    ).toBeNull();
    expect(boardProgress(columns)).toEqual({ total: 7, done: 1, percent: 14 });
  });

  test("tab bar exposes Boards in the second slot and keeps Milestones hidden", async () => {
    const names = [
      "home",
      "boards",
      "milestones",
      "inbox",
      "my-work",
      "account",
    ];
    const emitter = {
      emit: jest.fn((_event: unknown) => ({ defaultPrevented: false })),
    };
    const navigate = jest.fn();
    const props = {
      state: { index: 0, routes: names.map((name) => ({ key: name, name })) },
      descriptors: Object.fromEntries(
        names.map((name) => [
          name,
          { options: { title: name === "boards" ? "Boards" : name } },
        ]),
      ),
      emitter,
      navigateToTab: navigate,
    };
    const screen = await render(
      <AppTabBar
        {...(props as unknown as React.ComponentProps<typeof AppTabBar>)}
      />,
    );
    expect(screen.queryByTestId("nav-milestones")).toBeNull();
    expect(screen.getAllByRole("tab")).toHaveLength(5);
    await fireEvent.press(screen.getByTestId("nav-boards"));
    expect(navigate).toHaveBeenCalledWith("boards");
    expect(emitter.emit).toHaveBeenCalledWith({
      type: "tabPress",
      target: "boards",
      canPreventDefault: true,
    });
  });

  test("board list opens the selected workspace's board and filters searches", async () => {
    const screen = await render(<BoardsScreen />, { wrapper: Wrapper });
    await screen.findByRole("tab", { name: /Boards/ });
    await fireEvent.press(screen.getByRole("tab", { name: /Boards/ }));
    await fireEvent.press(
      await screen.findByLabelText("Open Product delivery"),
    );
    expect(router.push).toHaveBeenCalledWith({
      pathname: "/boards/[boardId]",
      params: { boardId: "4", unitId: "1" },
    });
    await fireEvent.changeText(
      screen.getByLabelText("Search boards"),
      "missing board",
    );
    expect(await screen.findByText("No boards found")).toBeTruthy();
    expect(screen.queryByLabelText("Open Product delivery")).toBeNull();
  });

  test("All boards bounds multi-megabyte descriptions before native text layout", async () => {
    const description = "Large board description ".repeat(160_000);
    const base = request.getMockImplementation()!;
    request.mockImplementation(async (op, options) =>
      op.method === "GET" && op.path.endsWith("sbu-boards/")
        ? [{ ...board, description }]
        : base(op, options),
    );
    const screen = await render(<BoardsScreen />, { wrapper: Wrapper });
    await fireEvent.press(await screen.findByRole("tab", { name: /Boards/ }));
    const preview = boardDescriptionPreview(description);
    expect(preview.length).toBeLessThanOrEqual(
      BOARD_DESCRIPTION_PREVIEW_LENGTH + 3,
    );
    expect(await screen.findByText(preview)).toBeTruthy();
    expect(screen.queryByText(description)).toBeNull();
    await fireEvent.press(screen.getByRole("tab", { name: /Tasks/ }));
    await fireEvent.press(screen.getByRole("tab", { name: /Boards/ }));
    await fireEvent.press(
      await screen.findByLabelText("Open Product delivery"),
    );
    expect(router.push).toHaveBeenCalledWith({
      pathname: "/boards/[boardId]",
      params: { boardId: "4", unitId: "1" },
    });
  });

  test("settings preserve a large description when changing other fields and replace it only explicitly", async () => {
    const description = " Original long description ".repeat(140_000);
    const base = request.getMockImplementation()!;
    request.mockImplementation(async (op, options) =>
      op.method === "PATCH" ? board : base(op, options),
    );
    const screen = await render(
      <BoardForm
        unitId={1}
        board={{ ...board, description }}
        onClose={jest.fn()}
      />,
      { wrapper: Wrapper },
    );
    expect(screen.queryByLabelText("Board description")).toBeNull();
    expect(screen.getByText(boardDescriptionPreview(description))).toBeTruthy();
    await fireEvent.changeText(
      screen.getByLabelText("Board name"),
      "Renamed board",
    );
    await fireEvent.press(screen.getByText("Save board"));
    await waitFor(() =>
      expect(request.mock.calls.some(([op]) => op.method === "PATCH")).toBe(
        true,
      ),
    );
    expect(
      request.mock.calls.find(([op]) => op.method === "PATCH")![1]?.body,
    ).toMatchObject({ name: "Renamed board", description });
    await fireEvent.press(screen.getByText("Replace description"));
    expect(screen.getByLabelText("Board description").props.value).toBe("");
    await fireEvent.changeText(
      screen.getByLabelText("Board description"),
      "Replacement description",
    );
    await fireEvent.press(screen.getByText("Save board"));
    await waitFor(() =>
      expect(
        request.mock.calls.filter(([op]) => op.method === "PATCH"),
      ).toHaveLength(2),
    );
    expect(
      request.mock.calls.filter(([op]) => op.method === "PATCH")[1][1]?.body,
    ).toMatchObject({ description: "Replacement description" });
  });

  test("Me uses board membership IDs and viewers cannot mutate tasks or columns", async () => {
    request.mockImplementation(async (op, options) => {
      if (op.path.includes("memberships/permission"))
        return { is_active: true, role: { permissions: [] } };
      if (op.path === "/business-unit/me/") return member.user;
      if (op.path.includes("sbu-boards"))
        return { ...board, my_role: "viewer" };
      if (op.path.endsWith("/columns/")) return columns;
      if (op.path.endsWith("/tasks/"))
        return options?.path?.columnId === 1
          ? [
              task(8, "My assigned task", 55),
              task(9, "Different membership", 7),
            ]
          : [];
      return [];
    });
    const screen = await render(<BoardScreen />, { wrapper: Wrapper });
    await screen.findByLabelText("Open task My assigned task");
    expect(screen.queryByLabelText("Add board task")).toBeNull();
    expect(screen.queryByLabelText("Board settings")).toBeNull();
    expect(screen.queryByLabelText("Actions for My assigned task")).toBeNull();
    await fireEvent.press(screen.getByText("Me"));
    await waitFor(() =>
      expect(
        screen.queryByLabelText("Open task Different membership"),
      ).toBeNull(),
    );
    expect(screen.getByLabelText("Open task My assigned task")).toBeTruthy();
  });

  test("task creation validates calendar dates, preserves failed drafts and sends membership IDs", async () => {
    let failing = true;
    const base = request.getMockImplementation()!;
    request.mockImplementation(async (op, options) => {
      if (op.method === "POST" && op.path.endsWith("/tasks/")) {
        if (failing)
          throw new ApiError("http", 400, {
            non_field_errors: ["Task could not be saved"],
          });
        return task(10, "Ship release", 55);
      }
      return base(op, options);
    });
    const close = jest.fn();
    const screen = await render(
      <BoardTaskForm
        unitId={1}
        boardId={4}
        columns={columns}
        members={[member]}
        initialColumn={3}
        onClose={close}
      />,
      { wrapper: Wrapper },
    );
    await fireEvent.changeText(
      screen.getByLabelText("Task title"),
      "Ship release",
    );
    await fireEvent.press(screen.getByLabelText("Task due date"));
    await fireEvent.press(await screen.findByLabelText("Select month and year"));
    await fireEvent.press(await screen.findByLabelText("Month Dec"));
    const todayYear = new Date().getFullYear();
    await fireEvent.press(await screen.findByLabelText(`Select ${todayYear}-12-15`));
    await fireEvent.press(screen.getByLabelText("Confirm date"));
    await fireEvent.press(screen.getByLabelText("Select assignees"));
    await fireEvent.press(await screen.findByLabelText("Assign Ada"));
    await fireEvent.press(screen.getByRole("button", { name: "Done" }));
    await fireEvent.press(screen.getByRole("button", { name: "Create task" }));
    await screen.findByText("Task could not be saved");
    expect(screen.getByLabelText("Task title").props.value).toBe(
      "Ship release",
    );
    expect(close).not.toHaveBeenCalled();
    failing = false;
    await fireEvent.press(screen.getByRole("button", { name: "Create task" }));
    await waitFor(() => expect(close).toHaveBeenCalledTimes(1));
    const call = request.mock.calls
      .filter(([op]) => op.method === "POST")
      .at(-1)!;
    expect(call[1]?.path).toEqual({ unitId: 1, boardId: 4, columnId: 3 });
    expect(call[1]?.body).toMatchObject({
      title: "Ship release",
      priority: "low",
      assignee_ids: [55],
      due_date: `${todayYear}-12-15`,
    });
  });

  test("new tasks cannot be created directly in Done", async () => {
    const screen = await render(
      <BoardTaskForm
        unitId={1}
        boardId={4}
        columns={columns}
        members={[member]}
        initialColumn={4}
        onClose={jest.fn()}
      />,
      { wrapper: Wrapper },
    );
    await fireEvent.changeText(
      screen.getByLabelText("Task title"),
      "Needs tracked time first",
    );
    await fireEvent.press(screen.getByRole("button", { name: "Create task" }));
    await screen.findByText(/log time before moving/);
    expect(request.mock.calls.some(([op]) => op.method === "POST")).toBe(false);
  });

  test("board editing keeps column IDs in the selected order and uses person IDs for invites", async () => {
    const base = request.getMockImplementation()!;
    request.mockImplementation(async (op, options) =>
      op.method === "PATCH" ? board : base(op, options),
    );
    const screen = await render(
      <BoardForm unitId={1} board={board} onClose={jest.fn()} />,
      { wrapper: Wrapper },
    );
    await fireEvent.press(screen.getByLabelText("Move To do right"));
    await fireEvent.press(screen.getByText("Save board"));
    await waitFor(() =>
      expect(request.mock.calls.some(([op]) => op.method === "PATCH")).toBe(
        true,
      ),
    );
    const payload = request.mock.calls.find(([op]) => op.method === "PATCH")![1]
      ?.body as { columns: { id: number }[]; members: { user_id: number }[] };
    expect(payload.columns.map((column) => column.id)).toEqual([2, 1, 3, 4]);
    expect(payload.members).toEqual([{ user_id: 7, role: "editor" }]);
    expect(payload.columns[0]).not.toHaveProperty("task_count");
  });

  test("task deletion requires an explicit confirmation", async () => {
    const base = request.getMockImplementation()!;
    request.mockImplementation(async (op, options) =>
      op.method === "DELETE" ? undefined : base(op, options),
    );
    const screen = await render(<BoardScreen />, { wrapper: Wrapper });
    await fireEvent.press(
      await screen.findByLabelText("Actions for My assigned task"),
    );
    await fireEvent.press(
      await screen.findByRole("button", { name: "Delete task" }),
    );
    expect(request.mock.calls.some(([op]) => op.method === "DELETE")).toBe(
      false,
    );
    await fireEvent.press(
      await screen.findByRole("button", { name: "Confirm" }),
    );
    await waitFor(() =>
      expect(
        request.mock.calls.some(
          ([op, options]) =>
            op.method === "DELETE" && options?.path?.taskId === 8,
        ),
      ).toBe(true),
    );
  });

  test("a Done task keeps an assignee and the final board column cannot be removed", async () => {
    const base = request.getMockImplementation()!;
    request.mockImplementation(async (op, options) =>
      op.path.includes("time-entries") ? [] : base(op, options),
    );
    const screen = await render(
      <BoardTaskProperties
        unitId={1}
        boardId={4}
        task={{ ...task(8, "Completed task", 55), column: 4, tracked_time: 30 }}
        members={[member]}
        canEdit
        doneColumn
      />,
      { wrapper: Wrapper },
    );
    await fireEvent.press(screen.getByLabelText("Select assignees"));
    await fireEvent.press(await screen.findByLabelText("Assign Ada"));
    await fireEvent.press(screen.getByText("Done"));
    await fireEvent.press(screen.getByText("Save properties"));
    await screen.findByText(/Add an assignee/);
    expect(request.mock.calls.some(([op]) => op.method === "PATCH")).toBe(
      false,
    );
    await screen.unmount();
    const form = await render(
      <BoardForm
        unitId={1}
        board={{ ...board, columns: [columns[0]] }}
        onClose={jest.fn()}
      />,
      { wrapper: Wrapper },
    );
    expect(form.getByLabelText("Remove To do")).toBeDisabled();
  });

  test("overview uses the due_in_days ordering accepted by the web API", async () => {
    const base = request.getMockImplementation()!;
    request.mockImplementation(async (op, options) => {
      if (
        op.path.includes("overview/tasks") &&
        options?.query?.ordering !== "due_in_days"
      )
        throw new ApiError("http", 400, {
          detail: "Use one of: due_in_days, -due_in_days.",
        });
      return base(op, options);
    });
    const { result } = await renderHook(
      () => {
        const query = useBoardOverviewTasks(1, "all_open", {}, true);
        return { isSuccess: query.isSuccess, error: query.error };
      },
      { wrapper: Wrapper },
    );
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.error).toBeNull();
  });

  test("overview follows cursor parameters on the original endpoint and isolates workspace changes", async () => {
    request.mockImplementation(async (op, options) => ({
      results: [{ id: options?.path?.unitId === 1 ? 11 : 22 }],
      next: options?.query?.cursor
        ? null
        : "https://untrusted.example/tasks/?cursor=opaque%2Bvalue",
      previous: null,
      count: 2,
      counts: {},
    }));
    const { result, rerender } = await renderHook(
      ({ unitId }: { unitId: number }) => {
        const query = useBoardOverviewTasks(
          unitId,
          "overdue",
          { priority: "high" },
          true,
        );
        return {
          ...query,
          rows: query.data?.pages.flatMap((page) => page.results),
        };
      },
      { wrapper: Wrapper, initialProps: { unitId: 1 } },
    );
    await waitFor(() => expect(result.current.rows?.[0].id).toBe(11));
    await act(async () => {
      await result.current.fetchNextPage();
    });
    const cursorCall = request.mock.calls.find(
      ([, options]) => options?.query?.cursor,
    )!;
    expect(cursorCall[0].path).toBe(
      "/business-unit/{unitId}/sbu-boards/overview/tasks/",
    );
    expect(cursorCall[1]?.query).toMatchObject({
      cursor: "opaque+value",
      tab: "overdue",
      priority: "high",
    });
    await rerender({ unitId: 2 });
    await waitFor(() => expect(result.current.rows?.[0].id).toBe(22));
    expect(result.current.rows?.some((row) => row.id === 11)).toBe(false);
  });

  test("board comments and activity use the web API's author, attachment and text fields", () => {
    const raw = {
      id: 1,
      author_detail: { full_name: "Ada", email: "ada@example.test" },
      board_task_comment_attachments: [{ id: 5, file: "/media/spec.pdf" }],
      replies: [{ id: 2, author_detail: { full_name: "Grace" } }],
    } as unknown as SprintTaskComment;
    const normalized = normalizeBoardComment(raw);
    expect(normalized.author_detail?.name).toBe("Ada");
    expect(normalized.comment_attachments?.[0].id).toBe(5);
    expect(normalized.replies?.[0].author_detail?.name).toBe("Grace");
    expect(
      normalizeBoardActivity({
        id: 1,
        created_at: "",
        ...{
          display_text: "Ada moved the task",
          actor_detail: { id: 7, full_name: "Ada" },
        },
      }),
    ).toMatchObject({
      description: "Ada moved the task",
      actor: { full_name: "Ada" },
    });
  });

  test("board hub filter sheet uses 1-tap chips, tracks active count, and resets cleanly", async () => {
    const screen = await render(<BoardsScreen />, { wrapper: Wrapper });
    await fireEvent.press(await screen.findByRole("tab", { name: /Tasks/ }));
    await fireEvent.press(await screen.findByLabelText("Board filters"));
    expect(await screen.findByText("Filter boards")).toBeTruthy();
    expect(screen.getByLabelText("Filter by board")).toBeTruthy();
    expect(screen.getByLabelText("Filter Assignee")).toBeTruthy();

    await fireEvent.press(screen.getByLabelText("Priority: High"));
    await fireEvent.press(screen.getByLabelText("Due date: Overdue"));
    expect(await screen.findByText("2 active")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Apply filters" }));

    await waitFor(() =>
      expect(
        request.mock.calls.some(
          ([op, options]) =>
            op.path.includes("overview/tasks") &&
            options?.query?.priority === "high" &&
            options?.query?.due === "overdue",
        ),
      ).toBe(true),
    );
    expect(
      screen.getByLabelText("Board filters (2 active)"),
    ).toBeTruthy();

    await fireEvent.press(screen.getByLabelText("Board filters (2 active)"));
    await fireEvent.press(await screen.findByText("Reset filters"));
    await fireEvent.press(screen.getByRole("button", { name: "Apply filters" }));
    expect(await screen.findByLabelText("Board filters")).toBeTruthy();
  });

  test("board task filter sheet filters tasks by priority chip and clears cleanly", async () => {
    const base = request.getMockImplementation()!;
    request.mockImplementation(async (op, options) => {
      if (op.path.endsWith("/tasks/")) {
        return options?.path?.columnId === 1
          ? [
              task(8, "Low task", 55),
              { ...task(9, "Urgent task", 55), priority: "urgent" as const },
            ]
          : [];
      }
      return base(op, options);
    });

    const screen = await render(<BoardScreen />, { wrapper: Wrapper });
    await screen.findByLabelText("Open task Low task");
    await screen.findByLabelText("Open task Urgent task");

    await fireEvent.press(screen.getByLabelText("Task filters"));
    expect(await screen.findByText("Filter tasks")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Urgent" }));
    await fireEvent.press(screen.getByRole("button", { name: "Show 1 task" }));

    await waitFor(() =>
      expect(screen.queryByLabelText("Open task Low task")).toBeNull(),
    );
    expect(screen.getByLabelText("Open task Urgent task")).toBeTruthy();
    expect(screen.getByLabelText("Task filters (1 active)")).toBeTruthy();

    await fireEvent.press(screen.getByLabelText("Task filters (1 active)"));
    await fireEvent.press(await screen.findByText("Clear filters"));
    await fireEvent.press(screen.getByRole("button", { name: "Show 2 tasks" }));

    await screen.findByLabelText("Open task Low task");
    expect(screen.getByLabelText("Task filters")).toBeTruthy();
  });

  test("assignee picker groups Assignees vs People, prioritizes Me, and filters by search", async () => {
    const base = request.getMockImplementation()!;
    request.mockImplementation(async (op, options) =>
      op.path.includes("time-entries") ? [] : base(op, options),
    );
    const extraMembers = [
      member,
      {
        id: 56,
        role: "editor" as const,
        user: { id: 8, full_name: "Grace Hopper", email: "grace@example.test", image: null },
      },
      {
        id: 57,
        role: "editor" as const,
        user: { id: 9, full_name: "Alan Turing", email: "alan@example.test", image: null },
      },
      {
        id: 58,
        role: "editor" as const,
        user: { id: 10, full_name: "Linus Torvalds", email: "linus@example.test", image: null },
      },
      {
        id: 59,
        role: "editor" as const,
        user: { id: 11, full_name: "Margaret Hamilton", email: "margaret@example.test", image: null },
      },
    ];
    const screen = await render(
      <BoardTaskProperties
        unitId={1}
        boardId={4}
        task={{ ...task(8, "Assigned task", 56), assignee_ids: [56, 57, 58, 59, 55] }}
        members={extraMembers}
        canEdit
      />,
      { wrapper: Wrapper },
    );

    expect(await screen.findByText("+1")).toBeTruthy();
    await fireEvent.press(screen.getByLabelText("Select assignees"));
    expect(await screen.findByLabelText("Search people")).toBeTruthy();
    expect(screen.getAllByText("Assignees").length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText("Me")).toBeTruthy();

    await fireEvent.press(screen.getByLabelText("Assign Ada"));
    expect(await screen.findByText("People")).toBeTruthy();

    await fireEvent.changeText(screen.getByLabelText("Search people"), "Grace");
    expect(screen.getByLabelText("Assign Grace Hopper")).toBeTruthy();
    expect(screen.queryByLabelText("Assign Alan Turing")).toBeNull();

    await fireEvent.press(screen.getByLabelText("Clear search"));
    expect(await screen.findByLabelText("Assign Alan Turing")).toBeTruthy();
    await fireEvent.press(screen.getByText("Done"));
  });

  test("kanban DnD helpers compute drop targets, backend positions, and optimistic moves", () => {
    const t1 = { ...task(1, "First", 55), column: 1, position: 0 };
    const t2 = { ...task(2, "Second", 55), column: 1, position: 1 };
    const t3 = { ...task(3, "Third", 55), column: 2, position: 0 };
    const all = [t1, t2, t3];

    expect(computeBackendPosition(all, 1, 2, [t3], 1)).toBe(1);
    expect(computeBackendPosition(all, 1, 2, [t3], 0)).toBe(0);

    const moved = applyOptimisticMove(all, 1, 2, 1);
    expect(moved.find((t) => t.id === 1)).toMatchObject({
      column: 2,
      position: 1,
    });
    expect(moved.find((t) => t.id === 3)).toMatchObject({
      column: 2,
      position: 0,
    });

    const barDrop = computeDropTarget({
      localX: 150,
      localY: 20,
      draggedTaskId: 1,
      columns,
      visibleByColumn: { 1: [t1, t2], 2: [t3], 3: [], 4: [] },
      columnWidth: 280,
      columnGap: 12,
      horizontalPadding: 16,
      horizontalScrollX: 0,
      columnsAreaY: 60,
      listTopByColumn: { 1: 48, 2: 48 },
      colScrollY: {},
      cardLayouts: {},
      barRect: { y: 0, height: 48 },
      barScrollX: 0,
      barPillLayouts: {
        1: { x: 16, width: 80 },
        2: { x: 104, width: 110 },
      },
    });
    expect(barDrop).toEqual({ columnId: 2, slotIndex: 1, viaBar: true });

    const slotDrop = computeDropTarget({
      localX: 120,
      localY: 220,
      draggedTaskId: 1,
      columns,
      visibleByColumn: { 1: [t1, t2], 2: [t3], 3: [], 4: [] },
      columnWidth: 280,
      columnGap: 12,
      horizontalPadding: 16,
      horizontalScrollX: 0,
      columnsAreaY: 60,
      listTopByColumn: { 1: 48 },
      colScrollY: { 1: 0 },
      cardLayouts: {
        2: { columnId: 1, y: 12, height: 90 },
      },
      barRect: { y: 0, height: 48 },
      barScrollX: 0,
      barPillLayouts: {},
    });
    expect(slotDrop).toEqual({ columnId: 1, slotIndex: 1, viaBar: false });
  });

  test("kanban board renders column quick-jump bar and drag handles only for editors", async () => {
    const screen = await render(<BoardScreen />, { wrapper: Wrapper });
    expect(await screen.findByLabelText("Jump to To do")).toBeTruthy();
    expect(screen.getByLabelText("Jump to In progress")).toBeTruthy();
    expect(screen.getByLabelText("Drag My assigned task")).toBeTruthy();

    await fireEvent.press(screen.getByText("List"));
    expect(
      await screen.findByLabelText("Open task My assigned task"),
    ).toBeTruthy();
    expect(screen.queryByLabelText("Drag My assigned task")).toBeNull();
  });

  test("overview renders board health cards, active filter chips, and task cards", async () => {
    const base = request.getMockImplementation()!;
    request.mockImplementation(async (op, options) => {
      if (op.path.includes("overview/boards")) {
        return [{ board_id: 4, board_name: "Product delivery", open_tasks: 5, overdue: 1, blocked: 0 }];
      }
      if (op.path.includes("overview/tasks")) {
        return {
          results: [
            {
              id: 38,
              title: "Review release notes",
              board: { id: 4, name: "Product delivery" },
              column: { id: 3, name: "Review", color: "#f59e0b" },
              priority: { value: "high", label: "High" },
              assignees: [member.user],
              due_date: "2026-11-07",
              is_overdue: true,
            },
          ],
          next: null,
          previous: null,
          count: 1,
          counts: { all_open: 7, overdue: 2, blocked: 1, assigned_to_me: 3 },
        };
      }
      return base(op, options);
    });

    const screen = await render(<BoardsScreen />, { wrapper: Wrapper });
    await fireEvent.press(await screen.findByRole("tab", { name: /Tasks/ }));
    expect(await screen.findByLabelText("Open task Review release notes")).toBeTruthy();

    await fireEvent.press(screen.getByRole("tab", { name: /Boards/ }));
    await fireEvent.press(await screen.findByText("Summary"));
    const boardMatches = await screen.findAllByText("Product delivery");
    await fireEvent.press(boardMatches[0]);

    expect(
      await screen.findByLabelText("Remove Board: Product delivery"),
    ).toBeTruthy();
    await fireEvent.press(screen.getByLabelText("Remove Board: Product delivery"));
    expect(
      screen.queryByLabelText("Remove Board: Product delivery"),
    ).toBeNull();
  });

  test("overview replaces duplicate pills with Assigned to me toggle below search bar", async () => {
    const base = request.getMockImplementation()!;
    request.mockImplementation(async (op, options) => {
      if (op.path.includes("overview/tasks")) {
        return {
          results: [
            {
              id: 38,
              title: "Review release notes",
              board: { id: 4, name: "Product delivery" },
              column: { id: 3, name: "Review", color: "#f59e0b" },
              priority: { value: "high", label: "High" },
              assignees: [member.user],
              due_date: "2026-11-07",
              is_overdue: true,
            },
          ],
          next: null,
          previous: null,
          count: 1,
          counts: { all_open: 7, overdue: 2, blocked: 1, assigned_to_me: 3 },
        };
      }
      return base(op, options);
    });

    const screen = await render(<BoardsScreen />, { wrapper: Wrapper });
    await fireEvent.press(await screen.findByRole("tab", { name: /Tasks/ }));
    expect(await screen.findByLabelText("Open task Review release notes")).toBeTruthy();

    // Redundant Open filter pill below search is removed (KPI card still says "Open tasks").
    expect(screen.queryByText("Open")).toBeNull();

    const assignedToggle = screen.getByRole("switch", { name: "Assigned to me" });
    expect(assignedToggle.props.accessibilityState).toEqual({ checked: false });
    expect(screen.getByText("3")).toBeTruthy();

    await fireEvent.press(assignedToggle);
    await waitFor(() => {
      const calls = request.mock.calls.filter(([op]) =>
        op.path.includes("overview/tasks"),
      );
      const latest = calls[calls.length - 1];
      expect(latest[1]?.query?.tab).toBe("assigned_to_me");
    });

    await fireEvent.press(screen.getByRole("switch", { name: "Assigned to me" }));
    await waitFor(() => {
      const calls = request.mock.calls.filter(([op]) =>
        op.path.includes("overview/tasks"),
      );
      const latest = calls[calls.length - 1];
      expect(latest[1]?.query?.tab).toBe("all_open");
    });
  });

  test("task properties use 1-tap priority pills, duration presets, and collapsible end time", async () => {
    const base = request.getMockImplementation()!;
    request.mockImplementation(async (op, options) => {
      if (op.path.includes("time-entries")) return [];
      if (op.method === "PATCH") return { ...task(8, "Tracked task", 55), priority: "high" };
      return base(op, options);
    });

    const screen = await render(
      <BoardTaskProperties
        unitId={1}
        boardId={4}
        task={{ ...task(8, "Tracked task", 55), tracked_time: 60 }}
        members={[member]}
        canEdit
      />,
      { wrapper: Wrapper },
    );

    expect(await screen.findByText("60m logged")).toBeTruthy();
    expect(screen.queryByText("Unsaved")).toBeNull();

    await fireEvent.press(screen.getByLabelText("Priority High"));
    expect(await screen.findByText("Unsaved")).toBeTruthy();

    await fireEvent.press(screen.getByText("1h"));
    expect(screen.getByLabelText("Board task minutes").props.value).toBe("60");

    expect(screen.queryByLabelText("Work date")).toBeNull();
    await fireEvent.press(screen.getByText("+ Pick work date"));
    expect(await screen.findByLabelText("Work date")).toBeTruthy();
  });

  test("comments parse BlockNote JSON cleanly and provide an interactive emoji reaction bar", async () => {
    expect(
      formatCommentBody(
        JSON.stringify([
          {
            id: "1",
            type: "paragraph",
            content: [{ type: "text", text: "hi team" }],
          },
        ]),
      ),
    ).toBe("hi team");
    expect(
      formatCommentBody(JSON.stringify([{ id: "2", type: "paragraph", content: [] }])),
    ).toBe("");
    expect(formatCommentBody("Hey @[Ada](membership:55)")).toBe("Hey @Ada");

    const base = request.getMockImplementation()!;
    request.mockImplementation(async (op, options) => {
      if (op.path.endsWith("/mentionable-users/")) {
        return [{ id: 55, full_name: "Ada", email: "ada@example.test" }];
      }
      if (op.path.endsWith("/comments/")) {
        return {
          results: [
            {
              id: 41,
              task: 8,
              parent: null,
              is_reply: false,
              author: 7,
              author_detail: { id: 7, name: "Ada", email: "ada@example.test" },
              body: JSON.stringify([
                {
                  id: "p1",
                  type: "paragraph",
                  content: [{ type: "text", text: "hi" }],
                },
              ]),
              mentions: [],
              mentions_detail: [],
              reply_count: 0,
              replies: [],
              created_at: "2026-12-07T08:00:00Z",
              reactions: [
                { reaction: "like", count: 1, reacted_by_me: true, users: [] },
              ],
            },
          ],
          next: null,
          previous: null,
        };
      }
      if (op.path.endsWith("/reactions/")) {
        return { ok: true };
      }
      return base(op, options);
    });

    const screen = await render(
      <BoardTaskComments
        unitId={1}
        boardId={4}
        columnId={1}
        taskId={8}
        canEdit
        canManage
      />,
      { wrapper: Wrapper },
    );

    expect(await screen.findByText("hi")).toBeTruthy();
    expect(screen.queryByText(/paragraph/)).toBeNull();
    expect(screen.getByText(COMMENT_REACTION_META.like.emoji)).toBeTruthy();
    expect(screen.getByLabelText("Like 1")).toBeTruthy();

    await fireEvent.press(screen.getByLabelText("React to comment 41"));
    expect(
      await screen.findByLabelText("React Love to comment 41"),
    ).toBeTruthy();
    expect(screen.getByLabelText("React Celebrate to comment 41")).toBeTruthy();

    await fireEvent.press(screen.getByLabelText("React Love to comment 41"));
    await waitFor(() =>
      expect(
        request.mock.calls.some(
          ([op, options]) =>
            op.path.endsWith("/reactions/") &&
            (options?.body as { reaction?: string })?.reaction === "love",
        ),
      ).toBe(true),
    );
  });

  test("tapping Reply or Edit opens an inline composer inside the thread and submits parent_id", async () => {
    const base = request.getMockImplementation()!;
    request.mockImplementation(async (op, options) => {
      if (op.path.endsWith("/mentionable-users/")) {
        return [{ id: 55, full_name: "Ada", email: "ada@example.test" }];
      }
      if (op.method === "GET" && op.path.endsWith("/comments/")) {
        return {
          results: [
            {
              id: 41,
              task: 8,
              parent: null,
              is_reply: false,
              author: 7,
              author_detail: { id: 7, name: "Ada", email: "ada@example.test" },
              body: JSON.stringify([
                {
                  id: "p1",
                  type: "paragraph",
                  content: [{ type: "text", text: "Parent note" }],
                },
              ]),
              mentions: [],
              mentions_detail: [],
              reply_count: 1,
              replies: [
                {
                  id: 42,
                  task: 8,
                  parent: 41,
                  is_reply: true,
                  author: 8,
                  author_detail: { id: 8, name: "Grace", email: "grace@test" },
                  body: "Existing reply",
                  mentions: [],
                  mentions_detail: [],
                  reply_count: 0,
                  replies: [],
                  created_at: "2026-12-07T08:05:00Z",
                },
              ],
              created_at: "2026-12-07T08:00:00Z",
              reactions: [],
            },
          ],
          next: null,
          previous: null,
        };
      }
      if (op.method === "POST" && op.path.endsWith("/comments/")) {
        return { id: 43 };
      }
      return base(op, options);
    });

    const screen = await render(
      <BoardTaskComments
        unitId={1}
        boardId={4}
        columnId={1}
        taskId={8}
        canEdit
        canManage
      />,
      { wrapper: Wrapper },
    );

    expect(await screen.findByText("Parent note")).toBeTruthy();

    await fireEvent.press(screen.getByLabelText("Reply to comment 42"));
    expect(await screen.findByText("Reply to Ada")).toBeTruthy();
    const replyInput = screen.getByLabelText("Reply to board comment");
    await fireEvent.changeText(replyInput, "Got it @[Ada](membership:55)");
    await fireEvent.press(screen.getByRole("button", { name: "Reply" }));

    await waitFor(() =>
      expect(
        request.mock.calls.some(([op]) => op.method === "POST" && op.path.endsWith("/comments/")),
      ).toBe(true),
    );
    const postCall = request.mock.calls.find(
      ([op]) => op.method === "POST" && op.path.endsWith("/comments/"),
    )!;
    const form = postCall[1]?.body as FormData;
    expect(form.get("parent_id")).toBe("41");
    expect(form.get("body")).toBe("Got it @[Ada](membership:55)");
    expect(form.getAll("mentioned_ids")).toEqual(["55"]);
    expect(screen.queryByLabelText("Reply to board comment")).toBeNull();

    await fireEvent.press(screen.getByLabelText("Edit comment 41"));
    const editInput = await screen.findByLabelText("Edit board comment");
    expect(editInput.props.value).toBe("Parent note");
  });

  test("typing @ in board comment opens live mention suggestions and inserts token", async () => {
    const base = request.getMockImplementation()!;
    request.mockImplementation(async (op, options) => {
      if (op.path.includes("mentionable-users")) {
        return [
          { id: 7, full_name: "Ada Lovelace", email: "ada@example.test", image: null },
          { id: 8, full_name: "Grace Hopper", email: "grace@example.test", image: null },
        ];
      }
      if (op.method === "GET" && op.path.endsWith("/comments/")) {
        return { results: [], next: null, previous: null };
      }
      if (op.method === "POST" && op.path.endsWith("/comments/")) {
        return { id: 99 };
      }
      return base(op, options);
    });

    const screen = await render(
      <BoardTaskComments
        unitId={1}
        boardId={4}
        columnId={1}
        taskId={8}
        canEdit
        canManage
      />,
      { wrapper: Wrapper },
    );

    const input = await screen.findByLabelText("Board comment");
    await fireEvent.changeText(input, "@");

    expect(await screen.findByLabelText("Mention everyone")).toBeTruthy();
    expect(await screen.findByLabelText("Mention Ada Lovelace")).toBeTruthy();
    expect(await screen.findByLabelText("Mention Grace Hopper")).toBeTruthy();

    await fireEvent.changeText(input, "Please check @ada");
    expect(screen.queryByLabelText("Mention Grace Hopper")).toBeNull();
    expect(screen.getByLabelText("Mention Ada Lovelace")).toBeTruthy();

    await fireEvent.press(screen.getByLabelText("Mention Ada Lovelace"));
    expect(screen.getByLabelText("Board comment").props.value).toBe(
      "Please check @Ada Lovelace ",
    );
    expect(screen.getByLabelText("Remove mention Ada Lovelace")).toBeTruthy();
    expect(screen.queryByLabelText("Mention Ada Lovelace")).toBeNull();

    await fireEvent.press(screen.getByRole("button", { name: "Comment" }));
    await waitFor(() =>
      expect(
        request.mock.calls.some(
          ([op]) => op.method === "POST" && op.path.endsWith("/comments/"),
        ),
      ).toBe(true),
    );
    const postCall = request.mock.calls.find(
      ([op]) => op.method === "POST" && op.path.endsWith("/comments/"),
    )!;
    const form = postCall[1]?.body as FormData;
    expect(form.get("body")).toBe("Please check @[Ada Lovelace](membership:7)");
    expect(form.getAll("mentioned_ids")).toEqual(["7"]);
  });

  test("normalizeScopedBoardTags drops numeric-only legacy tag names while preserving ids and text tags", () => {
    expect(
      normalizeScopedBoardTags([
        { id: 101, tag: "46" },
        { id: 102, tag: " 51 " },
        { id: 46, tag: "Cucufyfug" },
        { id: 51, name: "Hxggx" },
        { id: 52, tag: "cucufyfug" },
        { id: 53, tag: 99 },
        "Djcuk",
        "123",
      ]),
    ).toEqual([
      { id: 46, name: "Cucufyfug", color: null },
      { id: 51, name: "Hxggx", color: null },
      { name: "Djcuk", color: undefined },
    ]);
  });

  test("sortBoardTasks supports manual, created, title, due (nulls last), and priority without mutating input", () => {
    const items: BoardTask[] = [
      {
        ...task(1, "Zebra", 55),
        position: 2,
        priority: "low",
        created_at: "2026-12-01T00:00:00Z",
        due_date: null,
      },
      {
        ...task(2, "alpha", 55),
        position: 0,
        priority: "urgent",
        created_at: "2026-12-03T00:00:00Z",
        due_date: "2026-12-20",
      },
      {
        ...task(3, "Middle", 55),
        position: 1,
        priority: "high",
        created_at: "2026-12-02T00:00:00Z",
        due_date: "2026-12-10",
      },
    ];
    const snapshot = items.map((t) => t.id);

    expect(sortBoardTasks(items, "position").map((t) => t.id)).toEqual([2, 3, 1]);
    expect(sortBoardTasks(items, "created_desc").map((t) => t.id)).toEqual([2, 3, 1]);
    expect(sortBoardTasks(items, "created_asc").map((t) => t.id)).toEqual([1, 3, 2]);
    expect(sortBoardTasks(items, "title_asc").map((t) => t.id)).toEqual([2, 3, 1]);
    expect(sortBoardTasks(items, "due_asc").map((t) => t.id)).toEqual([3, 2, 1]);
    expect(sortBoardTasks(items, "priority_desc").map((t) => t.id)).toEqual([2, 3, 1]);
    expect(items.map((t) => t.id)).toEqual(snapshot);
  });

  test("BoardsScreen overview Tasks tab lets users change server ordering", async () => {
    const screen = await render(<BoardsScreen />, { wrapper: Wrapper });
    await fireEvent.press(await screen.findByRole("tab", { name: /Tasks/ }));
    const sortTrigger = await screen.findByLabelText("Open task sort options");

    await waitFor(() =>
      expect(
        request.mock.calls.some(
          ([op, opts]) =>
            op.path.includes("overview/tasks") &&
            opts?.query?.ordering === "due_in_days",
        ),
      ).toBe(true),
    );

    await fireEvent.press(sortTrigger);
    await fireEvent.press(await screen.findByText("Latest due"));

    await waitFor(() =>
      expect(
        request.mock.calls.some(
          ([op, opts]) =>
            op.path.includes("overview/tasks") &&
            opts?.query?.ordering === "-due_in_days",
        ),
      ).toBe(true),
    );

    await fireEvent.press(screen.getByLabelText("Open task sort options"));
    await fireEvent.press(await screen.findByText("Longest in status"));

    await waitFor(() =>
      expect(
        request.mock.calls.some(
          ([op, opts]) =>
            op.path.includes("overview/tasks") &&
            opts?.query?.ordering === "-time_in_status",
        ),
      ).toBe(true),
    );
  });

  test("BoardScreen sorts tasks in List/Board views and pauses reorder when sorted", async () => {
    const base = request.getMockImplementation()!;
    request.mockImplementation(async (op, options) => {
      if (op.path.endsWith("/tasks/")) {
        return options?.path?.columnId === 1
          ? [
              { ...task(1, "Zebra task", 55), position: 0, priority: "low" },
              { ...task(2, "Alpha task", 55), position: 1, priority: "urgent" },
            ]
          : [];
      }
      return base(op, options);
    });

    const screen = await render(<BoardScreen />, { wrapper: Wrapper });
    await screen.findByLabelText("Open task Zebra task");
    await screen.findByLabelText("Open task Alpha task");

    await fireEvent.press(screen.getByLabelText("Open task sort options"));
    await fireEvent.press(await screen.findByText("Title (A → Z)"));

    expect(await screen.findByText(/reorder paused/)).toBeTruthy();

    await fireEvent.press(screen.getByLabelText("Actions for Alpha task"));
    expect(
      await screen.findByText(
        "Switch sort back to Manual order to move tasks up or down.",
      ),
    ).toBeTruthy();
    expect(screen.getByRole("button", { name: "Move up" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Move down" })).toBeDisabled();
  });
});
