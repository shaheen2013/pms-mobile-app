import { describe, expect, jest, test } from "@jest/globals";

import { ApiError, createApiClient, type ApiFetch } from "@/lib/api/client";
import { getApiErrorMessage } from "@/lib/api/config";
import {
  fetchProjectMilestones,
  fetchProjectMilestoneSprints,
  fetchSprintStatuses,
} from "@/lib/api/milestones";
import {
  createSprintTask,
  createSprintTaskChecklistItem,
  createSprintTaskComment,
  deleteSprintTaskAttachments,
  deleteSprintTaskComment,
  deleteSprintTaskDependency,
  fetchMyTasksPage,
  fetchSprintTaskActivities,
  fetchSprintTaskAttachments,
  fetchSprintTaskChecklist,
  fetchSprintTaskComments,
  fetchSprintTaskDependencies,
  fetchSprintTaskTimeEntries,
  fetchSubtaskListView,
  trackSprintTaskTime,
  updateSprintTask,
  updateSprintTaskChecklistItem,
  updateSprintTaskDependency,
} from "@/lib/api/tasks";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

const SCOPE = { unitId: 1, projectId: 2, milestoneId: 3, sprintId: 4 };
const TASK_SCOPE = { ...SCOPE, taskId: 5 };

describe("Phase 2 PMS APIs (My Tasks, Milestones, Sprints, Task Detail)", () => {
  test("fetches paginated my-tasks, milestones, sprints, and sprint statuses", async () => {
    const fetcher = jest.fn<ApiFetch>(async (url) => {
      const s = String(url);
      if (s.includes("/pms/my-tasks/")) {
        return jsonResponse({
          count: 1,
          next: null,
          previous: null,
          results: [{ id: 5, title: "Build mobile UI", unit_id: 1, project_id: 2, milestone_id: 3, sprint: 4 }],
        });
      }
      if (s.includes("/milestones/?")) {
        return jsonResponse({
          count: 1,
          next: null,
          previous: null,
          results: [{ id: 3, name: "M1", progress_percent: 50 }],
        });
      }
      if (s.includes("/sprints/?")) {
        return jsonResponse({
          count: 1,
          next: null,
          previous: null,
          results: [{ id: 4, name: "Sprint 1", progress_percent: 75 }],
        });
      }
      if (s.endsWith("/statuses/")) {
        return jsonResponse([{ id: 10, name: "In Progress", color: "#0058CC", tasks: [] }]);
      }
      throw new Error(`Unexpected URL: ${s}`);
    });

    const client = createApiClient({
      baseUrl: "https://api.example.test",
      fetch: fetcher,
    });

    const myTasks = await fetchMyTasksPage(0, 20, client);
    expect(myTasks.results[0].title).toBe("Build mobile UI");

    const milestones = await fetchProjectMilestones(1, 2, client);
    expect(milestones[0].name).toBe("M1");

    const sprints = await fetchProjectMilestoneSprints(1, 2, 3, client);
    expect(sprints[0].name).toBe("Sprint 1");

    const statuses = await fetchSprintStatuses(1, 2, 3, 4, client);
    expect(statuses[0].name).toBe("In Progress");
  });

  test("creates task via bulk-create array and normalizes assignee_details on PATCH", async () => {
    const fetcher = jest.fn<ApiFetch>(async (url, init) => {
      const s = String(url);
      if (s.endsWith("/tasks/bulk-create/")) {
        const body = JSON.parse(String(init?.body));
        expect(Array.isArray(body)).toBe(true);
        expect(body[0].title).toBe("New task");
        return jsonResponse([{ id: 99, title: "New task" }], 201);
      }
      if (s.endsWith("/tasks/5/") && init?.method === "PATCH") {
        return jsonResponse({
          id: 5,
          title: "Updated",
          assignee_details: [{ id: 1, project_member_id: 7, name: "Solyman" }],
        });
      }
      throw new Error(`Unexpected URL: ${s}`);
    });

    const client = createApiClient({
      baseUrl: "https://api.example.test",
      fetch: fetcher,
    });

    const created = await createSprintTask(
      SCOPE,
      {
        title: "New task",
        description: "",
        status: 10,
        original_status: 10,
        sprint: 4,
        priority: "normal",
        start_date: null,
        due_date: null,
        position: 1,
        assignees: [],
      },
      client,
    );
    expect(created.id).toBe(99);

    const updated = await updateSprintTask(TASK_SCOPE, { status: 11 }, client);
    expect(updated.assignees).toHaveLength(1);
    expect(updated.assignees[0].name).toBe("Solyman");
  });

  test("handles checklist, multipart comments, time tracking, and activity", async () => {
    const fetcher = jest.fn<ApiFetch>(async (url, init) => {
      const s = String(url);
      if (s.endsWith("/checklist/") && init?.method === "GET") {
        return jsonResponse([{ id: 1, task: 5, title: "Step 1", is_checked: false }]);
      }
      if (s.endsWith("/checklist/") && init?.method === "POST") {
        return jsonResponse({ id: 2, task: 5, title: "Step 2", is_checked: false }, 201);
      }
      if (s.endsWith("/checklist/1/") && init?.method === "PATCH") {
        return jsonResponse({ id: 1, task: 5, title: "Step 1", is_checked: true });
      }
      if (s.endsWith("/comments/") && init?.method === "GET") {
        return jsonResponse([{ id: 10, body: "Looks good", author_detail: { name: "Ali" } }]);
      }
      if (s.endsWith("/comments/") && init?.method === "POST") {
        expect(init?.body).toBeInstanceOf(FormData);
        return jsonResponse({ id: 11, body: "Shipped!" }, 201);
      }
      if (s.includes("/tracktime/") && init?.method === "GET") {
        return jsonResponse([{ id: 20, working_time: 45, end_date_time: "2026-12-02T10:00:00Z" }]);
      }
      if (s.includes("/tracktime/") && init?.method === "POST") {
        return new Response(null, { status: 204 });
      }
      if (s.endsWith("/activity/")) {
        return jsonResponse({ next: null, previous: null, results: [{ id: 30, action: "updated" }] });
      }
      throw new Error(`Unexpected URL: ${s}`);
    });

    const client = createApiClient({
      baseUrl: "https://api.example.test",
      fetch: fetcher,
    });

    const items = await fetchSprintTaskChecklist(TASK_SCOPE, client);
    expect(items).toHaveLength(1);

    const added = await createSprintTaskChecklistItem(
      TASK_SCOPE,
      { task: 5, title: "Step 2", description: "", is_checked: false, ordering: 2 },
      client,
    );
    expect(added.id).toBe(2);

    const toggled = await updateSprintTaskChecklistItem(
      { ...TASK_SCOPE, itemId: 1 },
      { is_checked: true },
      client,
    );
    expect(toggled.is_checked).toBe(true);

    const comments = await fetchSprintTaskComments(TASK_SCOPE, client);
    expect(comments.results[0].body).toBe("Looks good");

    const posted = await createSprintTaskComment(TASK_SCOPE, { body: "Shipped!" }, client);
    expect(posted.body).toBe("Shipped!");

    const entries = await fetchSprintTaskTimeEntries(TASK_SCOPE, client);
    expect(entries[0].working_time).toBe(45);

    await expect(
      trackSprintTaskTime(
        TASK_SCOPE,
        { work_date: "2026-12-02", working_time: 30 },
        client,
      ),
    ).resolves.toBeUndefined();

    const activity = await fetchSprintTaskActivities(TASK_SCOPE, client);
    expect(activity.results[0].id).toBe(30);
  });

  test("rejects cancelled requests before fetch", async () => {
    const fetcher = jest.fn<ApiFetch>();
    const client = createApiClient({
      baseUrl: "https://api.example.test",
      fetch: fetcher,
    });
    const controller = new AbortController();
    controller.abort();

    await expect(
      fetchMyTasksPage(0, 20, client, controller.signal),
    ).rejects.toMatchObject({ kind: "cancelled" } satisfies Partial<ApiError>);
    expect(fetcher).not.toHaveBeenCalled();
  });

  test("handles subtasks, dependencies, attachments, and comment deletion", async () => {
    const fetcher = jest.fn<ApiFetch>(async (url, init) => {
      const s = String(url);
      if (s.endsWith("/subtask-list-view/")) {
        return jsonResponse([{ id: 77, title: "Sub 1", status_name: "Todo", priority: "normal", assignees: [] }]);
      }
      if (s.endsWith("/dependencies/") && init?.method === "GET") {
        return jsonResponse([{ id: 88, reason: "API wait", status: "active", depend_on_task: { id: 9, title: "Backend" } }]);
      }
      if (s.endsWith("/dependencies/88/") && init?.method === "PATCH") {
        return jsonResponse({ id: 88, reason: "API wait", status: "resolved", depend_on_task: { id: 9, title: "Backend" } });
      }
      if (s.endsWith("/dependencies/88/") && init?.method === "DELETE") {
        return new Response(null, { status: 204 });
      }
      if (s.endsWith("/attachments/") && init?.method === "GET") {
        return jsonResponse([{ id: 66, original_name: "spec.pdf", file: "/media/spec.pdf" }]);
      }
      if (s.endsWith("/attachments/bulk/") && init?.method === "DELETE") {
        return new Response(null, { status: 204 });
      }
      if (s.endsWith("/comments/11/") && init?.method === "DELETE") {
        return new Response(null, { status: 204 });
      }
      throw new Error(`Unexpected URL: ${s}`);
    });

    const client = createApiClient({
      baseUrl: "https://api.example.test",
      fetch: fetcher,
    });

    const subs = await fetchSubtaskListView(TASK_SCOPE, client);
    expect(subs[0].title).toBe("Sub 1");

    const deps = await fetchSprintTaskDependencies(TASK_SCOPE, client);
    expect(deps[0].status).toBe("active");

    const resolved = await updateSprintTaskDependency(
      { ...TASK_SCOPE, dependencyId: 88 },
      { status: "resolved" },
      client,
    );
    expect(resolved.status).toBe("resolved");

    await expect(
      deleteSprintTaskDependency({ ...TASK_SCOPE, dependencyId: 88 }, client),
    ).resolves.toBeUndefined();

    const atts = await fetchSprintTaskAttachments(TASK_SCOPE, client);
    expect(atts[0].original_name).toBe("spec.pdf");

    await expect(
      deleteSprintTaskAttachments(TASK_SCOPE, [66], client),
    ).resolves.toBeUndefined();

    await expect(
      deleteSprintTaskComment({ ...TASK_SCOPE, commentId: 11 }, client),
    ).resolves.toBeUndefined();
  });

  test("rejects empty or invalid bulk-create responses instead of returning undefined", async () => {
    const emptyFetcher = jest.fn<ApiFetch>(async () => jsonResponse([], 201));
    const emptyClient = createApiClient({
      baseUrl: "https://api.example.test",
      fetch: emptyFetcher,
    });
    await expect(
      createSprintTask(
        SCOPE,
        {
          title: "New task",
          description: "",
          status: 10,
          original_status: 10,
          sprint: 4,
          priority: "normal",
          start_date: null,
          due_date: null,
          position: 0,
          assignees: [],
        },
        emptyClient,
      ),
    ).rejects.toMatchObject({ kind: "response" } satisfies Partial<ApiError>);

    const objectFetcher = jest.fn<ApiFetch>(async () =>
      jsonResponse({ id: 42, title: "Single object" }, 201),
    );
    const objectClient = createApiClient({
      baseUrl: "https://api.example.test",
      fetch: objectFetcher,
    });
    const created = await createSprintTask(
      SCOPE,
      {
        title: "Single object",
        description: "",
        status: 10,
        original_status: 10,
        sprint: 4,
        priority: "normal",
        start_date: null,
        due_date: null,
        position: 0,
        assignees: [],
      },
      objectClient,
    );
    expect(created.id).toBe(42);
  });

  test("unwraps DRF bulk-create array validation errors in getApiErrorMessage", () => {
    const arrayErr = new ApiError("http", 400, [
      {},
      { due_date: ["Due date cannot exceed milestone end date."] },
    ]);
    expect(getApiErrorMessage(arrayErr, "Fallback")).toBe(
      "Due date cannot exceed milestone end date.",
    );

    const stringArrayErr = new ApiError("http", 400, [
      "Invalid task payload.",
    ]);
    expect(getApiErrorMessage(stringArrayErr, "Fallback")).toBe(
      "Invalid task payload.",
    );
  });
});
