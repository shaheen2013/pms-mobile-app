import { useInfiniteQuery, useQuery } from "@tanstack/react-query";

import { qk } from "../query-keys";
import {
  fetchUnitNeedsAttention,
  fetchUnitOverview,
  fetchUnitOverviewTasks,
} from "../unit-overview";
import type { UnitOverviewQuery } from "../types";

const ATTENTION_PAGE_SIZE = 20;

function isValidUnitId(unitId: number | undefined): unitId is number {
  return unitId !== undefined && Number.isFinite(unitId) && unitId > 0;
}

export function useUnitOverview(
  unitId: number | undefined,
  query: UnitOverviewQuery = {},
  enabled = true,
) {
  return useQuery({
    queryKey: [...qk.unitOverview(unitId ?? 0, ""), query] as const,
    queryFn: ({ signal }) => fetchUnitOverview(unitId!, query, undefined, signal),
    enabled: enabled && isValidUnitId(unitId),
  });
}

export function useUnitNeedsAttention(
  unitId: number | undefined,
  enabled = true,
) {
  return useInfiniteQuery({
    queryKey: qk.unitOverview(unitId ?? 0, "needs-attention"),
    initialPageParam: 1,
    queryFn: ({ pageParam, signal }) =>
      fetchUnitNeedsAttention(
        unitId!,
        { page: pageParam, page_size: ATTENTION_PAGE_SIZE },
        undefined,
        signal,
      ),
    getNextPageParam: (lastPage, allPages) =>
      lastPage.next ? (lastPage.page || allPages.length) + 1 : undefined,
    enabled: enabled && isValidUnitId(unitId),
  });
}

export function useUnitOverviewTasks(
  unitId: number | undefined,
  query: UnitOverviewQuery = {},
  enabled = true,
) {
  return useInfiniteQuery({
    queryKey: [...qk.unitOverview(unitId ?? 0, "tasks"), query] as const,
    initialPageParam: 1,
    queryFn: ({ pageParam, signal }) =>
      fetchUnitOverviewTasks(
        unitId!,
        {
          group_by: "none",
          ...query,
          page: pageParam,
          page_size: ATTENTION_PAGE_SIZE,
        },
        undefined,
        signal,
      ),
    getNextPageParam: (lastPage, allPages) =>
      lastPage.next ? (lastPage.page || allPages.length) + 1 : undefined,
    enabled: enabled && isValidUnitId(unitId),
  });
}
