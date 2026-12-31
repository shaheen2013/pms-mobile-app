import type { Milestone, SprintListItem, SprintTask } from "@/lib/api/types";

const MONTHS_SHORT = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

export function parseIsoDateParts(
  iso?: string | null,
): { year: number; month: number; day: number } | null {
  if (!iso) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (!year || month < 1 || month > 12 || day < 1 || day > 31) return null;
  return { year, month, day };
}

export function formatShortDate(iso?: string | null): string {
  const parts = parseIsoDateParts(iso);
  if (!parts) return "";
  return `${MONTHS_SHORT[parts.month - 1]} ${parts.day}`;
}

export function formatDateRange(
  start?: string | null,
  end?: string | null,
): string {
  const s = formatShortDate(start);
  const e = formatShortDate(end);
  if (s && e) return `${s} – ${e}`;
  return s || e || "";
}

export function getTodayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function diffDaysFromToday(iso?: string | null): number | null {
  const parts = parseIsoDateParts(iso);
  if (!parts) return null;
  const now = new Date();
  const todayUtc = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const targetUtc = Date.UTC(parts.year, parts.month - 1, parts.day);
  return Math.round((targetUtc - todayUtc) / 86_400_000);
}

export function formatRelativeDueText(
  iso?: string | null,
  isDone = false,
): string {
  const diff = diffDaysFromToday(iso);
  if (diff === null) return "";
  if (diff === 0) return "today";
  if (diff > 0) return `in ${diff}d`;
  if (isDone) return "done";
  return `${Math.abs(diff)}d overdue`;
}

export function formatRelativeTimeAgo(iso?: string | null): string {
  if (!iso) return "";
  const time = Date.parse(iso);
  if (Number.isNaN(time)) {
    return formatShortDate(iso) || iso;
  }
  const diffMs = Date.now() - time;
  if (diffMs < 0) return formatShortDate(iso);
  const minutes = Math.floor(diffMs / 60_000);
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days === 1) return "Yesterday";
  if (days < 7) return `${days} days ago`;
  if (days < 14) return "Last week";
  return formatShortDate(iso);
}

export function getInitials(name?: string | null): string {
  const cleaned = (name ?? "").trim();
  if (!cleaned) return "?";
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  return `${parts[0][0] ?? ""}${parts[parts.length - 1][0] ?? ""}`.toUpperCase();
}

export type SemanticTone = "warning" | "info" | "success" | "planning" | "neutral" | "destructive";

export function getToneClasses(tone: SemanticTone): {
  pillBg: string;
  pillText: string;
  dot: string;
} {
  switch (tone) {
    case "warning":
      return {
        pillBg: "bg-pastel-warning",
        pillText: "text-warning",
        dot: "bg-warning",
      };
    case "info":
      return {
        pillBg: "bg-pastel-info",
        pillText: "text-primary",
        dot: "bg-primary",
      };
    case "success":
      return {
        pillBg: "bg-pastel-success",
        pillText: "text-success",
        dot: "bg-success",
      };
    case "planning":
      return {
        pillBg: "bg-pastel-planning",
        pillText: "text-planning",
        dot: "bg-planning",
      };
    case "destructive":
      return {
        pillBg: "bg-destructive/12",
        pillText: "text-destructive",
        dot: "bg-destructive",
      };
    default:
      return {
        pillBg: "bg-secondary",
        pillText: "text-muted-foreground",
        dot: "bg-muted-foreground",
      };
  }
}

/** Milestone statuses as the API stores them, labelled as on the web. */
const MILESTONE_STATUS_INFO: Record<
  string,
  { label: string; tone: SemanticTone }
> = {
  planned: { label: "Planned", tone: "neutral" },
  in_progress: { label: "In Progress", tone: "info" },
  in_review: { label: "In Review", tone: "planning" },
  completed: { label: "Completed", tone: "success" },
  on_hold: { label: "On Hold", tone: "warning" },
  cancelled: { label: "Cancelled", tone: "destructive" },
};

/**
 * The badge is the stored status, never one derived from dates or progress.
 * Overdue is separate: past the end date while neither completed nor
 * cancelled, as the web counts it.
 */
export function getMilestoneStatusInfo(params: {
  status?: string | null;
  end_date?: string | null;
  pct: number;
}): {
  label: string;
  tone: SemanticTone;
  isOverdue: boolean;
  isClosed: boolean;
} {
  const { status, end_date, pct } = params;
  const raw = (status ?? "").toLowerCase().trim();
  // Without a status (e.g. the dashboard's short list), go by progress.
  const isClosed = raw
    ? raw === "completed" || raw === "cancelled"
    : pct >= 100;
  const isOverdue =
    !isClosed && Boolean(end_date) && end_date! < getTodayIsoDate();
  const info = MILESTONE_STATUS_INFO[raw] ?? {
    label: status || "No status",
    tone: "neutral" as const,
  };
  return { ...info, isOverdue, isClosed };
}

export type SprintCategory = "running" | "upcoming" | "overdue" | "done";

export function getSprintCategory(sprint: SprintListItem): SprintCategory {
  const today = getTodayIsoDate();
  const rawStatus = (sprint.status ?? "").toLowerCase().trim();
  const pct = Math.min(100, Math.max(0, Math.round(sprint.progress_percent)));
  if (
    rawStatus === "done" ||
    rawStatus === "completed" ||
    pct >= 100 ||
    (!sprint.is_active && Boolean(sprint.end_date) && sprint.end_date < today)
  ) {
    return "done";
  }
  if (sprint.end_date && sprint.end_date < today && pct < 100) {
    return "overdue";
  }
  if (sprint.start_date && sprint.start_date > today && !sprint.is_active) {
    return "upcoming";
  }
  if (sprint.is_active) {
    return "running";
  }
  if (sprint.start_date && sprint.start_date > today) {
    return "upcoming";
  }
  return "done";
}

export function getSprintCategoryLabel(category: SprintCategory): string {
  switch (category) {
    case "running":
      return "Running";
    case "upcoming":
      return "Upcoming";
    case "overdue":
      return "Overdue";
    case "done":
      return "Done";
  }
}

export function getSprintCategoryTone(category: SprintCategory): SemanticTone {
  switch (category) {
    case "running":
      return "info";
    case "upcoming":
      return "info";
    case "overdue":
      return "warning";
    case "done":
      return "neutral";
  }
}

export function getSprintQuarterLabel(sprint: SprintListItem): string {
  const parts =
    parseIsoDateParts(sprint.start_date) ?? parseIsoDateParts(sprint.end_date);
  if (!parts) return "Other";
  const quarter = Math.floor((parts.month - 1) / 3) + 1;
  return `${parts.year} · Q${quarter}`;
}

export function getSprintYear(sprint: SprintListItem): string | null {
  const parts =
    parseIsoDateParts(sprint.start_date) ?? parseIsoDateParts(sprint.end_date);
  return parts ? String(parts.year) : null;
}

export function getTaskStatusTone(
  statusName?: string | null,
  milestoneCategory?: number,
): SemanticTone {
  const s = (statusName ?? "").toLowerCase().trim();
  if (
    s.includes("done") ||
    s.includes("complete") ||
    s.includes("resolved") ||
    s.includes("approved") ||
    s.includes("paid")
  ) {
    return "success";
  }
  if (s.includes("design") || s.includes("plan") || s.includes("spec")) {
    return "planning";
  }
  if (
    s.includes("review") ||
    s.includes("qa") ||
    s.includes("test") ||
    s.includes("progress")
  ) {
    return "warning";
  }
  if (s.includes("block") || s.includes("reject") || s.includes("cancel")) {
    return "destructive";
  }
  if (s.includes("todo") || s.includes("to do") || s.includes("dev")) {
    return "info";
  }
  if (milestoneCategory === 3 || (milestoneCategory !== undefined && milestoneCategory >= 5)) {
    return "success";
  }
  if (milestoneCategory === 1 || milestoneCategory === 2) {
    return "warning";
  }
  if (milestoneCategory === 0) {
    return "info";
  }
  return "neutral";
}

export function getTaskStatusDotColor(
  statusName?: string | null,
  apiColor?: string | null,
): string {
  const tone = getTaskStatusTone(statusName);
  if (tone === "info") return "#1976F3";
  if (tone === "planning") return "#7C3AED";
  if (tone === "warning") return "#D97706";
  if (tone === "success") return "#16A34A";
  if (tone === "destructive") return "#DC2626";
  if (apiColor && /^#[0-9a-fA-F]{3,8}$/.test(apiColor)) return apiColor;
  return "#475569";
}

export function splitSearchHighlight(
  text: string,
  query: string,
): { text: string; match: boolean }[] {
  const q = query.trim();
  if (!q) return [{ text, match: false }];
  const lower = text.toLowerCase();
  const qLower = q.toLowerCase();
  const idx = lower.indexOf(qLower);
  if (idx === -1) return [{ text, match: false }];
  const parts: { text: string; match: boolean }[] = [];
  if (idx > 0) parts.push({ text: text.slice(0, idx), match: false });
  parts.push({ text: text.slice(idx, idx + q.length), match: true });
  if (idx + q.length < text.length) {
    parts.push({ text: text.slice(idx + q.length), match: false });
  }
  return parts;
}

export function getTaskAssigneesDisplay(task: SprintTask): {
  initials: string;
  image: string | null;
  name: string;
}[] {
  if (task.assignees && task.assignees.length > 0) {
    return task.assignees.map((a) => ({
      initials: getInitials(a.name),
      image: a.image ?? null,
      name: a.name,
    }));
  }
  if (task.created_by) {
    return [
      {
        initials: getInitials(task.created_by.full_name),
        image: task.created_by.image ?? null,
        name: task.created_by.full_name,
      },
    ];
  }
  return [];
}

export function getMilestoneSummaryFromList(
  milestones: Milestone[] | undefined,
  milestoneId: number,
): Milestone | undefined {
  return milestones?.find((m) => m.id === milestoneId);
}
