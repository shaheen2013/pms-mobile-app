export interface UnitOverviewPerson {
  id: number;
  name: string;
  initials: string;
  color: string;
  image: string | null;
  role: string;
}

export interface UnitOverview {
  business_unit: { id: number; name: string };
  snapshot: {
    as_of: string;
    generated_at: string;
    products: number;
    resources: number;
    open_tasks: number;
  };
  cards: {
    running_milestones: {
      total: number;
      in_progress: number;
      in_review: number;
    };
    at_risk_milestones: {
      total: number;
      at_risk: number;
      blocked: number;
    };
    overdue_tasks: { total: number };
    high_priority_not_started: { total: number };
    unestimated_open_tasks: { total: number };
    pending_approval: {
      hours: number;
      entries: number;
      work_from: string;
      work_to: string;
    };
  };
}

export interface UnitOverviewEnvelope {
  status?: string;
  data: UnitOverview;
}

export interface UnitOverviewPage<T> {
  business_unit?: { id: number; name: string };
  count: number;
  page: number;
  page_size: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

export interface UnitOverviewTaskRow {
  id: number;
  title: string;
  product: { id: number; title: string };
  milestone: { id: number; name: string; serial_number: string | null };
  assignees: UnitOverviewPerson[];
  status: {
    id: number;
    name: string;
    label: string;
    color: string;
    category: number;
  } | null;
  is_blocked: boolean;
  is_completed: boolean;
  priority: string;
  priority_label: string;
  estimated_hours: number | null;
  target_hours: number | null;
  actual_hours: number;
  remaining_hours: number | null;
  is_overdue: boolean;
  due_date: string | null;
  due_label: string | null;
  is_due_today: boolean;
  days_overdue: number;
  feature: { id: number; name: string } | null;
}

export interface UnitOverviewTasks extends UnitOverviewPage<UnitOverviewTaskRow> {
  group_by?: "none" | "product" | "milestone" | "feature" | "client" | "owner";
  task_count?: number;
}

export interface UnitOverviewNeedsAttentionRow {
  type: "milestone_blocked" | "milestone_overdue" | "time_pending_review";
  severity: "critical" | "warning";
  issue: string;
  project: { id: number; title: string } | null;
  milestone: {
    id: number;
    name: string;
    serial_number: string | null;
    end_date: string | null;
    open_tasks: number;
  } | null;
  products?: number | null;
  hours?: number | null;
  delivery_impact: string;
  action_owner: UnitOverviewPerson | null;
  action_owner_label: string;
  resolve_by: string;
  action: { label: string };
}

export type UnitOverviewNeedsAttention =
  UnitOverviewPage<UnitOverviewNeedsAttentionRow>;

export type UnitOverviewQuery = Record<string, string | number | undefined>;
