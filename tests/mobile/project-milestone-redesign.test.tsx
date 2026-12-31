import {
  afterEach,
  beforeEach,
  describe,
  expect,
  jest,
  test,
} from "@jest/globals";
import { PortalHost } from "@rn-primitives/portal";
import {
  QueryClient,
  QueryClientProvider,
  notifyManager,
} from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  render,
  waitFor,
} from "@testing-library/react-native";
import type { PropsWithChildren } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";

import MilestoneSprintsScreen from "@/app/milestones/[milestoneId]";
import { getMilestoneStatusInfo } from "@/features/milestones/project-ui-helpers";
import ProjectDetailScreen from "@/app/projects/[projectId]";
import { apiClient } from "@/lib/api/authenticated-client";
import { useAuthStore } from "@/store/use-auth-store";

jest.mock("@/lib/api/authenticated-client", () => ({
  apiClient: { request: jest.fn() },
  bindApiClientAuth: jest.fn(),
  cancelAuthenticatedRequests: jest.fn(),
}));

let mockParams: Record<string, string> = {};
jest.mock("expo-router", () => ({
  router: { push: jest.fn(), back: jest.fn(), setParams: jest.fn() },
  useFocusEffect: jest.fn(),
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
      <QueryClientProvider client={client}>
        {children}
        <PortalHost />
      </QueryClientProvider>
    </SafeAreaProvider>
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
    selectedWorkspace: { id: "1", name: "Test SBU", initials: "TS" },
  });
});

afterEach(async () => {
  await cleanup();
  client.clear();
});

describe("getMilestoneStatusInfo", () => {
  test.each([
    ["planned", "Planned", true],
    ["in_progress", "In Progress", true],
    ["in_review", "In Review", true],
    ["on_hold", "On Hold", true],
    ["completed", "Completed", false],
    ["cancelled", "Cancelled", false],
    ["", "No status", true],
  ])("past-due %s shows %s", (status, label, isOverdue) => {
    expect(
      getMilestoneStatusInfo({ status, end_date: "2020-01-01", pct: 40 }),
    ).toMatchObject({ label, isOverdue });
  });

  test("progress does not change the stored status", () => {
    expect(
      getMilestoneStatusInfo({
        status: "in_progress",
        end_date: "2099-01-01",
        pct: 100,
      }),
    ).toMatchObject({ label: "In Progress", isOverdue: false });
  });
});

describe("ProjectDetailScreen & MilestoneSprintsScreen redesign", () => {
  test("ProjectDetailScreen renders KPI cards, milestones, Knowledge tab, and Tools tab", async () => {
    mockParams = { projectId: "10" };
    request.mockImplementation(async (op) => {
      if (op.path === "/business-unit/{unitId}/memberships/permission/") {
        return { is_active: true, is_superuser: true, role: null };
      }
      if (op.path === "/business-unit/{unitId}/projects/{projectId}/dashboard/") {
        return {
          data: {
            project: {
              id: 10,
              title: "PG - Internal",
              active: true,
              created_at: "2026-01-01T00:00:00Z",
            },
            milestones: { total: 9, active: 4, overdue: 5, items: [] },
            sprints: { total: 16, active: 8, running: 4 },
            tasks: { total: 40, done: 20, completion_rate: 50 },
          },
        };
      }
      if (op.path === "/pms/{unitId}/projects/{projectId}/milestones/") {
        return {
          results: [
            {
              id: 101,
              project: { id: 10, title: "PG - Internal", slug: "pg", active: true },
              name: "Launch PMS",
              description: "Public launch",
              start_date: "2026-11-01",
              end_date: "2026-12-08",
              is_active: true,
              status: "in_progress",
              order: 1,
              estimated_hours: "2400",
              total_task_count: 15,
              completed_task_count: 6,
              progress_percent: 40,
              logged_hours: 10,
              hours_left: "30",
              total_sprint_count: 5,
              active_sprint_count: 2,
              blocker_count: 0,
              health: "warning",
              sprints: [],
            },
            {
              id: 102,
              project: { id: 10, title: "PG - Internal", slug: "pg", active: true },
              name: "Milestone-1",
              description: "First delivery milestone",
              start_date: "2026-12-01",
              end_date: "2099-12-28",
              is_active: true,
              status: "in_progress",
              order: 2,
              estimated_hours: "2400",
              total_task_count: 24,
              completed_task_count: 14,
              progress_percent: 58,
              logged_hours: 12,
              hours_left: "20",
              total_sprint_count: 6,
              active_sprint_count: 1,
              blocker_count: 0,
              health: "good",
              sprints: [],
            },
          ],
          next: null,
        };
      }
      if (op.path === "/pms/favorites/") {
        return { results: [], next: null };
      }
      if (op.path === "/pms/{unitId}/projects/{projectId}/project-briefs/") {
        return {
          results: [{ id: 28, title: "Brief #28", content: "Core architecture" }],
          next: null,
        };
      }
      if (op.path === "/pms/{unitId}/projects/{projectId}/discovery-logs/") {
        return {
          results: [{ id: 32, title: "Discovery #32", findings: "User interviews" }],
          next: null,
        };
      }
      if (op.path === "/pms/{unitId}/projects/{projectId}/competitors/") {
        return { results: [], next: null };
      }
      if (op.path === "/pms/{unitId}/projects/{projectId}/documents/") {
        return {
          results: [{ id: 7, document_title: "cover_v3.pdf", file: "cover_v3.pdf" }],
          next: null,
        };
      }
      if (op.path === "/pms/{unitId}/projects/{projectId}/pms-meetings/") {
        return {
          results: [
            {
              id: 5,
              title: "Sprint review",
              date: "2026-12-17",
              duration_minutes: 30,
              summary: "Reviewed Launch PMS sync",
              key_points: [{ id: 1, topic: "Sync", key_point: "Ship", importance_score: 5 }],
            },
          ],
          next: null,
        };
      }
      if (op.path === "/business-unit/{unitId}/activity-logs/") {
        return {
          results: [
            {
              id: 9,
              action: "updated",
              display_text: "Sprint 5 marked done",
              title: "Sprint 5 marked done",
              actor_detail: { id: 1, name: "Riyad Ahmed" },
              created_at: new Date().toISOString(),
            },
          ],
          next: null,
        };
      }
      throw new Error(`Unexpected path ${op.path}`);
    });

    const screen = await render(<ProjectDetailScreen />, { wrapper: Wrapper });
    await screen.findByText("PG - Internal");
    expect(screen.getByText("Test SBU")).toBeTruthy();
    // Counted from the listed milestones, not the dashboard's own number.
    await screen.findByText("1 overdue");
    // Past its end date but still in progress: keeps its stored status.
    expect(screen.getAllByText("In Progress")).toHaveLength(2);
    expect(screen.getByText(/^Dec 8 · \d+d overdue$/)).toBeTruthy();
    expect(screen.getByText("4 running")).toBeTruthy();
    expect(screen.getByText("Launch PMS")).toBeTruthy();
    expect(screen.getByText("Milestone-1")).toBeTruthy();
    expect(screen.getByText("5 sprints")).toBeTruthy();
    expect(screen.getByText("6 sprints")).toBeTruthy();

    // Switch to Knowledge tab
    await fireEvent.press(screen.getByText("Knowledge"));
    await screen.findByText("Product Briefs");
    expect(screen.getByText("Brief #28")).toBeTruthy();
    expect(screen.getByText("Discovery #32")).toBeTruthy();
    expect(screen.getByText("cover_v3.pdf")).toBeTruthy();

    // Open Project Tools sheet from header icon button
    await fireEvent.press(screen.getByLabelText("Product tools"));
    await screen.findByText("Product Meetings & AI Summaries");
    await screen.findByText("Sprint review");
    await screen.findByText("Product Activity Logs");
    await screen.findByText("Sprint 5 marked done");
  });

  test("MilestoneSprintsScreen supports Choose Sprint sheet, Jump to current, and Move Task sheet", async () => {
    mockParams = {
      unitId: "1",
      projectId: "10",
      milestoneId: "101",
      title: "Launch PMS",
    };

    request.mockImplementation(async (op, options) => {
      if (op.path === "/business-unit/{unitId}/memberships/permission/") {
        return { is_active: true, is_superuser: true, role: null };
      }
      if (op.path === "/pms/favorites/") {
        return { results: [], next: null };
      }
      if (op.path === "/pms/{unitId}/projects/{projectId}/milestones/") {
        return {
          results: [
            {
              id: 101,
              project: { id: 10, title: "PG - Internal", slug: "pg", active: true },
              name: "Launch PMS",
              description: "Public launch",
              start_date: "2026-11-01",
              end_date: "2099-12-28",
              is_active: true,
              status: "in_progress",
              order: 1,
              estimated_hours: "2400",
              total_task_count: 15,
              completed_task_count: 8,
              progress_percent: 58,
              logged_hours: 10,
              hours_left: "20",
              total_sprint_count: 2,
              active_sprint_count: 1,
              blocker_count: 0,
              health: "good",
            },
          ],
          next: null,
        };
      }
      if (
        op.path ===
        "/pms/{unitId}/projects/{projectId}/milestones/{milestoneId}/sprints/"
      ) {
        return {
          results: [
            {
              id: 776,
              name: "Sprint 776",
              start_date: "2025-03-01",
              end_date: "2025-03-14",
              is_active: false,
              order: 1,
              estimated_hours: "1200",
              status: "done",
              worked_hours: 20,
              hours_left: "0",
              complete_task_count: 12,
              total_task_count: 12,
              progress_percent: 100,
              health: "good",
              health_type: "done",
              blocker_count: 0,
            },
            {
              id: 1043,
              name: "Sprint 1,043",
              start_date: "2099-12-08",
              end_date: "2099-12-21",
              is_active: true,
              order: 2,
              estimated_hours: "1200",
              status: "in_progress",
              worked_hours: 10,
              hours_left: "10",
              complete_task_count: 8,
              total_task_count: 13,
              progress_percent: 62,
              health: "good",
              health_type: "active",
              blocker_count: 0,
            },
          ],
          next: null,
        };
      }
      if (op.path.endsWith("/milestone-status/")) {
        return [];
      }
      if (op.path.endsWith("/statuses/")) {
        return [
          { id: 1, name: "Backlog", label: null, position: 1, color: "#475569", category: 0, category_label: "Not started", tasks: [] },
          { id: 2, name: "Todo", label: null, position: 2, color: "#1976F3", category: 1, category_label: "Active", tasks: [] },
          { id: 3, name: "Done", label: null, position: 3, color: "#16A34A", category: 2, category_label: "Done", tasks: [] },
        ];
      }
      if (op.path.endsWith("/tasks/")) {
        return [
          {
            id: 501,
            title: "Fix sync bug",
            description: "",
            status: 2,
            status_name: "Todo",
            status_color: "#1976F3",
            sprint_status_name: "Todo",
            sprint_status_color: "#1976F3",
            original_status: 2,
            original_status_name: "Todo",
            original_status_color: "#1976F3",
            sprint: Number((options?.path as { sprintId?: number })?.sprintId ?? 1043),
            sprint_name: "Sprint 1,043",
            parent: null,
            parent_name: null,
            priority: "high",
            estimated_time: null,
            subtasks_estimated_time: null,
            total_working_time: null,
            subtask_total_working_time: null,
            start_date: null,
            due_date: "2026-12-19",
            position: 1,
            created_by: null,
            assignees: [{ id: 1, project_member_id: 1, name: "Mahi Khan", image: null, designation: "Dev" }],
            watchers: [],
            tags: [],
            subtasks: [],
          },
        ];
      }
      if (op.method === "PATCH" && op.path.endsWith("/tasks/{taskId}/")) {
        return { id: 501, status: (options?.body as { status: number }).status };
      }
      throw new Error(`Unexpected path ${op.path}`);
    });

    const screen = await render(<MilestoneSprintsScreen />, { wrapper: Wrapper });
    await screen.findByText("All sprints");
    await screen.findByText("Fix sync bug");
    expect(screen.getByText("High")).toBeTruthy();
    expect(screen.getByText("MK")).toBeTruthy();
    expect(screen.getByText("Dec 19")).toBeTruthy();

    // Open Choose sprint sheet and switch to Sprint 776
    await fireEvent.press(
      screen.getByLabelText("Change sprint, currently All sprints"),
    );
    await screen.findByText("2 total");
    await fireEvent.press(screen.getByText("Sprint 776"));

    // Jump to current pill should appear
    await screen.findByText("Jump to current: Sprint 1,043");

    // Open Move task sheet and move task to Done
    await fireEvent.press(screen.getByLabelText("Change status for Fix sync bug"));
    await screen.findByText("Move task");
    await fireEvent.press(screen.getByLabelText("Move task to Done"));

    await waitFor(() => {
      expect(request).toHaveBeenCalledWith(
        expect.objectContaining({
          method: "PATCH",
          path: "/pms/{unitId}/projects/{projectId}/milestones/{milestoneId}/sprints/{sprintId}/tasks/{taskId}/",
        }),
        expect.objectContaining({
          body: { status: 3 },
        }),
      );
    });
  });
});
