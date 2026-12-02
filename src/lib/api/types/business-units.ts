export interface BusinessUnit {
  id: number;
  name: string;
  is_favorite?: boolean | string;
}

export interface BusinessUnitProject {
  id: number;
  is_favorite?: boolean;
  title: string;
  web_title: string | null;
  description: string | null;
  active: boolean;
  onboarding: boolean;
}

export interface BusinessUnitDashboard {
  business_unit: { id: number; name: string };
  total_projects: number;
  total_active_projects: number;
  total_milestones: number;
  total_active_milestones: number;
  total_overdue_milestones: number;
  total_sprints: number;
  total_active_sprints: number;
  total_running_sprints: number;
  total_active_project_members: number;
  total_active_project_assignments: number;
  total_active_unit_members: number;
  total_unassigned_unit_members: number;
  tasks: {
    total: number;
    not_started: number;
    in_progress: number;
    done: number;
    closed: number;
    overdue: number;
    unassigned: number;
    completion_rate: number;
    by_priority: {
      urgent: number;
      high: number;
      normal: number;
      low: number;
    };
  };
  time: {
    estimated_minutes: number;
    estimated_hours: number;
    logged_minutes: number;
    logged_hours: number;
  };
  recent_projects: {
    id: number;
    title: string;
    active: boolean;
    created_at: string;
  }[];
}

export interface BusinessUnitDashboardEnvelope {
  status?: string;
  data: BusinessUnitDashboard;
}

export interface ProjectDashboardWorkItem {
  id: number;
  name: string;
  start_date: string;
  end_date: string;
  tasks_total: number;
  tasks_done: number;
}

export interface ProjectDashboard {
  project: {
    id: number;
    title: string;
    active: boolean;
    created_at: string;
  };
  milestones: {
    total: number;
    active: number;
    overdue: number;
    items: (ProjectDashboardWorkItem & { is_active: boolean })[];
  };
  sprints: {
    total: number;
    active: number;
    running?: number;
    items?: (ProjectDashboardWorkItem & { is_running?: boolean })[];
  };
  tasks?: {
    total: number;
    not_started?: number;
    in_progress?: number;
    done: number;
    closed?: number;
    overdue?: number;
    completion_rate?: number;
  };
}

export interface ProjectDashboardEnvelope {
  status?: string;
  data: ProjectDashboard;
}

export interface BusinessUnitEmployeeProfile {
  id?: number;
  user_type?: string;
  email?: string;
  name?: string;
  full_name?: string;
  designation?: string | null;
  image?: string | null;
  avatar?: string | null;
  user?: Record<string, unknown> | null;
  client_user?: Record<string, unknown> | null;
  onboard_client?: Record<string, unknown> | null;
  [key: string]: unknown;
}
