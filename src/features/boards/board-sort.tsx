import {
  ArrowDownAZ,
  ArrowDownWideNarrow,
  CalendarArrowDown,
  CalendarArrowUp,
  Check,
  ChevronDown,
  Clock,
  Clock3,
  Hourglass,
  ListOrdered,
  Timer,
} from "lucide-react-native";
import { LayoutAnimation, Pressable, View } from "react-native";

import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  SheetScrollView,
} from "@/components/ui/dialog";
import { Icon } from "@/components/ui/icon";
import { Text } from "@/components/ui/text";
import type { BoardTask } from "@/lib/api/types";
import { cn } from "@/lib/utils";

export interface BoardSortOption<K extends string> {
  key: K;
  label: string;
  description: string;
  icon: typeof ListOrdered;
}

export type OverviewTaskSortKey =
  | "due_in_days"
  | "-due_in_days"
  | "-time_in_status"
  | "time_in_status";

export const OVERVIEW_TASK_SORT_OPTIONS: readonly BoardSortOption<OverviewTaskSortKey>[] =
  [
    {
      key: "due_in_days",
      label: "Earliest due",
      description: "Tasks due soonest appear first",
      icon: CalendarArrowUp,
    },
    {
      key: "-due_in_days",
      label: "Latest due",
      description: "Tasks due furthest out appear first",
      icon: CalendarArrowDown,
    },
    {
      key: "-time_in_status",
      label: "Longest in status",
      description: "Tasks waiting longest in their current column",
      icon: Hourglass,
    },
    {
      key: "time_in_status",
      label: "Shortest in status",
      description: "Most recently moved into their column",
      icon: Timer,
    },
  ];

export type BoardTaskSortKey =
  | "position"
  | "created_desc"
  | "created_asc"
  | "title_asc"
  | "due_asc"
  | "priority_desc";

export const BOARD_TASK_SORT_OPTIONS: readonly BoardSortOption<BoardTaskSortKey>[] =
  [
    {
      key: "position",
      label: "Manual order",
      description: "Saved drag-and-drop position in each column",
      icon: ListOrdered,
    },
    {
      key: "created_desc",
      label: "Newest first",
      description: "Date created (newest to oldest)",
      icon: Clock,
    },
    {
      key: "created_asc",
      label: "Oldest first",
      description: "Date created (oldest to newest)",
      icon: Clock3,
    },
    {
      key: "title_asc",
      label: "Title (A → Z)",
      description: "Alphabetical order by task name",
      icon: ArrowDownAZ,
    },
    {
      key: "due_asc",
      label: "Earliest due",
      description: "Tasks due soonest first, undated last",
      icon: CalendarArrowUp,
    },
    {
      key: "priority_desc",
      label: "Highest priority",
      description: "Urgent → High → Normal → Low",
      icon: ArrowDownWideNarrow,
    },
  ];

const PRIORITY_RANK: Record<string, number> = {
  urgent: 4,
  high: 3,
  normal: 2,
  low: 1,
};

function dateOnly(raw?: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim().slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(trimmed) ? trimmed : null;
}

function createdTimeMs(raw?: string | null): number {
  if (!raw) return 0;
  const ms = Date.parse(raw);
  return Number.isFinite(ms) ? ms : 0;
}

/**
 * Pure non-mutating sorter for tasks inside a single Board (Kanban & List).
 * Null/empty due dates always sink to the bottom. Ties preserve manual order.
 */
export function sortBoardTasks(
  tasks: readonly BoardTask[],
  sortBy: BoardTaskSortKey,
): BoardTask[] {
  const copy = [...tasks];
  if (sortBy === "position") {
    return copy.sort((a, b) => a.position - b.position || a.id - b.id);
  }

  return copy.sort((a, b) => {
    let diff = 0;
    switch (sortBy) {
      case "created_desc":
        diff = createdTimeMs(b.created_at) - createdTimeMs(a.created_at);
        break;
      case "created_asc":
        diff = createdTimeMs(a.created_at) - createdTimeMs(b.created_at);
        break;
      case "title_asc":
        diff = (a.title ?? "").localeCompare(b.title ?? "", undefined, {
          sensitivity: "base",
        });
        break;
      case "due_asc": {
        const dueA = dateOnly(a.due_date) ?? "9999-12-31";
        const dueB = dateOnly(b.due_date) ?? "9999-12-31";
        diff = dueA.localeCompare(dueB);
        break;
      }
      case "priority_desc": {
        const rankA = PRIORITY_RANK[(a.priority ?? "low").toLowerCase()] ?? 1;
        const rankB = PRIORITY_RANK[(b.priority ?? "low").toLowerCase()] ?? 1;
        diff = rankB - rankA;
        break;
      }
    }
    return diff !== 0 ? diff : a.position - b.position || a.id - b.id;
  });
}

export function BoardSortTrigger<K extends string>({
  options,
  value,
  defaultValue,
  onPress,
  accessibilityLabel = "Open task sort options",
}: {
  options: readonly BoardSortOption<K>[];
  value: K;
  defaultValue?: K;
  onPress: () => void;
  accessibilityLabel?: string;
}) {
  const activeOption =
    options.find((opt) => opt.key === value) ?? options[0];
  const isCustom = defaultValue !== undefined && value !== defaultValue;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      className={cn(
        "flex-row items-center gap-1.5 rounded-full border px-3 py-1 active:bg-secondary/50",
        isCustom ? "border-primary/40 bg-pastel-info/50" : "border-border/80 bg-card",
      )}
    >
      <Icon as={activeOption.icon} size={12} className="text-primary" />
      <Text
        numberOfLines={1}
        className={cn(
          "text-micro font-semibold",
          isCustom ? "text-primary" : "text-foreground",
        )}
      >
        {activeOption.label}
      </Text>
      <Icon as={ChevronDown} size={12} className="text-muted-foreground" />
    </Pressable>
  );
}

export function BoardSortSheet<K extends string>({
  open,
  onOpenChange,
  title = "Sort tasks",
  subtitle = "Choose how tasks are ordered",
  options,
  value,
  onSelect,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title?: string;
  subtitle?: string;
  options: readonly BoardSortOption<K>[];
  value: K;
  onSelect: (next: K) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent variant="sheet" className="gap-3 px-5 pt-3">
        <View className="mx-auto h-1 w-10 rounded-full bg-border" />
        <DialogHeader className="border-b border-border/70 pb-3 pr-10 text-left">
          <DialogTitle className="text-lg font-bold tracking-tight text-foreground">
            {title}
          </DialogTitle>
          <Text className="text-xs text-muted-foreground">{subtitle}</Text>
        </DialogHeader>

        <SheetScrollView
          showsVerticalScrollIndicator={false}
          contentContainerClassName="gap-1.5 pb-2"
        >
          {options.map((option) => {
            const selected = value === option.key;
            return (
              <Pressable
                key={option.key}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                onPress={() => {
                  LayoutAnimation.configureNext(
                    LayoutAnimation.Presets.easeInEaseOut,
                  );
                  onSelect(option.key);
                  onOpenChange(false);
                }}
                className={cn(
                  "flex-row items-center gap-3 rounded-2xl border px-3.5 py-3 active:bg-secondary/40",
                  selected
                    ? "border-primary/45 bg-pastel-info/45"
                    : "border-border/75 bg-card",
                )}
              >
                <View
                  className={cn(
                    "size-9 items-center justify-center rounded-xl",
                    selected ? "bg-brand-navy" : "bg-muted/70",
                  )}
                >
                  <Icon
                    as={option.icon}
                    size={16}
                    className={
                      selected ? "text-white" : "text-muted-foreground"
                    }
                  />
                </View>

                <View className="min-w-0 flex-1 gap-0.5">
                  <Text
                    className={cn(
                      "text-sm",
                      selected
                        ? "font-bold text-primary"
                        : "font-semibold text-foreground",
                    )}
                  >
                    {option.label}
                  </Text>
                  <Text
                    numberOfLines={1}
                    className="text-micro text-muted-foreground"
                  >
                    {option.description}
                  </Text>
                </View>

                {selected ? (
                  <View className="size-6 items-center justify-center rounded-full bg-pastel-info">
                    <Icon as={Check} size={13} className="text-primary" />
                  </View>
                ) : null}
              </Pressable>
            );
          })}
        </SheetScrollView>
      </DialogContent>
    </Dialog>
  );
}
