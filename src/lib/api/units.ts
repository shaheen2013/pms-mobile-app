import { apiClient } from "./authenticated-client";
import type { ApiOperation } from "./client";
import type { ApiRequestClient } from "./pagination";
import type {
  BusinessUnit,
  BusinessUnitDashboard,
  BusinessUnitDashboardEnvelope,
  BusinessUnitEmployeeProfile,
  BusinessUnitProject,
  ProjectDashboard,
  ProjectDashboardEnvelope,
} from "./types";

export const UNIT_OPERATIONS = {
  businessUnits: {
    method: "GET",
    path: "/business-unit/",
  },
  me: {
    method: "GET",
    path: "/business-unit/me/",
  },
  projects: {
    method: "GET",
    path: "/business-unit/{unitId}/projects/",
    parameters: [{ name: "unitId", in: "path", required: true }],
  },
  dashboard: {
    method: "GET",
    path: "/business-unit/{unitId}/dashboard/",
    parameters: [{ name: "unitId", in: "path", required: true }],
  },
  projectDashboard: {
    method: "GET",
    path: "/business-unit/{unitId}/projects/{projectId}/dashboard/",
    parameters: [
      { name: "unitId", in: "path", required: true },
      { name: "projectId", in: "path", required: true },
    ],
  },
} as const satisfies Record<string, ApiOperation>;

function unwrapEnvelope<T>(payload: T | { data: T }): T {
  if (
    payload &&
    typeof payload === "object" &&
    "data" in payload &&
    (payload as { data?: unknown }).data !== undefined
  ) {
    return (payload as { data: T }).data;
  }
  return payload as T;
}

export async function fetchBusinessUnits(
  client: ApiRequestClient = apiClient,
  signal?: AbortSignal,
): Promise<BusinessUnit[]> {
  const res = await client.request(UNIT_OPERATIONS.businessUnits, { signal });
  if (Array.isArray(res)) return res as BusinessUnit[];
  if (
    res &&
    typeof res === "object" &&
    Array.isArray((res as { results?: unknown }).results)
  ) {
    return (res as { results: BusinessUnit[] }).results;
  }
  return [];
}

export async function fetchCurrentEmployee(
  client: ApiRequestClient = apiClient,
  signal?: AbortSignal,
): Promise<BusinessUnitEmployeeProfile> {
  const res = await client.request(UNIT_OPERATIONS.me, { signal });
  return res as BusinessUnitEmployeeProfile;
}

export async function fetchBusinessUnitProjects(
  unitId: number,
  client: ApiRequestClient = apiClient,
  signal?: AbortSignal,
): Promise<BusinessUnitProject[]> {
  const res = await client.request(UNIT_OPERATIONS.projects, {
    path: { unitId },
    signal,
  });
  if (Array.isArray(res)) return res as BusinessUnitProject[];
  if (
    res &&
    typeof res === "object" &&
    Array.isArray((res as { results?: unknown }).results)
  ) {
    return (res as { results: BusinessUnitProject[] }).results;
  }
  return [];
}

export async function fetchBusinessUnitDashboard(
  unitId: number,
  client: ApiRequestClient = apiClient,
  signal?: AbortSignal,
): Promise<BusinessUnitDashboard> {
  const res = (await client.request(UNIT_OPERATIONS.dashboard, {
    path: { unitId },
    signal,
  })) as BusinessUnitDashboard | BusinessUnitDashboardEnvelope;
  return unwrapEnvelope(res);
}

export async function fetchProjectDashboard(
  unitId: number,
  projectId: number,
  client: ApiRequestClient = apiClient,
  signal?: AbortSignal,
): Promise<ProjectDashboard> {
  const res = (await client.request(UNIT_OPERATIONS.projectDashboard, {
    path: { unitId, projectId },
    signal,
  })) as ProjectDashboard | ProjectDashboardEnvelope;
  return unwrapEnvelope(res);
}
