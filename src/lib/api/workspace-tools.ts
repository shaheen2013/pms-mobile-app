import { apiClient } from "./authenticated-client";
import type { ApiOperation } from "./client";
import { requestPage } from "./pages";
import type { ApiRequestClient } from "./pagination";
import type {
  CompetitorItem,
  CredentialCategory,
  DiscoveryLogItem,
  PlaybookItem,
  PmsMeeting,
  ProjectBriefItem,
  ProjectDocumentItem,
  TrashTask,
  UnitActivityLog,
  VaultCredential,
  VaultCredentialDetail,
} from "./types";

export const WORKSPACE_TOOL_OPERATIONS = {
  trashList: { method: "GET", path: "/pms/trash/" },
  trashRestore: {
    method: "POST",
    path: "/pms/trash/{taskId}/restore/",
    parameters: [{ name: "taskId", in: "path", required: true }],
  },
  credentialsList: {
    method: "GET",
    path: "/pms/{unitId}/credentials/",
    parameters: [{ name: "unitId", in: "path", required: true }],
  },
  credentialReveal: {
    method: "POST",
    path: "/pms/{unitId}/credentials/{credentialId}/reveal/",
    parameters: [
      { name: "unitId", in: "path", required: true },
      { name: "credentialId", in: "path", required: true },
    ],
  },
  credentialCategories: {
    method: "GET",
    path: "/pms/{unitId}/credential-categories/",
    parameters: [{ name: "unitId", in: "path", required: true }],
  },
  playbooksList: {
    method: "GET",
    path: "/pms/{unitId}/playbooks/",
    parameters: [{ name: "unitId", in: "path", required: true }],
  },
  playbookMarkRead: {
    method: "POST",
    path: "/pms/{unitId}/playbooks/{playbookId}/mark-read/",
    parameters: [
      { name: "unitId", in: "path", required: true },
      { name: "playbookId", in: "path", required: true },
    ],
  },
  activityLogs: {
    method: "GET",
    path: "/business-unit/{unitId}/activity-logs/",
    parameters: [{ name: "unitId", in: "path", required: true }],
  },
  meetingsList: {
    method: "GET",
    path: "/pms/{unitId}/projects/{projectId}/pms-meetings/",
    parameters: [
      { name: "unitId", in: "path", required: true },
      { name: "projectId", in: "path", required: true },
    ],
  },
  meetingDetail: {
    method: "GET",
    path: "/pms/{unitId}/projects/{projectId}/pms-meetings/{meetingId}/",
    parameters: [
      { name: "unitId", in: "path", required: true },
      { name: "projectId", in: "path", required: true },
      { name: "meetingId", in: "path", required: true },
    ],
  },
  meetingGenerateSummary: {
    method: "POST",
    path: "/pms/{unitId}/projects/{projectId}/pms-meetings/{meetingId}/generate-summary/",
    parameters: [
      { name: "unitId", in: "path", required: true },
      { name: "projectId", in: "path", required: true },
      { name: "meetingId", in: "path", required: true },
    ],
  },
  projectBriefs: {
    method: "GET",
    path: "/pms/{unitId}/projects/{projectId}/project-briefs/",
    parameters: [
      { name: "unitId", in: "path", required: true },
      { name: "projectId", in: "path", required: true },
    ],
  },
  discoveryLogs: {
    method: "GET",
    path: "/pms/{unitId}/projects/{projectId}/discovery-logs/",
    parameters: [
      { name: "unitId", in: "path", required: true },
      { name: "projectId", in: "path", required: true },
    ],
  },
  competitors: {
    method: "GET",
    path: "/pms/{unitId}/projects/{projectId}/competitors/",
    parameters: [
      { name: "unitId", in: "path", required: true },
      { name: "projectId", in: "path", required: true },
    ],
  },
  documents: {
    method: "GET",
    path: "/pms/{unitId}/projects/{projectId}/documents/",
    parameters: [
      { name: "unitId", in: "path", required: true },
      { name: "projectId", in: "path", required: true },
    ],
  },
} as const satisfies Record<string, ApiOperation>;

export function fetchTrashPage(
  next: string | null = null,
  signal?: AbortSignal,
  client: ApiRequestClient = apiClient,
) {
  return requestPage<TrashTask>(
    WORKSPACE_TOOL_OPERATIONS.trashList,
    { query: { page_size: 20 }, signal },
    next,
    client,
  );
}

export async function restoreTrashTask(
  taskId: number,
  client: ApiRequestClient = apiClient,
): Promise<void> {
  await client.request(WORKSPACE_TOOL_OPERATIONS.trashRestore, {
    path: { taskId },
    body: {},
  });
}

export function fetchCredentialsPage(
  unitId: number,
  {
    search,
    categoryId,
    scope,
  }: { search?: string; categoryId?: number; scope?: "unit" | "product" } = {},
  next: string | null = null,
  signal?: AbortSignal,
  client: ApiRequestClient = apiClient,
) {
  return requestPage<VaultCredential>(
    WORKSPACE_TOOL_OPERATIONS.credentialsList,
    {
      path: { unitId },
      query: {
        page_size: 20,
        ...(search?.trim() ? { search: search.trim() } : {}),
        ...(categoryId ? { category: String(categoryId) } : {}),
        ...(scope ? { scope } : {}),
      },
      signal,
    },
    next,
    client,
  );
}

export async function revealVaultCredential(
  unitId: number,
  credentialId: number,
  client: ApiRequestClient = apiClient,
): Promise<VaultCredentialDetail> {
  const res = await client.request(WORKSPACE_TOOL_OPERATIONS.credentialReveal, {
    path: { unitId, credentialId },
    body: {},
  });
  if (res && typeof res === "object" && "credential" in res) {
    return (res as { credential: VaultCredentialDetail }).credential;
  }
  return res as VaultCredentialDetail;
}

export async function fetchCredentialCategories(
  unitId: number,
  signal?: AbortSignal,
  client: ApiRequestClient = apiClient,
): Promise<CredentialCategory[]> {
  const res = await client.request(
    WORKSPACE_TOOL_OPERATIONS.credentialCategories,
    { path: { unitId }, signal },
  );
  if (Array.isArray(res)) return res as CredentialCategory[];
  if (
    res &&
    typeof res === "object" &&
    Array.isArray((res as { results?: unknown }).results)
  ) {
    return (res as { results: CredentialCategory[] }).results;
  }
  return [];
}

export function fetchPlaybooksPage(
  unitId: number,
  search = "",
  next: string | null = null,
  signal?: AbortSignal,
  client: ApiRequestClient = apiClient,
) {
  return requestPage<PlaybookItem>(
    WORKSPACE_TOOL_OPERATIONS.playbooksList,
    {
      path: { unitId },
      query: {
        page_size: 20,
        ...(search.trim() ? { search: search.trim() } : {}),
      },
      signal,
    },
    next,
    client,
  );
}

export async function markPlaybookRead(
  unitId: number,
  playbookId: number,
  client: ApiRequestClient = apiClient,
): Promise<void> {
  await client.request(WORKSPACE_TOOL_OPERATIONS.playbookMarkRead, {
    path: { unitId, playbookId },
    body: {},
  });
}

export function fetchUnitActivityLogsPage(
  unitId: number,
  projectId?: number,
  next: string | null = null,
  signal?: AbortSignal,
  client: ApiRequestClient = apiClient,
) {
  return requestPage<UnitActivityLog>(
    WORKSPACE_TOOL_OPERATIONS.activityLogs,
    {
      path: { unitId },
      query: {
        page_size: 25,
        ...(projectId ? { project: projectId } : {}),
      },
      signal,
    },
    next,
    client,
  );
}

export function fetchMeetingsPage(
  unitId: number,
  projectId: number,
  search = "",
  next: string | null = null,
  signal?: AbortSignal,
  client: ApiRequestClient = apiClient,
) {
  return requestPage<PmsMeeting>(
    WORKSPACE_TOOL_OPERATIONS.meetingsList,
    {
      path: { unitId, projectId },
      query: {
        page_size: 20,
        ...(search.trim() ? { search: search.trim() } : {}),
      },
      signal,
    },
    next,
    client,
  );
}

export async function fetchMeetingDetail(
  unitId: number,
  projectId: number,
  meetingId: number,
  signal?: AbortSignal,
  client: ApiRequestClient = apiClient,
): Promise<PmsMeeting> {
  return (await client.request(WORKSPACE_TOOL_OPERATIONS.meetingDetail, {
    path: { unitId, projectId, meetingId },
    signal,
  })) as PmsMeeting;
}

export async function generateMeetingSummary(
  unitId: number,
  projectId: number,
  meetingId: number,
  client: ApiRequestClient = apiClient,
): Promise<PmsMeeting> {
  return (await client.request(
    WORKSPACE_TOOL_OPERATIONS.meetingGenerateSummary,
    {
      path: { unitId, projectId, meetingId },
      body: {},
      timeoutMs: 180_000,
    },
  )) as PmsMeeting;
}

export function fetchProjectBriefsPage(
  unitId: number,
  projectId: number,
  signal?: AbortSignal,
  client: ApiRequestClient = apiClient,
) {
  return requestPage<ProjectBriefItem>(
    WORKSPACE_TOOL_OPERATIONS.projectBriefs,
    { path: { unitId, projectId }, query: { page_size: 50, ordering: "id" }, signal },
    null,
    client,
  );
}

export function fetchDiscoveryLogsPage(
  unitId: number,
  projectId: number,
  signal?: AbortSignal,
  client: ApiRequestClient = apiClient,
) {
  return requestPage<DiscoveryLogItem>(
    WORKSPACE_TOOL_OPERATIONS.discoveryLogs,
    { path: { unitId, projectId }, query: { page_size: 50 }, signal },
    null,
    client,
  );
}

export function fetchCompetitorsPage(
  unitId: number,
  projectId: number,
  signal?: AbortSignal,
  client: ApiRequestClient = apiClient,
) {
  return requestPage<CompetitorItem>(
    WORKSPACE_TOOL_OPERATIONS.competitors,
    { path: { unitId, projectId }, query: { page_size: 50 }, signal },
    null,
    client,
  );
}

export function fetchProjectDocumentsPage(
  unitId: number,
  projectId: number,
  signal?: AbortSignal,
  client: ApiRequestClient = apiClient,
) {
  return requestPage<ProjectDocumentItem>(
    WORKSPACE_TOOL_OPERATIONS.documents,
    { path: { unitId, projectId }, query: { page_size: 50 }, signal },
    null,
    client,
  );
}
