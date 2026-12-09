import { apiClient } from "./authenticated-client";
import type { ApiOperation } from "./client";
import { requestPage } from "./pages";
import type { ApiRequestClient } from "./pagination";
import type {
  HoursBillability,
  HoursBulkResult,
  HoursEntry,
  HoursFilters,
  HoursSummary,
} from "./types";

export const HOURS_OPERATIONS = {
  summary: {
    method: "GET",
    path: "/pms/{unitId}/hours/summary/",
    parameters: [{ name: "unitId", in: "path", required: true }],
  },
  queues: {
    method: "GET",
    path: "/pms/{unitId}/hours/billing/queues/",
    parameters: [{ name: "unitId", in: "path", required: true }],
  },
  entries: {
    method: "GET",
    path: "/pms/{unitId}/hours/entries/",
    parameters: [{ name: "unitId", in: "path", required: true }],
  },
  approve: {
    method: "POST",
    path: "/pms/{unitId}/hours/entries/approve/",
    parameters: [{ name: "unitId", in: "path", required: true }],
  },
  billability: {
    method: "POST",
    path: "/pms/{unitId}/hours/entries/billability/",
    parameters: [{ name: "unitId", in: "path", required: true }],
  },
  returnEntries: {
    method: "POST",
    path: "/pms/{unitId}/hours/entries/return/",
    parameters: [{ name: "unitId", in: "path", required: true }],
  },
  invoice: {
    method: "POST",
    path: "/pms/{unitId}/hours/entries/invoice/",
    parameters: [{ name: "unitId", in: "path", required: true }],
  },
} as const satisfies Record<string, ApiOperation>;

export async function fetchHoursSummary(
  unitId: number,
  filters: HoursFilters = {},
  signal?: AbortSignal,
  client: ApiRequestClient = apiClient,
): Promise<HoursSummary> {
  return (await client.request(HOURS_OPERATIONS.summary, {
    path: { unitId },
    query: { ...filters },
    signal,
  })) as HoursSummary;
}

export interface HoursQueuesPermissions {
  can_review: boolean;
  can_invoice: boolean;
}

export async function fetchHoursQueuesPermissions(
  unitId: number,
  signal?: AbortSignal,
  client: ApiRequestClient = apiClient,
): Promise<HoursQueuesPermissions> {
  const res = (await client.request(HOURS_OPERATIONS.queues, {
    path: { unitId },
    query: { page_size: 1 },
    signal,
  })) as { permissions?: HoursQueuesPermissions };
  return res?.permissions ?? { can_review: false, can_invoice: false };
}

export function fetchHoursEntriesPage(
  unitId: number,
  filters: HoursFilters = {},
  next: string | null = null,
  signal?: AbortSignal,
  client: ApiRequestClient = apiClient,
) {
  return requestPage<HoursEntry>(
    HOURS_OPERATIONS.entries,
    {
      path: { unitId },
      query: { page_size: 20, ordering: "-work_date", ...filters },
      signal,
    },
    next,
    client,
  );
}

export async function approveHoursEntries(
  unitId: number,
  entryIds: number[],
  client: ApiRequestClient = apiClient,
): Promise<HoursBulkResult> {
  return (await client.request(HOURS_OPERATIONS.approve, {
    path: { unitId },
    body: { entry_ids: entryIds },
  })) as HoursBulkResult;
}

export async function setHoursEntriesBillability(
  unitId: number,
  entryIds: number[],
  billability: HoursBillability,
  reason: string,
  client: ApiRequestClient = apiClient,
): Promise<HoursBulkResult> {
  return (await client.request(HOURS_OPERATIONS.billability, {
    path: { unitId },
    body: { entry_ids: entryIds, billability, reason },
  })) as HoursBulkResult;
}

export async function returnHoursEntries(
  unitId: number,
  entryIds: number[],
  reason: string,
  client: ApiRequestClient = apiClient,
): Promise<HoursBulkResult> {
  return (await client.request(HOURS_OPERATIONS.returnEntries, {
    path: { unitId },
    body: { entry_ids: entryIds, reason },
  })) as HoursBulkResult;
}

export async function invoiceHoursEntries(
  unitId: number,
  entryIds: number[],
  invoiceReference: string,
  client: ApiRequestClient = apiClient,
): Promise<HoursBulkResult> {
  return (await client.request(HOURS_OPERATIONS.invoice, {
    path: { unitId },
    body: { entry_ids: entryIds, invoice_reference: invoiceReference },
  })) as HoursBulkResult;
}
