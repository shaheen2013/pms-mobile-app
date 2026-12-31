import { useQuery } from "@tanstack/react-query";
import { router, usePathname } from "expo-router";
import {
  ArrowLeft,
  Bell,
  CheckSquare,
  ChevronRight,
  Clock,
  Flag,
  FolderKanban,
  Inbox,
  LayoutGrid,
  Search,
  Sparkles,
  X,
} from "lucide-react-native";
import { useMemo, useState } from "react";
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  View,
} from "react-native";
import {
  SafeAreaView,
  useSafeAreaInsets,
} from "react-native-safe-area-context";

import { BrandMark, BrandWaves } from "@/components/brand/brand-mark";
import { ApiFeedback } from "@/components/ui/api-feedback";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { Text } from "@/components/ui/text";
import { apiClient } from "@/lib/api/authenticated-client";
import { useBusinessUnitProjects } from "@/lib/api/hooks/use-business-units";
import { useUnseenCount } from "@/lib/api/hooks/use-notifications";
import { useMyTasks } from "@/lib/api/hooks/use-pms";
import {
  useGlobalSearch,
  useTaskSearch,
} from "@/lib/api/hooks/use-search-favorites";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/store/use-auth-store";

type SearchScope = "all" | "task" | "project" | "board" | "milestone";

interface SearchResultItem {
  id: string;
  title: string;
  subtitle?: string;
  category: Exclude<SearchScope, "all">;
  badge?: string;
  href: Parameters<typeof router.push>[0];
}

const SCOPE_TABS: { key: SearchScope; label: string }[] = [
  { key: "all", label: "All" },
  { key: "task", label: "Tasks" },
  { key: "project", label: "Products" },
  { key: "board", label: "Boards" },
  { key: "milestone", label: "Milestones" },
];

const CATEGORY_META: Record<
  Exclude<SearchScope, "all">,
  {
    sectionTitle: string;
    icon: typeof CheckSquare;
    iconBg: string;
    iconColor: string;
  }
> = {
  task: {
    sectionTitle: "Tasks",
    icon: CheckSquare,
    iconBg: "bg-pastel-info",
    iconColor: "text-primary",
  },
  project: {
    sectionTitle: "Products",
    icon: FolderKanban,
    iconBg: "bg-pastel-planning",
    iconColor: "text-planning",
  },
  board: {
    sectionTitle: "Boards",
    icon: LayoutGrid,
    iconBg: "bg-pastel-success",
    iconColor: "text-success",
  },
  milestone: {
    sectionTitle: "Milestones",
    icon: Flag,
    iconBg: "bg-pastel-warning",
    iconColor: "text-warning",
  },
};

function extractList(raw: unknown): Record<string, unknown>[] {
  if (Array.isArray(raw)) return raw as Record<string, unknown>[];
  if (raw && typeof raw === "object") {
    const obj = raw as { results?: unknown[]; data?: unknown[] };
    if (Array.isArray(obj.results)) {
      return obj.results as Record<string, unknown>[];
    }
    if (Array.isArray(obj.data)) {
      return obj.data as Record<string, unknown>[];
    }
  }
  return [];
}

export function AppHeader() {
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [scope, setScope] = useState<SearchScope>("all");
  const [recentQueries, setRecentQueries] = useState<string[]>([]);

  const pathname = usePathname();
  const isInboxActive = pathname === "/inbox" || pathname.endsWith("/inbox");

  const insets = useSafeAreaInsets();
  const workspace = useAuthStore((s) => s.selectedWorkspace);
  const unitId = Number(workspace.id);
  const unseen = useUnseenCount();
  const unread = unseen.data ?? 0;

  const tasks = useMyTasks(searchOpen);
  const projects = useBusinessUnitProjects(unitId);
  const globalSearch = useGlobalSearch(query, searchOpen);
  const taskSearch = useTaskSearch(query, searchOpen);

  const boardsQuery = useQuery<Record<string, unknown>[]>({
    queryKey: ["workspace-search-boards", unitId],
    enabled: searchOpen && Number.isFinite(unitId) && unitId > 0,
    queryFn: async ({ signal }) => {
      const paths = [
        `/business-unit/${unitId}/sbu-boards/`,
        `/pms/${unitId}/boards/`,
      ];
      for (const path of paths) {
        try {
          const res = await apiClient.request(
            { method: "GET", path },
            { signal },
          );
          const list = extractList(res);
          if (list.length > 0) return list;
        } catch {
          // Try fallback endpoint
        }
      }
      return [];
    },
  });

  const projectList = projects.data ?? [];
  const projectIdsKey = projectList
    .map((p) => p.id)
    .slice(0, 12)
    .join(",");

  const milestonesQuery = useQuery<Record<string, unknown>[]>({
    queryKey: ["workspace-search-milestones", unitId, projectIdsKey],
    enabled:
      searchOpen &&
      Number.isFinite(unitId) &&
      unitId > 0 &&
      !projects.isLoading,
    queryFn: async ({ signal }) => {
      const unitPaths = [
        `/pms/${unitId}/milestones/`,
        `/business-unit/${unitId}/milestones/`,
        `/pms/${unitId}/all-milestones/`,
      ];
      for (const path of unitPaths) {
        try {
          const res = await apiClient.request(
            { method: "GET", path },
            { signal },
          );
          const list = extractList(res);
          if (list.length > 0) return list;
        } catch {
          // Try next endpoint
        }
      }

      if (projectList.length === 0) return [];

      const perProjectLists = await Promise.all(
        projectList.slice(0, 12).map(async (proj): Promise<Record<string, unknown>[]> => {
          const nestedPaths = [
            `/pms/${unitId}/projects/${proj.id}/milestones/`,
            `/business-unit/${unitId}/projects/${proj.id}/milestones/`,
          ];
          for (const path of nestedPaths) {
            try {
              const res = await apiClient.request(
                { method: "GET", path },
                { signal },
              );
              const items = extractList(res);
              if (items.length > 0) {
                return items.map((m) => ({
                  ...m,
                  project_id: m.project_id ?? proj.id,
                  project_title:
                    m.project_title ?? m.project_name ?? proj.title,
                }));
              }
            } catch {
              // Try next nested path
            }
          }
          return [];
        }),
      );

      return perProjectLists.flat();
    },
  });

  const allResults = useMemo(() => {
    const trimmed = query.trim().toLowerCase();
    const seen = new Set<string>();
    const combined: SearchResultItem[] = [];
    const activeUnitName = (workspace.name ?? "").trim().toLowerCase();
    const projectTitleById = new Map<number, string>();
    for (const p of projects.data ?? []) {
      projectTitleById.set(Number(p.id), p.title);
    }

    const uniqueSub = (val?: string | null) => {
      const clean = (val ?? "").trim();
      if (!clean || clean.toLowerCase() === activeUnitName) return undefined;
      return clean;
    };

    const pushUnique = (item: SearchResultItem) => {
      if (seen.has(item.id)) return;
      seen.add(item.id);
      combined.push(item);
    };

    for (const item of globalSearch.data?.results ?? []) {
      if (item.type === "project") {
        pushUnique({
          id: `project-${item.project_id || item.id}`,
          title: item.name,
          subtitle: uniqueSub(item.unit_name),
          category: "project",
          href: {
            pathname: "/projects/[projectId]",
            params: { projectId: String(item.project_id || item.id) },
          },
        });
      } else if (item.type === "milestone" && item.milestone_id) {
        pushUnique({
          id: `milestone-${item.milestone_id}`,
          title: item.name,
          subtitle: uniqueSub(item.project_name),
          category: "milestone",
          href: {
            pathname: "/milestones/[milestoneId]",
            params: {
              milestoneId: String(item.milestone_id),
              projectId: String(item.project_id),
              unitId: String(item.unit_id),
            },
          },
        });
      } else if (item.type === "board") {
        const bId = item.board_id ?? item.id;
        pushUnique({
          id: `board-${bId}`,
          title: item.name,
          subtitle: uniqueSub(item.unit_name),
          category: "board",
          href: {
            pathname: "/boards/[boardId]",
            params: { boardId: String(bId), unitId: String(item.unit_id) },
          },
        });
      }
    }

    for (const task of taskSearch.data ?? []) {
      pushUnique({
        id: `task-${task.id}`,
        title: task.title,
        subtitle: uniqueSub(task.project_title),
        category: "task",
        badge: `#${task.id}`,
        href: {
          pathname: "/tasks/[taskId]",
          params: {
            taskId: String(task.id),
            unitId: String(task.unit_id),
            projectId: String(task.project_id),
            milestoneId: String(task.milestone_id),
            sprintId: String(task.sprint_id),
          },
        },
      });
    }

    for (const task of tasks.data?.pages.flatMap((page) => page.results) ?? []) {
      if (
        task.unit_id === unitId &&
        (!trimmed || task.title.toLowerCase().includes(trimmed))
      ) {
        const mappedProduct =
          projectTitleById.get(Number(task.project_id)) ?? task.sprint_name;
        pushUnique({
          id: `task-${task.id}`,
          title: task.title,
          subtitle: uniqueSub(mappedProduct),
          category: "task",
          badge: `#${task.id}`,
          href: {
            pathname: "/tasks/[taskId]",
            params: {
              taskId: String(task.id),
              unitId: String(task.unit_id),
              projectId: String(task.project_id),
              milestoneId: String(task.milestone_id),
              sprintId: String(task.sprint),
            },
          },
        });
      }
    }

    for (const project of projects.data ?? []) {
      if (!trimmed || project.title.toLowerCase().includes(trimmed)) {
        pushUnique({
          id: `project-${project.id}`,
          title: project.title,
          category: "project",
          href: {
            pathname: "/projects/[projectId]",
            params: { projectId: String(project.id) },
          },
        });
      }
    }

    for (const rawBoard of boardsQuery.data ?? []) {
      const bId = Number(rawBoard.id);
      const name = String(rawBoard.name ?? rawBoard.title ?? "").trim();
      if (!Number.isFinite(bId) || !name) continue;
      if (!trimmed || name.toLowerCase().includes(trimmed)) {
        pushUnique({
          id: `board-${bId}`,
          title: name,
          category: "board",
          href: {
            pathname: "/boards/[boardId]",
            params: { boardId: String(bId), unitId: String(unitId) },
          },
        });
      }
    }

    for (const rawMilestone of milestonesQuery.data ?? []) {
      const mId = Number(rawMilestone.id);
      const title = String(
        rawMilestone.title ?? rawMilestone.name ?? "",
      ).trim();
      if (!Number.isFinite(mId) || !title) continue;
      const projectObj =
        rawMilestone.project && typeof rawMilestone.project === "object"
          ? (rawMilestone.project as {
              id?: number;
              title?: string;
              name?: string;
            })
          : null;
      const pId = Number(
        projectObj?.id ?? rawMilestone.project ?? rawMilestone.project_id ?? 0,
      );
      const projectName = uniqueSub(
        String(
          rawMilestone.project_name ??
            rawMilestone.project_title ??
            projectObj?.title ??
            projectObj?.name ??
            "",
        ),
      );

      if (!trimmed || title.toLowerCase().includes(trimmed)) {
        pushUnique({
          id: `milestone-${mId}`,
          title,
          subtitle: projectName,
          category: "milestone",
          href: {
            pathname: "/milestones/[milestoneId]",
            params: {
              milestoneId: String(mId),
              projectId: String(pId),
              unitId: String(unitId),
            },
          },
        });
      }
    }

    return combined.slice(0, 50);
  }, [
    globalSearch.data,
    taskSearch.data,
    tasks.data,
    projects.data,
    boardsQuery.data,
    milestonesQuery.data,
    unitId,
    workspace.name,
    query,
  ]);

  const countsByScope = useMemo(() => {
    const counts: Record<SearchScope, number> = {
      all: allResults.length,
      task: 0,
      project: 0,
      board: 0,
      milestone: 0,
    };
    for (const item of allResults) {
      counts[item.category] += 1;
    }
    return counts;
  }, [allResults]);

  const visibleResults = useMemo(() => {
    if (scope === "all") return allResults;
    return allResults.filter((item) => item.category === scope);
  }, [allResults, scope]);

  const groupedSections = useMemo(() => {
    const order: Exclude<SearchScope, "all">[] = [
      "task",
      "project",
      "board",
      "milestone",
    ];
    return order
      .map((cat) => ({
        category: cat,
        meta: CATEGORY_META[cat],
        items: visibleResults.filter((r) => r.category === cat),
      }))
      .filter((section) => section.items.length > 0);
  }, [visibleResults]);

  function recordRecentQuery(raw: string) {
    const clean = raw.trim();
    if (clean.length < 2) return;
    setRecentQueries((prev) =>
      [clean, ...prev.filter((q) => q.toLowerCase() !== clean.toLowerCase())].slice(
        0,
        5,
      ),
    );
  }

  function handleSelectResult(item: SearchResultItem) {
    recordRecentQuery(query);
    setSearchOpen(false);
    router.push(item.href);
  }

  function handleHeaderBack() {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.navigate("/home");
    }
  }

  const isSearching =
    tasks.isLoading ||
    boardsQuery.isLoading ||
    milestonesQuery.isLoading ||
    globalSearch.isFetching ||
    taskSearch.isFetching;
  const hasQuery = query.trim().length > 0;

  return (
    <SafeAreaView
      edges={["top"]}
      className="relative overflow-hidden bg-header-surface"
    >
      <View pointerEvents="none" className="absolute inset-0">
        <BrandWaves />
      </View>
      <View className="h-16 flex-row items-center gap-2 px-5">
        {isInboxActive ? (
          <>
            <Button
              variant="navyGhost"
              size="icon"
              className="size-10 rounded-full bg-white/15 sm:size-10"
              accessibilityLabel="Go back"
              onPress={handleHeaderBack}
            >
              <Icon as={ArrowLeft} size={20} className="text-white" />
            </Button>
            <Text
              numberOfLines={1}
              className="ml-0.5 flex-1 text-subhead font-semibold tracking-tight text-white"
            >
              Inbox
            </Text>
          </>
        ) : (
          <>
            <BrandMark size={34} variant="inverse" className="rounded-xl" />
            <Text
              numberOfLines={1}
              className="ml-0.5 flex-1 text-subhead font-semibold tracking-tight text-white"
            >
              Mediusware PMS
            </Text>
          </>
        )}
        <Button
          variant="navyGhost"
          size="icon"
          className="size-10 rounded-2xl sm:size-10"
          accessibilityLabel="Search workspace"
          onPress={() => {
            setScope("all");
            setSearchOpen(true);
          }}
        >
          <Icon as={Search} size={19} className="text-white" />
        </Button>
        {!isInboxActive ? (
          <Button
            variant="navyGhost"
            size="icon"
            className="size-10 rounded-2xl sm:size-10"
            accessibilityLabel="Inbox"
            onPress={() => router.navigate("/inbox")}
          >
            <Icon as={Inbox} size={19} className="text-white" />
          </Button>
        ) : null}
        <Button
          variant="navyGhost"
          size="icon"
          className="relative size-10 rounded-2xl sm:size-10"
          accessibilityLabel={
            unread > 0 ? `Notifications, ${unread} unread` : "Notifications"
          }
          onPress={() => router.push("/notifications")}
        >
          <Icon as={Bell} size={19} className="text-white" />
          {unread > 0 && (
            <View
              pointerEvents="none"
              className="absolute right-1 top-1 min-w-4 items-center justify-center rounded-full border border-header-surface bg-warning px-1"
            >
              <Text className="text-micro font-bold text-slate-950">
                {unread > 99 ? "99+" : String(unread)}
              </Text>
            </View>
          )}
        </Button>
      </View>

      <Modal
        visible={searchOpen}
        transparent
        animationType="slide"
        statusBarTranslucent
        onRequestClose={() => setSearchOpen(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : "height"}
          className="flex-1 justify-end bg-black/50"
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close search"
            className="flex-1"
            onPress={() => setSearchOpen(false)}
          />

          <View
            style={{ paddingBottom: Math.max(insets.bottom, 16) }}
            className="h-[85%] w-full rounded-t-[28px] border-t border-border/70 bg-background px-5 pt-3 shadow-2xl"
          >
            <View className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-border" />

            <View className="mb-3 flex-row items-center justify-between">
              <View>
                <Text className="text-base font-bold text-foreground">
                  Workspace Search
                </Text>
                <Text className="text-xs text-muted-foreground">
                  {workspace.name
                    ? `Searching in ${workspace.name}`
                    : "Find tasks, products, boards & milestones"}
                </Text>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close search"
                hitSlop={8}
                onPress={() => setSearchOpen(false)}
                className="size-8 items-center justify-center rounded-full bg-secondary active:opacity-75"
              >
                <Icon as={X} size={16} className="text-muted-foreground" />
              </Pressable>
            </View>

            <View className="mb-3 h-12 flex-row items-center gap-2.5 rounded-2xl border border-border/80 bg-secondary/45 px-3.5">
              <Icon as={Search} size={18} className="text-primary" />
              <Input
                accessibilityLabel="Search tasks, products, boards, and milestones"
                placeholder="Search tasks, products, boards, milestones..."
                value={query}
                onChangeText={setQuery}
                returnKeyType="search"
                onSubmitEditing={() => recordRecentQuery(query)}
                className="h-full flex-1 border-0 bg-transparent px-0 py-0 text-subhead shadow-none sm:h-full"
                autoFocus
              />
              {hasQuery ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Clear search query"
                  hitSlop={8}
                  onPress={() => setQuery("")}
                  className="size-6 items-center justify-center rounded-full bg-background/80 active:opacity-70"
                >
                  <Icon as={X} size={14} className="text-muted-foreground" />
                </Pressable>
              ) : null}
            </View>

            <View className="mb-3">
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
                contentContainerClassName="flex-row items-center gap-2 py-0.5"
              >
                {SCOPE_TABS.map((tab) => {
                  const active = scope === tab.key;
                  const count = countsByScope[tab.key];
                  return (
                    <Pressable
                      key={tab.key}
                      accessibilityRole="button"
                      accessibilityState={{ selected: active }}
                      onPress={() => setScope(tab.key)}
                      className={cn(
                        "h-8 flex-row items-center gap-1.5 rounded-full border px-3.5 active:opacity-80",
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
                        {tab.label}
                      </Text>
                      {count > 0 ? (
                        <View
                          className={cn(
                            "min-w-4.5 items-center justify-center rounded-full px-1.5 py-0.5",
                            active ? "bg-white/20" : "bg-secondary",
                          )}
                        >
                          <Text
                            className={cn(
                              "text-xs font-bold leading-none",
                              active ? "text-white" : "text-muted-foreground",
                            )}
                          >
                            {count}
                          </Text>
                        </View>
                      ) : null}
                    </Pressable>
                  );
                })}
              </ScrollView>
            </View>

            <ScrollView
              className="flex-1"
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
              contentContainerClassName="gap-4 pb-4 pt-1"
            >
              <ApiFeedback
                error={tasks.error ?? projects.error}
                loading={isSearching && allResults.length === 0}
              />

              {!hasQuery && recentQueries.length > 0 ? (
                <View className="gap-2">
                  <View className="flex-row items-center justify-between">
                    <View className="flex-row items-center gap-1.5">
                      <Icon
                        as={Clock}
                        size={13}
                        className="text-muted-foreground"
                      />
                      <Text className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        Recent searches
                      </Text>
                    </View>
                    <Pressable
                      accessibilityRole="button"
                      hitSlop={8}
                      onPress={() => setRecentQueries([])}
                    >
                      <Text className="text-xs font-medium text-primary">
                        Clear
                      </Text>
                    </Pressable>
                  </View>
                  <View className="flex-row flex-wrap gap-2">
                    {recentQueries.map((item) => (
                      <Pressable
                        key={item}
                        accessibilityRole="button"
                        onPress={() => setQuery(item)}
                        className="flex-row items-center gap-1.5 rounded-full border border-border/80 bg-card px-3 py-1.5 active:bg-secondary/60"
                      >
                        <Icon
                          as={Search}
                          size={12}
                          className="text-muted-foreground"
                        />
                        <Text className="text-xs font-medium text-foreground">
                          {item}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                </View>
              ) : null}

              {groupedSections.map((section) => {
                const SectionIcon = section.meta.icon;
                return (
                  <View key={section.category} className="gap-2">
                    <View className="flex-row items-center justify-between px-0.5">
                      <Text className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        {!hasQuery && section.category === "task"
                          ? "Your Assigned Tasks"
                          : section.meta.sectionTitle}
                      </Text>
                      <Text className="text-xs text-muted-foreground">
                        {section.items.length}
                      </Text>
                    </View>

                    <View className="divide-y divide-border/50 overflow-hidden rounded-2xl border border-border/75 bg-card">
                      {section.items.map((result) => {
                        const hasMeta = Boolean(
                          result.badge || result.subtitle,
                        );
                        return (
                          <Pressable
                            key={result.id}
                            accessibilityRole="button"
                            onPress={() => handleSelectResult(result)}
                            className="flex-row items-center gap-3 px-3.5 py-3 active:bg-secondary/50"
                          >
                            <View
                              className={cn(
                                "size-9 shrink-0 items-center justify-center rounded-xl",
                                section.meta.iconBg,
                              )}
                            >
                              <Icon
                                as={SectionIcon}
                                size={16}
                                className={section.meta.iconColor}
                              />
                            </View>

                            <View className="min-w-0 flex-1 gap-0.5">
                              <Text
                                numberOfLines={1}
                                className="text-subhead font-semibold text-foreground"
                              >
                                {result.title}
                              </Text>
                              {hasMeta ? (
                                <View className="flex-row items-center gap-1.5">
                                  {result.badge ? (
                                    <Text className="text-xs font-semibold text-primary">
                                      {result.badge}
                                    </Text>
                                  ) : null}
                                  {result.badge && result.subtitle ? (
                                    <Text className="text-xs text-muted-foreground">
                                      ·
                                    </Text>
                                  ) : null}
                                  {result.subtitle ? (
                                    <Text
                                      numberOfLines={1}
                                      className="shrink text-sm text-muted-foreground"
                                    >
                                      {result.subtitle}
                                    </Text>
                                  ) : null}
                                </View>
                              ) : null}
                            </View>

                            <Icon
                              as={ChevronRight}
                              size={16}
                              className="text-muted-foreground"
                            />
                          </Pressable>
                        );
                      })}
                    </View>
                  </View>
                );
              })}

              {!isSearching && visibleResults.length === 0 ? (
                <View className="items-center justify-center gap-2 rounded-2xl border border-border/50 bg-secondary/25 px-6 py-10">
                  <View className="size-11 items-center justify-center rounded-full bg-background">
                    <Icon
                      as={Sparkles}
                      size={18}
                      className="text-muted-foreground"
                    />
                  </View>
                  <Text                   className="text-center text-subhead font-semibold text-foreground">
                    {hasQuery
                      ? `No matches for "${query.trim()}"`
                      : `No ${
                          scope === "all"
                            ? "items"
                            : scope === "project"
                              ? "products"
                              : `${scope}s`
                        } found`}
                  </Text>
                  <Text                   className="text-center text-sm leading-[18px] text-muted-foreground">
                    {scope !== "all"
                      ? "Try switching back to All or using a broader keyword."
                      : "Search by task title, product name, board, or milestone."}
                  </Text>
                  {scope !== "all" ? (
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => setScope("all")}
                      className="mt-1 rounded-full bg-pastel-info px-4 py-1.5 active:opacity-80"
                    >
                      <Text className="text-xs font-semibold text-primary">
                        Show all categories
                      </Text>
                    </Pressable>
                  ) : null}
                </View>
              ) : null}
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
}
