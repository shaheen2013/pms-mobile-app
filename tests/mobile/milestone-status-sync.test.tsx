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

import MyWorkScreen from "@/app/(app)/my-work";
import MilestoneSprintsScreen from "@/app/milestones/[milestoneId]";
import TaskDetailScreen from "@/app/tasks/[taskId]";
import { CreateTaskDialog } from "@/features/dashboard/components/create-task-dialog";
import { apiClient } from "@/lib/api/authenticated-client";
import type { MilestoneStatusCategoryGroup, SprintTask } from "@/lib/api/types";
import {
  filterPickerStatuses,
  flattenMilestoneTaskStatuses,
  resolveTaskStatus,
  shownMilestoneStatuses,
  toSprintStatus,
} from "@/lib/milestone-status";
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

jest.mock("@/hooks/use-infinite-scroll", () => ({
  ScrollLoadMoreProvider: ({ children }: PropsWithChildren) => children,
  useInfiniteScroll: () => ({
    scrollViewProps: {},
    handleScroll: jest.fn(),
  }),
  useScrollLoadMoreContainer: () => ({
    register: jest.fn(),
    handleScroll: jest.fn(),
  }),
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
        <PortalHost name="create-task-dialog" />
        <PortalHost />
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}

const NORDISK_MILESTONE_STATUS_GROUPS: MilestoneStatusCategoryGroup[] = [
  {
    category: 0,
    category_label: "TO DO",
    statuses: [
      {
        id: 101,
        milestone: 202,
        name: "TODO",
        label: null,
        color: "#64748b",
        position: 1,
        category: 0,
        category_label: "TO DO",
        is_default: true,
        is_archived: false,
        task_count: 1,
      },
    ],
  },
  {
    category: 1,
    category_label: "IN PROGRESS",
    statuses: [
      {
        id: 102,
        milestone: 202,
        name: "IN PROGRESS",
        label: null,
        color: "#2563eb",
        position: 2,
        category: 1,
        category_label: "IN PROGRESS",
        is_default: false,
        is_archived: false,
        task_count: 0,
      },
    ],
  },
  {
    category: 2,
    category_label: "IN REVIEW",
    statuses: [
      {
        id: 103,
        milestone: 202,
        name: "IN REVIEW",
        label: null,
        color: "#d97706",
        position: 3,
        category: 2,
        category_label: "IN REVIEW",
        is_default: false,
        is_archived: false,
        task_count: 4,
      },
    ],
  },
  {
    category: 3,
    category_label: "DONE",
    statuses: [
      {
        id: 104,
        milestone: 202,
        name: "DONE",
        label: null,
        color: "#16a34a",
        position: 4,
        category: 3,
        category_label: "DONE",
        is_default: false,
        is_archived: false,
        task_count: 0,
      },
    ],
  },
  {
    category: 4,
    category_label: "OTHERS",
    statuses: [
      {
        id: 105,
        milestone: 202,
        name: "COMPLETED",
        label: null,
        color: "#475569",
        position: 5,
        category: 4,
        category_label: "OTHERS",
        is_default: false,
        is_archived: false,
        task_count: 0,
      },
    ],
  },
  {
    category: 7,
    category_label: "INVOICED",
    statuses: [
      {
        id: 108,
        milestone: 202,
        name: "INVOICED",
        label: null,
        color: "#3730a3",
        position: 6,
        category: 7,
        category_label: "INVOICED",
        is_default: false,
        is_archived: false,
        task_count: 0,
      },
    ],
  },
];

function makeNordiskTask(
  id: number,
  title: string,
  milestoneStatus?: number | null,
): SprintTask {
  return {
    id,
    title,
    description: "",
    // Legacy sprint status remains "todo" even after tasks move on web.
    status: 11,
    status_name: "todo",
    status_color: "#2563eb",
    sprint_status_name: "todo",
    sprint_status_color: "#2563eb",
    original_status: 11,
    original_status_name: "todo",
    original_status_color: "#2563eb",
    ...(milestoneStatus !== undefined
      ? { milestone_status: milestoneStatus }
      : {}),
    sprint: 303,
    sprint_name: "Staging Email Verification",
    parent: null,
    parent_name: null,
    priority: "normal",
    estimated_time: 240,
    subtasks_estimated_time: null,
    total_working_time: 120,
    subtask_total_working_time: null,
    start_date: null,
    due_date: null,
    position: id,
    created_by: null,
    assignees: [
      {
        id: 1,
        project_member_id: 77,
        name: "Md. Arnob Mustakim",
        image: null,
        designation: "Engineer",
      },
    ],
    watchers: [],
    tags: [],
    subtasks: [],
  };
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
    selectedWorkspace: { id: "1", name: "Mediusware", initials: "MW" },
  });
});

afterEach(async () => {
  await cleanup();
  client.clear();
});

describe("milestone status helper parity with PMS Web", () => {
  test("flattens grouped milestone statuses, filters archived/billing picker statuses, and resolves milestone status over legacy todo", () => {
    const flattened = flattenMilestoneTaskStatuses([
      ...NORDISK_MILESTONE_STATUS_GROUPS,
      {
        category: 0,
        category_label: "TO DO",
        statuses: [
          {
            id: 199,
            milestone: 202,
            name: "ARCHIVED_STATUS",
            label: null,
            color: "#999999",
            position: 9,
            category: 0,
            category_label: "TO DO",
            is_archived: true,
          },
        ],
      },
    ]);
    const shown = shownMilestoneStatuses(flattened).map((s) => toSprintStatus(s));
    const all = flattened.map((s) => toSprintStatus(s));

    expect(shown.map((s) => s.name)).toEqual([
      "TODO",
      "IN PROGRESS",
      "IN REVIEW",
      "DONE",
      "COMPLETED",
      "INVOICED",
    ]);

    // Billing-only stage INVOICED is excluded from picker unless the task is already in it.
    expect(filterPickerStatuses(shown, 103, all).map((s) => s.name)).toEqual([
      "TODO",
      "IN PROGRESS",
      "IN REVIEW",
      "DONE",
      "COMPLETED",
    ]);
    expect(filterPickerStatuses(shown, 108, all).map((s) => s.name)).toContain(
      "INVOICED",
    );

    const task = makeNordiskTask(1, "Build review queue", 103);
    const resolved = resolveTaskStatus(task, shown, {
      usesMilestoneStatuses: true,
      allMilestoneStatuses: all,
    });
    expect(resolved).toMatchObject({
      statusId: 103,
      label: "IN REVIEW",
      category: 1,
      milestoneCategory: 2,
      isCompleted: false,
    });
  });
});

describe("MilestoneSprintsScreen status synchronization (Nordisk AI M02)", () => {
  test("displays 4 tasks as IN REVIEW and 1 task as TODO and updates via milestone-status endpoint", async () => {
    mockParams = {
      unitId: "1",
      projectId: "10",
      milestoneId: "202",
      title: "Email Verification Staging Engine",
    };

    let tasks: SprintTask[] = [
      makeNordiskTask(1, "Prepare staging runtime and sample verification setup", 103),
      makeNordiskTask(2, "Implement sample email checks and per-check result summary", 103),
      makeNordiskTask(3, "Build review queue and auditable callback flow", 103),
      makeNordiskTask(4, "Build check page, domain report, and Outlook demonstration proof", 103),
      makeNordiskTask(5, "Run regression, document runbook, and prepare demo checklist", 101),
    ];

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
              id: 202,
              is_status: true,
              project: { id: 10, title: "Nordisk AI", slug: "nordisk-ai", active: true },
              name: "Email Verification Staging Engine",
              serial_number: "M02",
              description: "",
              start_date: "2026-12-07",
              end_date: "2026-12-10",
              is_active: true,
              status: "in_progress",
              order: 2,
              estimated_hours: "1200",
              total_task_count: 5,
              completed_task_count: 0,
              progress_percent: 0,
              logged_hours: 8,
              hours_left: "12",
              total_sprint_count: 1,
              active_sprint_count: 1,
              blocker_count: 0,
              health: "warning",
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
              id: 303,
              name: "Staging Email Verification",
              start_date: "2026-12-07",
              end_date: "2026-12-10",
              is_active: true,
              order: 1,
              estimated_hours: "1200",
              status: "in_progress",
              worked_hours: 8,
              hours_left: "12",
              complete_task_count: 0,
              total_task_count: 5,
              progress_percent: 0,
              health: "warning",
              health_type: "overdue",
              blocker_count: 0,
            },
          ],
          next: null,
        };
      }
      if (
        op.path ===
        "/pms/{unitId}/projects/{projectId}/milestones/{milestoneId}/milestone-status/"
      ) {
        return NORDISK_MILESTONE_STATUS_GROUPS.map((group) => ({
          ...group,
          statuses: group.statuses.map((st) => ({
            ...st,
            task_count: tasks.filter((t) => t.milestone_status === st.id).length,
          })),
        }));
      }
      if (
        op.path ===
        "/pms/{unitId}/projects/{projectId}/milestones/{milestoneId}/sprints/{sprintId}/tasks/"
      ) {
        return tasks;
      }
      if (
        op.path ===
        "/pms/{unitId}/projects/{projectId}/milestones/{milestoneId}/milestone-status/{statusId}/tasks/"
      ) {
        const statusId = Number((options?.path as { statusId?: number })?.statusId);
        const matching = tasks.filter((t) => t.milestone_status === statusId);
        return {
          next: null,
          previous: null,
          results: matching.map((t) => ({
            id: t.id,
            title: t.title,
            status: t.status,
            milestone_status: t.milestone_status ?? statusId,
            feature: { id: 303, name: "Staging Email Verification" },
          })),
        };
      }
      if (
        op.method === "PATCH" &&
        op.path ===
          "/pms/{unitId}/projects/{projectId}/milestones/{milestoneId}/milestone-status/tasks/{taskId}/"
      ) {
        const taskId = Number((options?.path as { taskId?: number })?.taskId);
        const nextStatus = (options?.body as { milestone_status: number })
          .milestone_status;
        tasks = tasks.map((t) =>
          t.id === taskId ? { ...t, milestone_status: nextStatus } : t,
        );
        return tasks.find((t) => t.id === taskId);
      }
      throw new Error(`Unexpected path ${op.method} ${op.path}`);
    });

    const screen = await render(<MilestoneSprintsScreen />, { wrapper: Wrapper });
    await screen.findByText("All sprints");
    await screen.findByText("Build review queue and auditable callback flow");

    // 4 IN REVIEW pills + 1 IN REVIEW filter chip = 5 occurrences; 1 TODO pill + 1 TODO filter chip = 2 occurrences.
    await waitFor(() => {
      expect(screen.getAllByText("IN REVIEW")).toHaveLength(5);
      expect(screen.getAllByText("TODO")).toHaveLength(2);
    });
    // Legacy lowercase "todo" must never leak when milestone statuses exist.
    expect(screen.queryByText("todo")).toBeNull();

    // Open Move Task sheet for task 3 (currently IN REVIEW) and move to DONE.
    await fireEvent.press(
      screen.getByLabelText(
        "Change status for Build review queue and auditable callback flow",
      ),
    );
    await screen.findByText("Move task");
    // Billing stage INVOICED is hidden from task status picker.
    expect(screen.queryByLabelText("Move task to INVOICED")).toBeNull();
    await fireEvent.press(screen.getByLabelText("Move task to DONE"));

    await waitFor(() => {
      expect(request).toHaveBeenCalledWith(
        expect.objectContaining({
          method: "PATCH",
          path: "/pms/{unitId}/projects/{projectId}/milestones/{milestoneId}/milestone-status/tasks/{taskId}/",
        }),
        expect.objectContaining({
          path: { unitId: 1, projectId: 10, milestoneId: 202, taskId: 3 },
          body: { milestone_status: 104 },
        }),
      );
    });

    // After refetch, 3 tasks remain in IN REVIEW and 1 task is in DONE.
    await waitFor(() => {
      expect(screen.getAllByText("DONE")).toHaveLength(2);
      expect(screen.getAllByText("IN REVIEW")).toHaveLength(4);
    });
  });

  test("falls back to milestone-status/{statusId}/tasks when sprint task list omits milestone_status", async () => {
    mockParams = {
      unitId: "1",
      projectId: "10",
      milestoneId: "202",
      sprintId: "303",
      title: "Email Verification Staging Engine",
    };

    // Simulate a sprint tasks list response that omits `milestone_status` completely.
    const tasksWithoutField: SprintTask[] = [
      makeNordiskTask(1, "Prepare staging runtime and sample verification setup"),
      makeNordiskTask(2, "Implement sample email checks and per-check result summary"),
      makeNordiskTask(3, "Build review queue and auditable callback flow"),
      makeNordiskTask(4, "Build check page, domain report, and Outlook demonstration proof"),
      makeNordiskTask(5, "Run regression, document runbook, and prepare demo checklist"),
    ];

    request.mockImplementation(async (op, options) => {
      if (op.path === "/business-unit/{unitId}/memberships/permission/") {
        return { is_active: true, is_superuser: true, role: null };
      }
      if (op.path === "/pms/favorites/") {
        return { results: [], next: null };
      }
      if (op.path === "/pms/{unitId}/projects/{projectId}/milestones/") {
        return { results: [{ id: 202, name: "M02", progress_percent: 0 }], next: null };
      }
      if (
        op.path ===
        "/pms/{unitId}/projects/{projectId}/milestones/{milestoneId}/sprints/"
      ) {
        return {
          results: [
            {
              id: 303,
              name: "Staging Email Verification",
              start_date: "2026-12-07",
              end_date: "2026-12-10",
              is_active: true,
              order: 1,
              estimated_hours: "1200",
              worked_hours: 0,
              hours_left: "20",
              complete_task_count: 0,
              total_task_count: 5,
              progress_percent: 0,
              health: "warning",
              health_type: "overdue",
              blocker_count: 0,
            },
          ],
          next: null,
        };
      }
      if (
        op.path ===
        "/pms/{unitId}/projects/{projectId}/milestones/{milestoneId}/milestone-status/"
      ) {
        return NORDISK_MILESTONE_STATUS_GROUPS;
      }
      if (
        op.path ===
        "/pms/{unitId}/projects/{projectId}/milestones/{milestoneId}/sprints/{sprintId}/tasks/"
      ) {
        return tasksWithoutField;
      }
      if (
        op.path ===
        "/pms/{unitId}/projects/{projectId}/milestones/{milestoneId}/milestone-status/{statusId}/tasks/"
      ) {
        const statusId = Number((options?.path as { statusId?: number })?.statusId);
        expect(options?.query).toEqual({ feature: 303 });
        if (statusId === 101) {
          return {
            next: null,
            previous: null,
            results: [{ id: 5, title: tasksWithoutField[4].title, status: 11, milestone_status: 101 }],
          };
        }
        if (statusId === 103) {
          return {
            next: null,
            previous: null,
            results: tasksWithoutField.slice(0, 4).map((t) => ({
              id: t.id,
              title: t.title,
              status: 11,
              milestone_status: 103,
            })),
          };
        }
        return { next: null, previous: null, results: [] };
      }
      throw new Error(`Unexpected path ${op.method} ${op.path}`);
    });

    const screen = await render(<MilestoneSprintsScreen />, { wrapper: Wrapper });
    await waitFor(() => {
      expect(screen.getAllByText("IN REVIEW")).toHaveLength(5);
      expect(screen.getAllByText("TODO")).toHaveLength(2);
    });
    expect(screen.queryByText("todo")).toBeNull();
  });

  test("initializes milestone statuses when milestone is_status is false and user can change milestones", async () => {
    mockParams = {
      unitId: "1",
      projectId: "10",
      milestoneId: "202",
      title: "M02",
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
              id: 202,
              is_status: false,
              name: "M02",
              progress_percent: 0,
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
              id: 303,
              name: "Staging Email Verification",
              start_date: "2026-12-07",
              end_date: "2026-12-10",
              is_active: true,
              order: 1,
              estimated_hours: "1200",
              worked_hours: 0,
              hours_left: "20",
              complete_task_count: 0,
              total_task_count: 1,
              progress_percent: 0,
              health: "good",
              health_type: "active",
              blocker_count: 0,
            },
          ],
          next: null,
        };
      }
      if (
        op.method === "POST" &&
        op.path ===
          "/pms/{unitId}/projects/{projectId}/milestones/{milestoneId}/statuses/initialize/"
      ) {
        return NORDISK_MILESTONE_STATUS_GROUPS;
      }
      if (
        op.path ===
        "/pms/{unitId}/projects/{projectId}/milestones/{milestoneId}/milestone-status/"
      ) {
        return NORDISK_MILESTONE_STATUS_GROUPS;
      }
      if (
        op.path ===
        "/pms/{unitId}/projects/{projectId}/milestones/{milestoneId}/sprints/{sprintId}/tasks/"
      ) {
        return [makeNordiskTask(3, "Build review queue", 103)];
      }
      if (
        op.path ===
        "/pms/{unitId}/projects/{projectId}/milestones/{milestoneId}/milestone-status/{statusId}/tasks/"
      ) {
        const statusId = Number((options?.path as { statusId?: number })?.statusId);
        return {
          next: null,
          previous: null,
          results:
            statusId === 103
              ? [
                  {
                    id: 3,
                    title: "Build review queue",
                    status: 11,
                    milestone_status: 103,
                    feature: { id: 303, name: "Staging Email Verification" },
                  },
                ]
              : [],
        };
      }
      throw new Error(`Unexpected path ${op.method} ${op.path}`);
    });

    const screen = await render(<MilestoneSprintsScreen />, { wrapper: Wrapper });
    await waitFor(() => {
      expect(screen.getAllByText("IN REVIEW")).toHaveLength(2);
    });
    expect(request).toHaveBeenCalledWith(
      expect.objectContaining({
        method: "POST",
        path: "/pms/{unitId}/projects/{projectId}/milestones/{milestoneId}/statuses/initialize/",
      }),
      expect.objectContaining({
        path: { unitId: 1, projectId: 10, milestoneId: 202 },
        body: {},
      }),
    );
  });

  test("defaults to All sprints so tasks from all sprints (and no-feature tasks) appear, and filters when choosing a sprint", async () => {
    mockParams = {
      unitId: "1",
      projectId: "10",
      milestoneId: "500",
      title: "Launch PMS",
    };

    const launchStatuses: MilestoneStatusCategoryGroup[] = [
      {
        category: 0,
        category_label: "TO DO",
        statuses: [
          {
            id: 601,
            milestone: 500,
            name: "TODO",
            label: "Todo",
            color: "#64748b",
            position: 1,
            category: 0,
            category_label: "TO DO",
            is_default: true,
            is_archived: false,
            task_count: 2,
          },
        ],
      },
      {
        category: 2,
        category_label: "IN REVIEW",
        statuses: [
          {
            id: 602,
            milestone: 500,
            name: "IN REVIEW",
            label: "In Review",
            color: "#d97706",
            position: 2,
            category: 2,
            category_label: "IN REVIEW",
            is_default: false,
            is_archived: false,
            task_count: 1,
          },
        ],
      },
    ];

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
              id: 500,
              is_status: true,
              name: "Launch PMS",
              start_date: "2026-11-01",
              end_date: "2026-12-01",
              is_active: true,
              status: "in_progress",
              total_task_count: 3,
              completed_task_count: 0,
              progress_percent: 0,
              total_sprint_count: 2,
              active_sprint_count: 2,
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
              id: 701,
              name: "Sync_new_meeting",
              start_date: "2026-11-26",
              end_date: "2026-11-30",
              is_active: true,
              order: 1,
              estimated_hours: "60",
              worked_hours: 0,
              hours_left: "1",
              complete_task_count: 0,
              total_task_count: 1,
              progress_percent: 0,
              health: "warning",
              health_type: "overdue",
              blocker_count: 0,
            },
            {
              id: 702,
              name: "Core Launch Sprint",
              start_date: "2026-11-20",
              end_date: "2026-12-01",
              is_active: true,
              order: 2,
              estimated_hours: "600",
              worked_hours: 0,
              hours_left: "10",
              complete_task_count: 0,
              total_task_count: 1,
              progress_percent: 0,
              health: "good",
              health_type: "active",
              blocker_count: 0,
            },
          ],
          next: null,
        };
      }
      if (
        op.path ===
        "/pms/{unitId}/projects/{projectId}/milestones/{milestoneId}/milestone-status/"
      ) {
        return launchStatuses;
      }
      if (
        op.path ===
        "/pms/{unitId}/projects/{projectId}/milestones/{milestoneId}/milestone-status/{statusId}/tasks/"
      ) {
        const statusId = Number((options?.path as { statusId?: number })?.statusId);
        // "All sprints" mode must NOT send a feature filter.
        expect(options?.query).toBeUndefined();
        if (statusId === 601) {
          return {
            next: null,
            previous: null,
            results: [
              {
                id: 9001,
                title: "test task2",
                status: 11,
                milestone_status: 601,
                feature: { id: 701, name: "Sync_new_meeting" },
              },
              {
                id: 9002,
                title: "Unassigned backlog task",
                status: 11,
                milestone_status: 601,
                feature: null,
              },
            ],
          };
        }
        return {
          next: null,
          previous: null,
          results: [
            {
              id: 9003,
              title: "Ship release checklist",
              status: 11,
              milestone_status: 602,
              feature: { id: 702, name: "Core Launch Sprint" },
            },
          ],
        };
      }
      if (
        op.path ===
        "/pms/{unitId}/projects/{projectId}/milestones/{milestoneId}/sprints/{sprintId}/tasks/"
      ) {
        const sprintId = Number((options?.path as { sprintId?: number })?.sprintId);
        if (sprintId === 701) {
          return [
            {
              ...makeNordiskTask(9001, "test task2", 601),
              sprint: 701,
              sprint_name: "Sync_new_meeting",
            },
          ];
        }
        return [];
      }
      throw new Error(`Unexpected path ${op.method} ${op.path}`);
    });

    const screen = await render(<MilestoneSprintsScreen />, { wrapper: Wrapper });

    // Default view shows ALL tasks across both sprints + the no-feature task.
    expect(await screen.findByText("All sprints")).toBeTruthy();
    expect(await screen.findByText("test task2")).toBeTruthy();
    expect(screen.getByText("Unassigned backlog task")).toBeTruthy();
    expect(screen.getByText("Ship release checklist")).toBeTruthy();
    expect(screen.getByText("0/3 tasks done")).toBeTruthy();
    expect(screen.getByText("Sync_new_meeting")).toBeTruthy();
    expect(screen.getByText("Core Launch Sprint")).toBeTruthy();

    // Switching to Sync_new_meeting narrows to just that sprint's 1 task.
    await fireEvent.press(
      screen.getByLabelText("Change sprint, currently All sprints"),
    );
    await waitFor(() =>
      expect(screen.getAllByText("Sync_new_meeting").length).toBeGreaterThan(1),
    );
    const sprintOptions = screen.getAllByText("Sync_new_meeting");
    await fireEvent.press(sprintOptions[sprintOptions.length - 1]);
    await waitFor(() => {
      expect(screen.getByText("test task2")).toBeTruthy();
      expect(screen.queryByText("Ship release checklist")).toBeNull();
      expect(screen.queryByText("Unassigned backlog task")).toBeNull();
    });

    // Switching back to All sprints restores all 3 tasks.
    await fireEvent.press(
      screen.getByLabelText("Change sprint, currently Sync_new_meeting"),
    );
    await fireEvent.press(await screen.findByLabelText("View all sprints"));
    await waitFor(() => {
      expect(screen.getByText("Ship release checklist")).toBeTruthy();
      expect(screen.getByText("Unassigned backlog task")).toBeTruthy();
    });
  });
});

describe("TaskDetailScreen, MyWorkScreen, and CreateTaskDialog milestone status sync", () => {
  test("TaskDetailScreen displays milestone status for task and subtasks, updates via milestone-status, and creates milestone subtasks", async () => {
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
      projectId: "10",
      milestoneId: "202",
      sprintId: "303",
      taskId: "3",
    };

    let task = makeNordiskTask(
      3,
      "Build review queue and auditable callback flow",
      103,
    );

    request.mockImplementation(async (op, options) => {
      if (op.path === "/business-unit/{unitId}/memberships/permission/") {
        return { is_active: true, is_superuser: true, role: null };
      }
      if (op.path === "/business-unit/me/") {
        return { id: 7, email: "arnob@mediusware.test", full_name: "Md. Arnob Mustakim" };
      }
      if (
        op.path ===
        "/pms/{unitId}/projects/{projectId}/milestones/{milestoneId}/milestone-status/"
      ) {
        return NORDISK_MILESTONE_STATUS_GROUPS;
      }
      if (op.path.endsWith("/tasks/{taskId}/") && op.method === "GET") {
        return task;
      }
      if (op.path.endsWith("/subtask-list-view/")) {
        return [
          {
            id: 31,
            title: "Verify callback audit logs",
            status: { id: 11, name: "todo", color: "#2563eb", is_default: true, position: 1, description: "" },
            milestone_status: 104,
            priority: "normal",
            due_date: null,
          },
        ];
      }
      if (
        op.method === "PATCH" &&
        op.path ===
          "/pms/{unitId}/projects/{projectId}/milestones/{milestoneId}/milestone-status/tasks/{taskId}/"
      ) {
        task = {
          ...task,
          milestone_status: (options?.body as { milestone_status: number })
            .milestone_status,
        };
        return task;
      }
      if (
        op.method === "POST" &&
        op.path ===
          "/pms/{unitId}/projects/{projectId}/milestones/{milestoneId}/milestone-status/{statusId}/bulk-create-tasks/"
      ) {
        return [{ id: 32, title: "Write webhook tests" }];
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
      expect(await screen.findByText("IN REVIEW")).toBeTruthy();
      expect(await screen.findByText("DONE")).toBeTruthy();
      expect(screen.queryByText("todo")).toBeNull();

      // Change task status from IN REVIEW to DONE.
      await fireEvent.press(
        screen.getByLabelText("Change task status, currently IN REVIEW"),
      );
      await fireEvent.press(await screen.findByLabelText("Move task to DONE"));
      await waitFor(() => {
        expect(request).toHaveBeenCalledWith(
          expect.objectContaining({
            method: "PATCH",
            path: "/pms/{unitId}/projects/{projectId}/milestones/{milestoneId}/milestone-status/tasks/{taskId}/",
          }),
          expect.objectContaining({
            body: { milestone_status: 104 },
          }),
        );
      });

      // Add a subtask -> should post to milestone-status/{todoStatusId}/bulk-create-tasks/.
      await fireEvent.changeText(
        screen.getByPlaceholderText("Add a subtask..."),
        "Write webhook tests",
      );
      await fireEvent.press(screen.getByText("Add"));
      await waitFor(() => {
        expect(request).toHaveBeenCalledWith(
          expect.objectContaining({
            method: "POST",
            path: "/pms/{unitId}/projects/{projectId}/milestones/{milestoneId}/milestone-status/{statusId}/bulk-create-tasks/",
          }),
          expect.objectContaining({
            path: { unitId: 1, projectId: 10, milestoneId: 202, statusId: 101 },
            body: {
              tasks: [
                expect.objectContaining({
                  title: "Write webhook tests",
                  parent: 3,
                  sprint_id: 303,
                  assignees: [77],
                }),
              ],
            },
          }),
        );
      });
    } finally {
      (globalThis as { WebSocket?: unknown }).WebSocket = prevWebSocket;
    }
  });

  test("MyWorkScreen resolves task milestone_status so IN REVIEW shows accurately and DONE moves to Completed", async () => {
    request.mockImplementation(async (op) => {
      if (op.path === "/pms/my-tasks/") {
        return {
          results: [
            {
              ...makeNordiskTask(3, "Review callback flow", 103),
              unit_id: 1,
              project_id: 10,
              milestone_id: 202,
            },
            {
              ...makeNordiskTask(4, "Shipped email engine", 104),
              unit_id: 1,
              project_id: 10,
              milestone_id: 202,
            },
          ],
          next: null,
          previous: null,
        };
      }
      if (
        op.path ===
        "/pms/{unitId}/projects/{projectId}/milestones/{milestoneId}/milestone-status/"
      ) {
        return NORDISK_MILESTONE_STATUS_GROUPS;
      }
      if (op.path === "/business-unit/{unitId}/projects/") {
        return [{ id: 10, title: "Nordisk AI", active: true }];
      }
      if (op.path === "/business-unit/me/") {
        return { id: 7, email: "arnob@mediusware.test", full_name: "Md. Arnob Mustakim" };
      }
      return [];
    });

    const screen = await render(<MyWorkScreen />, { wrapper: Wrapper });
    expect(await screen.findByText("Review callback flow")).toBeTruthy();
    expect(await screen.findByText("IN REVIEW")).toBeTruthy();
    // Task 4 has legacy status_name "todo", but milestone_status 104 (DONE) -> collapsed under Completed.
    expect(screen.queryByText("Shipped email engine")).toBeNull();

    await fireEvent.press(screen.getByRole("button", { name: /Completed/ }));
    expect(await screen.findByText("Shipped email engine")).toBeTruthy();
    expect(screen.getByText("DONE")).toBeTruthy();
  });

  test("CreateTaskDialog creates tasks in selected milestone status via milestone-status bulk-create", async () => {
    let submittedPath: unknown;
    let submittedBody: unknown;

    request.mockImplementation(async (op, options) => {
      if (op.path === "/business-unit/{unitId}/projects/") {
        return [{ id: 10, title: "Nordisk AI", active: true }];
      }
      if (op.path === "/pms/{unitId}/projects/{projectId}/milestones/") {
        return [
          {
            id: 202,
            is_status: true,
            name: "M02",
            start_date: "2026-12-01",
            end_date: "2026-12-31",
            is_active: true,
            total_sprint_count: 1,
            active_sprint_count: 1,
          },
        ];
      }
      if (
        op.path ===
        "/pms/{unitId}/projects/{projectId}/milestones/{milestoneId}/sprints/"
      ) {
        return [{ id: 303, name: "Staging Email Verification", is_active: true }];
      }
      if (
        op.path ===
        "/pms/{unitId}/projects/{projectId}/milestones/{milestoneId}/milestone-status/"
      ) {
        return NORDISK_MILESTONE_STATUS_GROUPS;
      }
      if (op.path === "/business-unit/{unitId}/memberships/permission/") {
        return { is_active: true, is_superuser: true, role: null };
      }
      if (op.path === "/pms/{unitId}/projects/{projectId}/project-members/") {
        return [
          {
            id: 77,
            unit_member: {
              member: {
                id: 7,
                full_name: "Md. Arnob Mustakim",
                email: "arnob@mediusware.test",
                image: null,
              },
            },
          },
        ];
      }
      if (op.path === "/business-unit/me/") {
        return { id: 7, email: "arnob@mediusware.test", full_name: "Md. Arnob Mustakim" };
      }
      if (
        op.method === "POST" &&
        op.path ===
          "/pms/{unitId}/projects/{projectId}/milestones/{milestoneId}/milestone-status/{statusId}/bulk-create-tasks/"
      ) {
        submittedPath = options?.path;
        submittedBody = options?.body;
        return [{ id: 909, title: "Add DKIM checks" }];
      }
      throw new Error(`Unexpected path ${op.method} ${op.path}`);
    });

    const onCreated = jest.fn();
    const screen = await render(
      <CreateTaskDialog defaultAssignSelf onCreated={onCreated} />,
      { wrapper: Wrapper },
    );
    await fireEvent.press(screen.getByLabelText("Create a task"));
    const titleInput = await screen.findByLabelText("Task title");
    await waitFor(() => expect(screen.getByText("IN REVIEW")).toBeTruthy());

    await fireEvent.press(screen.getByText("IN REVIEW"));
    await fireEvent.changeText(titleInput, "Add DKIM checks");
    await fireEvent.press(screen.getByRole("button", { name: "Create task" }));

    await waitFor(() => expect(onCreated).toHaveBeenCalledTimes(1));
    expect(submittedPath).toEqual({
      unitId: 1,
      projectId: 10,
      milestoneId: 202,
      statusId: 103,
    });
    expect(submittedBody).toEqual({
      tasks: [
        expect.objectContaining({
          title: "Add DKIM checks",
          sprint_id: 303,
          assignees: [77],
        }),
      ],
    });
  });
});
