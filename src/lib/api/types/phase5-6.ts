export interface TaskSearchResult {
  id: number;
  unit_id: number;
  project_id: number;
  project_title: string;
  milestone_id: number;
  milestone_name: string;
  sprint_id: number;
  sprint_name: string;
  title: string;
  status: number;
  status_name: string;
  priority: "urgent" | "high" | "normal" | "low";
  start_date: string | null;
  due_date: string | null;
}

export interface GlobalSearchResult {
  id: number;
  name: string;
  type: "business_unit" | "project" | "milestone" | "board";
  unit_id: number;
  unit_name: string | null;
  project_id: number;
  project_name: string | null;
  milestone_id: number | null;
  milestone_name: string | null;
  board_id?: number | null;
}

export interface GlobalSearchPage {
  count: number;
  results: GlobalSearchResult[];
}

export interface FavoriteItem {
  id: number;
  content_type: string;
  target_id: number;
  name: string;
  subtitle: string;
  custom_name: string;
  position: number;
  unit_id: number | null;
  project_id: number | null;
  milestone_id: number | null;
  sprint_id: number | null;
  board_id: number | null;
  channel_id: number | null;
  doc_page_id: number | null;
  path?: string | null;
  page_key?: string | null;
  created_at: string;
}

export interface FavoriteToggleInput {
  content_type: string;
  target_id: number;
  name?: string;
}

export interface FavoriteToggleResult {
  is_favorite: boolean;
  favorite: FavoriteItem | null;
}

export type HoursBillability = "billable" | "non_billable";
export type HoursReviewStatus = "pending" | "approved" | "returned";
export type HoursBillingStatus = "unbilled" | "invoiced" | "not_applicable";
export type HoursQueue = "pending" | "approved_unbilled" | "invoiced";

export interface HoursFilters {
  work_date_after?: string;
  work_date_before?: string;
  product?: string;
  milestone?: string;
  person?: string;
  billability?: string;
  review_status?: string;
  billing_status?: string;
  queue?: HoursQueue;
  search?: string;
}

export interface HoursMinutes {
  actual_minutes: number;
  billable_minutes: number;
  non_billable_minutes: number;
}

export interface HoursSummary {
  timezone: string;
  range: { start: string; end: string };
  totals: HoursMinutes & { worked_days: number };
  previous: HoursMinutes & { range: { start: string; end: string } };
  products: (HoursMinutes & {
    id: number;
    name: string;
    milestones_with_hours: number;
  })[];
  daily?: (HoursMinutes & { date: string })[];
}

export interface HoursEntry {
  id: number;
  work_date: string;
  minutes: number;
  work_note: string;
  billability: HoursBillability;
  review_status: HoursReviewStatus;
  billing_status: HoursBillingStatus;
  invoice_reference: string | null;
  person: {
    id: number;
    full_name: string;
    role: string;
    image: string | null;
  };
  project: { id: number; name: string };
  milestone: { id: number; name: string };
  sprint: { id: number; name: string } | null;
  work_item: { id: number; key: string; title: string };
  created_at: string;
  updated_at: string;
}

export interface HoursEntriesPage {
  next: string | null;
  previous: string | null;
  results: HoursEntry[];
  totals?: HoursMinutes & { entries?: number };
  daily_totals?: (HoursMinutes & { date: string })[];
}

export interface HoursBulkResult {
  updated?: number;
  results?: HoursEntry[];
  updated_count?: number;
  detail?: string;
}

export interface UnitEmployee {
  id: number;
  full_name: string;
  image: string | null;
  gender?: string;
  email: string;
  phone?: string;
}

export interface UnitMembership {
  id: number;
  member: UnitEmployee;
  role: {
    id: number;
    name: string;
    description: string;
    is_ownership?: boolean;
  } | null;
  is_active: boolean;
}

export interface UnitRole {
  id: number;
  name: string;
  unit: number;
  description: string;
  is_ownership?: boolean;
  permissions: { id: number; name: string; condition: string }[];
}

export interface UnitClientMembership {
  id: number;
  client_id: number;
  client_type: "client_user" | "onboard_client_user";
  project: number | null;
  projects?: { id: number; title: string }[];
  role: { id: number; name: string; description: string } | null;
  is_active: boolean;
  member: {
    id: number;
    name: string;
    email: string | null;
    image: string | null;
  };
}

export interface TrashTask {
  id: number;
  title: string;
  sprint: number;
  sprint_name: string;
  parent: number | null;
  parent_name: string | null;
  priority: "urgent" | "high" | "normal" | "low";
  due_date: string | null;
  deleted_by: {
    id: number;
    full_name: string;
    email: string;
    image: string | null;
  } | null;
  deleted_at: string | null;
  is_deleted: boolean;
  created_by?: TrashTask["deleted_by"];
  assignees?: {
    id: number;
    full_name?: string;
    name?: string;
    image: string | null;
  }[];
  subtasks?: TrashTask[];
}

export type CredentialVisibility = "only_me" | "product_team";

export interface VaultCredential {
  id: number;
  service_label: string;
  visibility: CredentialVisibility;
  visibility_display?: string;
  added_by: {
    id: number;
    full_name: string;
    image: string | null;
    designation: string | null;
  };
  project_id: number | null;
  project_name: string | null;
  category: { id: number; name: string } | null;
}

export interface VaultCredentialDetail extends VaultCredential {
  details: string | null;
}

export interface CredentialCategory {
  id: number;
  name: string;
}

export type MeetingImportanceType = "critical" | "high" | "medium" | "low";

export interface MeetingKeyPoint {
  id: number;
  topic: string;
  key_point: string;
  importance_score: number;
  importance_type?: MeetingImportanceType | null;
  quote?: string;
  timestamp?: string;
}

export interface PmsMeeting {
  id: number;
  title: string;
  date: string;
  duration_minutes: number | null;
  meeting_type: string | null;
  transcript_file: string | null;
  read_ai_link: string | null;
  recording_link: string | null;
  summary: string | null;
  key_points: MeetingKeyPoint[];
}

export interface PlaybookItem {
  id: number;
  title: string;
  description: string | null;
  section: string;
  is_required_reading?: boolean;
  status?: string;
  is_read?: boolean;
  updated_at?: string;
  owner_detail?: {
    id?: number;
    full_name?: string;
    name?: string;
    email?: string;
    image?: string | null;
  } | string | null;
  role_details?: { id: number; name?: string }[];
}

export interface UnitActivityLog {
  id: number;
  activity_key?: string;
  content_type_name?: string;
  action: string;
  actor_detail: {
    id: number;
    name: string;
    email?: string;
    image?: string | null;
    role?: { id?: number; name: string } | null;
  } | null;
  created_at?: string;
  display_text: string;
  title?: string;
  content_object_summary?: {
    title?: string;
    project_name?: string | null;
    milestone_name?: string | null;
    sprint_name?: string | null;
  } | null;
}

export interface ProjectBriefItem {
  id: number;
  question?: string;
  answer?: string;
  default?: boolean;
  question_label?: string | null;
  title?: string;
  section?: string;
  content?: string;
  description?: string;
  created_at?: string;
  updated_at?: string;
}

export interface DiscoveryLogItem {
  id: number;
  project?: number;
  milestone?: number;
  milestone_name?: string;
  sprint?: number;
  sprint_name?: string | null;
  question?: string;
  finding?: string;
  status?: string;
  status_display?: string;
  evidences?: {
    id: number;
    file?: string | null;
    url?: string | null;
    name?: string | null;
  }[];
  title?: string;
  findings?: string;
  summary?: string;
  description?: string;
  created_at?: string;
}

export interface CompetitorItem {
  id: number;
  project?: number;
  name?: string;
  title?: string;
  website?: string;
  url?: string;
  strengths?: string;
  weaknesses?: string;
  notes?: string;
}

export interface ProjectDocumentItem {
  id: number;
  document_title?: string;
  title?: string;
  file?: string | null;
  file_title?: string | null;
  url?: string | null;
  url_title?: string | null;
  note?: string | null;
  visibility?: string;
  created_at?: string;
}
