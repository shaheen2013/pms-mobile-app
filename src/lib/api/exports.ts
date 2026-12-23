import { shareDownloadedFile } from "@/lib/files";
import { apiClient } from "./authenticated-client";
import type { ApiOperation } from "./client";
import { requestPage, type PageResult } from "./pages";
import type { ApiRequestClient } from "./pagination";

export const PRODUCT_EXPORT_SECTIONS = [
  "milestones",
  "features",
  "tasks",
  "subtasks",
  "acceptance_criteria",
  "product_brief",
  "discovery_log",
  "competitors",
  "meetings",
  "documents",
  "credentials",
] as const;

export type ProductExportSection = (typeof PRODUCT_EXPORT_SECTIONS)[number];
export type ExportSheet = "products" | ProductExportSection;
export type ExportFormat = "xlsx" | "csv" | "pdf";
export type ExportStatus = "processing" | "ready" | "failed";

export const PRODUCT_EXPORT_FIELDS = {
  project: [
    "id",
    "title",
    "description",
    "active",
    "business_unit_id",
    "client_id",
    "hourly_rate",
    "location",
    "created_at",
    "total_tasks",
    "done_tasks",
    "total_assignees",
    "estimated_hours",
    "logged_hours",
    "remaining_hours",
  ],
  milestone: [
    "serial_number",
    "name",
    "description",
    "start_date",
    "end_date",
    "is_active",
    "status",
    "order",
    "estimated_hours",
    "created_at",
    "total_tasks",
    "done_tasks",
    "total_assignees",
    "logged_hours",
    "remaining_hours",
  ],
  feature: [
    "id",
    "name",
    "milestone_id",
    "project_id",
    "start_date",
    "end_date",
    "is_active",
    "status",
    "priority",
    "order",
    "estimated_hours",
    "created_by_id",
    "created_at",
    "total_tasks",
    "done_tasks",
    "total_assignees",
    "logged_hours",
    "remaining_hours",
  ],
  task: [
    "id",
    "title",
    "description",
    "milestone_id",
    "sprint_id",
    "feature_id",
    "parent_id",
    "status_id",
    "priority",
    "task_type",
    "start_date",
    "due_date",
    "position",
    "estimated_time",
    "created_at",
    "subtask_count",
    "done_subtasks",
    "total_assignees",
    "logged_hours",
    "remaining_hours",
  ],
  sub_task: [
    "id",
    "title",
    "description",
    "parent_id",
    "milestone_id",
    "sprint_id",
    "status_id",
    "priority",
    "task_type",
    "start_date",
    "due_date",
    "position",
    "estimated_time",
    "created_at",
    "total_assignees",
    "logged_hours",
    "remaining_hours",
  ],
  acceptance_criteria: [
    "id",
    "description",
    "task_id",
    "sprint_id",
    "milestone_id",
    "project_id",
  ],
  project_brief: [
    "question_label",
    "question",
    "answer",
    "default",
    "created_at",
  ],
  discovery_log: [
    "milestone_id",
    "sprint_id",
    "question",
    "finding",
    "status",
    "created_at",
  ],
  competitors: ["name", "url", "created_at"],
  meetings: [
    "title",
    "date",
    "milestone_id",
    "recording_link",
    "summary",
    "summary_status",
    "transcript_text",
    "created_at",
  ],
  documents: [
    "document_title",
    "file",
    "file_title",
    "url",
    "url_title",
    "note",
    "visibility",
    "milestone_id",
    "sprint_id",
    "created_at",
  ],
  credentials: ["service_label", "category_id", "visibility", "created_at"],
} as const;

export type ProductExportApiKey = keyof typeof PRODUCT_EXPORT_FIELDS;

export const EXPORT_SHEETS: Record<
  ExportSheet,
  { label: string; apiKey: ProductExportApiKey; columns: readonly string[] }
> = {
  products: {
    label: "Products",
    apiKey: "project",
    columns: PRODUCT_EXPORT_FIELDS.project,
  },
  milestones: {
    label: "Milestones",
    apiKey: "milestone",
    columns: PRODUCT_EXPORT_FIELDS.milestone,
  },
  features: {
    label: "Features",
    apiKey: "feature",
    columns: PRODUCT_EXPORT_FIELDS.feature,
  },
  tasks: {
    label: "Tasks",
    apiKey: "task",
    columns: PRODUCT_EXPORT_FIELDS.task,
  },
  subtasks: {
    label: "Subtasks",
    apiKey: "sub_task",
    columns: PRODUCT_EXPORT_FIELDS.sub_task,
  },
  acceptance_criteria: {
    label: "Acceptance criteria",
    apiKey: "acceptance_criteria",
    columns: PRODUCT_EXPORT_FIELDS.acceptance_criteria,
  },
  product_brief: {
    label: "Product brief",
    apiKey: "project_brief",
    columns: PRODUCT_EXPORT_FIELDS.project_brief,
  },
  discovery_log: {
    label: "Discovery log",
    apiKey: "discovery_log",
    columns: PRODUCT_EXPORT_FIELDS.discovery_log,
  },
  competitors: {
    label: "Competitors",
    apiKey: "competitors",
    columns: PRODUCT_EXPORT_FIELDS.competitors,
  },
  meetings: {
    label: "Meetings",
    apiKey: "meetings",
    columns: PRODUCT_EXPORT_FIELDS.meetings,
  },
  documents: {
    label: "Documents",
    apiKey: "documents",
    columns: PRODUCT_EXPORT_FIELDS.documents,
  },
  credentials: {
    label: "Credentials",
    apiKey: "credentials",
    columns: PRODUCT_EXPORT_FIELDS.credentials,
  },
};

export interface ProductExportInput {
  product_id: number;
  sections: ProductExportSection[];
  include_archived: boolean;
  format: ExportFormat;
}

interface RawExportRun {
  id: number;
  project: number;
  project_title: string;
  exporter:
    | string
    | { type?: string; id?: number; name?: string; email?: string }
    | null;
  export_format: string;
  selection: Record<string, unknown> | null;
  status: string;
  filename: string;
  file_size_bytes: number | null;
  duration_ms: number | null;
  error_class: string | null;
  error_message: string | null;
  source_run: number | null;
  created_at: string;
}

export interface ExportRun {
  id: number;
  file_name: string;
  format: ExportFormat;
  product: string;
  sheets: ExportSheet[];
  status: ExportStatus;
  error: string | null;
  size_bytes: number | null;
  exporter: string | null;
  exporter_id: number | null;
  exporter_email: string | null;
  regenerated: boolean;
  created_at: string;
}

export const EXPORT_OPERATIONS = {
  history: {
    method: "GET",
    path: "/business-unit/{unitId}/projects/export/history/",
    parameters: [{ name: "unitId", in: "path", required: true }],
  },
  create: {
    method: "POST",
    path: "/business-unit/{unitId}/projects/export/",
    parameters: [{ name: "unitId", in: "path", required: true }],
  },
  regenerate: {
    method: "POST",
    path: "/business-unit/{unitId}/projects/export/history/{runId}/regenerate/",
    parameters: [
      { name: "unitId", in: "path", required: true },
      { name: "runId", in: "path", required: true },
    ],
  },
} as const satisfies Record<string, ApiOperation>;

function toExportStatus(status: string): ExportStatus {
  const value = status.toLowerCase();
  if (/fail|error/.test(value)) return "failed";
  if (/success|succeed|complete|done|ready|finish/.test(value)) return "ready";
  return "processing";
}

function toExportFormat(raw: string): ExportFormat {
  const value = raw.toLowerCase();
  if (value === "csv") return "csv";
  if (value === "pdf") return "pdf";
  return "xlsx";
}

function toExportRun(run: RawExportRun): ExportRun {
  const selection = run.selection ?? {};
  return {
    id: run.id,
    file_name: run.filename || `export-${run.id}.${toExportFormat(run.export_format)}`,
    format: toExportFormat(run.export_format ?? "excel"),
    product: run.project_title || "Product",
    sheets: [
      "products",
      ...PRODUCT_EXPORT_SECTIONS.filter((section) =>
        Array.isArray(selection[EXPORT_SHEETS[section].apiKey]),
      ),
    ],
    status: toExportStatus(run.status ?? ""),
    error: run.error_message || run.error_class || null,
    size_bytes: run.file_size_bytes ?? null,
    exporter:
      typeof run.exporter === "string"
        ? run.exporter || null
        : (run.exporter?.name ?? run.exporter?.email ?? null),
    exporter_id:
      run.exporter && typeof run.exporter === "object"
        ? (run.exporter.id ?? null)
        : null,
    exporter_email:
      run.exporter && typeof run.exporter === "object"
        ? (run.exporter.email ?? null)
        : null,
    regenerated: run.source_run != null,
    created_at: run.created_at,
  };
}

function mimeForFormat(format: ExportFormat): string {
  if (format === "csv") return "text/csv;charset=utf-8";
  if (format === "pdf") return "application/pdf";
  return "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
}

export async function fetchExportHistoryPage(
  unitId: number,
  next: string | null = null,
  signal?: AbortSignal,
  client: ApiRequestClient = apiClient,
): Promise<PageResult<ExportRun>> {
  const page = await requestPage<RawExportRun>(
    EXPORT_OPERATIONS.history,
    { path: { unitId }, query: { page_size: 20 }, signal },
    next,
    client,
  );
  return {
    ...page,
    results: page.results.map(toExportRun),
  };
}

function parseContentDispositionFilename(headers: Headers | null): string | null {
  const raw = headers?.get("content-disposition") ?? "";
  if (!raw) return null;
  const utf8 = /filename\*\s*=\s*UTF-8''([^;\r\n]+)/i.exec(raw);
  if (utf8?.[1]) {
    try {
      return decodeURIComponent(utf8[1].trim().replace(/^"|"$/g, ""));
    } catch {
      /* Fallback to ASCII filename below. */
    }
  }
  const plain = /filename\s*=\s*"?([^";\r\n]+)"?/i.exec(raw);
  return plain?.[1]?.trim() || null;
}

export async function createProductExport(
  unitId: number,
  input: ProductExportInput,
  productName: string,
  client: ApiRequestClient = apiClient,
): Promise<{ fileName: string; shared: boolean }> {
  const has = (section: ProductExportSection) => input.sections.includes(section);
  const body: Record<string, unknown> = {
    project_id: input.product_id,
    export_format: input.format === "xlsx" ? "excel" : input.format,
    content_types: [],
    is_include_milestone: has("milestones"),
    is_sprint_include: false,
    is_feature_include: has("features"),
    is_task_include: has("tasks"),
    is_sub_task_include: has("subtasks"),
    is_acceptance_criteria_include: has("acceptance_criteria"),
    is_time_entries_include: false,
    is_knowledge_base_include: false,
    is_project_brief_include: has("product_brief"),
    is_discovery_log_include: has("discovery_log"),
    is_competitors_include: has("competitors"),
    is_meetings_include: has("meetings"),
    is_documents_include: has("documents"),
    is_credentials_include: has("credentials"),
    is_archive_include: input.include_archived,
    project: [...PRODUCT_EXPORT_FIELDS.project],
  };

  for (const section of PRODUCT_EXPORT_SECTIONS) {
    if (has(section)) {
      const sheet = EXPORT_SHEETS[section];
      body[sheet.apiKey] = [...sheet.columns];
    }
  }

  let responseHeaders: Headers | null = null;
  const result = await client.request(EXPORT_OPERATIONS.create, {
    path: { unitId },
    body,
    accept: "*/*",
    timeoutMs: 60_000,
    onResponseHeaders: (headers) => {
      responseHeaders = headers;
    },
  });

  const safeSlug =
    productName
      .trim()
      .replace(/[^a-zA-Z0-9_-]+/g, "_")
      .replace(/^_+|_+$/g, "") || "Product";
  const fileName =
    parseContentDispositionFilename(responseHeaders) ??
    `${safeSlug}_Export.${input.format}`;

  if (result instanceof Blob || typeof result === "string") {
    await shareDownloadedFile(result, fileName, mimeForFormat(input.format));
    return { fileName, shared: true };
  }
  return { fileName, shared: false };
}

export async function regenerateExportRun(
  unitId: number,
  run: Pick<ExportRun, "id" | "file_name" | "format">,
  client: ApiRequestClient = apiClient,
): Promise<{ fileName: string; shared: boolean }> {
  let responseHeaders: Headers | null = null;
  const result = await client.request(EXPORT_OPERATIONS.regenerate, {
    path: { unitId, runId: run.id },
    body: {},
    accept: "*/*",
    timeoutMs: 60_000,
    onResponseHeaders: (headers) => {
      responseHeaders = headers;
    },
  });

  const fileName =
    parseContentDispositionFilename(responseHeaders) ?? run.file_name;

  if (result instanceof Blob || typeof result === "string") {
    await shareDownloadedFile(result, fileName, mimeForFormat(run.format));
    return { fileName, shared: true };
  }
  return { fileName, shared: false };
}
