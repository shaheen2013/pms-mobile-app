import { apiClient } from "./authenticated-client";
import type { ApiOperation } from "./client";
import { collectPages, type ApiRequestClient } from "./pagination";
import type { Milestone, SprintListItem, SprintStatus } from "./types";

export const MILESTONE_OPERATIONS = {
  list: {
    method: "GET",
    path: "/pms/{unitId}/projects/{projectId}/milestones/",
    parameters: [
      { name: "unitId", in: "path", required: true },
      { name: "projectId", in: "path", required: true },
    ],
  },
  sprints: {
    method: "GET",
    path: "/pms/{unitId}/projects/{projectId}/milestones/{milestoneId}/sprints/",
    parameters: [
      { name: "unitId", in: "path", required: true },
      { name: "projectId", in: "path", required: true },
      { name: "milestoneId", in: "path", required: true },
    ],
  },
  sprintStatuses: {
    method: "GET",
    path: "/pms/{unitId}/projects/{projectId}/milestones/{milestoneId}/sprints/{sprintId}/statuses/",
    parameters: [
      { name: "unitId", in: "path", required: true },
      { name: "projectId", in: "path", required: true },
      { name: "milestoneId", in: "path", required: true },
      { name: "sprintId", in: "path", required: true },
    ],
  },
} as const satisfies Record<string, ApiOperation>;

export async function fetchProjectMilestones(
  unitId: number,
  projectId: number,
  client: ApiRequestClient = apiClient,
  signal?: AbortSignal,
): Promise<Milestone[]> {
  return collectPages<Milestone>(client, MILESTONE_OPERATIONS.list, {
    path: { unitId, projectId },
    query: { page_size: 100 },
    signal,
  });
}

export async function fetchProjectMilestoneSprints(
  unitId: number,
  projectId: number,
  milestoneId: number,
  client: ApiRequestClient = apiClient,
  signal?: AbortSignal,
): Promise<SprintListItem[]> {
  return collectPages<SprintListItem>(client, MILESTONE_OPERATIONS.sprints, {
    path: { unitId, projectId, milestoneId },
    query: { page_size: 100 },
    signal,
  });
}

export async function fetchSprintStatuses(
  unitId: number,
  projectId: number,
  milestoneId: number,
  sprintId: number,
  client: ApiRequestClient = apiClient,
  signal?: AbortSignal,
): Promise<SprintStatus[]> {
  const res = await client.request(MILESTONE_OPERATIONS.sprintStatuses, {
    path: { unitId, projectId, milestoneId, sprintId },
    signal,
  });
  return Array.isArray(res) ? (res as SprintStatus[]) : [];
}
