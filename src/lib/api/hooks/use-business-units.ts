import { useQuery } from "@tanstack/react-query";

import { qk } from "../query-keys";
import {
  fetchBusinessUnitDashboard,
  fetchBusinessUnitProjects,
  fetchBusinessUnits,
  fetchCurrentEmployee,
  fetchProjectDashboard,
} from "../units";

export function useBusinessUnits(enabled = true) {
  return useQuery({
    queryKey: qk.businessUnits,
    queryFn: ({ signal }) => fetchBusinessUnits(undefined, signal),
    enabled,
  });
}

export function useCurrentEmployee(enabled = true) {
  return useQuery({
    queryKey: qk.businessUnitMe,
    queryFn: ({ signal }) => fetchCurrentEmployee(undefined, signal),
    enabled,
  });
}

export function useBusinessUnitProjects(unitId: number | undefined) {
  return useQuery({
    queryKey: qk.businessUnitProjects(unitId ?? 0),
    queryFn: ({ signal }) => fetchBusinessUnitProjects(unitId!, undefined, signal),
    enabled: unitId !== undefined && Number.isFinite(unitId) && unitId > 0,
  });
}

export function useBusinessUnitDashboard(unitId: number | undefined) {
  return useQuery({
    queryKey: qk.businessUnitDashboard(unitId ?? 0),
    queryFn: ({ signal }) =>
      fetchBusinessUnitDashboard(unitId!, undefined, signal),
    enabled: unitId !== undefined && Number.isFinite(unitId) && unitId > 0,
  });
}

export function useProjectDashboard(
  unitId: number | undefined,
  projectId: number | undefined,
) {
  return useQuery({
    queryKey: qk.projectDashboard(unitId ?? 0, projectId ?? 0),
    queryFn: ({ signal }) =>
      fetchProjectDashboard(unitId!, projectId!, undefined, signal),
    enabled:
      unitId !== undefined &&
      projectId !== undefined &&
      Number.isFinite(unitId) &&
      Number.isFinite(projectId) &&
      unitId > 0 &&
      projectId > 0,
  });
}
