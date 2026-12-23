import { afterEach, beforeEach, describe, expect, jest, test } from "@jest/globals";
import { cleanup, fireEvent, render } from "@testing-library/react-native";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { SafeAreaProvider } from "react-native-safe-area-context";
import type { PropsWithChildren } from "react";
import MyWorkScreen from "@/app/(app)/my-work";
import { apiClient } from "@/lib/api/authenticated-client";
import type { MyTask } from "@/lib/api/types";

jest.mock("expo-router", () => ({
  router: { push: jest.fn(), setParams: jest.fn() },
  useLocalSearchParams: () => ({}),
}));
jest.mock("@/lib/api/authenticated-client", () => ({
  apiClient: { request: jest.fn() },
  bindApiClientAuth: jest.fn(),
  cancelAuthenticatedRequests: jest.fn(),
}));
jest.mock("@/hooks/use-infinite-scroll", () => ({
  useInfiniteScroll: () => ({ scrollViewProps: {} }),
}));
jest.mock("@/features/dashboard/components/create-task-dialog", () => ({
  CreateTaskDialog: () => null,
}));
jest.mock("@/components/ui/api-feedback", () => ({
  LoadMore: () => null,
}));

const request = jest.mocked(apiClient.request);
let client: QueryClient;

function Wrapper({ children }: PropsWithChildren) {
  return (
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 390, height: 844 },
        insets: { top: 0, right: 0, bottom: 0, left: 0 },
      }}
    >
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    </SafeAreaProvider>
  );
}

function dateKey(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

function makeTask(
  id: number,
  title: string,
  overrides: Partial<MyTask> = {},
): MyTask {
  return {
    id,
    title,
    description: "",
    status: 1,
    status_name: "In Progress",
    status_color: "#2563eb",
    sprint_status_name: "In Progress",
    sprint_status_color: "#2563eb",
    original_status: 1,
    original_status_name: "In Progress",
    original_status_color: "#2563eb",
    sprint: 2,
    sprint_name: "Sprint 8",
    parent: null,
    parent_name: null,
    priority: "normal",
    estimated_time: null,
    subtasks_estimated_time: null,
    total_working_time: null,
    subtask_total_working_time: null,
    start_date: null,
    due_date: null,
    position: id,
    created_by: null,
    assignees: [],
    watchers: [],
    tags: [],
    subtasks: [],
    unit_id: 1,
    project_id: 3,
    milestone_id: 4,
    ...overrides,
  };
}

async function renderWithTasks(tasks: MyTask[]) {
  request.mockResolvedValue({
    results: tasks,
    next: null,
    previous: null,
  });
  return render(<MyWorkScreen />, { wrapper: Wrapper });
}

describe("My Work task list", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    client = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: Infinity } },
    });
  });

  afterEach(async () => {
    await cleanup();
    client.clear();
  });

  test("groups tasks by due date and keeps completed tasks collapsed", async () => {
    const today = new Date();
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);
    const threeDaysAgo = new Date(today);
    threeDaysAgo.setDate(threeDaysAgo.getDate() - 3);
    const view = await renderWithTasks([
      makeTask(1, "Overdue task", {
        due_date: dateKey(threeDaysAgo),
        checklist_progress: { completed: 1, total: 4 },
        comment_count: 2,
      }),
      makeTask(2, "Today's task", { due_date: dateKey(today) }),
      makeTask(3, "Completed task", {
        status_name: "Done",
        due_date: dateKey(yesterday),
      }),
    ]);

    expect(await view.findByText("Overdue")).toBeTruthy();
    expect(view.getByText("3d overdue")).toBeTruthy();
    expect(view.getAllByText("Today").length).toBeGreaterThan(0);
    expect(view.getByText("1/4")).toBeTruthy();
    expect(view.getAllByText("2").length).toBeGreaterThan(0);
    expect(view.getAllByText("Completed").length).toBeGreaterThan(0);
    expect(view.queryByText("Completed task")).toBeNull();

    await fireEvent.press(view.getByRole("button", { name: /Completed/ }));
    expect(view.getByText("Completed task")).toBeTruthy();
  });

  test("search filters tasks and the priority control filters by selected priority", async () => {
    const view = await renderWithTasks([
      makeTask(1, "Wireframes", { priority: "high" }),
      makeTask(2, "API documentation", { priority: "normal" }),
    ]);

    await view.findByText("Wireframes");
    await fireEvent.changeText(view.getByLabelText("Search my tasks"), "wire");
    expect(view.getByText("Wireframes")).toBeTruthy();
    expect(view.queryByText("API documentation")).toBeNull();

    await fireEvent.changeText(view.getByLabelText("Search my tasks"), "");
    await fireEvent.press(view.getByLabelText("Toggle priority filters"));
    await fireEvent.press(view.getByLabelText("Filter priority High"));
    expect(view.getByText("Wireframes")).toBeTruthy();
    expect(view.queryByText("API documentation")).toBeNull();
  });
});
