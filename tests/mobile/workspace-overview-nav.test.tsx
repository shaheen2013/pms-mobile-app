import { afterEach, beforeEach, describe, expect, jest, test } from "@jest/globals";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render } from "@testing-library/react-native";
import { router } from "expo-router";
import { SafeAreaProvider } from "react-native-safe-area-context";
import type { PropsWithChildren } from "react";

import DashboardScreen from "@/app/(app)/home";
import WorkspaceSprintsScreen from "@/app/sprints/index";
import WorkspaceTasksScreen from "@/app/tasks/index";
import { useAuthStore } from "@/store/use-auth-store";

jest.mock("expo-router", () => ({
  router: {
    push: jest.fn(),
    replace: jest.fn(),
    back: jest.fn(),
  },
  useLocalSearchParams: () => ({}),
}));

const mockDashboard = {
  total_active_projects: 1,
  total_projects: 3,
  total_active_unit_members: 14,
  total_running_sprints: 6,
  total_sprints: 18,
  tasks: {
    in_progress: 27,
    total: 154,
    done: 20,
    closed: 0,
    overdue: 21,
    completion_rate: 13,
    not_started: 107,
    by_priority: { urgent: 6 },
  },
  time: { logged_hours: 12.5, estimated_hours: 40 },
  recent_projects: [],
};

const mockWorkspaceSprints = [
  {
    sprint: {
      id: 501,
      name: "Sprint 9 — Payments",
      start_date: "2026-12-15",
      end_date: "2026-12-28",
      is_active: true,
      progress_percent: 45,
      total_task_count: 11,
      complete_task_count: 5,
      status: "in_progress",
    },
    project: { id: 10, title: "Checkout", active: true },
    milestone: { id: 20, name: "M2 Launch", serial_number: "M02" },
    category: "running" as const,
    isRunning: true,
  },
  {
    sprint: {
      id: 502,
      name: "Sprint 4 — Onboarding",
      start_date: "2026-11-01",
      end_date: "2026-11-15",
      is_active: false,
      progress_percent: 100,
      total_task_count: 8,
      complete_task_count: 8,
      status: "done",
    },
    project: { id: 11, title: "Billing", active: false },
    milestone: { id: 21, name: "M1 Setup", serial_number: null },
    category: "done" as const,
    isRunning: false,
  },
];

const mockWorkspaceTasks = [
  {
    id: 201,
    title: "Refactor checkout webhook",
    product: { id: 10, title: "Checkout" },
    milestone: { id: 20, name: "M2 Launch", serial_number: "M02" },
    feature: { id: 501, name: "Sprint 9" },
    assignees: [{ id: 1, name: "Solyman", initials: "MS", color: "#000", image: null, role: "Head" }],
    status: { id: 2, name: "In Progress", label: "In Progress", color: "#2563eb", category: 1 },
    is_blocked: false,
    is_completed: false,
    priority: "high",
    priority_label: "High",
    estimated_hours: 4,
    target_hours: 4,
    actual_hours: 2,
    remaining_hours: 2,
    is_overdue: false,
    due_date: "2026-12-25",
    due_label: "In 4d",
    is_due_today: false,
    days_overdue: 0,
  },
  {
    id: 202,
    title: "Audit invoice exports",
    product: { id: 11, title: "Billing" },
    milestone: { id: 21, name: "M1 Setup", serial_number: null },
    feature: null,
    assignees: [],
    status: { id: 4, name: "Done", label: "Done", color: "#16a34a", category: 3 },
    is_blocked: false,
    is_completed: true,
    priority: "normal",
    priority_label: "Normal",
    estimated_hours: null,
    target_hours: null,
    actual_hours: 1,
    remaining_hours: null,
    is_overdue: false,
    due_date: null,
    due_label: null,
    is_due_today: false,
    days_overdue: 0,
  },
];
mockWorkspaceTasks.push({
  ...mockWorkspaceTasks[0]!,
  id: 203,
  title: "Review payment retries",
  status: { id: 3, name: "In Review", label: "In Review", color: "#f59e0b", category: 2 },
});

/** Filters like the API: comma-separated milestone status categories. */
const mockInProgressRows = (query: Record<string, unknown>) =>
  mockWorkspaceTasks.filter((task) =>
    String(query.category).split(",").includes(String(task.status.category)),
  );

jest.mock("@/lib/api/hooks/use-business-units", () => ({
  useBusinessUnitDashboard: () => ({
    data: mockDashboard,
    isLoading: false,
    isError: false,
    isRefetching: false,
    refetch: jest.fn(),
  }),
  useBusinessUnitProjects: () => ({
    data: [],
    isLoading: false,
    isRefetching: false,
    refetch: jest.fn(),
  }),
  useCurrentEmployee: () => ({
    data: {
      full_name: "Md Solyman Hossen",
      designation: "SBU Head",
      email: "solyman@mediusware.test",
    },
  }),
}));

jest.mock("@/lib/api/hooks/use-workspace-sprints", () => ({
  useWorkspaceSprints: () => ({
    data: mockWorkspaceSprints,
    isLoading: false,
    isError: false,
    error: null,
    isRefetching: false,
    refetch: jest.fn(),
  }),
}));

jest.mock("@/lib/api/hooks/use-unit-overview", () => ({
  useUnitOverview: () => ({
    data: undefined,
    isLoading: false,
    isError: false,
    isRefetching: false,
    refetch: jest.fn(),
  }),
  useUnitOverviewTasks: (_unitId: number | undefined, query: Record<string, unknown>) => ({
    data: {
      pages: [
        {
          count: query.category ? mockInProgressRows(query).length : 3,
          page: 1,
          page_size: 20,
          next: null,
          previous: null,
          results: query.category ? mockInProgressRows(query) : mockWorkspaceTasks,
        },
      ],
    },
    isLoading: false,
    isError: false,
    error: null,
    isRefetching: false,
    hasNextPage: false,
    isFetchingNextPage: false,
    fetchNextPage: jest.fn(),
    refetch: jest.fn(),
  }),
}));

jest.mock("@/lib/api/hooks/use-boards-blockers", () => ({
  useBoards: () => ({
    data: [],
    isLoading: false,
    isRefetching: false,
    refetch: jest.fn(),
  }),
  useBoardsOverviewStats: () => ({
    data: { open_tasks: 115, overdue_tasks: 1 },
    isRefetching: false,
    refetch: jest.fn(),
  }),
}));

jest.mock("@/lib/api/hooks/use-pms", () => ({
  useMyTasks: () => ({
    data: { pages: [] },
    isLoading: false,
    isRefetching: false,
    refetch: jest.fn(),
  }),
}));

jest.mock("@/lib/api/hooks/use-permissions", () => ({
  useUnitPermissions: () => ({
    roleName: "SBU Head",
    isSuperuser: false,
  }),
}));

jest.mock("@/features/dashboard/components/workspace-switcher", () => ({
  WorkspaceSwitcher: () => null,
}));

function Wrapper({ children }: PropsWithChildren) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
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

describe("Workspace Overview card navigation and screens", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useAuthStore.setState({
      selectedWorkspace: { id: "7", name: "Test SBU", initials: "TS" },
      email: "solyman@mediusware.test",
      access: "staff",
      user: { full_name: "Md Solyman Hossen" },
    });
  });

  afterEach(async () => {
    await cleanup();
  });

  test("Home In Progress and Running Sprints cards navigate to workspace-scoped screens", async () => {
    const screen = await render(<DashboardScreen />, { wrapper: Wrapper });

    await fireEvent.press(screen.getByLabelText("Open in progress workspace tasks"));
    expect(router.push).toHaveBeenCalledWith({
      pathname: "/tasks",
      params: { tab: "in_progress" },
    });

    await fireEvent.press(screen.getByLabelText("Open running sprints"));
    expect(router.push).toHaveBeenCalledWith({
      pathname: "/sprints",
      params: { tab: "running" },
    });
  });

  test("WorkspaceSprintsScreen lists running/all sprints and opens milestone with sprintId", async () => {
    const screen = await render(<WorkspaceSprintsScreen />, { wrapper: Wrapper });
    expect(screen.getAllByText("Running").length).toBeGreaterThan(0);
    expect(screen.getByText("All")).toBeTruthy();
    expect(screen.getAllByText("1").length).toBeGreaterThan(0);
    expect(screen.getByText("2")).toBeTruthy();

    await fireEvent.press(screen.getByText("Sprint 9 — Payments"));
    expect(router.push).toHaveBeenCalledWith({
      pathname: "/milestones/[milestoneId]",
      params: {
        milestoneId: "20",
        unitId: "7",
        projectId: "10",
        sprintId: "501",
        title: "M2 Launch",
      },
    });

    await fireEvent.press(screen.getByText("All"));
    expect(screen.getByText("Sprint 4 — Onboarding")).toBeTruthy();
  });

  test("WorkspaceTasksScreen lists in-progress/all tasks and navigates safely", async () => {
    const screen = await render(<WorkspaceTasksScreen />, { wrapper: Wrapper });
    expect(screen.getAllByText("In Progress").length).toBeGreaterThan(0);
    expect(screen.getByText("All")).toBeTruthy();
    expect(screen.getByText("2")).toBeTruthy();
    expect(screen.getByText("3")).toBeTruthy();
    // In review counts as in progress on the dashboard, so it is listed too.
    expect(screen.getByText("Review payment retries")).toBeTruthy();
    expect(screen.queryByText("Audit invoice exports")).toBeNull();

    await fireEvent.press(screen.getByText("Refactor checkout webhook"));
    expect(router.push).toHaveBeenCalledWith({
      pathname: "/tasks/[taskId]",
      params: {
        taskId: "201",
        unitId: "7",
        projectId: "10",
        milestoneId: "20",
        sprintId: "501",
      },
    });

    await fireEvent.press(screen.getByText("All"));
    await fireEvent.press(screen.getByText("Audit invoice exports"));
    expect(router.push).toHaveBeenCalledWith({
      pathname: "/milestones/[milestoneId]",
      params: {
        milestoneId: "21",
        unitId: "7",
        projectId: "11",
        title: "M1 Setup",
      },
    });
  });
});
