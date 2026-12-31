import {
  afterEach,
  beforeEach,
  describe,
  expect,
  jest,
  test,
} from "@jest/globals";
import { PortalHost } from "@rn-primitives/portal";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  render,
  waitFor,
} from "@testing-library/react-native";
import type { PropsWithChildren } from "react";

import {
  CreateTaskDialog,
  pickDefaultSprintStatus,
  sortSprintStatuses,
} from "@/features/dashboard/components/create-task-dialog";
import { validTaskDates } from "@/features/tasks/task-fields";
import { apiClient } from "@/lib/api/authenticated-client";
import { ApiError } from "@/lib/api/client";
import type { SprintStatus } from "@/lib/api/types";
import { useAuthStore } from "@/store/use-auth-store";

jest.mock("expo-router", () => ({
  router: { push: jest.fn() },
}));
jest.mock("@/lib/api/authenticated-client", () => ({
  apiClient: { request: jest.fn() },
  bindApiClientAuth: jest.fn(),
  cancelAuthenticatedRequests: jest.fn(),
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

const request = jest.mocked(apiClient.request);
let client: QueryClient;

function Wrapper({ children }: PropsWithChildren) {
  return (
    <QueryClientProvider client={client}>
      {children}
      <PortalHost name="create-task-dialog" />
      <PortalHost />
    </QueryClientProvider>
  );
}

const DEFAULT_STATUSES: SprintStatus[] = [
  {
    id: 30,
    name: "Done",
    label: "Done",
    position: 3,
    color: "#16a34a",
    category: 2,
    category_label: "Done",
    tasks: [],
  },
  {
    id: 20,
    name: "In Progress",
    label: "In Progress",
    position: 2,
    color: "#d97706",
    category: 1,
    category_label: "Active",
    tasks: [],
  },
  {
    id: 10,
    name: "To Do",
    label: "To Do",
    position: 1,
    color: "#2563eb",
    category: 0,
    category_label: "Not started",
    tasks: [],
  },
];

function mockStandardApis(overrides?: {
  members?: unknown[];
  me?: Record<string, unknown>;
  onBulkCreate?: (path: unknown, body: unknown) => Promise<unknown>;
  permissionsError?: Error;
}) {
  request.mockImplementation(async (op, options) => {
    const path = op.path;
    if (path === "/business-unit/{unitId}/projects/") {
      return [{ id: 2, title: "Mobile App", active: true }];
    }
    if (path === "/pms/{unitId}/projects/{projectId}/milestones/") {
      return [
        {
          id: 3,
          name: "Milestone 1",
          start_date: "2026-12-01",
          end_date: "2026-12-31",
          is_active: true,
          total_sprint_count: 2,
          active_sprint_count: 1,
        },
      ];
    }
    if (
      path ===
      "/pms/{unitId}/projects/{projectId}/milestones/{milestoneId}/sprints/"
    ) {
      return [
        { id: 4, name: "Sprint 1", is_active: true },
        { id: 5, name: "Sprint 2", is_active: false },
      ];
    }
    if (
      path ===
      "/pms/{unitId}/projects/{projectId}/milestones/{milestoneId}/milestone-status/"
    ) {
      return [];
    }
    if (
      path ===
      "/pms/{unitId}/projects/{projectId}/milestones/{milestoneId}/sprints/{sprintId}/statuses/"
    ) {
      return DEFAULT_STATUSES;
    }
    if (path === "/business-unit/{unitId}/memberships/permission/") {
      if (overrides?.permissionsError) throw overrides.permissionsError;
      return {
        is_active: true,
        is_superuser: false,
        role: { name: "Member", permissions: [] },
      };
    }
    if (
      path ===
      "/pms/{unitId}/projects/{projectId}/project-members/permissions/"
    ) {
      if (overrides?.permissionsError) throw overrides.permissionsError;
      return {
        id: 77,
        unit_role: {
          name: "Developer",
          permissions: [{ condition: "pms.add_task" }],
        },
      };
    }
    if (path === "/pms/{unitId}/projects/{projectId}/project-members/") {
      return (
        overrides?.members ?? [
          {
            id: 77,
            unit_member: {
              member: {
                id: 999,
                full_name: "Solyman",
                email: "solyman@example.com",
                image: null,
              },
            },
          },
        ]
      );
    }
    if (path === "/business-unit/me/") {
      return (
        overrides?.me ?? {
          id: 123, // Intentionally different from member.id to verify email matching.
          email: "SOLYMAN@example.com",
          full_name: "Solyman",
        }
      );
    }
    if (
      path ===
      "/pms/{unitId}/projects/{projectId}/milestones/{milestoneId}/sprints/{sprintId}/tasks/bulk-create/"
    ) {
      if (overrides?.onBulkCreate) {
        return overrides.onBulkCreate(options?.path, options?.body);
      }
      const [item] = options?.body as { title: string }[];
      return [{ id: 501, title: item.title }];
    }
    throw new Error(`Unexpected request: ${op.method} ${path}`);
  });
}

describe("CreateTaskDialog helpers and flows", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    client = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: Infinity } },
    });
    useAuthStore.setState({
      selectedWorkspace: {
        id: "1",
        name: "Engineering",
        initials: "E",
        tone: "blue",
      },
    });
  });

  afterEach(async () => {
    await cleanup();
    client.clear();
  });

  test("sorts statuses by position and prefers category 0 (not_started) over Done/Active", () => {
    expect(sortSprintStatuses(DEFAULT_STATUSES).map((s) => s.id)).toEqual([
      10, 20, 30,
    ]);
    expect(pickDefaultSprintStatus(DEFAULT_STATUSES)?.id).toBe(10);
    expect(
      pickDefaultSprintStatus(DEFAULT_STATUSES.filter((s) => s.category !== 0))
        ?.id,
    ).toBe(20);
  });

  test("validates milestone date bounds in validTaskDates", () => {
    expect(
      validTaskDates("2026-11-30", "2026-12-10", "2026-12-01", "2026-12-31"),
    ).toBe("Dates must be on or after 2026-12-01.");
    expect(
      validTaskDates("2026-12-10", "2027-01-02", "2026-12-01", "2026-12-31"),
    ).toBe("Dates must be on or before 2026-12-31.");
    expect(
      validTaskDates("2026-12-05", "2026-12-20", "2026-12-01", "2026-12-31"),
    ).toBeNull();
  });

  test("defaults to category 0 status, matches self by email, and submits position 0", async () => {
    let submittedBody: unknown;
    mockStandardApis({
      onBulkCreate: async (_path, body) => {
        submittedBody = body;
        return [{ id: 501, title: "Fix login" }];
      },
    });
    const onCreated = jest.fn();

    const view = await render(
      <CreateTaskDialog defaultAssignSelf onCreated={onCreated} />,
      { wrapper: Wrapper },
    );
    await fireEvent.press(view.getByLabelText("Create a task"));
    const titleInput = await view.findByLabelText("Task title");
    await waitFor(() => expect(view.getByText("Solyman")).toBeTruthy());

    await fireEvent.changeText(titleInput, "Fix login");
    await fireEvent.press(view.getByRole("button", { name: "Create task" }));

    await waitFor(() => expect(onCreated).toHaveBeenCalledTimes(1));
    expect(submittedBody).toEqual([
      expect.objectContaining({
        title: "Fix login",
        status: 10,
        original_status: 10,
        sprint: 4,
        position: 0,
        assignees: [77],
      }),
    ]);
  });

  test("switching sprint preserves typed title and keeps Create task enabled", async () => {
    let submittedScope: unknown;
    mockStandardApis({
      onBulkCreate: async (path, body) => {
        submittedScope = path;
        const [item] = body as { title: string }[];
        return [{ id: 777, title: item.title }];
      },
    });
    const onCreated = jest.fn();

    const view = await render(
      <CreateTaskDialog defaultAssignSelf onCreated={onCreated} />,
      { wrapper: Wrapper },
    );
    await fireEvent.press(view.getByLabelText("Create a task"));
    const titleInput = await view.findByLabelText("Task title");
    await waitFor(() => expect(view.getByText("Solyman")).toBeTruthy());
    await fireEvent.changeText(titleInput, "Keep my title");

    // Re-selecting the same sprint must not leave Create task stuck disabled.
    await fireEvent.press(view.getByLabelText("Select sprint"));
    await fireEvent.press(await view.findByRole("radio", { name: /Sprint 1/ }));
    await fireEvent.press(view.getByLabelText("Select sprint"));
    await fireEvent.press(await view.findByRole("radio", { name: /Sprint 2/ }));

    await waitFor(() =>
      expect(view.getByLabelText("Task title").props.value).toBe(
        "Keep my title",
      ),
    );
    await waitFor(() =>
      expect(
        view.getByRole("button", { name: "Create task" }).props
          .accessibilityState?.disabled,
      ).toBe(false),
    );

    await fireEvent.press(view.getByRole("button", { name: "Create task" }));
    await waitFor(() => expect(onCreated).toHaveBeenCalledTimes(1));
    expect(submittedScope).toMatchObject({ sprintId: 5 });
  });

  test("shows API error instead of role warning when permissions fail", async () => {
    mockStandardApis({
      permissionsError: new ApiError("http", 500, {
        detail: "Permission service unavailable",
      }),
    });

    const view = await render(<CreateTaskDialog defaultAssignSelf />, {
      wrapper: Wrapper,
    });
    await fireEvent.press(view.getByLabelText("Create a task"));

    expect(
      await view.findByText("Permission service unavailable"),
    ).toBeTruthy();
    expect(
      view.queryByText(
        "Task creation is unavailable for your role in this product.",
      ),
    ).toBeNull();
    expect(view.getByLabelText("Retry request")).toBeTruthy();
  });

  test("clears stale creation error when switching sprint and shows array errors", async () => {
    let calls = 0;
    mockStandardApis({
      onBulkCreate: async (_path, body) => {
        calls += 1;
        if (calls === 1) {
          throw new ApiError("http", 400, [
            { non_field_errors: ["Sprint is locked."] },
          ]);
        }
        const [item] = body as { title: string }[];
        return [{ id: 888, title: item.title }];
      },
    });
    const onCreated = jest.fn();

    const view = await render(
      <CreateTaskDialog defaultAssignSelf onCreated={onCreated} />,
      { wrapper: Wrapper },
    );
    await fireEvent.press(view.getByLabelText("Create a task"));
    const titleInput = await view.findByLabelText("Task title");
    await waitFor(() => expect(view.getByText("Solyman")).toBeTruthy());

    await fireEvent.changeText(titleInput, "Try locked sprint");
    await fireEvent.press(view.getByRole("button", { name: "Create task" }));
    expect(await view.findByText("Sprint is locked.")).toBeTruthy();

    await fireEvent.press(view.getByLabelText("Select sprint"));
    await fireEvent.press(await view.findByRole("radio", { name: /Sprint 2/ }));
    await waitFor(() =>
      expect(view.queryByText("Sprint is locked.")).toBeNull(),
    );
    await waitFor(() =>
      expect(
        view.getByRole("button", { name: "Create task" }).props
          .accessibilityState?.disabled,
      ).toBe(false),
    );
    await fireEvent.press(view.getByRole("button", { name: "Create task" }));
    await waitFor(() => expect(onCreated).toHaveBeenCalledTimes(1));
  });

  test("disables Create task while default self-assignment is still loading", async () => {
    let resolveMembers!: (value: unknown) => void;
    request.mockImplementation(async (op) => {
      const path = op.path;
      if (path === "/business-unit/{unitId}/projects/") {
        return [{ id: 2, title: "Mobile App", active: true }];
      }
      if (path === "/pms/{unitId}/projects/{projectId}/milestones/") {
        return [
          {
            id: 3,
            name: "Milestone 1",
            start_date: "2026-12-01",
            end_date: "2026-12-31",
            is_active: true,
            total_sprint_count: 1,
            active_sprint_count: 1,
          },
        ];
      }
      if (
        path ===
        "/pms/{unitId}/projects/{projectId}/milestones/{milestoneId}/sprints/"
      ) {
        return [{ id: 4, name: "Sprint 1", is_active: true }];
      }
      if (
        path ===
        "/pms/{unitId}/projects/{projectId}/milestones/{milestoneId}/milestone-status/"
      ) {
        return [];
      }
      if (
        path ===
        "/pms/{unitId}/projects/{projectId}/milestones/{milestoneId}/sprints/{sprintId}/statuses/"
      ) {
        return DEFAULT_STATUSES;
      }
      if (path === "/business-unit/{unitId}/memberships/permission/") {
        return {
          is_active: true,
          is_superuser: false,
          role: { name: "Member", permissions: [] },
        };
      }
      if (
        path ===
        "/pms/{unitId}/projects/{projectId}/project-members/permissions/"
      ) {
        return {
          id: 77,
          unit_role: {
            name: "Developer",
            permissions: [{ condition: "pms.add_task" }],
          },
        };
      }
      if (path === "/business-unit/me/") {
        return { id: 123, email: "solyman@example.com", full_name: "Solyman" };
      }
      if (path === "/pms/{unitId}/projects/{projectId}/project-members/") {
        return await new Promise((resolve) => {
          resolveMembers = resolve;
        });
      }
      throw new Error(`Unexpected request: ${op.method} ${path}`);
    });

    const view = await render(<CreateTaskDialog defaultAssignSelf />, {
      wrapper: Wrapper,
    });
    await fireEvent.press(view.getByLabelText("Create a task"));
    await view.findByLabelText("Task title");

    expect(
      view.getByRole("button", { name: "Create task" }).props
        .accessibilityState?.disabled,
    ).toBe(true);

    resolveMembers([
      {
        id: 77,
        unit_member: {
          member: {
            id: 999,
            full_name: "Solyman",
            email: "solyman@example.com",
            image: null,
          },
        },
      },
    ]);

    await waitFor(() =>
      expect(
        view.getByRole("button", { name: "Create task" }).props
          .accessibilityState?.disabled,
      ).toBe(false),
    );
  });
});
