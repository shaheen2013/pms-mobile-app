import { useQuery } from "@tanstack/react-query";
import { apiClient } from "../authenticated-client";
import { qk } from "../query-keys";
import { requestAll } from "../pages";

type Role = {
  name?: string;
  is_ownership?: boolean;
  permissions: { condition: string }[];
};
type UnitMembership = {
  is_active: boolean;
  is_superuser?: boolean;
  role: Role | null;
};
type ProjectMembership = { id: number; unit_role: Role | null };
export type ProjectMember = {
  id: number;
  unit_member: {
    member: {
      id: number;
      full_name: string;
      email?: string | null;
      image: string | null;
    };
  };
};

export function grantedPermission(
  unit: UnitMembership | undefined,
  project: ProjectMembership | undefined,
  condition: string,
  inProject: boolean,
): boolean {
  if (
    unit?.is_superuser ||
    (unit?.is_active &&
      unit.role?.permissions.some(
        (p) => p.condition === "business_unit.business_unit_head",
      ))
  )
    return true;
  if (!inProject && !unit?.is_active) return false;
  return (
    (inProject ? project?.unit_role : unit?.role)?.permissions.some(
      (p) => p.condition === condition,
    ) ?? false
  );
}

export function useUnitPermissions(unitId: number) {
  const unit = useQuery({
    queryKey: qk.myUnitPermissions(unitId),
    queryFn: async ({ signal }) =>
      (await apiClient.request(
        {
          method: "GET",
          path: "/business-unit/{unitId}/memberships/permission/",
        },
        { path: { unitId }, signal },
      )) as UnitMembership,
    enabled: unitId > 0,
    staleTime: 300_000,
  });
  const can = (condition: string) =>
    grantedPermission(unit.data, undefined, condition, false);
  const hasOwnership = Boolean(unit.data?.is_active && unit.data.role?.is_ownership);
  return {
    can,
    roleName: unit.data?.role?.name ?? null,
    isSuperuser: Boolean(unit.data?.is_superuser),
    hasOwnership,
    isReady: !unit.isLoading,
    isLoading: unit.isLoading,
    error: unit.error,
  };
}

export function useTaskPermissions(unitId: number, projectId: number) {
  const unit = useQuery({
    queryKey: qk.myUnitPermissions(unitId),
    queryFn: async ({ signal }) =>
      (await apiClient.request(
        {
          method: "GET",
          path: "/business-unit/{unitId}/memberships/permission/",
        },
        { path: { unitId }, signal },
      )) as UnitMembership,
    enabled: unitId > 0,
    staleTime: 300_000,
  });
  const superuser = grantedPermission(unit.data, undefined, "", false);
  const project = useQuery({
    queryKey: qk.myProjectPermissions(unitId, projectId),
    queryFn: async ({ signal }) =>
      (await apiClient.request(
        {
          method: "GET",
          path: "/pms/{unitId}/projects/{projectId}/project-members/permissions/",
        },
        { path: { unitId, projectId }, signal },
      )) as ProjectMembership,
    enabled: unit.isSuccess && !superuser && projectId > 0,
    staleTime: 300_000,
  });
  const can = (condition: string) =>
    grantedPermission(unit.data, project.data, condition, true);
  return {
    can,
    canMoveToStatus: (category: 0 | 1 | 2 | 3) => can(["pms.can_move_not_started_status", "pms.can_move_active_status", "pms.can_move_done_status", "pms.can_move_closed_status"][category]),
    canAdd: can("pms.add_task"),
    canChange: can("pms.change_task"),
    canDelete: can("pms.delete_task"),
    error: unit.error ?? project.error,
    isLoading: unit.isLoading || (!superuser && project.isLoading),
    refetch: () => {
      if (unit.error) void unit.refetch();
      if (!superuser && project.error) void project.refetch();
    },
  };
}

export function useProjectMembers(unitId: number, projectId: number) {
  return useQuery({
    queryKey: ["project-members", unitId, projectId],
    queryFn: ({ signal }) =>
      requestAll<ProjectMember>(
        {
          method: "GET",
          path: "/pms/{unitId}/projects/{projectId}/project-members/",
        },
        { path: { unitId, projectId }, signal },
      ),
    enabled: unitId > 0 && projectId > 0,
  });
}
