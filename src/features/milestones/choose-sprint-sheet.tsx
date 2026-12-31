import { Layers, Search, Zap } from "lucide-react-native";
import { type ComponentRef, useMemo, useRef, useState } from "react";
import { Pressable, ScrollView, View } from "react-native";

import {
  Dialog,
  DialogContent,
  DialogTitle,
  useDialogSheetMetrics,
} from "@/components/ui/dialog";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { Text } from "@/components/ui/text";
import {
  formatDateRange,
  getSprintCategory,
  getSprintCategoryLabel,
  getSprintCategoryTone,
  getSprintQuarterLabel,
  getSprintYear,
  getToneClasses,
  splitSearchHighlight,
  type SprintCategory,
} from "@/features/milestones/project-ui-helpers";
import type { SprintListItem } from "@/lib/api/types";
import { cn } from "@/lib/utils";

type SprintFilterChip = "all" | SprintCategory;

interface SprintSection {
  key: string;
  title: string;
  year: string | null;
  items: { sprint: SprintListItem; subtitle?: string }[];
}

export interface AllSprintsSummary {
  completed: number;
  total: number;
  pct: number;
}

export function ChooseSprintSheet({
  open,
  onOpenChange,
  sprints,
  activeSprintId,
  recentSprintIds,
  isAllSelected = false,
  allSprintsSummary,
  onSelectAllSprints,
  onSelectSprint,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  sprints: SprintListItem[];
  activeSprintId?: number;
  recentSprintIds: number[];
  isAllSelected?: boolean;
  allSprintsSummary?: AllSprintsSummary;
  onSelectAllSprints?: () => void;
  onSelectSprint: (sprint: SprintListItem) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open ? (
        <ChooseSprintSheetBody
          sprints={sprints}
          activeSprintId={activeSprintId}
          recentSprintIds={recentSprintIds}
          isAllSelected={isAllSelected}
          allSprintsSummary={allSprintsSummary}
          onSelectAllSprints={
            onSelectAllSprints
              ? () => {
                  onSelectAllSprints();
                  onOpenChange(false);
                }
              : undefined
          }
          onSelectSprint={(sp) => {
            onSelectSprint(sp);
            onOpenChange(false);
          }}
        />
      ) : null}
    </Dialog>
  );
}

function ChooseSprintSheetBody({
  sprints,
  activeSprintId,
  recentSprintIds,
  isAllSelected = false,
  allSprintsSummary,
  onSelectAllSprints,
  onSelectSprint,
}: {
  sprints: SprintListItem[];
  activeSprintId?: number;
  recentSprintIds: number[];
  isAllSelected?: boolean;
  allSprintsSummary?: AllSprintsSummary;
  onSelectAllSprints?: () => void;
  onSelectSprint: (sprint: SprintListItem) => void;
}) {
  const { sheetMaxHeight, isKeyboardVisible } = useDialogSheetMetrics();
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<SprintFilterChip>("all");
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const sectionYRef = useRef<Record<string, number>>({});

  const categorized = useMemo(() => {
    const counts: Record<SprintCategory, number> = {
      running: 0,
      upcoming: 0,
      overdue: 0,
      done: 0,
    };
    const byId = new Map<number, SprintListItem>();
    const withCat = sprints.map((s) => {
      const cat = getSprintCategory(s);
      counts[cat] += 1;
      byId.set(s.id, s);
      return { sprint: s, category: cat };
    });
    return { counts, byId, withCat };
  }, [sprints]);

  const query = search.trim();
  const isSearching = query.length > 0;

  const searchResults = useMemo(() => {
    if (!isSearching) return [];
    const q = query.toLowerCase();
    return categorized.withCat.filter(({ sprint, category }) => {
      const range = formatDateRange(sprint.start_date, sprint.end_date).toLowerCase();
      const catLabel = getSprintCategoryLabel(category).toLowerCase();
      return (
        sprint.name.toLowerCase().includes(q) ||
        String(sprint.id).includes(q) ||
        range.includes(q) ||
        (sprint.start_date ?? "").toLowerCase().includes(q) ||
        (sprint.end_date ?? "").toLowerCase().includes(q) ||
        catLabel.includes(q)
      );
    });
  }, [categorized.withCat, isSearching, query]);

  const sections = useMemo<SprintSection[]>(() => {
    if (isSearching) return [];
    const out: SprintSection[] = [];

    const matchesFilter = (cat: SprintCategory) =>
      filter === "all" || filter === cat;

    const runningItems = categorized.withCat
      .filter((x) => x.category === "running" && matchesFilter("running"))
      .map((x) => ({
        sprint: x.sprint,
        subtitle:
          formatDateRange(x.sprint.start_date, x.sprint.end_date) ||
          `${x.sprint.total_task_count} tasks`,
      }));
    if (runningItems.length > 0) {
      out.push({
        key: "running",
        title: "Running",
        year: null,
        items: runningItems,
      });
    }

    if (filter === "all" && recentSprintIds.length > 0) {
      const recentItems = recentSprintIds
        .map((id) => categorized.byId.get(id))
        .filter((s): s is SprintListItem => Boolean(s))
        .map((s) => ({
          sprint: s,
          subtitle:
            s.id === activeSprintId
              ? "Currently open"
              : formatDateRange(s.start_date, s.end_date) || "Recently opened",
        }));
      if (recentItems.length > 0) {
        out.push({
          key: "recent",
          title: "Recently opened",
          year: null,
          items: recentItems,
        });
      }
    }

    const remaining = categorized.withCat.filter(({ category }) => {
      if (filter === "all") return category !== "running";
      if (filter === "running") return false;
      return category === filter;
    });

    const quarterMap = new Map<string, SprintSection>();
    for (const { sprint } of remaining) {
      const qLabel = getSprintQuarterLabel(sprint);
      const yr = getSprintYear(sprint);
      let sec = quarterMap.get(qLabel);
      if (!sec) {
        sec = {
          key: `q-${qLabel}`,
          title: qLabel,
          year: yr,
          items: [],
        };
        quarterMap.set(qLabel, sec);
      }
      sec.items.push({
        sprint,
        subtitle:
          formatDateRange(sprint.start_date, sprint.end_date) ||
          `${sprint.total_task_count} tasks`,
      });
    }

    const sortedQuarters = [...quarterMap.values()].sort((a, b) =>
      b.title.localeCompare(a.title),
    );
    out.push(...sortedQuarters);
    return out;
  }, [
    activeSprintId,
    categorized.byId,
    categorized.withCat,
    filter,
    isSearching,
    recentSprintIds,
  ]);

  const yearsIndex = useMemo(() => {
    const seen = new Set<string>();
    const list: { year: string; sectionKey: string }[] = [];
    for (const sec of sections) {
      if (sec.year && !seen.has(sec.year)) {
        seen.add(sec.year);
        list.push({ year: sec.year, sectionKey: sec.key });
      }
    }
    return list;
  }, [sections]);

  const chips: { key: SprintFilterChip; label: string; count: number }[] = [
    { key: "all", label: "All", count: sprints.length },
    { key: "running", label: "Running", count: categorized.counts.running },
    { key: "upcoming", label: "Upcoming", count: categorized.counts.upcoming },
    { key: "overdue", label: "Overdue", count: categorized.counts.overdue },
    { key: "done", label: "Done", count: categorized.counts.done },
  ];

  return (
    <DialogContent variant="sheet" className="gap-3 px-4 pt-3">
      <View className="mx-auto h-1 w-10 rounded-full bg-border" />

      <View className="flex-row items-center justify-between pr-10">
        <DialogTitle className="text-lg font-bold text-foreground">
          Choose sprint
        </DialogTitle>
        <Text className="text-xs font-medium text-muted-foreground">
          {isSearching
            ? `${searchResults.length} ${searchResults.length === 1 ? "result" : "results"}`
            : `${sprints.length.toLocaleString()} total`}
        </Text>
      </View>

      {/* Search bar */}
      <View className="h-11 flex-row items-center gap-2 rounded-2xl bg-secondary px-3.5">
        <Icon as={Search} size={16} className="text-muted-foreground" />
        <Input
          accessibilityLabel="Search sprints"
          placeholder="Search number, name or date"
          value={search}
          onChangeText={setSearch}
          className="h-full flex-1 border-0 bg-transparent px-0 py-0 text-sm shadow-none sm:h-full"
        />
        {isSearching ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Clear sprint search"
            onPress={() => setSearch("")}
            className="px-1.5 py-1"
          >
            <Text className="text-xs font-semibold text-muted-foreground">
              Clear
            </Text>
          </Pressable>
        ) : null}
      </View>

      {/* Filter chips (hidden during search to match compact results view) */}
      {!isSearching ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerClassName="gap-1.5 pr-2"
        >
          {chips.map((chip) => {
            const active = filter === chip.key;
            return (
              <Pressable
                key={chip.key}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                onPress={() => setFilter(chip.key)}
                className={cn(
                  "flex-row items-center gap-1 rounded-full border px-3 py-1.5",
                  active
                    ? "border-brand-navy bg-brand-navy"
                    : "border-border/80 bg-card",
                )}
              >
                <Text
                  className={cn(
                    "text-xs font-semibold",
                    active ? "text-white" : "text-foreground",
                  )}
                >
                  {chip.label}
                </Text>
                <Text
                  className={cn(
                    "text-micro font-semibold",
                    active ? "text-white/75" : "text-muted-foreground",
                  )}
                >
                  {chip.count}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      ) : null}

      {/* Sprint list */}
      <View
        className="relative shrink"
        style={{
          flexShrink: 1,
          maxHeight: isKeyboardVisible
            ? Math.max(140, sheetMaxHeight - 125)
            : Math.max(240, sheetMaxHeight - 175),
        }}
      >
        <ScrollView
          ref={scrollRef}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          contentContainerClassName={cn(
            "gap-2 pb-4",
            !isSearching && yearsIndex.length > 1 && "pr-11",
          )}
        >
          {isSearching ? (
            searchResults.length === 0 ? (
              <View className="items-center justify-center py-10">
                <Text className="text-sm font-semibold text-foreground">
                  No matching sprints
                </Text>
                <Text className="mt-1 text-xs text-muted-foreground">
                  Try another sprint number, name, or date.
                </Text>
              </View>
            ) : (
              searchResults.map(({ sprint, category }) => {
                const nameMatch = sprint.name
                  .toLowerCase()
                  .includes(query.toLowerCase());
                const subtitle = nameMatch
                  ? `${getSprintCategoryLabel(category)} · ${sprint.total_task_count} tasks`
                  : `${formatDateRange(sprint.start_date, sprint.end_date) || getSprintCategoryLabel(category)} · ${sprint.total_task_count} tasks`;
                return (
                  <SprintPickerRow
                    key={sprint.id}
                    sprint={sprint}
                    category={category}
                    subtitle={subtitle}
                    searchQuery={query}
                    selected={sprint.id === activeSprintId}
                    onPress={() => onSelectSprint(sprint)}
                  />
                );
              })
            )
          ) : sections.length === 0 ? (
            <View className="items-center justify-center py-10">
              <Text className="text-sm font-semibold text-foreground">
                No sprints in this category
              </Text>
              <Text className="mt-1 text-xs text-muted-foreground">
                Try switching to All sprints.
              </Text>
            </View>
          ) : (
            <>
              {onSelectAllSprints && filter === "all" ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="View all sprints"
                  accessibilityState={{ selected: isAllSelected }}
                  onPress={onSelectAllSprints}
                  className={cn(
                    "flex-row items-center gap-3 rounded-xl border px-2.5 py-2.5 active:bg-secondary/60",
                    isAllSelected
                      ? "border-primary/40 bg-selected-surface"
                      : "border-border/70 bg-card",
                  )}
                >
                  <View className="size-7 items-center justify-center rounded-lg bg-pastel-info">
                    <Icon as={Layers} size={15} className="text-primary" />
                  </View>
                  <View className="min-w-0 flex-1 gap-0.5">
                    <Text
                      numberOfLines={1}
                      className="text-sm font-bold text-foreground"
                    >
                      All sprints
                    </Text>
                    <Text
                      numberOfLines={1}
                      className="text-xs text-muted-foreground"
                    >
                      {allSprintsSummary
                        ? `${allSprintsSummary.completed}/${allSprintsSummary.total} tasks done · ${sprints.length} ${sprints.length === 1 ? "sprint" : "sprints"}`
                        : `All tasks across ${sprints.length} ${sprints.length === 1 ? "sprint" : "sprints"}`}
                    </Text>
                  </View>
                  {allSprintsSummary ? (
                    <Text className="w-9 text-right text-xs font-bold text-primary">
                      {allSprintsSummary.pct}%
                    </Text>
                  ) : null}
                </Pressable>
              ) : null}
              {sections.map((section) => (
              <View
                key={section.key}
                onLayout={(e) => {
                  sectionYRef.current[section.key] = e.nativeEvent.layout.y;
                }}
                className="gap-1"
              >
                <View className="rounded-lg bg-secondary px-3 py-1.5">
                  <Text className="text-micro font-bold text-muted-foreground">
                    {section.title}
                  </Text>
                </View>
                <View className="divide-y divide-border/50">
                  {section.items.map(({ sprint, subtitle }) => (
                    <SprintPickerRow
                      key={`${section.key}-${sprint.id}`}
                      sprint={sprint}
                      category={getSprintCategory(sprint)}
                      subtitle={subtitle ?? ""}
                      selected={!isAllSelected && sprint.id === activeSprintId}
                      onPress={() => onSelectSprint(sprint)}
                    />
                  ))}
                </View>
              </View>
              ))}
            </>
          )}
        </ScrollView>

        {/* Quick year jump index when multiple years exist */}
        {!isSearching && yearsIndex.length > 1 ? (
          <View className="absolute right-0 top-10 items-end gap-1">
            {yearsIndex.slice(0, 6).map((yr) => (
              <Pressable
                key={yr.year}
                accessibilityRole="button"
                accessibilityLabel={`Jump to ${yr.year}`}
                onPress={() => {
                  const y = sectionYRef.current[yr.sectionKey];
                  if (typeof y === "number") {
                    scrollRef.current?.scrollTo({ y, animated: true });
                  }
                }}
                className="rounded px-1 py-0.5 active:bg-secondary"
              >
                <Text className="text-micro font-semibold text-muted-foreground">
                  {yr.year}
                </Text>
              </Pressable>
            ))}
          </View>
        ) : null}
      </View>
    </DialogContent>
  );
}

function SprintPickerRow({
  sprint,
  category,
  subtitle,
  searchQuery = "",
  selected,
  onPress,
}: {
  sprint: SprintListItem;
  category: SprintCategory;
  subtitle: string;
  searchQuery?: string;
  selected: boolean;
  onPress: () => void;
}) {
  const pct = Math.min(100, Math.max(0, Math.round(sprint.progress_percent)));
  const tone = getToneClasses(getSprintCategoryTone(category));
  const label = getSprintCategoryLabel(category);
  const nameSegments = useMemo(
    () => splitSearchHighlight(sprint.name, searchQuery),
    [sprint.name, searchQuery],
  );

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      className={cn(
        "flex-row items-center gap-3 rounded-xl px-2 py-2.5 active:bg-secondary/60",
        selected && "bg-selected-surface",
      )}
    >
      <View className="size-7 items-center justify-center">
        <Icon as={Zap} size={16} className="text-primary" />
      </View>
      <View className="min-w-0 flex-1 gap-0.5">
        <Text
          numberOfLines={1}
          className="text-sm font-bold text-foreground"
        >
          {nameSegments.map((seg, i) =>
            seg.match ? (
              <Text
                key={i}
                className="rounded bg-pastel-warning text-sm font-bold text-warning"
              >
                {seg.text}
              </Text>
            ) : (
              seg.text
            ),
          )}
        </Text>
        {subtitle ? (
          <Text numberOfLines={1} className="text-xs text-muted-foreground">
            {subtitle}
          </Text>
        ) : null}
      </View>

      <View className="flex-row items-center gap-2">
        <View className={cn("rounded-full px-2.5 py-0.5", tone.pillBg)}>
          <Text className={cn("text-micro font-bold", tone.pillText)}>
            {label}
          </Text>
        </View>
        {category !== "upcoming" || pct > 0 ? (
          <Text className="w-9 text-right text-xs font-bold text-primary">
            {pct}%
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}
