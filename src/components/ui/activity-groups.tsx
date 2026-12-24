import {
  Activity,
  ArrowRightLeft,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock3,
  MessageSquare,
  PencilLine,
  Trash2,
  UserMinus,
  UserPlus,
} from "lucide-react-native";
import { useMemo, useState } from "react";
import { LayoutAnimation, Pressable, View } from "react-native";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Icon } from "@/components/ui/icon";
import { Text } from "@/components/ui/text";
import { resolveMediaUrl } from "@/lib/api/config";
import type { SprintTaskActivity } from "@/lib/api/types";
import { cn } from "@/lib/utils";

export interface ActivityActorGroup {
  key: string;
  actorName: string;
  actorImage: string | null;
  latestAt: string;
  items: SprintTaskActivity[];
}

interface CollapsedActivityRow {
  key: string;
  text: string;
  time: string;
  count: number;
}

function actorInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function cleanActivityText(entry: SprintTaskActivity): string {
  const raw = (
    entry.description ??
    entry.message ??
    entry.action ??
    "Updated"
  )
    .replace(/\*\*/g, "")
    .trim();
  if (!raw) return "Updated";
  const normalized = raw.toLowerCase() === "update" ? "Updated item" : raw;
  return normalized.charAt(0).toUpperCase() + normalized.slice(1);
}

function formatActivityTime(createdAt?: string | null): string {
  if (!createdAt) return "";
  const date = new Date(createdAt);
  if (Number.isNaN(date.getTime())) return "";
  const diffMinutes = Math.floor((Date.now() - date.getTime()) / 60_000);
  if (diffMinutes >= 0 && diffMinutes < 1) return "Just now";
  if (diffMinutes >= 1 && diffMinutes < 60) return `${diffMinutes}m ago`;
  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours >= 1 && diffHours < 24) return `${diffHours}h ago`;
  return date.toLocaleString([], {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function activityVisual(text: string) {
  const lower = text.toLowerCase();
  if (lower.includes("comment") || lower.includes("replied")) {
    return {
      icon: MessageSquare,
      bg: "bg-pastel-info",
      color: "text-primary",
    };
  }
  if (lower.includes("removed") && lower.includes("assign")) {
    return {
      icon: UserMinus,
      bg: "bg-destructive/12",
      color: "text-destructive",
    };
  }
  if (lower.includes("assign")) {
    return {
      icon: UserPlus,
      bg: "bg-pastel-planning",
      color: "text-planning",
    };
  }
  if (
    lower.includes("moved") ||
    lower.includes("status") ||
    lower.includes("column")
  ) {
    return {
      icon: ArrowRightLeft,
      bg: "bg-pastel-warning",
      color: "text-warning",
    };
  }
  if (lower.includes("completed") || lower.includes("done")) {
    return {
      icon: CheckCircle2,
      bg: "bg-pastel-success",
      color: "text-success",
    };
  }
  if (lower.includes("deleted") || lower.includes("removed")) {
    return {
      icon: Trash2,
      bg: "bg-destructive/12",
      color: "text-destructive",
    };
  }
  if (lower.includes("updated") || lower.includes("edited")) {
    return {
      icon: PencilLine,
      bg: "bg-pastel-info/70",
      color: "text-primary",
    };
  }
  return {
    icon: Clock3,
    bg: "bg-muted",
    color: "text-muted-foreground",
  };
}

/**
 * Collapses consecutive identical actions within the same relative time label
 * so repetitive moves/comments don't flood the timeline.
 */
function collapseConsecutiveRows(
  entries: readonly SprintTaskActivity[],
): CollapsedActivityRow[] {
  const rows: CollapsedActivityRow[] = [];
  for (const entry of entries) {
    const text = cleanActivityText(entry);
    const time = formatActivityTime(entry.created_at);
    const prev = rows[rows.length - 1];
    if (prev && prev.text === text && prev.time === time) {
      prev.count += 1;
    } else {
      rows.push({
        key: String(entry.id),
        text,
        time,
        count: 1,
      });
    }
  }
  return rows;
}

/**
 * Groups activity entries by actor while preserving the chronological order
 * in which each person last acted.
 */
export function groupActivitiesByActor(
  items: readonly SprintTaskActivity[],
): ActivityActorGroup[] {
  const map = new Map<string, ActivityActorGroup>();
  for (const entry of items) {
    const rawActor = entry.actor;
    const actor =
      (rawActor && typeof rawActor === "object"
        ? (rawActor as {
            id?: number;
            full_name?: string;
            name?: string;
            email?: string;
            image?: string | null;
          })
        : null) ??
      entry.actor_detail ??
      entry.user ??
      null;
    const actorName = actor?.full_name ?? actor?.name ?? "Member";
    const actorEmail =
      actor && "email" in actor ? actor.email : undefined;
    const key =
      actor?.id != null
        ? `id:${actor.id}`
        : actorEmail
          ? `email:${actorEmail.toLowerCase()}`
          : `name:${actorName.toLowerCase()}`;
    const existing = map.get(key);
    if (existing) {
      existing.items.push(entry);
      if (!existing.actorImage && actor?.image) {
        existing.actorImage = actor.image;
      }
    } else {
      map.set(key, {
        key,
        actorName,
        actorImage: actor?.image ?? null,
        latestAt: entry.created_at,
        items: [entry],
      });
    }
  }
  return [...map.values()];
}

export function ActivityGroupList({
  items,
  emptyText = "No activity recorded yet.",
  showEmpty = true,
}: {
  items: readonly SprintTaskActivity[];
  emptyText?: string;
  showEmpty?: boolean;
}) {
  const groups = useMemo(() => groupActivitiesByActor(items), [items]);
  const [toggled, setToggled] = useState<Record<string, boolean>>({});

  if (groups.length === 0) {
    if (!showEmpty) return null;
    return (
      <View className="items-center gap-2 rounded-2xl border border-dashed border-border/80 bg-card p-6">
        <View className="size-10 items-center justify-center rounded-full bg-pastel-info">
          <Icon as={Activity} size={18} className="text-primary" />
        </View>
        <Text className="text-sm font-semibold text-foreground">
          No activity yet
        </Text>
        <Text className="text-center text-xs text-muted-foreground">
          {emptyText}
        </Text>
      </View>
    );
  }

  return (
    <View className="gap-3">
      {groups.map((group, groupIndex) => {
        const expanded = toggled[group.key] ?? groupIndex === 0;
        const avatarUri = resolveMediaUrl(group.actorImage);
        const latestText = cleanActivityText(group.items[0]);
        const latestTime = formatActivityTime(group.latestAt);
        const collapsedRows = collapseConsecutiveRows(group.items);

        return (
          <View
            key={group.key}
            className="overflow-hidden rounded-2xl border border-border/80 bg-card shadow-xs shadow-black/5"
          >
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ expanded }}
              accessibilityLabel={`${group.actorName}, ${group.items.length} ${group.items.length === 1 ? "activity" : "activities"}`}
              className="flex-row items-center justify-between gap-3 px-4 py-3.5 active:bg-secondary/40"
              onPress={() => {
                LayoutAnimation.configureNext(
                  LayoutAnimation.Presets.easeInEaseOut,
                );
                setToggled((prev) => ({
                  ...prev,
                  [group.key]: !expanded,
                }));
              }}
            >
              <View className="min-w-0 flex-1 flex-row items-center gap-3">
                <Avatar
                  alt={group.actorName}
                  className="size-10 border border-pastel-info-border"
                >
                  {avatarUri ? (
                    <AvatarImage source={{ uri: avatarUri }} />
                  ) : null}
                  <AvatarFallback className="bg-pastel-info">
                    <Text className="text-xs font-bold text-primary">
                      {actorInitials(group.actorName)}
                    </Text>
                  </AvatarFallback>
                </Avatar>
                <View className="min-w-0 flex-1 gap-0.5">
                  <View className="flex-row items-center gap-2">
                    <Text
                      numberOfLines={1}
                      className="shrink text-sm font-bold text-foreground"
                    >
                      {group.actorName}
                    </Text>
                    <View className="min-w-5 items-center justify-center overflow-hidden rounded-[999px] bg-pastel-info px-2 py-0.5">
                      <Text className="bg-transparent text-micro font-bold leading-none text-primary">
                        {group.items.length}
                      </Text>
                    </View>
                  </View>
                  <Text
                    numberOfLines={1}
                    className="text-xs text-muted-foreground"
                  >
                    {expanded
                      ? `Latest · ${latestTime}`
                      : `${latestText}${latestTime ? ` · ${latestTime}` : ""}`}
                  </Text>
                </View>
              </View>
              <View
                className={cn(
                  "size-8 shrink-0 items-center justify-center rounded-full",
                  expanded ? "bg-pastel-info" : "bg-secondary/80",
                )}
              >
                <Icon
                  as={expanded ? ChevronUp : ChevronDown}
                  size={16}
                  className={
                    expanded ? "text-primary" : "text-muted-foreground"
                  }
                />
              </View>
            </Pressable>

            {expanded ? (
              <View className="border-t border-border/50 bg-muted/35 px-4 py-3.5">
                {collapsedRows.map((row, idx) => {
                  const visual = activityVisual(row.text);
                  const isLast = idx === collapsedRows.length - 1;

                  return (
                    <View key={row.key} className="flex-row gap-3">
                      <View className="items-center">
                        <View
                          className={cn(
                            "size-7 items-center justify-center rounded-xl",
                            visual.bg,
                          )}
                        >
                          <Icon
                            as={visual.icon}
                            size={13}
                            className={visual.color}
                          />
                        </View>
                        {!isLast ? (
                          <View className="my-1 w-0.5 flex-1 bg-border/80" />
                        ) : null}
                      </View>
                      <View className={cn("flex-1 gap-0.5", !isLast && "pb-3")}>
                        <View className="flex-row items-center gap-2">
                          <Text className="shrink text-sm font-medium leading-5 text-foreground">
                            {row.text}
                          </Text>
                          {row.count > 1 ? (
                            <View className="overflow-hidden rounded-[999px] bg-card px-2 py-0.5 border border-border/70">
                              <Text className="bg-transparent text-micro font-bold text-primary">
                                ×{row.count}
                              </Text>
                            </View>
                          ) : null}
                        </View>
                        {row.time ? (
                          <Text className="text-micro text-muted-foreground">
                            {row.time}
                          </Text>
                        ) : null}
                      </View>
                    </View>
                  );
                })}
              </View>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}
