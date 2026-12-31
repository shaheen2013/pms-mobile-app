import type { PaginatedResponse } from "./common";
import type { UploadFile } from "../uploads";

export type TaskPriority = "urgent" | "high" | "normal" | "low";

export interface SprintTaskUser {
  id: number;
  project_member_id: number;
  name: string;
  image: string | null;
  designation: string;
}

export interface ProjectTag {
  id: number;
  tag?: string;
  name?: string;
  color?: string;
}

export interface SprintTask {
  id: number;
  is_favorite?: boolean;
  title: string;
  description: string;
  status: number;
  status_name: string;
  status_color: string;
  sprint_status_name: string;
  sprint_status_color: string;
  original_status: number;
  original_status_name: string;
  original_status_color: string;
  sprint: number;
  sprint_name: string;
  milestone_status?: number | null;
  original_milestone_status?: number | null;
  milestone_status_detail?: {
    id: number;
    name: string;
    label?: string | null;
    color?: string;
    category?: number;
  } | null;
  milestone_status_name?: string | null;
  milestone_status_color?: string | null;
  parent: number | null;
  parent_name: string | null;
  priority: TaskPriority;
  estimated_time: number | null;
  subtasks_estimated_time: number | null;
  total_working_time: number | null;
  subtask_total_working_time: number | null;
  start_date: string | null;
  due_date: string | null;
  position: number;
  created_by: {
    id: number;
    full_name: string;
    email: string;
    image: string | null;
  } | null;
  assignees: SprintTaskUser[];
  watchers: SprintTaskUser[];
  tags: ProjectTag[];
  subtasks: SprintTask[];
  subtask_count?: number;
  comment_count?: number;
  checklist_progress?: { completed: number; total: number };
}

export interface MyTask extends SprintTask {
  unit_id: number;
  project_id: number;
  milestone_id: number;
}

export type MyTaskPage = PaginatedResponse<MyTask>;

export interface SprintTaskInput {
  title: string;
  description: string;
  status: number;
  original_status: number;
  sprint: number;
  milestone_status?: number | null;
  priority: TaskPriority;
  estimated_time?: number | null;
  start_date: string | null;
  due_date: string | null;
  position: number;
  parent?: number | null;
  assignees: number[];
}

export interface MilestoneSprint {
  id: number;
  name: string;
  start_date: string;
  end_date: string;
  is_active: boolean;
  order: number;
  estimated_hours: string;
  priority?: TaskPriority | null;
  status?: string;
}

export interface Milestone {
  id: number;
  is_status?: boolean;
  is_favorite?: boolean;
  project: { id: number; title: string; slug: string; active: boolean };
  name: string;
  serial_number?: string | null;
  description: string;
  start_date: string;
  end_date: string;
  is_active: boolean;
  status?: string | null;
  order: number;
  estimated_hours: string;
  total_task_count: number;
  completed_task_count: number;
  progress_percent: number;
  logged_hours: number;
  hours_left: string;
  total_sprint_count: number;
  active_sprint_count: number;
  blocker_count: number;
  health: string;
  sprints?: MilestoneSprint[];
}

export interface SprintListItem extends MilestoneSprint {
  worked_hours: number;
  hours_left: string;
  complete_task_count: number;
  total_task_count: number;
  progress_percent: number;
  health: string;
  health_type: string;
  blocker_count: number;
}

export interface SprintStatus {
  id: number;
  name: string;
  label: string | null;
  position: number;
  color: string;
  category: 0 | 1 | 2 | 3;
  category_label: string;
  milestone_category?: number;
  tasks: SprintTask[];
}

export interface MilestoneTaskStatus {
  id: number;
  milestone?: number;
  name: string;
  label: string | null;
  description?: string;
  color: string;
  position: number;
  category: number;
  category_label: string;
  is_default?: boolean;
  is_archived?: boolean;
  task_count?: number;
  all_task_count?: number;
}

export interface MilestoneStatusCategoryGroup {
  category: number;
  category_label: string;
  statuses: MilestoneTaskStatus[];
}

export interface MilestoneStatusTaskInput {
  title: string;
  description?: string;
  priority: TaskPriority;
  start_date?: string | null;
  due_date?: string | null;
  assignees?: number[];
  parent?: number | null;
  sprint_id?: number;
}

export type MilestoneStatusTaskUpdate = Partial<
  Omit<MilestoneStatusTaskInput, "sprint_id"> & { milestone_status: number }
>;

export interface MilestoneStatusSubtask {
  id: number;
  title: string;
  priority?: TaskPriority;
  estimated_time?: number | null;
  subtasks_estimated_time?: number | null;
  total_working_time?: number | null;
  cached_total_working_time?: number | null;
  subtask_total_working_time?: number | null;
  start_date?: string | null;
  due_date?: string | null;
  status?: { id: number; name: string; label?: string | null; color?: string };
  milestone_status: number | null;
  milestone_status_detail?: {
    id: number;
    name: string;
    label?: string | null;
    color?: string;
    category?: number;
  } | null;
  assignees?: SprintTaskUser[];
  subtask?: MilestoneStatusSubtask[];
}

export interface MilestoneStatusTaskItem {
  id: number;
  title: string;
  description?: string;
  status: number;
  milestone_status: number | null;
  feature?: { id: number; name: string } | null;
  child_count?: number;
  children?: { id: number; name: string }[];
  subtask?: MilestoneStatusSubtask[];
  assignees?: SprintTaskUser[];
  status_since?: string;
  priority?: TaskPriority;
  start_date?: string | null;
  due_date?: string | null;
  estimated_time?: number | null;
  subtasks_estimated_time?: number | null;
  total_working_time?: number | null;
  subtask_total_working_time?: number | null;
  position?: number;
  created_by?: SprintTask["created_by"];
  watchers?: SprintTaskUser[];
  tags?: ProjectTag[];
  comment_count?: number;
}

export interface MilestoneStatusTaskPage {
  next: string | null;
  previous: string | null;
  results: MilestoneStatusTaskItem[];
}

export interface SprintChecklistItem {
  id: number;
  task: number;
  title: string;
  description: string;
  is_checked: boolean;
  ordering: number;
}

export interface SprintChecklistItemInput {
  task: number;
  title: string;
  description: string;
  is_checked: boolean;
  ordering: number;
}

export interface TrackTimeInput {
  work_date: string;
  working_time: number;
}

export interface TrackTimeUser {
  id: number;
  full_name: string;
  image: string | null;
}

export interface TrackTimeEntry {
  id: number;
  user?: TrackTimeUser | null;
  assignee_detail?: {
    id: number;
    full_name: string;
    image: string | null;
    email: string;
  } | null;
  is_mine?: boolean;
  source?: "timer" | "manual" | null;
  work_date?: string | null;
  start_date_time?: string | null;
  end_date_time: string | null;
  duration_seconds?: number;
  working_time: number;
}

export interface TrackTimePerson {
  user: TrackTimeUser | null;
  minutes: number;
  seconds?: number;
}

export interface TrackTimePage {
  count: number;
  results: TrackTimeEntry[];
  by_user: TrackTimePerson[];
}

export interface MentionableUser {
  id: number;
  name: string;
  email: string;
  image: string | null;
}

export interface SprintTaskComment {
  id: number;
  task: number;
  parent: number | null;
  is_reply: boolean;
  author: number;
  author_detail: MentionableUser | null;
  body: string | null;
  mentions: number[];
  mentions_detail: MentionableUser[];
  reply_count: number;
  replies?: SprintTaskComment[];
  created_at?: string;
  file_url?: string | null;
  comment_attachments?: { id: number; file: string }[];
}

export interface SprintTaskCommentPage {
  next: string | null;
  previous: string | null;
  results: SprintTaskComment[];
}

export interface SprintTaskCommentInput {
  body: string;
  parent_id?: number | null;
  mentioned_ids?: number[];
  mention_everyone?: boolean;
  files?: UploadFile[];
  removedAttachmentIds?: number[];
}

export interface SprintTaskActivity {
  id: number;
  action?: string;
  description?: string;
  message?: string;
  display_text?: string;
  created_at: string;
  actor?: { id: number; full_name?: string; name?: string; image?: string | null } | number | null;
  actor_detail?: { id: number; full_name?: string; name?: string; email?: string; image?: string | null } | null;
  user?: { id: number; full_name?: string; name?: string; image?: string | null } | null;
}

export interface SprintTaskActivityPage {
  next: string | null;
  previous: string | null;
  results: SprintTaskActivity[];
}

export type SprintDependencyStatus = "active" | "resolved";

export interface SprintTaskDependency {
  id: number;
  task: SprintTask;
  depend_on_task: SprintTask;
  reason: string;
  status: SprintDependencyStatus;
}

export interface SprintTaskDependencyInput {
  task: number;
  depend_on_task: number;
  reason: string;
  status: SprintDependencyStatus;
}

export interface AttachmentItem {
  id: number;
  index: number;
  unit_label: number | null;
  url: string | null;
  file: string | null;
  label: string | null;
  original_name: string | null;
  file_size: number | null;
}

export interface SubtaskListStatus {
  id: number;
  name: string;
  color: string;
  is_default: boolean;
  position: number;
  description: string;
}

export interface SubtaskListTask {
  id: number;
  title: string;
  status: number | SubtaskListStatus | null;
  status_name?: string;
  status_color?: string;
  priority: TaskPriority;
  due_date: string | null;
  assignees?: SprintTaskUser[];
  assignee?: SprintTaskUser[];
  milestone_status?: number | null;
  milestone_status_detail?: {
    id: number;
    name: string;
    label?: string | null;
    color?: string;
    category?: number;
  } | null;
  estimated_time?: number | null;
  cached_total_working_time?: number | null;
}
