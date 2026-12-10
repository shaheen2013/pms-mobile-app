import { useQuery } from "@tanstack/react-query";
import {
  fetchUnitClients,
  fetchUnitMemberships,
  fetchUnitRoles,
} from "../members-roles";
import { qk } from "../query-keys";

export function useUnitMemberships(unitId: number, enabled = true) {
  return useQuery({
    queryKey: qk.businessUnitMemberships(unitId),
    queryFn: () => fetchUnitMemberships(unitId),
    enabled: enabled && unitId > 0,
  });
}

export function useUnitRoles(unitId: number, enabled = true) {
  return useQuery({
    queryKey: qk.businessUnitRoles.all(unitId),
    queryFn: ({ signal }) => fetchUnitRoles(unitId, signal),
    enabled: enabled && unitId > 0,
  });
}

export function useUnitClients(
  unitId: number,
  clientType: "client_user" | "onboard_client_user" = "client_user",
  enabled = true,
) {
  return useQuery({
    queryKey: qk.clients(unitId, clientType),
    queryFn: () => fetchUnitClients(unitId, clientType),
    enabled: enabled && unitId > 0,
  });
}
