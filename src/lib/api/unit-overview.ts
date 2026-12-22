import { apiClient } from "./authenticated-client";
import type { ApiOperation } from "./client";
import type { ApiRequestClient } from "./pagination";
import type {
  UnitOverview,
  UnitOverviewEnvelope,
  UnitOverviewNeedsAttention,
  UnitOverviewQuery,
  UnitOverviewTasks,
} from "./types";

export const UNIT_OVERVIEW_OPERATIONS = {
  overview: {
    method: "GET",
    path: "/business-unit/{unitId}/overview/",
    parameters: [{ name: "unitId", in: "path", required: true }],
  },
  needsAttention: {
    method: "GET",
    path: "/business-unit/{unitId}/overview/needs-attention/",
    parameters: [{ name: "unitId", in: "path", required: true }],
  },
  tasks: {
    method: "GET",
    path: "/business-unit/{unitId}/overview/tasks/",
    parameters: [{ name: "unitId", in: "path", required: true }],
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

function cleanQuery(query: UnitOverviewQuery = {}): Record<string, string | number> {
  const out: Record<string, string | number> = {};
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== "") {
      out[key] = value;
    }
  }
  return out;
}

/** Local `yyyy-MM-dd` for yesterday (matches web `dateRange({ preset: "overdue" })`). */
export function yesterdayIsoDate(reference: Date = new Date()): string {
  const d = new Date(reference.getFullYear(), reference.getMonth(), reference.getDate());
  d.setDate(d.getDate() - 1);
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${month}-${day}`;
}

export async function fetchUnitOverview(
  unitId: number,
  query: UnitOverviewQuery = {},
  client: ApiRequestClient = apiClient,
  signal?: AbortSignal,
): Promise<UnitOverview> {
  const res = (await client.request(UNIT_OVERVIEW_OPERATIONS.overview, {
    path: { unitId },
    query: cleanQuery(query),
    signal,
  })) as UnitOverview | UnitOverviewEnvelope;
  return unwrapEnvelope(res);
}

export async function fetchUnitNeedsAttention(
  unitId: number,
  query: UnitOverviewQuery = {},
  client: ApiRequestClient = apiClient,
  signal?: AbortSignal,
): Promise<UnitOverviewNeedsAttention> {
  const res = (await client.request(UNIT_OVERVIEW_OPERATIONS.needsAttention, {
    path: { unitId },
    query: cleanQuery(query),
    signal,
  })) as UnitOverviewNeedsAttention | { data: UnitOverviewNeedsAttention };
  return unwrapEnvelope(res);
}

export async function fetchUnitOverviewTasks(
  unitId: number,
  query: UnitOverviewQuery = {},
  client: ApiRequestClient = apiClient,
  signal?: AbortSignal,
): Promise<UnitOverviewTasks> {
  const res = (await client.request(UNIT_OVERVIEW_OPERATIONS.tasks, {
    path: { unitId },
    query: cleanQuery(query),
    signal,
  })) as UnitOverviewTasks | { data: UnitOverviewTasks };
  return unwrapEnvelope(res);
}
