import { afterEach, beforeEach, describe, expect, jest, test } from "@jest/globals";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render } from "@testing-library/react-native";
import { router } from "expo-router";
import type { PropsWithChildren } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";

import DashboardScreen from "@/app/(app)/home";
import AttentionScreen from "@/app/attention/index";
import type { ApiOperation } from "@/lib/api/client";
import type { ApiRequestClient } from "@/lib/api/pagination";
import {
  fetchUnitNeedsAttention,
  fetchUnitOverview,
  fetchUnitOverviewTasks,
  yesterdayIsoDate,
} from "@/lib/api/unit-overview";
import { useAuthStore } from "@/store/use-auth-store";

jest.mock("expo-router", () => ({
  router: {
    push: jest.fn(),
    replace: jest.fn(),
    back: jest.fn(),
  },
  useLocalSearchParams: () => ({}),
}));

const mockOverviewData = {
  business_unit: { id: 7, name: "Test SBU" },
  snapshot: {
    as_of: "2026-12-21",
    generated_at: "2026-12-21T10:00:00Z",
    products: 3,
    resources: 10,
    open_tasks: 25,
  },
  cards: {
    running_milestones: { total: 2, in_progress: 1, in_review: 1 },
    at_risk_milestones: { total: 2, at_risk: 1, blocked: 1 },
    overdue_tasks: { total: 5 },
    high_priority_not_started: { total: 1 },
    unestimated_open_tasks: { total: 3 },
    pending_approval: {
      hours: 12.5,
      entries: 4,
      work_from: "2026-12-14",
      work_to: "2026-12-20",
    },
  },
};

const mockDashboardState: { data: Record<string, unknown> } = {
  data: {
    total_active_projects: 3,
    total_projects: 4,
    total_active_unit_members: 14,
    total_running_sprints: 2,
    total_sprints: 5,
    tasks: {
      in_progress: 7,
      total: 24,
      done: 12,
      closed: 0,
      overdue: 21,
      completion_rate: 50,
      not_started: 5,
      by_priority: { urgent: 3 },
    },
    time: { logged_hours: 12.5, estimated_hours: 40 },
    recent_projects: [],
  },
};

const mockOverdueTasks = [
  {
    id: 101,
    title: "Fix payment timeout",
    product: { id: 10, title: "Checkout" },
    milestone: { id: 20, name: "M2 Launch", serial_number: "M02" },
    feature: { id: 30, name: "Sprint-4" },
    assignees: [{ id: 1, name: "Solyman", initials: "MS", color: "#000", image: null, role: "Head" }],
    status: { id: 2, name: "In Review", label: "In Review", color: "#f59e0b", category: 1 },
    is_blocked: false,
    is_completed: false,
    priority: "urgent",
    priority_label: "Urgent",
    estimated_hours: 4,
    target_hours: 4,
    actual_hours: 2,
    remaining_hours: 2,
    is_overdue: true,
    due_date: "2026-12-18",
    due_label: "3d overdue",
    is_due_today: false,
    days_overdue: 3,
  },
  {
    id: 102,
    title: "Backfill invoice records",
    product: { id: 11, title: "Billing" },
    milestone: { id: 21, name: "M3 Reconciliation", serial_number: null },
    feature: null,
    assignees: [],
    status: null,
    is_blocked: false,
    is_completed: false,
    priority: "high",
    priority_label: "High",
    estimated_hours: null,
    target_hours: null,
    actual_hours: 0,
    remaining_hours: null,
    is_overdue: true,
    due_date: "2026-12-19",
    due_label: "2d overdue",
    is_due_today: false,
    days_overdue: 2,
  },
];

const mockAlerts = [
  {
    type: "milestone_blocked" as const,
    severity: "critical" as const,
    issue: "API gateway credentials missing",
    project: { id: 10, title: "Checkout" },
    milestone: { id: 20, name: "M2 Launch", serial_number: "M02", end_date: "2026-12-22", open_tasks: 4 },
    delivery_impact: "Blocks QA release",
    action_owner: null,
    action_owner_label: "SBU Head",
    resolve_by: "2026-12-22",
    action: { label: "Open milestone" },
  },
  {
    type: "milestone_blocked" as const,
    severity: "critical" as const,
    issue: "Payment sandbox key expired",
    project: { id: 10, title: "Checkout" },
    milestone: { id: 20, name: "M2 Launch", serial_number: "M02", end_date: "2026-12-22", open_tasks: 4 },
    delivery_impact: "Blocks UAT verification",
    action_owner: null,
    action_owner_label: "SBU Head",
    resolve_by: "2026-12-22",
    action: { label: "Open milestone" },
  },
  {
    type: "time_pending_review" as const,
    severity: "warning" as const,
    issue: "12.5h awaiting approval",
    project: null,
    milestone: null,
    products: 2,
    hours: 12.5,
    delivery_impact: "Pending weekly sign-off",
    action_owner: null,
    action_owner_label: "PM",
    resolve_by: "2026-12-23",
    action: { label: "Review hours" },
  },
];

jest.mock("@/lib/api/hooks/use-business-units", () => ({
  useBusinessUnitDashboard: () => ({
    data: mockDashboardState.data,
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

jest.mock("@/lib/api/hooks/use-unit-overview", () => ({
  useUnitOverview: () => ({
    data: mockOverviewData,
    isLoading: false,
    isError: false,
    isRefetching: false,
    refetch: jest.fn(),
  }),
  useUnitOverviewTasks: (_unitId: number | undefined, query: Record<string, unknown>) => ({
    data: {
      pages: [
        {
          count: query.priority === "urgent" ? 1 : 2,
          page: 1,
          page_size: 20,
          next: null,
          previous: null,
          results: query.priority === "urgent" ? [mockOverdueTasks[0]] : mockOverdueTasks,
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
  useUnitNeedsAttention: () => ({
    data: {
      pages: [
        {
          count: mockAlerts.length,
          page: 1,
          page_size: 20,
          next: null,
          previous: null,
          results: mockAlerts,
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
    data: { open_tasks: 9, overdue_tasks: 1 },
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
        insets: { top: 0, left: 0, right: 0, bottom: 0 },
      }}
    >
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    </SafeAreaProvider>
  );
}

describe("Unit overview Attention flow", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useAuthStore.setState({
      selectedWorkspace: { id: "7", name: "Test SBU", initials: "TS" },
      email: "solyman@mediusware.test",
      access: "staff",
      user: { full_name: "Md Solyman Hossen" },
    });
    mockDashboardState.data = {
      ...mockDashboardState.data,
      tasks: {
        ...(mockDashboardState.data.tasks as Record<string, unknown>),
        by_priority: { urgent: 3 },
      },
    };
  });

  afterEach(async () => {
    await cleanup();
  });

  test("unit-overview API helpers unwrap envelopes, handle bare pages, and format yesterday", async () => {
    expect(yesterdayIsoDate(new Date(2026, 11, 21))).toBe("2026-12-20");

    const mockClient: ApiRequestClient = {
      request: jest.fn(async (op: ApiOperation) => {
        if (op.path === "/business-unit/{unitId}/overview/") {
          return { status: "ok", data: mockOverviewData };
        }
        if (op.path === "/business-unit/{unitId}/overview/needs-attention/") {
          return { count: 1, page: 1, page_size: 20, next: null, previous: null, results: mockAlerts };
        }
        return {
          status: "ok",
          data: { count: 2, page: 1, page_size: 20, next: null, previous: null, results: mockOverdueTasks },
        };
      }),
    };

    const overview = await fetchUnitOverview(7, { project_id: 10, empty: "" }, mockClient);
    expect(overview.cards.overdue_tasks.total).toBe(5);
    expect(mockClient.request).toHaveBeenCalledWith(
      expect.objectContaining({ path: "/business-unit/{unitId}/overview/" }),
      expect.objectContaining({ path: { unitId: 7 }, query: { project_id: 10 } }),
    );

    const attention = await fetchUnitNeedsAttention(7, { page: 1, page_size: 20 }, mockClient);
    expect(attention.results).toHaveLength(3);

    const tasks = await fetchUnitOverviewTasks(7, { priority: "urgent", page: 1 }, mockClient);
    expect(tasks.results[0]?.id).toBe(101);
  });

  test("Home Attention banner shows overview counts safely and navigates to /attention", async () => {
    mockDashboardState.data = {
      ...mockDashboardState.data,
      tasks: {
        ...(mockDashboardState.data.tasks as Record<string, unknown>),
        by_priority: undefined,
      },
    };

    const screen = await render(<DashboardScreen />, { wrapper: Wrapper });
    expect(screen.getByText("Attention")).toBeTruthy();
    expect(screen.getByText("5 overdue · 2 at risk")).toBeTruthy();

    await fireEvent.press(screen.getByText("Attention"));
    expect(router.push).toHaveBeenCalledWith({
      pathname: "/attention",
      params: { tab: "overdue" },
    });
  });

  test("AttentionScreen renders tabs, routes tasks safely, and routes alerts to milestone/hours", async () => {
    const screen = await render(<AttentionScreen />, { wrapper: Wrapper });
    expect(screen.getByRole("tab", { name: /Overdue.*2/ })).toBeTruthy();
    expect(screen.getByRole("tab", { name: /Urgent.*1/ })).toBeTruthy();
    expect(screen.getByRole("tab", { name: /Alerts.*3/ })).toBeTruthy();

    await fireEvent.press(screen.getByText("Fix payment timeout"));
    expect(router.push).toHaveBeenCalledWith({
      pathname: "/tasks/[taskId]",
      params: {
        taskId: "101",
        unitId: "7",
        projectId: "10",
        milestoneId: "20",
        sprintId: "30",
      },
    });

    await fireEvent.press(screen.getByText("Backfill invoice records"));
    expect(router.push).toHaveBeenCalledWith({
      pathname: "/milestones/[milestoneId]",
      params: {
        milestoneId: "21",
        unitId: "7",
        projectId: "11",
        title: "M3 Reconciliation",
      },
    });

    const errorSpy = jest.spyOn(console, "error").mockImplementation(() => {});
    try {
      await fireEvent.press(screen.getByRole("tab", { name: /Alerts.*3/ }));
      expect(screen.getByText("Payment sandbox key expired")).toBeTruthy();
      expect(errorSpy).not.toHaveBeenCalled();
    } finally {
      errorSpy.mockRestore();
    }
    await fireEvent.press(screen.getByText("API gateway credentials missing"));
    expect(router.push).toHaveBeenCalledWith({
      pathname: "/milestones/[milestoneId]",
      params: {
        milestoneId: "20",
        unitId: "7",
        projectId: "10",
        title: "M2 Launch",
      },
    });

    await fireEvent.press(screen.getByText("12.5h awaiting approval"));
    expect(router.push).toHaveBeenCalledWith({
      pathname: "/hours",
      params: { tab: "pending" },
    });
  });
});
