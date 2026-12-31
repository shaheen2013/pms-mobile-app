export type BoardVisibility = "private" | "sbu";
export type BoardRole = "owner" | "admin" | "editor" | "viewer";
export type BoardPriority = "urgent" | "high" | "normal" | "low";
export type BoardScope = "all" | "created" | "shared";
export type BoardColumnCategory = 0 | 1 | 2 | 3 | 4;

export const BOARD_COMMENT_REACTIONS = [
  "like",
  "love",
  "haha",
  "wow",
  "sad",
  "angry",
  "celebrate",
] as const;

export type BoardCommentReaction = (typeof BOARD_COMMENT_REACTIONS)[number];

export interface BoardCommentReactionGroup {
  reaction: BoardCommentReaction;
  count: number;
  reacted_by_me: boolean;
  users?: { id: number; name: string; image: string | null }[];
}

export interface BoardPerson {
  id: number;
  full_name: string;
  email: string;
  image: string | null;
}

export interface BoardMember {
  id: number;
  user: BoardPerson;
  role: BoardRole;
}

export interface BoardColumn {
  id: number;
  board: number;
  name: string;
  color: string;
  category: BoardColumnCategory;
  position: number;
  is_default: boolean;
  task_count: number;
}

export interface BoardColumnInput {
  name: string;
  color?: string;
  category: BoardColumnCategory;
  position?: number;
  is_default?: boolean;
}

export interface BoardsOverviewStats {
  total_boards?: number;
  total_tasks?: number;
  open_tasks?: number;
  blocked?: number;
  overdue?: number;
  unassigned?: number;
  completed?: number;
  overdue_tasks?: number;
  completed_tasks?: number;
  [key: string]: number | undefined;
}

export type BoardsOverviewTab = "all_open" | "overdue" | "blocked" | "assigned_to_me";
export interface BoardsOverviewQuery {
  search?: string;
  board?: number;
  assignee?: string;
  category?: BoardColumnCategory | string;
  priority?: BoardPriority;
  status?: string;
  column?: number;
  tag?: string;
  due?: "overdue" | "today" | "this_week" | "next_7_days" | "no_due_date";
  due_from?: string;
  due_to?: string;
  date_from?: string;
  date_to?: string;
  include_done?: boolean;
  ordering?: string;
}
export interface BoardsOverviewTask {
  id: number;
  title: string;
  board: { id: number; name: string };
  column: { id: number; name: string; color: string };
  priority: { value: BoardPriority; label: string };
  assignees: BoardPerson[];
  due_date: string | null;
  due_in_days: number | null;
  is_overdue: boolean;
  time_in_status?: number | null;
  tracked_time?: number | string | null;
  tags?: { id: number; tag?: string; name?: string; color?: string }[];
}
export interface BoardsOverviewTasksPage {
  count: number;
  next: string | null;
  previous: string | null;
  results: BoardsOverviewTask[];
  counts: Record<BoardsOverviewTab, number>;
}

export interface Board {
  members: BoardMember[];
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
  members?: { user_id: number; role: Exclude<BoardRole, "owner"> }[];
  columns?: {
    id?: number;
    name: string;
    color: string;
    category: BoardColumnCategory;
  }[];
  name: string;
  description?: string;
  visibility: BoardVisibility;
}

export interface BoardTask {
  subtask_count?: number | string;
  tracked_time?: number | string | null;
  parent?: number | null;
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
  assignee_ids?: number[];
  start_date?: string | null;
  due_date?: string | null;
  title: string;
  description?: string;
  priority?: BoardPriority;
  position?: number;
  tags?: string[];
}

export interface BoardTaskUpdateInput {
  estimated_time?: number;
  assignees?: number[];
  start_date?: string | null;
  due_date?: string | null;
  column?: number;
  title?: string;
  description?: string;
  priority?: BoardPriority;
  position?: number;
  tags?: string[];
}

/**
 * Blockers & escalations: what is stuck, who follows up, and the decisions
 * escalated to someone. `/pms/{unit_id}/blockers/`.
 *
 * The schema types `owner`, `reporter`, `project`, `milestone` and the other
 * people and names as strings; `BlockerName` also takes an object in case
 * one comes back nested.
 */

export type BlockerScope = "product" | "sbu";
export type BlockerStatus = "open" | "resolved";
export type BlockerPriority = "low" | "medium" | "high";

/** `view` on the list: the quick views above the table. */
export type BlockerView =
  "all" | "open" | "resolved" | "my_products" | "awaiting_my_decision" | "mine";

export type BlockerDecisionOutcome =
  "approved" | "approved_with_conditions" | "rejected";

/** A name the API sends as text, or as an object carrying one. */
export type BlockerName =
  | string
  | {
      id?: number;
      full_name?: string;
      name?: string;
      title?: string;
      /** A person's photo URL. */
      image?: string | null;
    }
  | null;

/** One row of GET /pms/{unit_id}/blockers/. */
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
  /** Who the reporter suggested to follow up: the Assignee column. */
  suggested_owner: BlockerName;
  reporter: BlockerName;
  linked_task_count: number;
  linked_board_task_count?: number;
  priority?: BlockerPriority;
  priority_label?: string;
  has_pending_decision: boolean;
  decision_overdue: boolean;
  awaiting_my_decision: boolean;
  created_at: string;
  updated_at: string;
}

export interface BlockerDecision {
  id: number;
  decision_needed: string;
  decision_owner: BlockerName;
  due_at: string | null;
  requested_by: BlockerName;
  outcome: BlockerDecisionOutcome | null;
  outcome_label: string | null;
  decision_note: string;
  decided_by: BlockerName;
  decided_at: string | null;
  is_overdue: boolean;
  created_at: string;
}

export interface BlockerEvent {
  id: number;
  event_type: string;
  event_label: string;
  actor: BlockerName;
  data: Record<string, unknown> | null;
  created_at: string;
}

/** An id the API may send bare or as `{ id }`. */
type BlockerRef = number | { id: number } | null;

/**
 * A task linked to a blocker. Undocumented in the schema; the route ids are
 * read under either name, `project_id` or `project`.
 */
export interface BlockerLinkedTask {
  id: number;
  title?: string;
  name?: string;
  project_id?: number | null;
  milestone_id?: number | null;
  sprint_id?: number | null;
  project?: BlockerRef;
  milestone?: BlockerRef;
  sprint?: BlockerRef;
}

export interface BlockerLinkedBoardTask {
  id: number;
  title: string;
  column: number;
  board: { id: number; name: string };
}

/** GET /pms/{unit_id}/blockers/{id}/, and every action's response. */
export interface BlockerDetail extends BlockerListItem {
  description: string;
  /** What is needed to unblock it. */
  needed: string;
  linked_tasks: BlockerLinkedTask[] | string | null;
  linked_board_tasks?: BlockerLinkedBoardTask[];
  decisions: BlockerDecision[];
  events: BlockerEvent[];
  resolved_by: BlockerName;
  resolved_at: string | null;
  resolution_note: string;
}

/** Filters of the list and of the counts. */
export interface BlockerFilters {
  status?: BlockerStatus;
  scope?: BlockerScope;
  project?: number;
  milestone?: number;
  task?: number;
  board_task?: number;
  board?: number;
  /** Employee id, `me` or `unassigned`. */
  owner?: string;
  search?: string;
}

export interface BlockerListQuery extends BlockerFilters {
  view?: BlockerView;
}

/** GET /pms/{unit_id}/blockers/counts/ */
export interface BlockerCounts {
  total: number;
  open: number;
  resolved: number;
  unassigned: number;
  mine: number;
  awaiting_my_decision: number;
  decision_overdue: number;
}

/** Body of POST /pms/{unit_id}/blockers/. */
export interface BlockerCreateInput {
  title: string;
  description?: string;
  needed?: string;
  impact?: string;
  scope?: BlockerScope;
  project?: number | null;
  milestone?: number | null;
  task?: number | null;
  board_task?: number | null;
  suggested_owner?: number | null;
  /** Makes a retried create land once. */
  client_request_id?: string;
}

/** Body of POST .../escalate/. */
export interface BlockerEscalateInput {
  decision_needed: string;
  decision_owner: number;
  due_at: string;
}

/** Body of POST .../decision/. */
export interface BlockerDecisionInput {
  outcome: BlockerDecisionOutcome;
  note?: string;
}

/** Body of POST .../resolve/. */
export interface BlockerResolveInput {
  confirm: boolean;
  note?: string;
}

export type BlockerAction =
  | { kind: "resolve"; body: BlockerResolveInput }
  | { kind: "reopen"; body?: undefined }
  | { kind: "assign-owner"; body: { owner: number | null } }
  | { kind: "escalate"; body: BlockerEscalateInput }
  | { kind: "decision"; body: BlockerDecisionInput }
  | { kind: "link-task" | "unlink-task"; body: { task: number } }
  | {
      kind: "link-board-task" | "unlink-board-task";
      body: { board_task: number };
    };
