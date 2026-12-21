import {
  AlertTriangle,
  ArrowRightLeft,
  AtSign,
  Ban,
  Bell,
  BookOpen,
  CalendarClock,
  ClipboardList,
  Clock,
  Columns3,
  Eye,
  EyeOff,
  FileText,
  Flag,
  KeyRound,
  ListChecks,
  MessageSquare,
  Move,
  Paperclip,
  Pencil,
  Puzzle,
  RotateCcw,
  ShieldCheck,
  SquarePlus,
  Trash2,
  UserMinus,
  UserPlus,
  type LucideIcon,
} from "lucide-react-native";
import { messageText } from "@/lib/api/communication";
import type { Notification } from "@/lib/api/types/notifications";

export type NotificationTone =
  | "info"
  | "success"
  | "warning"
  | "destructive"
  | "planning"
  | "default";

export interface NotificationVisualMeta {
  icon: LucideIcon;
  tone: NotificationTone;
  badgeBg: string;
  iconColor: string;
}

const TONE_STYLES: Record<
  NotificationTone,
  { badgeBg: string; iconColor: string }
> = {
  info: { badgeBg: "bg-pastel-info", iconColor: "text-primary" },
  success: { badgeBg: "bg-pastel-success", iconColor: "text-success" },
  warning: { badgeBg: "bg-pastel-warning", iconColor: "text-warning" },
  destructive: { badgeBg: "bg-destructive/15", iconColor: "text-destructive" },
  planning: { badgeBg: "bg-pastel-planning", iconColor: "text-planning" },
  default: { badgeBg: "bg-secondary", iconColor: "text-muted-foreground" },
};

export function notificationVisualMeta(
  notification: Notification,
): NotificationVisualMeta {
  const payloadEvent =
    typeof notification.payload?.event === "string"
      ? notification.payload.event
      : (notification.notification_type ?? "");
  const key = payloadEvent.replace(/^(board_task|task)[._]/, "");
  const message = notification.display_message || notification.message || "";

  let icon: LucideIcon = Bell;
  let tone: NotificationTone = "info";

  if (key.startsWith("comment_") && message.includes("@[")) {
    icon = AtSign;
    tone = "info";
  } else if (key.startsWith("comment_")) {
    icon = MessageSquare;
    tone = "info";
  } else if (key === "updated") {
    icon = Pencil;
    tone = "info";
  } else if (key === "status_changed") {
    icon = ArrowRightLeft;
    tone = "planning";
  } else if (key === "column_moved") {
    icon = Columns3;
    tone = "planning";
  } else if (key === "created") {
    icon = SquarePlus;
    tone = "success";
  } else if (key === "assignee_added" || key === "board_member_added") {
    icon = UserPlus;
    tone = "success";
  } else if (key === "assignee_removed" || key === "board_member_removed") {
    icon = UserMinus;
    tone = "destructive";
  } else if (key === "board_member_role_changed") {
    icon = ShieldCheck;
    tone = "planning";
  } else if (key === "board_ownership_transferred") {
    icon = ArrowRightLeft;
    tone = "warning";
  } else if (key === "watcher_added") {
    icon = Eye;
    tone = "info";
  } else if (key === "watcher_removed") {
    icon = EyeOff;
    tone = "default";
  } else if (key === "sprint_moved" || key === "position_changed") {
    icon = Move;
    tone = "planning";
  } else if (key.startsWith("attachment_")) {
    icon = Paperclip;
    tone = "info";
  } else if (key === "checklist_updated") {
    icon = ListChecks;
    tone = "success";
  } else if (key === "time_tracked") {
    icon = Clock;
    tone = "info";
  } else if (key === "priority_changed") {
    icon = AlertTriangle;
    tone = "warning";
  } else if (key === "deleted" || key.endsWith("_deleted")) {
    icon = Trash2;
    tone = "destructive";
  } else if (key === "restored") {
    icon = RotateCcw;
    tone = "success";
  } else if (/^milestone[._]/.test(key)) {
    icon = Flag;
    tone = "warning";
  } else if (/^blocker[._]/.test(key)) {
    icon = Ban;
    tone = "destructive";
  } else if (/^(sprint|feature)[._]/.test(key)) {
    icon = Puzzle;
    tone = "planning";
  } else if (/^meeting[._]/.test(key)) {
    icon = CalendarClock;
    tone = "warning";
  } else if (/^(playbook|guidance)[._]/.test(key)) {
    icon = BookOpen;
    tone = "planning";
  } else if (/^credential[._]/.test(key)) {
    icon = KeyRound;
    tone = "warning";
  } else if (/^doc[._]/.test(key)) {
    icon = FileText;
    tone = "info";
  } else if (/^(project_brief|discovery_log|competitor_research)[._]/.test(key)) {
    icon = ClipboardList;
    tone = "planning";
  }

  return { icon, tone, ...TONE_STYLES[tone] };
}

export function formatShortAgo(iso: string, now = Date.now()): string {
  const timestamp = Date.parse(iso);
  if (!Number.isFinite(timestamp)) return "";
  const diffMs = Math.max(0, now - timestamp);
  const minutes = Math.floor(diffMs / 60_000);
  if (minutes < 1) return "now";
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d`;
  const date = new Date(timestamp);
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

export function dateBucketLabel(iso: string, nowDate = new Date()): string {
  const timestamp = Date.parse(iso);
  if (!Number.isFinite(timestamp)) return "Earlier";
  const startOfToday = new Date(
    nowDate.getFullYear(),
    nowDate.getMonth(),
    nowDate.getDate(),
  ).getTime();
  const startOfYesterday = startOfToday - 86_400_000;
  if (timestamp >= startOfToday) return "Today";
  if (timestamp >= startOfYesterday) return "Yesterday";
  return "Earlier";
}

export function notificationSourceLabel(
  notification: Notification,
): string | null {
  const summary = notification.content_object_summary;
  if (notification.notification_type === "meeting_scheduled") {
    return "Meetings";
  }
  if (
    summary?.type === "playbook" ||
    summary?.type === "guidance" ||
    /^(playbook|guidance)[._]/.test(notification.notification_type)
  ) {
    return "Guidance";
  }
  if (
    summary?.type === "blocker" ||
    notification.content_type === "blocker" ||
    /^blocker[._]/.test(notification.notification_type)
  ) {
    return "Blockers";
  }
  if (summary?.type === "boardtask" || summary?.type === "board") {
    return summary.board_name ? `Board · ${summary.board_name}` : "Board";
  }
  if (summary?.type === "task") {
    if (summary.project_name && summary.milestone_name) {
      return `${summary.project_name} · ${summary.milestone_name}`;
    }
    return summary.project_name || summary.milestone_name || "Task";
  }
  if (summary?.type === "milestone") {
    return summary.project_name
      ? `Milestone · ${summary.project_name}`
      : "Milestone";
  }
  return summary?.project_name || null;
}

export function extractActorInfo(notification: Notification): {
  name: string | null;
  image: string | null;
  initials: string;
} {
  const actor = (
    notification.payload as {
      actor?: { name?: unknown; full_name?: unknown; image?: unknown };
    } | null
  )?.actor;
  const rawName =
    typeof actor?.name === "string" && actor.name.trim()
      ? actor.name.trim()
      : typeof actor?.full_name === "string" && actor.full_name.trim()
        ? actor.full_name.trim()
        : null;
  const image =
    typeof actor?.image === "string" && actor.image.trim()
      ? actor.image.trim()
      : null;
  const initials = rawName
    ? rawName
        .split(/\s+/)
        .slice(0, 2)
        .map((p) => p[0]?.toUpperCase() ?? "")
        .join("")
    : "N";
  return { name: rawName, image, initials };
}

export type RichTextSegment = {
  text: string;
  kind: "plain" | "bold" | "mention";
};

/**
 * Strips raw or truncated BlockNote JSON arrays (e.g. `"[{"id":"...","type":"paragraph",...`)
 * embedded by the backend inside comment notifications and replaces them with
 * human-readable text.
 */
export function sanitizeBlockNoteNotification(raw: string): string {
  if (!raw || !raw.includes('[{"id":')) return raw;

  const startIdx = raw.indexOf('[{"id":');
  const before = raw.slice(0, startIdx).replace(/["“”'*]+$/, "").trim();
  const jsonPart = raw.slice(startIdx).replace(/["“”'*]+$/, "").trim();

  // 1. Try full BlockNote extraction via messageText()
  const extracted = messageText(jsonPart).trim();
  if (extracted && !extracted.startsWith('[{"id":')) {
    return before ? `${before} "${extracted}"` : extracted;
  }

  // 2. Fallback for backend-truncated BlockNote JSON: salvage any `"text":"..."` chunks
  const salvaged: string[] = [];
  const textRegex = /"text"\s*:\s*"((?:[^"\\]|\\.)*)"/g;
  let m: RegExpExecArray | null;
  while ((m = textRegex.exec(jsonPart)) !== null) {
    try {
      const decoded = JSON.parse(`"${m[1]}"`) as string;
      if (decoded.trim()) salvaged.push(decoded.trim());
    } catch {
      if (m[1].trim()) salvaged.push(m[1].trim());
    }
  }
  if (salvaged.length > 0) {
    const joined = salvaged.join(" ");
    return before ? `${before} "${joined}"` : joined;
  }

  // 3. No readable text before truncation: drop the raw JSON cleanly
  if (before) {
    return before.replace(/:\s*$/, "");
  }
  return "Added a comment";
}

/**
 * Parses `**bold**` and `@[Name](id)` tokens in notification messages so raw
 * markdown/mention syntax never leaks into the UI.
 */
export function parseRichNotificationText(raw: string): RichTextSegment[] {
  const cleaned = sanitizeBlockNoteNotification(raw);
  if (!cleaned) return [];
  const tokenRegex = /(\*\*[^*]+\*\*|@\[([^\]]+)\]\([^)]+\))/g;
  const segments: RichTextSegment[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = tokenRegex.exec(cleaned)) !== null) {
    if (match.index > lastIndex) {
      segments.push({
        text: cleaned.slice(lastIndex, match.index),
        kind: "plain",
      });
    }
    const token = match[0];
    if (token.startsWith("**") && token.endsWith("**")) {
      segments.push({ text: token.slice(2, -2), kind: "bold" });
    } else if (match[2]) {
      segments.push({ text: `@${match[2]}`, kind: "mention" });
    }
    lastIndex = match.index + token.length;
  }

  if (lastIndex < cleaned.length) {
    segments.push({ text: cleaned.slice(lastIndex), kind: "plain" });
  }
  return segments;
}

export function plainNotificationMessage(raw: string): string {
  return parseRichNotificationText(raw)
    .map((segment) => segment.text)
    .join("");
}
