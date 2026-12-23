import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import {
  approveHoursEntries,
  fetchHoursEntriesPage,
  fetchHoursQueueCounts,
  fetchHoursQueuesPermissions,
  fetchHoursSummary,
  invoiceHoursEntries,
  returnHoursEntries,
  setHoursEntriesBillability,
} from "../hours";
import { qk } from "../query-keys";
import type { HoursBillability, HoursFilters } from "../types";

export function useHoursSummary(
  unitId: number,
  filters: HoursFilters = {},
  enabled = true,
) {
  return useQuery({
    queryKey: [...qk.hours(unitId), "summary", filters],
    queryFn: ({ signal }) => fetchHoursSummary(unitId, filters, signal),
    enabled: enabled && unitId > 0,
  });
}

export function useHoursPermissions(unitId: number, enabled = true) {
  return useQuery({
    queryKey: [...qk.hours(unitId), "permissions"],
    queryFn: ({ signal }) => fetchHoursQueuesPermissions(unitId, signal),
    enabled: enabled && unitId > 0,
    staleTime: 60_000,
  });
}

export function useHoursQueueCounts(
  unitId: number,
  filters: HoursFilters = {},
  enabled = true,
) {
  return useQuery({
    queryKey: [...qk.hours(unitId), "queue-counts", filters],
    queryFn: ({ signal }) => fetchHoursQueueCounts(unitId, filters, signal),
    enabled: enabled && unitId > 0,
  });
}

export function useHoursEntries(
  unitId: number,
  filters: HoursFilters = {},
  enabled = true,
) {
  return useInfiniteQuery({
    queryKey: [...qk.hours(unitId), "entries", filters],
    initialPageParam: null as string | null,
    queryFn: ({ pageParam, signal }) =>
      fetchHoursEntriesPage(unitId, filters, pageParam, signal),
    getNextPageParam: (lastPage) => lastPage.next,
    enabled: enabled && unitId > 0,
  });
}

export function useHoursActions(unitId: number) {
  const queryClient = useQueryClient();
  const invalidate = () =>
    queryClient.invalidateQueries({ queryKey: qk.hours(unitId) });

  const approve = useMutation({
    mutationFn: (entryIds: number[]) => approveHoursEntries(unitId, entryIds),
    onSuccess: invalidate,
  });

  const setBillability = useMutation({
    mutationFn: ({
      entryIds,
      billability,
      reason,
    }: {
      entryIds: number[];
      billability: HoursBillability;
      reason: string;
    }) => setHoursEntriesBillability(unitId, entryIds, billability, reason),
    onSuccess: invalidate,
  });

  const returnEntries = useMutation({
    mutationFn: ({
      entryIds,
      reason,
    }: {
      entryIds: number[];
      reason: string;
    }) => returnHoursEntries(unitId, entryIds, reason),
    onSuccess: invalidate,
  });

  const invoice = useMutation({
    mutationFn: ({
      entryIds,
      invoiceReference,
    }: {
      entryIds: number[];
      invoiceReference: string;
    }) => invoiceHoursEntries(unitId, entryIds, invoiceReference),
    onSuccess: invalidate,
  });

  return { approve, setBillability, returnEntries, invoice };
}
