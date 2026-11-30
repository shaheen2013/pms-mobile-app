export type Workspace = {
  id: string;
  name: string;
  initials: string;
  lastUsed?: boolean;
  tone?: "blue" | "green" | "warning";
};

export const WORKSPACES: readonly Workspace[] = [
  { id: "mediusware", name: "Mediusware", initials: "M", lastUsed: true, tone: "blue" },
  { id: "test-sbu", name: "Test SBU", initials: "T", lastUsed: false, tone: "green" },
  { id: "client-projects", name: "Client Projects", initials: "C", lastUsed: false, tone: "warning" },
];

export type Task = {
  id: string;
  title: string;
  project: string;
  due: "Today" | "Tomorrow" | "This week";
  completed: boolean;
};

export const INITIAL_TASKS: Task[] = [
  {
    id: "task-1",
    title: "Review the launch checklist",
    project: "PMS launch",
    due: "Today",
    completed: false,
  },
  {
    id: "task-2",
    title: "Finalize the onboarding flow",
    project: "PMS launch",
    due: "Today",
    completed: false,
  },
  {
    id: "task-3",
    title: "Update the project documentation",
    project: "HR",
    due: "Today",
    completed: false,
  },
  {
    id: "task-4",
    title: "Share the weekly progress report",
    project: "HR",
    due: "Today",
    completed: false,
  },
  {
    id: "task-5",
    title: "Review workspace permissions",
    project: "PMS launch",
    due: "Tomorrow",
    completed: false,
  },
  {
    id: "task-6",
    title: "Prepare release notes",
    project: "PMS launch",
    due: "Tomorrow",
    completed: false,
  },
  {
    id: "task-7",
    title: "Check the dashboard on mobile",
    project: "PMS launch",
    due: "Tomorrow",
    completed: false,
  },
  {
    id: "task-8",
    title: "Organize the design handoff",
    project: "Design",
    due: "Tomorrow",
    completed: false,
  },
  {
    id: "task-9",
    title: "Plan the next sprint",
    project: "HR",
    due: "This week",
    completed: false,
  },
  {
    id: "task-10",
    title: "Review team feedback",
    project: "HR",
    due: "This week",
    completed: false,
  },
  {
    id: "task-11",
    title: "Update the delivery timeline",
    project: "PMS launch",
    due: "This week",
    completed: false,
  },
  {
    id: "task-12",
    title: "Schedule the launch retrospective",
    project: "PMS launch",
    due: "This week",
    completed: false,
  },
];

export const MILESTONES = [
  {
    id: "m02",
    code: "M02",
    title: "Final Launch Milestone",
    project: "HR",
    total: 64,
    completed: 31,
    unit: "tasks",
    description:
      "Bring the final launch details together. Track the remaining tasks, review the release checklist, and keep the team moving toward delivery.",
  },
  {
    id: "m06",
    code: "M06",
    title: "Launch PMS",
    project: "HR",
    total: 1,
    completed: 0,
    unit: "feature",
    description:
      "Launch a simple, connected workspace for projects, milestones, and team conversations.",
  },
] as const;

export type Milestone = (typeof MILESTONES)[number];

export const CHANNELS = [
  {
    id: "general",
    name: "general",
    project: "HR",
    members: 14,
    message:
      "Welcome to the workspace! Share updates and keep the conversation going.",
    time: "9:30 AM",
  },
  {
    id: "product",
    name: "product",
    project: "PMS",
    members: 8,
    message: "The latest launch checklist is ready for review.",
    time: "Yesterday",
  },
  {
    id: "design",
    name: "design",
    project: "Design",
    members: 6,
    message: "The mobile onboarding designs have been updated.",
    time: "Yesterday",
  },
] as const;
