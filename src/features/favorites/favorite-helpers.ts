import type { router } from "expo-router";
import {
  Bookmark,
  CheckSquare,
  Flag,
  FolderKanban,
  Hash,
  Kanban,
  Layers,
  SquareKanban,
  Star,
  type LucideIcon,
} from "lucide-react-native";
import type { FavoriteItem } from "@/lib/api/types";

export function favoriteShortType(contentType: string): string {
  return (contentType.split(".").pop() ?? contentType).toLowerCase();
}

export function favoriteDisplayName(item: FavoriteItem): string {
  return item.custom_name?.trim() || item.name;
}

export interface FavoriteVisualMeta {
  key: string;
  label: string;
  icon: LucideIcon;
  iconBg: string;
  iconColor: string;
  pillBg: string;
  pillText: string;
}

export function favoriteVisualMeta(contentType: string): FavoriteVisualMeta {
  const type = favoriteShortType(contentType);
  switch (type) {
    case "board":
      return {
        key: "board",
        label: "Board",
        icon: Kanban,
        iconBg: "bg-pastel-info",
        iconColor: "text-primary",
        pillBg: "bg-pastel-info",
        pillText: "text-primary",
      };
    case "boardtask":
      return {
        key: "boardtask",
        label: "Board Task",
        icon: SquareKanban,
        iconBg: "bg-pastel-warning",
        iconColor: "text-warning",
        pillBg: "bg-pastel-warning",
        pillText: "text-warning",
      };
    case "task":
      return {
        key: "task",
        label: "Task",
        icon: CheckSquare,
        iconBg: "bg-pastel-success",
        iconColor: "text-success",
        pillBg: "bg-pastel-success",
        pillText: "text-success",
      };
    case "project":
      return {
        key: "project",
        label: "Project",
        icon: FolderKanban,
        iconBg: "bg-primary/12",
        iconColor: "text-primary",
        pillBg: "bg-primary/10",
        pillText: "text-primary",
      };
    case "milestone":
      return {
        key: "milestone",
        label: "Milestone",
        icon: Flag,
        iconBg: "bg-pastel-warning",
        iconColor: "text-warning",
        pillBg: "bg-pastel-warning",
        pillText: "text-warning",
      };
    case "sprint":
      return {
        key: "sprint",
        label: "Feature",
        icon: Layers,
        iconBg: "bg-pastel-info",
        iconColor: "text-primary",
        pillBg: "bg-pastel-info",
        pillText: "text-primary",
      };
    case "channel":
      return {
        key: "channel",
        label: "Channel",
        icon: Hash,
        iconBg: "bg-secondary",
        iconColor: "text-foreground",
        pillBg: "bg-secondary",
        pillText: "text-muted-foreground",
      };
    case "page":
      return {
        key: "page",
        label: "Page",
        icon: Bookmark,
        iconBg: "bg-secondary",
        iconColor: "text-muted-foreground",
        pillBg: "bg-secondary",
        pillText: "text-muted-foreground",
      };
    default:
      return {
        key: type,
        label: type.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()),
        icon: Star,
        iconBg: "bg-pastel-warning",
        iconColor: "text-warning",
        pillBg: "bg-secondary",
        pillText: "text-muted-foreground",
      };
  }
}

export function resolveFavoriteHref(
  item: FavoriteItem,
): Parameters<typeof router.push>[0] | null {
  const type = favoriteShortType(item.content_type);

  if (type === "board") {
    const boardId = item.board_id ?? item.target_id;
    if (!boardId) return null;
    return {
      pathname: "/boards/[boardId]",
      params: {
        boardId: String(boardId),
        ...(item.unit_id ? { unitId: String(item.unit_id) } : {}),
      },
    };
  }

  if (type === "boardtask") {
    if (item.board_id && item.target_id) {
      return {
        pathname: "/boards/[boardId]/tasks/[taskId]",
        params: {
          boardId: String(item.board_id),
          taskId: String(item.target_id),
          ...(item.unit_id ? { unitId: String(item.unit_id) } : {}),
        },
      };
    }
    if (item.board_id) {
      return {
        pathname: "/boards/[boardId]",
        params: {
          boardId: String(item.board_id),
          ...(item.unit_id ? { unitId: String(item.unit_id) } : {}),
        },
      };
    }
    return null;
  }

  if (type === "task") {
    if (
      item.target_id &&
      item.unit_id &&
      item.project_id &&
      item.milestone_id &&
      item.sprint_id
    ) {
      return {
        pathname: "/tasks/[taskId]",
        params: {
          taskId: String(item.target_id),
          unitId: String(item.unit_id),
          projectId: String(item.project_id),
          milestoneId: String(item.milestone_id),
          sprintId: String(item.sprint_id),
        },
      };
    }
    if (item.milestone_id && item.project_id) {
      return {
        pathname: "/milestones/[milestoneId]",
        params: {
          milestoneId: String(item.milestone_id),
          projectId: String(item.project_id),
          ...(item.unit_id ? { unitId: String(item.unit_id) } : {}),
        },
      };
    }
    return null;
  }

  if (type === "channel") {
    const channelId = item.channel_id ?? item.target_id;
    if (!channelId) return null;
    return {
      pathname: "/channels/[channelId]",
      params: {
        channelId: String(channelId),
        ...(item.project_id ? { projectId: String(item.project_id) } : {}),
        ...(item.unit_id ? { unitId: String(item.unit_id) } : {}),
      },
    };
  }

  if (type === "milestone" || type === "sprint") {
    const milestoneId =
      type === "milestone"
        ? (item.milestone_id ?? item.target_id)
        : item.milestone_id;
    if (milestoneId && item.project_id) {
      return {
        pathname: "/milestones/[milestoneId]",
        params: {
          milestoneId: String(milestoneId),
          projectId: String(item.project_id),
          ...(item.unit_id ? { unitId: String(item.unit_id) } : {}),
        },
      };
    }
    return null;
  }

  if (type === "project") {
    const projectId = item.project_id ?? item.target_id;
    if (!projectId) return null;
    return {
      pathname: "/projects/[projectId]",
      params: {
        projectId: String(projectId),
        ...(item.unit_id ? { unitId: String(item.unit_id) } : {}),
      },
    };
  }

  // Fallback for unknown content types that carry contextual IDs
  if (item.board_id) {
    return {
      pathname: "/boards/[boardId]",
      params: {
        boardId: String(item.board_id),
        ...(item.unit_id ? { unitId: String(item.unit_id) } : {}),
      },
    };
  }
  if (item.channel_id) {
    return {
      pathname: "/channels/[channelId]",
      params: {
        channelId: String(item.channel_id),
        ...(item.project_id ? { projectId: String(item.project_id) } : {}),
        ...(item.unit_id ? { unitId: String(item.unit_id) } : {}),
      },
    };
  }
  if (item.milestone_id && item.project_id) {
    return {
      pathname: "/milestones/[milestoneId]",
      params: {
        milestoneId: String(item.milestone_id),
        projectId: String(item.project_id),
        ...(item.unit_id ? { unitId: String(item.unit_id) } : {}),
      },
    };
  }
  if (item.project_id) {
    return {
      pathname: "/projects/[projectId]",
      params: {
        projectId: String(item.project_id),
        ...(item.unit_id ? { unitId: String(item.unit_id) } : {}),
      },
    };
  }
  return null;
}
