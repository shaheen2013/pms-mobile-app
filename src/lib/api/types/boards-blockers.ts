export type BoardVisibility = "private" | "sbu";
export type BoardRole = "owner" | "admin" | "editor" | "viewer";
export type BoardPriority = "urgent" | "high" | "normal" | "low";

export interface BoardPerson {
  id: number;
  full_name: string;
  email: string;
  image: string | null;
}

export interface BoardColumn {
  id: number;
  board: number;
  name: string;
  color: string;
  category: 0 | 1 | 2 | 3;
  position: number;
  is_default: boolean;
  task_count: number;
}

export interface Board {
  id: number;
  is_favorite?: boolean;
  name: string;
  description: string;
  visibility: BoardVisibility;
  my_role: BoardRole;
  created_by: BoardPerson;
  columns: BoardColumn[];
  overdue_count?: number;
  created_at: string;
  updated_at: string;
}

export interface BoardInput {
  name: string;
  description?: string;
  visibility: BoardVisibility;
}

export interface BoardTask {
  id: number;
  is_favorite?: boolean;
  column: number;
  title: string;
  description: string;
  position: number;
  estimated_time: number;
  assignee_ids: number[];
  priority?: BoardPriority;
  start_date?: string | null;
  due_date?: string | null;
  created_at: string;
  updated_at: string;
}

export interface BoardTaskInput {
  title: string;
  description?: string;
  priority?: BoardPriority;
  position?: number;
}

export interface BoardTaskUpdateInput {
  column?: number;
  title?: string;
  description?: string;
  priority?: BoardPriority;
  position?: number;
}

export type BlockerScope = "product" | "sbu";
export type BlockerStatus = "open" | "resolved";
export type BlockerView =
  | "all"
  | "open"
  | "resolved"
  | "my_products"
  | "awaiting_my_decision"
  | "mine";

export type BlockerName =
  | string
  | {
      id?: number;
      full_name?: string;
      name?: string;
      title?: string;
      image?: string | null;
    }
  | null;

export interface BlockerListItem {
  id: number;
  title: string;
  scope: BlockerScope;
  scope_label: string;
  project: BlockerName;
  milestone: BlockerName;
  impact: string;
  status: BlockerStatus;
  status_label: string;
  owner: BlockerName;
  suggested_owner: BlockerName;
  reporter: BlockerName;
  linked_task_count: number;
  has_pending_decision: boolean;
  decision_overdue: boolean;
  awaiting_my_decision: boolean;
  created_at: string;
  updated_at: string;
}

export interface BlockerDetail extends BlockerListItem {
  description: string;
  needed: string;
  resolved_by: BlockerName;
  resolved_at: string | null;
  resolution_note: string;
}

export interface BlockerCounts {
  all?: number;
  open?: number;
  resolved?: number;
  awaiting_my_decision?: number;
  [key: string]: number | undefined;
}

export interface BlockerCreateInput {
  title: string;
  description: string;
  needed: string;
  scope: BlockerScope;
  impact?: string;
  project?: number | null;
}

export type BlockerAction =
  | { kind: "resolve"; body: { resolution_note: string } }
  | { kind: "reopen"; body?: undefined }
  | { kind: "assign-owner"; body: { owner: number | null } };
