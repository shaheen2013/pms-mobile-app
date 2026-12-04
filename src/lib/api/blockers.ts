import { apiClient } from "./authenticated-client";
import type { ApiOperation } from "./client";
import type { ApiRequestClient } from "./pagination";
import type {
  BlockerAction,
  BlockerCounts,
  BlockerFilters,
  BlockerCreateInput,
  BlockerDetail,
  BlockerListItem,
  BlockerName,
  BlockerView,
} from "./types";

export const BLOCKER_OPERATIONS = {
  list: {
    method: "GET",
    path: "/pms/{unitId}/blockers/",
    parameters: [{ name: "unitId", in: "path", required: true }],
  },
  counts: {
    method: "GET",
    path: "/pms/{unitId}/blockers/counts/",
    parameters: [{ name: "unitId", in: "path", required: true }],
  },
  detail: {
    method: "GET",
    path: "/pms/{unitId}/blockers/{blockerId}/",
    parameters: [
      { name: "unitId", in: "path", required: true },
      { name: "blockerId", in: "path", required: true },
    ],
  },
  create: {
    method: "POST",
    path: "/pms/{unitId}/blockers/",
    parameters: [
      { name: "unitId", in: "path", required: true },
      { name: "data", in: "body", required: true },
    ],
  },
  delete: {
    method: "DELETE",
    path: "/pms/{unitId}/blockers/{blockerId}/",
    parameters: [
      { name: "unitId", in: "path", required: true },
      { name: "blockerId", in: "path", required: true },
    ],
  },
  action: {
    method: "POST",
    path: "/pms/{unitId}/blockers/{blockerId}/{actionKind}/",
    parameters: [
      { name: "unitId", in: "path", required: true },
      { name: "blockerId", in: "path", required: true },
      { name: "actionKind", in: "path", required: true },
    ],
  },
} as const satisfies Record<string, ApiOperation>;

export function resolveBlockerName(value: BlockerName): string {
  if (!value) return "";
  if (typeof value === "string") return value;
  return value.full_name ?? value.name ?? value.title ?? "";
}

export async function fetchBlockers(
  unitId: number,
  view: BlockerView = "all",
  client: ApiRequestClient = apiClient,
  signal?: AbortSignal,
  filters: BlockerFilters = {},
): Promise<BlockerListItem[]> {
  const res = await client.request(BLOCKER_OPERATIONS.list, {
    path: { unitId },
    query: { ...filters, ...(view !== "all" ? { view } : {}) },
    signal,
  });
  if (Array.isArray(res)) return res as BlockerListItem[];
  if (
    res &&
    typeof res === "object" &&
    Array.isArray((res as { results?: unknown }).results)
  ) {
    return (res as { results: BlockerListItem[] }).results;
  }
  return [];
}

export async function fetchBlockerCounts(
  unitId: number,
  client: ApiRequestClient = apiClient,
  signal?: AbortSignal,
  filters: BlockerFilters = {},
): Promise<BlockerCounts> {
  const res = await client.request(BLOCKER_OPERATIONS.counts, {
    path: { unitId },
    query: { ...filters },
    signal,
  });
  return (res ?? {}) as BlockerCounts;
}

export async function fetchBlocker(
  unitId: number,
  blockerId: number,
  client: ApiRequestClient = apiClient,
  signal?: AbortSignal,
): Promise<BlockerDetail> {
  const res = await client.request(BLOCKER_OPERATIONS.detail, {
    path: { unitId, blockerId },
    signal,
  });
  return res as BlockerDetail;
}

export async function createBlocker(
  unitId: number,
  input: BlockerCreateInput,
  client: ApiRequestClient = apiClient,
  signal?: AbortSignal,
): Promise<BlockerDetail> {
  const res = await client.request(BLOCKER_OPERATIONS.create, {
    path: { unitId },
    body: input,
    signal,
  });
  return res as BlockerDetail;
}

export async function runBlockerAction(
  unitId: number,
  blockerId: number,
  action: BlockerAction,
  client: ApiRequestClient = apiClient,
  signal?: AbortSignal,
): Promise<BlockerDetail> {
  const res = await client.request(BLOCKER_OPERATIONS.action, {
    path: { unitId, blockerId, actionKind: action.kind },
    body: action.body ?? {},
    signal,
  });
  return res as BlockerDetail;
}

export async function deleteBlocker(
  unitId: number,
  blockerId: number,
  client: ApiRequestClient = apiClient,
  signal?: AbortSignal,
): Promise<void> {
  await client.request(BLOCKER_OPERATIONS.delete, {
    path: { unitId, blockerId },
    signal,
  });
}
