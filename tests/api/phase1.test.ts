import { describe, expect, jest, test } from "@jest/globals";

import { ApiError, createApiClient, type ApiFetch } from "@/lib/api/client";
import {
  fetchBusinessUnitDashboard,
  fetchBusinessUnitProjects,
  fetchBusinessUnits,
  fetchCurrentEmployee,
  fetchProjectDashboard,
} from "@/lib/api/units";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

describe("Phase 1 business-unit & project APIs", () => {
  test("fetches business units and current employee profile", async () => {
    const fetcher = jest.fn<ApiFetch>(async (url) => {
      if (String(url).endsWith("/business-unit/")) {
        return jsonResponse([
          { id: 1, name: "Mediusware" },
          { id: 2, name: "Mobile SBU" },
        ]);
      }
      if (String(url).endsWith("/business-unit/me/")) {
        return jsonResponse({
          id: 42,
          full_name: "Md Solyman",
          email: "solyman@mediusware.com",
          designation: "Software Engineer",
        });
      }
      throw new Error(`Unexpected URL: ${url}`);
    });

    const client = createApiClient({
      baseUrl: "https://api.example.test",
      fetch: fetcher,
      getAccessToken: () => "jwt-token",
    });

    const units = await fetchBusinessUnits(client);
    expect(units).toHaveLength(2);
    expect(units[1].name).toBe("Mobile SBU");

    const me = await fetchCurrentEmployee(client);
    expect(me.full_name).toBe("Md Solyman");
    expect(me.designation).toBe("Software Engineer");
  });

  test("fetches unit projects and unwraps unit & project dashboard envelopes", async () => {
    const fetcher = jest.fn<ApiFetch>(async (url) => {
      if (String(url).endsWith("/business-unit/3/projects/")) {
        return jsonResponse([
          {
            id: 10,
            title: "PMS Mobile",
            web_title: null,
            description: "Expo app",
            active: true,
            onboarding: false,
          },
        ]);
      }
      if (String(url).endsWith("/business-unit/3/dashboard/")) {
        return jsonResponse({
          status: "success",
          data: {
            business_unit: { id: 3, name: "Product SBU" },
            total_projects: 5,
            total_active_projects: 4,
            total_milestones: 12,
            total_active_milestones: 6,
            total_overdue_milestones: 1,
            total_sprints: 20,
            total_active_sprints: 3,
            total_running_sprints: 2,
            total_active_project_members: 10,
            total_active_project_assignments: 14,
            total_active_unit_members: 12,
            total_unassigned_unit_members: 2,
            tasks: {
              total: 100,
              not_started: 20,
              in_progress: 30,
              done: 40,
              closed: 10,
              overdue: 4,
              unassigned: 5,
              completion_rate: 50,
              by_priority: { urgent: 2, high: 8, normal: 70, low: 20 },
            },
            time: {
              estimated_minutes: 600,
              estimated_hours: 10,
              logged_minutes: 300,
              logged_hours: 5,
            },
            recent_projects: [
              {
                id: 10,
                title: "PMS Mobile",
                active: true,
                created_at: "2026-11-01T00:00:00Z",
              },
            ],
          },
        });
      }
      if (String(url).endsWith("/business-unit/3/projects/10/dashboard/")) {
        return jsonResponse({
          status: "success",
          data: {
            project: {
              id: 10,
              title: "PMS Mobile",
              active: true,
              created_at: "2026-11-01T00:00:00Z",
            },
            milestones: {
              total: 3,
              active: 2,
              overdue: 0,
              items: [
                {
                  id: 99,
                  name: "Phase 1",
                  start_date: "2026-12-01",
                  end_date: "2026-12-15",
                  tasks_total: 10,
                  tasks_done: 7,
                  is_active: true,
                },
              ],
            },
            sprints: { total: 4, active: 1, running: 1 },
          },
        });
      }
      throw new Error(`Unexpected URL: ${url}`);
    });

    const client = createApiClient({
      baseUrl: "https://api.example.test",
      fetch: fetcher,
    });

    const projects = await fetchBusinessUnitProjects(3, client);
    expect(projects[0].title).toBe("PMS Mobile");

    const unitDashboard = await fetchBusinessUnitDashboard(3, client);
    expect(unitDashboard.total_active_projects).toBe(4);
    expect(unitDashboard.tasks.completion_rate).toBe(50);

    const projectDashboard = await fetchProjectDashboard(3, 10, client);
    expect(projectDashboard.project.title).toBe("PMS Mobile");
    expect(projectDashboard.milestones.items[0].tasks_done).toBe(7);
  });

  test("preserves HTTP 403 error and AbortSignal cancellation", async () => {
    const fetcher = jest.fn<ApiFetch>(async () =>
      jsonResponse({ detail: "Permission denied" }, 403),
    );
    const client = createApiClient({
      baseUrl: "https://api.example.test",
      fetch: fetcher,
    });

    await expect(fetchBusinessUnitDashboard(99, client)).rejects.toMatchObject({
      kind: "http",
      status: 403,
    } satisfies Partial<ApiError>);

    const controller = new AbortController();
    controller.abort();
    await expect(
      fetchBusinessUnitProjects(99, client, controller.signal),
    ).rejects.toMatchObject({
      kind: "cancelled",
    } satisfies Partial<ApiError>);
  });
});
