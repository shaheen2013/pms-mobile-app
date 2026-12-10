import { apiClient } from "./authenticated-client";
import type { ApiOperation } from "./client";
import { requestAll } from "./pages";
import type { ApiRequestClient } from "./pagination";
import type {
  UnitClientMembership,
  UnitMembership,
  UnitRole,
} from "./types";

export const MEMBERS_ROLES_OPERATIONS = {
  memberships: {
    method: "GET",
    path: "/business-unit/{unitId}/memberships/",
    parameters: [{ name: "unitId", in: "path", required: true }],
  },
  roles: {
    method: "GET",
    path: "/business-unit/{unitId}/roles/",
    parameters: [{ name: "unitId", in: "path", required: true }],
  },
  clients: {
    method: "GET",
    path: "/business-unit/{unitId}/client-memberships/",
    parameters: [{ name: "unitId", in: "path", required: true }],
  },
} as const satisfies Record<string, ApiOperation>;

export function fetchUnitMemberships(
  unitId: number,
  client: ApiRequestClient = apiClient,
): Promise<UnitMembership[]> {
  return requestAll<UnitMembership>(
    MEMBERS_ROLES_OPERATIONS.memberships,
    { path: { unitId } },
    client,
  );
}

export async function fetchUnitRoles(
  unitId: number,
  signal?: AbortSignal,
  client: ApiRequestClient = apiClient,
): Promise<UnitRole[]> {
  const res = await client.request(MEMBERS_ROLES_OPERATIONS.roles, {
    path: { unitId },
    signal,
  });
  if (Array.isArray(res)) return res as UnitRole[];
  if (
    res &&
    typeof res === "object" &&
    Array.isArray((res as { results?: unknown }).results)
  ) {
    return (res as { results: UnitRole[] }).results;
  }
  return [];
}

export function fetchUnitClients(
  unitId: number,
  clientType: "client_user" | "onboard_client_user" = "client_user",
  client: ApiRequestClient = apiClient,
): Promise<UnitClientMembership[]> {
  return requestAll<UnitClientMembership>(
    MEMBERS_ROLES_OPERATIONS.clients,
    { path: { unitId }, query: { client_type: clientType } },
    client,
  );
}
