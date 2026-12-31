/**
 * Central TanStack Query key registry.
 *
 * Keys are hierarchical so a mutation can invalidate a whole subtree, e.g.
 * `queryClient.invalidateQueries({ queryKey: qk.tasks.all })`.
 */
export const qk = {
  session: ["session"] as const,
  businessUnits: ["business-units"] as const,
  businessUnitMe: ["business-unit-me"] as const,
  businessUnitProjects: (unitId: number) =>
    ["business-unit-projects", unitId] as const,
  businessUnitProjectList: (unitId: number) =>
    ["business-unit-project-list", unitId] as const,
  businessUnitDashboard: (unitId: number) =>
    ["business-unit-dashboard", unitId] as const,
  projectDashboard: (unitId: number, projectId: number) =>
    ["project-dashboard", unitId, projectId] as const,
  unitOverview: (unitId: number, section: string) =>
    ["unit-overview", unitId, section] as const,
  businessUnitStatuses: (unitId: number) =>
    ["business-unit-statuses", unitId] as const,
  myUnitPermissions: (unitId: number) =>
    ["my-unit-permissions", unitId] as const,
  myProjectPermissions: (unitId: number, projectId: number) =>
    ["my-project-permissions", unitId, projectId] as const,
  businessUnitRoles: {
    all: (unitId: number) => ["business-unit-roles", unitId] as const,
    page: (unitId: number, page: number, pageSize: number, search: string) =>
      ["business-unit-roles", unitId, "page", page, pageSize, search] as const,
  },
  businessUnitMemberships: (unitId: number) =>
    ["business-unit-memberships", unitId] as const,
  businessUnitEmployees: (unitId: number, search: string) =>
    ["business-unit-employees", unitId, search] as const,

  milestones: {
    all: (unitId: number, projectId: number) =>
      ["milestones", unitId, projectId] as const,
    detail: (unitId: number, projectId: number, milestoneId: number) =>
      ["milestones", unitId, projectId, "detail", milestoneId] as const,
    overview: (unitId: number, projectId: number) =>
      ["milestones", unitId, projectId, "overview"] as const,
    statuses: (unitId: number, projectId: number, milestoneId: number) =>
      ["milestones", unitId, projectId, "statuses", milestoneId] as const,
    statusTasks: (
      unitId: number,
      projectId: number,
      milestoneId: number,
      sprintId?: number,
    ) =>
      sprintId !== undefined
        ? ([
            "milestones",
            unitId,
            projectId,
            "status-tasks",
            milestoneId,
            sprintId,
          ] as const)
        : (["milestones", unitId, projectId, "status-tasks", milestoneId] as const),
  },

  sprints: {
    all: (unitId: number, projectId: number, milestoneId: number) =>
      ["sprints", unitId, projectId, milestoneId] as const,
    detail: (
      unitId: number,
      projectId: number,
      milestoneId: number,
      sprintId: number,
    ) =>
      ["sprints", unitId, projectId, milestoneId, "detail", sprintId] as const,
    boardView: (
      unitId: number,
      projectId: number,
      milestoneId: number,
      sprintId: number,
    ) =>
      [
        "sprints",
        unitId,
        projectId,
        milestoneId,
        "board-view",
        sprintId,
      ] as const,
  },

  tasks: {
    all: ["tasks"] as const,
    myTasks: (params?: Record<string, unknown>) =>
      ["tasks", "my-tasks", params ?? {}] as const,
    sprintList: (
      unitId: number,
      projectId: number,
      milestoneId: number,
      sprintId: number,
    ) => ["tasks", "sprint", unitId, projectId, milestoneId, sprintId] as const,
    detail: (taskId: number) => ["tasks", "detail", taskId] as const,
    subtasks: (taskId: number) => ["tasks", "subtasks", taskId] as const,
    comments: (taskId: number) => ["tasks", "comments", taskId] as const,
    checklist: (taskId: number) => ["tasks", "checklist", taskId] as const,
    dependencies: (taskId: number) => ["tasks", "dependencies", taskId] as const,
    attachments: (taskId: number) => ["tasks", "attachments", taskId] as const,
    activity: (taskId: number) => ["tasks", "activity", taskId] as const,
    timeEntries: (taskId: number) => ["tasks", "time", taskId] as const,
  },

  boards: {
    all: (unitId: number) => ["boards", unitId] as const,
    detail: (unitId: number, boardId: number) =>
      ["boards", unitId, "detail", boardId] as const,
    columns: (unitId: number, boardId: number) =>
      ["boards", unitId, "columns", boardId] as const,
    tasks: (unitId: number, boardId: number) =>
      ["boards", unitId, "tasks", boardId] as const,
  },

  blockers: {
    all: (unitId: number) => ["blockers", unitId] as const,
    counts: (unitId: number) => ["blockers", unitId, "counts"] as const,
    detail: (unitId: number, blockerId: number) =>
      ["blockers", unitId, "detail", blockerId] as const,
  },

  hours: (unitId: number) => ["hours", unitId] as const,
  exports: (unitId: number) => ["exports", unitId] as const,

  notifications: {
    all: ["notifications"] as const,
    list: ["notifications", "list"] as const,
    unseenCount: ["notifications", "unseen-count"] as const,
    preferences: ["notifications", "preferences"] as const,
    modules: ["notifications", "modules"] as const,
  },

  communication: {
    all: (projectId: number) => ["communication", projectId] as const,
    channels: (projectId: number) =>
      ["communication", projectId, "channels"] as const,
    messages: (channelId: number) =>
      ["communication", "messages", channelId] as const,
    thread: (channelId: number, rootId: number) =>
      ["communication", "thread", channelId, rootId] as const,
    presence: ["communication", "presence"] as const,
  },

  favorites: ["favorites"] as const,
  search: (scope: string, query: string) => ["search", scope, query] as const,
  credentials: (unitId: number) => ["credentials", unitId] as const,
  credentialCategories: (unitId: number) =>
    ["credential-categories", unitId] as const,
  guidance: (unitId: number) => ["guidance", unitId] as const,
  trash: ["trash"] as const,
  meetings: (unitId: number, projectId: number) =>
    ["meetings", unitId, projectId] as const,
  meetingDetail: (unitId: number, projectId: number, meetingId: number) =>
    ["meetings", unitId, projectId, meetingId] as const,
  activityLogs: (unitId: number, projectId?: number) =>
    ["activity-logs", unitId, projectId ?? "unit"] as const,
  clients: (unitId: number, clientType: string) =>
    ["business-unit-clients", unitId, clientType] as const,
  projectKnowledge: (unitId: number, projectId: number, tab: string) =>
    ["project-knowledge", unitId, projectId, tab] as const,
} as const;
