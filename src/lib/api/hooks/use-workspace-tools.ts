import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { qk } from "../query-keys";
import {
  fetchCompetitorsPage,
  fetchCredentialCategories,
  fetchCredentialsPage,
  fetchDiscoveryLogsPage,
  fetchMeetingDetail,
  fetchMeetingsPage,
  fetchPlaybooksPage,
  fetchProjectBriefsPage,
  fetchProjectDocumentsPage,
  fetchTrashPage,
  fetchUnitActivityLogsPage,
  generateMeetingSummary,
  markPlaybookRead,
  restoreTrashTask,
  revealVaultCredential,
} from "../workspace-tools";

export function useTrashTasks(enabled = true) {
  return useInfiniteQuery({
    queryKey: qk.trash,
    initialPageParam: null as string | null,
    queryFn: ({ pageParam, signal }) => fetchTrashPage(pageParam, signal),
    getNextPageParam: (lastPage) => lastPage.next,
    enabled,
  });
}

export function useRestoreTrashTask() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (taskId: number) => restoreTrashTask(taskId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: qk.trash });
      void queryClient.invalidateQueries({ queryKey: qk.tasks.all });
    },
  });
}

export function useVaultCredentials(
  unitId: number,
  filters: { search?: string; categoryId?: number; scope?: "unit" | "product" } = {},
  enabled = true,
) {
  return useInfiniteQuery({
    queryKey: [...qk.credentials(unitId), filters],
    initialPageParam: null as string | null,
    queryFn: ({ pageParam, signal }) =>
      fetchCredentialsPage(unitId, filters, pageParam, signal),
    getNextPageParam: (lastPage) => lastPage.next,
    enabled: enabled && unitId > 0,
  });
}

export function useCredentialCategories(unitId: number, enabled = true) {
  return useQuery({
    queryKey: qk.credentialCategories(unitId),
    queryFn: ({ signal }) => fetchCredentialCategories(unitId, signal),
    enabled: enabled && unitId > 0,
  });
}

export function useRevealCredential(unitId: number) {
  return useMutation({
    mutationFn: (credentialId: number) =>
      revealVaultCredential(unitId, credentialId),
  });
}

export function usePlaybooks(unitId: number, search = "", enabled = true) {
  return useInfiniteQuery({
    queryKey: [...qk.guidance(unitId), search.trim()],
    initialPageParam: null as string | null,
    queryFn: ({ pageParam, signal }) =>
      fetchPlaybooksPage(unitId, search, pageParam, signal),
    getNextPageParam: (lastPage) => lastPage.next,
    enabled: enabled && unitId > 0,
  });
}

export function useMarkPlaybookRead(unitId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (playbookId: number) => markPlaybookRead(unitId, playbookId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: qk.guidance(unitId) });
    },
  });
}

export function useUnitActivityLogs(
  unitId: number,
  projectId?: number,
  enabled = true,
) {
  return useInfiniteQuery({
    queryKey: qk.activityLogs(unitId, projectId),
    initialPageParam: null as string | null,
    queryFn: ({ pageParam, signal }) =>
      fetchUnitActivityLogsPage(unitId, projectId, pageParam, signal),
    getNextPageParam: (lastPage) => lastPage.next,
    enabled: enabled && unitId > 0,
  });
}

export function useProjectMeetings(
  unitId: number,
  projectId: number,
  search = "",
  enabled = true,
) {
  return useInfiniteQuery({
    queryKey: [...qk.meetings(unitId, projectId), search.trim()],
    initialPageParam: null as string | null,
    queryFn: ({ pageParam, signal }) =>
      fetchMeetingsPage(unitId, projectId, search, pageParam, signal),
    getNextPageParam: (lastPage) => lastPage.next,
    enabled: enabled && unitId > 0 && projectId > 0,
  });
}

export function useMeetingDetail(
  unitId: number,
  projectId: number,
  meetingId: number,
  enabled = true,
) {
  return useQuery({
    queryKey: qk.meetingDetail(unitId, projectId, meetingId),
    queryFn: ({ signal }) =>
      fetchMeetingDetail(unitId, projectId, meetingId, signal),
    enabled: enabled && unitId > 0 && projectId > 0 && meetingId > 0,
  });
}

export function useGenerateMeetingSummary(unitId: number, projectId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (meetingId: number) =>
      generateMeetingSummary(unitId, projectId, meetingId),
    onSuccess: (updated) => {
      void queryClient.invalidateQueries({
        queryKey: qk.meetings(unitId, projectId),
      });
      void queryClient.setQueryData(
        qk.meetingDetail(unitId, projectId, updated.id),
        updated,
      );
    },
  });
}

export function useProjectBriefs(
  unitId: number,
  projectId: number,
  enabled = true,
) {
  return useQuery({
    queryKey: qk.projectKnowledge(unitId, projectId, "briefs"),
    queryFn: ({ signal }) => fetchProjectBriefsPage(unitId, projectId, signal),
    enabled: enabled && unitId > 0 && projectId > 0,
  });
}

export function useDiscoveryLogs(
  unitId: number,
  projectId: number,
  enabled = true,
) {
  return useQuery({
    queryKey: qk.projectKnowledge(unitId, projectId, "discovery"),
    queryFn: ({ signal }) => fetchDiscoveryLogsPage(unitId, projectId, signal),
    enabled: enabled && unitId > 0 && projectId > 0,
  });
}

export function useCompetitors(
  unitId: number,
  projectId: number,
  enabled = true,
) {
  return useQuery({
    queryKey: qk.projectKnowledge(unitId, projectId, "competitors"),
    queryFn: ({ signal }) => fetchCompetitorsPage(unitId, projectId, signal),
    enabled: enabled && unitId > 0 && projectId > 0,
  });
}

export function useProjectDocuments(
  unitId: number,
  projectId: number,
  enabled = true,
) {
  return useQuery({
    queryKey: qk.projectKnowledge(unitId, projectId, "documents"),
    queryFn: ({ signal }) =>
      fetchProjectDocumentsPage(unitId, projectId, signal),
    enabled: enabled && unitId > 0 && projectId > 0,
  });
}
