import { apiClient } from "./authenticated-client";
import type { ApiOperation } from "./client";
import { collectPages, type ApiRequestClient } from "./pagination";
import type { Milestone, SprintListItem, SprintStatus } from "./types";

export interface MilestoneInput {
  name: string;
  description: string;
  start_date: string | null;
  end_date: string | null;
  is_active: boolean;
  order: number;
  /** Estimate in minutes. */
  estimated_hours: number;
  status?: string;
}

export interface SprintInput {
  project: number;
  milestone: number;
  name: string;
  start_date: string;
  end_date: string;
  is_active: boolean;
  order: number;
  /** Estimate in minutes. */
  estimated_hours: number;
  status?: string;
  priority?: "urgent" | "high" | "normal" | "low";
}

export const MILESTONE_OPERATIONS = {
  list: {
    method: "GET",
    path: "/pms/{unitId}/projects/{projectId}/milestones/",
    parameters: [
      { name: "unitId", in: "path", required: true },
      { name: "projectId", in: "path", required: true },
    ],
  },
  create: {
    method: "POST",
    path: "/pms/{unitId}/projects/{projectId}/milestones/",
    parameters: [
      { name: "unitId", in: "path", required: true },
      { name: "projectId", in: "path", required: true },
    ],
  },
  update: {
    method: "PATCH",
    path: "/pms/{unitId}/projects/{projectId}/milestones/{milestoneId}/",
    parameters: [
      { name: "unitId", in: "path", required: true },
      { name: "projectId", in: "path", required: true },
      { name: "milestoneId", in: "path", required: true },
    ],
  },
  delete: {
    method: "DELETE",
    path: "/pms/{unitId}/projects/{projectId}/milestones/{milestoneId}/",
    parameters: [
      { name: "unitId", in: "path", required: true },
      { name: "projectId", in: "path", required: true },
      { name: "milestoneId", in: "path", required: true },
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
  createSprint: {
    method: "POST",
    path: "/pms/{unitId}/projects/{projectId}/milestones/{milestoneId}/sprints/",
    parameters: [
      { name: "unitId", in: "path", required: true },
      { name: "projectId", in: "path", required: true },
      { name: "milestoneId", in: "path", required: true },
    ],
  },
  updateSprint: {
    method: "PATCH",
    path: "/pms/{unitId}/projects/{projectId}/milestones/{milestoneId}/sprints/{sprintId}/",
    parameters: [
      { name: "unitId", in: "path", required: true },
      { name: "projectId", in: "path", required: true },
      { name: "milestoneId", in: "path", required: true },
      { name: "sprintId", in: "path", required: true },
    ],
  },
  deleteSprint: {
    method: "DELETE",
    path: "/pms/{unitId}/projects/{projectId}/milestones/{milestoneId}/sprints/{sprintId}/",
    parameters: [
      { name: "unitId", in: "path", required: true },
      { name: "projectId", in: "path", required: true },
      { name: "milestoneId", in: "path", required: true },
      { name: "sprintId", in: "path", required: true },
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

export async function createProjectMilestone(
  unitId: number,
  projectId: number,
  input: MilestoneInput,
  client: ApiRequestClient = apiClient,
): Promise<Milestone> {
  return (await client.request(MILESTONE_OPERATIONS.create, {
    path: { unitId, projectId },
    body: input,
  })) as Milestone;
}

export async function updateProjectMilestone(
  unitId: number,
  projectId: number,
  milestoneId: number,
  input: Partial<MilestoneInput>,
  client: ApiRequestClient = apiClient,
): Promise<Milestone> {
  return (await client.request(MILESTONE_OPERATIONS.update, {
    path: { unitId, projectId, milestoneId },
    body: input,
  })) as Milestone;
}

export async function deleteProjectMilestone(
  unitId: number,
  projectId: number,
  milestoneId: number,
  client: ApiRequestClient = apiClient,
): Promise<void> {
  await client.request(MILESTONE_OPERATIONS.delete, {
    path: { unitId, projectId, milestoneId },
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

export async function createMilestoneSprint(
  unitId: number,
  projectId: number,
  milestoneId: number,
  input: SprintInput,
  client: ApiRequestClient = apiClient,
): Promise<SprintListItem> {
  return (await client.request(MILESTONE_OPERATIONS.createSprint, {
    path: { unitId, projectId, milestoneId },
    body: input,
  })) as SprintListItem;
}

export async function updateMilestoneSprint(
  unitId: number,
  projectId: number,
  milestoneId: number,
  sprintId: number,
  input: Partial<SprintInput>,
  client: ApiRequestClient = apiClient,
): Promise<SprintListItem> {
  return (await client.request(MILESTONE_OPERATIONS.updateSprint, {
    path: { unitId, projectId, milestoneId, sprintId },
    body: input,
  })) as SprintListItem;
}

export async function deleteMilestoneSprint(
  unitId: number,
  projectId: number,
  milestoneId: number,
  sprintId: number,
  client: ApiRequestClient = apiClient,
): Promise<void> {
  await client.request(MILESTONE_OPERATIONS.deleteSprint, {
    path: { unitId, projectId, milestoneId, sprintId },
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
