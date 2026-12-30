import { router } from "expo-router";
import {
  AlertCircle,
  ArrowDownAZ,
  Check,
  ChevronDown,
  FolderKanban,
  ListFilter,
  Search,
  Star,
  X,
} from "lucide-react-native";
import { useMemo, useState } from "react";
import {
  LayoutAnimation,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { CardListSkeleton } from "@/components/ui/app-skeletons";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Text } from "@/components/ui/text";
import { BoardAvatars } from "@/features/boards/board-ui";
import { getApiErrorMessage } from "@/lib/api/config";
import { useBusinessUnitProjects } from "@/lib/api/hooks/use-business-units";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/store/use-auth-store";

type ProjectSortKey = "default" | "title_asc" | "favorites_first";

const SORT_OPTIONS: {
  key: ProjectSortKey;
  label: string;
  description: string;
  icon: typeof ListFilter;
}[] = [
  {
    key: "default",
    label: "Default order",
    description: "Workspace product sequence",
    icon: ListFilter,
  },
  {
    key: "title_asc",
    label: "Title (A → Z)",
    description: "Alphabetical order by product name",
    icon: ArrowDownAZ,
  },
  {
    key: "favorites_first",
    label: "Favorites first",
    description: "Starred products pinned to the top",
    icon: Star,
  },
];

export default function ProductsTabScreen() {
  const selectedWorkspace = useAuthStore((s) => s.selectedWorkspace);
  const parsedUnitId = Number(selectedWorkspace.id);
  const unitId =
    Number.isFinite(parsedUnitId) && parsedUnitId > 0 ? parsedUnitId : undefined;
  const insets = useSafeAreaInsets();

  const { data, isLoading, isRefetching, isError, error, refetch } =
    useBusinessUnitProjects(unitId);

  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<"active" | "all">("active");
  const [sortBy, setSortBy] = useState<ProjectSortKey>("default");
  const [sortSheetOpen, setSortSheetOpen] = useState(false);

  const allProjects = useMemo(() => data ?? [], [data]);
  const activeCount = useMemo(
    () => allProjects.filter((p) => p.active).length,
    [allProjects],
  );
  const totalCount = allProjects.length;

  const projects = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = allProjects.filter((p) => {
      if (filter === "active" && !p.active) return false;
      if (!q) return true;
      return (
        (p.title ?? "").toLowerCase().includes(q) ||
        (p.description ?? "").toLowerCase().includes(q)
      );
    });

    if (sortBy === "default") return filtered;

    return [...filtered].sort((a, b) => {
      if (sortBy === "favorites_first") {
        if (Boolean(a.is_favorite) !== Boolean(b.is_favorite)) {
          return a.is_favorite ? -1 : 1;
        }
      }
      return (a.title ?? "").localeCompare(b.title ?? "");
    });
  }, [allProjects, filter, search, sortBy]);

  const activeSortOption =
    SORT_OPTIONS.find((opt) => opt.key === sortBy) ?? SORT_OPTIONS[0];

  return (
    <View className="flex-1 bg-background">
      {/* Sticky Flush Underline Mother Tab Bar */}
      <Tabs
        value={filter}
        onValueChange={(next) => setFilter(next === "all" ? "all" : "active")}
      >
        <TabsList className="h-12 w-full flex-row rounded-none border-b border-border bg-card px-2 py-0">
          {(
            [
              {
                key: "active" as const,
                label: "Active",
                count: data ? activeCount : undefined,
              },
              {
                key: "all" as const,
                label: "All Products",
                count: data ? totalCount : undefined,
              },
            ] as const
          ).map((item) => {
            const active = filter === item.key;
            return (
              <TabsTrigger
                key={item.key}
                value={item.key}
                className="relative h-full flex-1 rounded-none border-0 bg-transparent px-1 shadow-none dark:border-transparent dark:bg-transparent"
              >
                <View className="flex-row items-center justify-center gap-1.5">
                  <Text
                    numberOfLines={1}
                    className={
                      active
                        ? "text-sm font-bold text-foreground"
                        : "text-sm font-medium text-muted-foreground"
                    }
                  >
                    {item.label}
                  </Text>
                  {item.count !== undefined ? (
                    <View
                      className={cn(
                        "min-w-5 items-center justify-center overflow-hidden rounded-full px-1.5 py-0.5",
                        active ? "bg-pastel-info" : "bg-muted",
                      )}
                    >
                      <Text
                        className={cn(
                          "text-xs font-bold leading-none",
                          active ? "text-primary" : "text-muted-foreground",
                        )}
                      >
                        {item.count > 99 ? "99+" : item.count}
                      </Text>
                    </View>
                  ) : null}
                </View>
                {active ? (
                  <View
                    pointerEvents="none"
                    className="absolute inset-x-0 bottom-0 h-[2.5px] bg-primary"
                  />
                ) : null}
              </TabsTrigger>
            );
          })}
        </TabsList>
      </Tabs>

      <ScrollView
        className="flex-1"
        contentContainerClassName="gap-3 px-4 pt-3.5"
        contentContainerStyle={{
          paddingBottom: Math.max(insets.bottom, 16) + 24,
        }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={isRefetching}
            onRefresh={() => void refetch()}
          />
        }
      >
        {/* Search Input with Clear Button */}
        <View className="h-11 flex-row items-center gap-2 rounded-2xl border border-border/80 bg-card px-3.5">
          <Icon as={Search} size={16} className="text-muted-foreground" />
          <Input
            value={search}
            onChangeText={setSearch}
            placeholder="Search products..."
            accessibilityLabel="Search products"
            className="h-full flex-1 border-0 bg-transparent px-0 py-0 text-sm shadow-none sm:h-full"
            returnKeyType="search"
          />
          {search.length > 0 ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Clear product search"
              onPress={() => setSearch("")}
              className="size-6 items-center justify-center rounded-full bg-secondary"
            >
              <Icon as={X} size={13} className="text-muted-foreground" />
            </Pressable>
          ) : null}
        </View>

        {/* Result Count & Sort Trigger Row */}
        {allProjects.length > 0 ? (
          <View className="flex-row items-center justify-between px-0.5">
            <Text className="text-xs font-medium text-muted-foreground">
              Showing {projects.length}{" "}
              {projects.length === 1 ? "product" : "products"}
            </Text>

            {projects.length > 1 ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Open product sort options"
                onPress={() => setSortSheetOpen(true)}
                className="flex-row items-center gap-1.5 rounded-full border border-border/80 bg-card px-3 py-1.5 active:bg-secondary/50"
              >
                <Icon
                  as={activeSortOption.icon}
                  size={13}
                  className="text-primary"
                />
                <Text className="text-xs font-semibold text-foreground">
                  {activeSortOption.label}
                </Text>
                <Icon
                  as={ChevronDown}
                  size={13}
                  className="text-muted-foreground"
                />
              </Pressable>
            ) : null}
          </View>
        ) : null}

        {isError ? (
          <View className="gap-3 rounded-2xl border border-destructive/20 bg-destructive/5 p-4">
            <View className="flex-row items-center gap-2">
              <Icon as={AlertCircle} size={18} className="text-destructive" />
              <Text className="flex-1 text-sm text-destructive">
                {getApiErrorMessage(error, "Unable to load products.")}
              </Text>
            </View>
            <Button
              variant="outline"
              size="sm"
              className="self-start rounded-xl bg-card"
              onPress={() => void refetch()}
            >
              <Text>Retry</Text>
            </Button>
          </View>
        ) : null}

        {isLoading && !data ? <CardListSkeleton count={3} /> : null}

        {/* Product Cards */}
        {projects.map((project) => {
          const rawProject = project as typeof project & {
            members?: {
              id: number;
              full_name?: string;
              name?: string;
              image?: string | null;
              avatar_url?: string | null;
            }[];
            milestones_count?: number;
          };
          const cleanDesc = rawProject.description?.trim() || "";
          const hasDistinctDescription =
            Boolean(cleanDesc) &&
            cleanDesc.toLowerCase() !== project.title.trim().toLowerCase();
          const members = rawProject.members ?? [];
          const hasMilestoneMeta =
            typeof rawProject.milestones_count === "number";

          return (
            <Pressable
              key={project.id}
              accessibilityRole="button"
              accessibilityLabel={`Open product ${project.title}`}
              onPress={() => router.push(`/projects/${project.id}`)}
              className="overflow-hidden rounded-2xl border border-border/80 bg-card shadow-xs shadow-black/5 active:opacity-90"
            >
              <View className="gap-2.5 px-4 pb-3 pt-3.5">
                <View className="flex-row items-center gap-3">
                  <View className="size-10 shrink-0 items-center justify-center rounded-xl bg-pastel-info">
                    <Icon
                      as={FolderKanban}
                      size={19}
                      className="text-primary"
                    />
                  </View>

                  <View className="min-w-0 flex-1 gap-1">
                    <View className="flex-row items-center justify-between gap-2">
                      <View className="min-w-0 flex-1 flex-row items-center gap-1.5">
                        <Text
                          className="shrink text-[15px] font-bold text-foreground"
                          numberOfLines={1}
                        >
                          {project.title}
                        </Text>
                        {project.is_favorite ? (
                          <Icon
                            as={Star}
                            size={14}
                            className="shrink-0 text-amber-500"
                            fill="#f59e0b"
                          />
                        ) : null}
                      </View>

                      <View
                        className={cn(
                          "shrink-0 overflow-hidden rounded-full px-2.5 py-0.5",
                          project.active ? "bg-pastel-success" : "bg-muted",
                        )}
                      >
                        <Text
                          className={cn(
                            "bg-transparent text-xs font-semibold",
                            project.active
                              ? "text-success"
                              : "text-muted-foreground",
                          )}
                        >
                          {project.active ? "Active" : "Inactive"}
                        </Text>
                      </View>
                    </View>

                    {hasDistinctDescription ? (
                      <Text
                        className="text-[13px] leading-[18px] text-muted-foreground"
                        numberOfLines={2}
                      >
                        {cleanDesc}
                      </Text>
                    ) : null}
                  </View>
                </View>
              </View>

              {hasMilestoneMeta || members.length > 0 ? (
                <View className="flex-row items-center justify-between gap-2 border-t border-border/50 bg-muted/35 px-4 py-2">
                  <Text
                    numberOfLines={1}
                    className="text-xs font-medium text-muted-foreground"
                  >
                    {hasMilestoneMeta
                      ? `${rawProject.milestones_count} ${
                          rawProject.milestones_count === 1
                            ? "milestone"
                            : "milestones"
                        }`
                      : ""}
                  </Text>

                  {members.length > 0 ? (
                    <BoardAvatars people={members} max={3} />
                  ) : null}
                </View>
              ) : null}
            </Pressable>
          );
        })}

        {!isLoading && !isError && projects.length === 0 ? (
          <EmptyState
            icon={FolderKanban}
            title="No products found"
            description={
              search.trim()
                ? "Try clearing your search or switching to All Products."
                : filter === "active"
                  ? "There are no active products in this workspace right now."
                  : "No projects have been created in this workspace yet."
            }
          />
        ) : null}
      </ScrollView>

      {/* Bottom-Anchored Sort Sheet */}
      <Modal
        visible={sortSheetOpen}
        transparent
        animationType="slide"
        statusBarTranslucent
        onRequestClose={() => setSortSheetOpen(false)}
      >
        <View className="flex-1 justify-end bg-black/50">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close sort options"
            className="flex-1"
            onPress={() => setSortSheetOpen(false)}
          />

          <View
            style={{ paddingBottom: Math.max(insets.bottom, 16) }}
            className="w-full rounded-t-[28px] border-t border-border/70 bg-background px-5 pt-3 shadow-2xl"
          >
            <View className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-border" />

            <View className="mb-3 flex-row items-center justify-between border-b border-border/70 pb-3">
              <View>
                <Text className="text-base font-bold text-foreground">
                  Sort products
                </Text>
                <Text className="text-xs text-muted-foreground">
                  Choose how products are ordered
                </Text>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close sort options"
                hitSlop={8}
                onPress={() => setSortSheetOpen(false)}
                className="size-8 items-center justify-center rounded-full bg-secondary active:opacity-75"
              >
                <Icon as={X} size={16} className="text-muted-foreground" />
              </Pressable>
            </View>

            <View className="gap-2 pb-2">
              {SORT_OPTIONS.map((option) => {
                const selected = sortBy === option.key;
                return (
                  <Pressable
                    key={option.key}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    onPress={() => {
                      LayoutAnimation.configureNext(
                        LayoutAnimation.Presets.easeInEaseOut,
                      );
                      setSortBy(option.key);
                      setSortSheetOpen(false);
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
                        className="text-xs text-muted-foreground"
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
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}
