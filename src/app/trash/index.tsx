import {
  Clock,
  Layers,
  MoreVertical,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Trash2,
  X,
} from "lucide-react-native";
import { useMemo, useState } from "react";
import {
  LayoutAnimation,
  Pressable,
  RefreshControl,
  ScrollView,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { FeatureScreen } from "@/components/layout/feature-screen";
import { ApiFeedback, LoadMore } from "@/components/ui/api-feedback";
import { ConfirmAction } from "@/components/ui/confirm-action";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Text } from "@/components/ui/text";
import { BoardAvatars } from "@/features/boards/board-ui";
import { useCurrentEmployee } from "@/lib/api/hooks/use-business-units";
import {
  useRestoreTrashTask,
  useTrashTasks,
} from "@/lib/api/hooks/use-workspace-tools";
import type { TaskPriority, TrashTask } from "@/lib/api/types";
import { cn } from "@/lib/utils";

type TrashTab = "all" | "mine";

const PRIORITIES: { value: "all" | TaskPriority; label: string }[] = [
  { value: "all", label: "All priorities" },
  { value: "urgent", label: "Urgent" },
  { value: "high", label: "High" },
  { value: "normal", label: "Normal" },
  { value: "low", label: "Low" },
];

function formatDeletedMeta(raw?: string | null): {
  ago: string;
  daysLeft: number | null;
} {
  if (!raw) return { ago: "", daysLeft: null };
  const ms = Date.parse(raw);
  if (!Number.isFinite(ms)) return { ago: "", daysLeft: null };

  const elapsedMs = Math.max(0, Date.now() - ms);
  const diffMin = Math.max(1, Math.floor(elapsedMs / 60_000));
  const diffHr = Math.floor(diffMin / 60);
  const diffDay = Math.floor(diffHr / 24);
  const daysLeft = Math.max(0, 30 - diffDay);

  let ago = "";
  if (diffMin < 60) ago = `${diffMin}m ago`;
  else if (diffHr < 24) ago = `${diffHr}h ago`;
  else if (diffDay < 30) ago = `${diffDay}d ago`;
  else {
    ago = new Date(ms).toLocaleDateString([], {
      month: "short",
      day: "numeric",
    });
  }

  return { ago, daysLeft };
}

function priorityPillStyle(priority?: string | null) {
  const val = (priority ?? "normal").toLowerCase();
  if (val === "urgent") {
    return {
      label: "Urgent",
      bg: "bg-destructive/12",
      text: "text-destructive",
    };
  }
  if (val === "high") {
    return {
      label: "High",
      bg: "bg-pastel-warning",
      text: "text-warning",
    };
  }
  if (val === "low") {
    return {
      label: "Low",
      bg: "bg-muted",
      text: "text-muted-foreground",
    };
  }
  return {
    label: "Normal",
    bg: "bg-pastel-info",
    text: "text-primary",
  };
}

export default function TrashScreen() {
  const insets = useSafeAreaInsets();
  const [search, setSearch] = useState("");
  const [tab, setTab] = useState<TrashTab>("all");
  const [priorityFilter, setPriorityFilter] = useState<"all" | TaskPriority>(
    "all",
  );
  const [showPriorityFilter, setShowPriorityFilter] = useState(false);
  const [selectedItem, setSelectedItem] = useState<TrashTask | null>(null);

  const me = useCurrentEmployee();
  const trash = useTrashTasks();
  const restore = useRestoreTrashTask();

  const items = useMemo(
    () => trash.data?.pages.flatMap((page) => page.results) ?? [],
    [trash.data],
  );

  const isDeletedByMe = (item: TrashTask) => {
    const deletedBy = item.deleted_by;
    if (!deletedBy || !me.data) return false;
    return (
      deletedBy.id === me.data.id ||
      (Boolean(deletedBy.email) &&
        deletedBy.email.toLowerCase() === me.data.email?.toLowerCase())
    );
  };

  const totalCount = trash.data?.pages[0]?.count ?? items.length;
  const mineCount = useMemo(
    () => items.filter(isDeletedByMe).length,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [items, me.data],
  );

  const visibleItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (tab === "mine" && !isDeletedByMe(item)) return false;
      if (priorityFilter !== "all" && item.priority !== priorityFilter) {
        return false;
      }
      if (
        q &&
        !`${item.title} ${item.sprint_name} ${item.deleted_by?.full_name ?? ""}`
          .toLowerCase()
          .includes(q)
      ) {
        return false;
      }
      return true;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items, search, tab, priorityFilter, me.data]);

  return (
    <FeatureScreen
      title="Trash & Restore"
      subtitle="Recover recently deleted tasks"
    >
      <View className="flex-1 bg-background">
        {/* Sticky Flush Underline Mother Tab Bar */}
        <Tabs
          value={tab}
          onValueChange={(next) => setTab(next as TrashTab)}
        >
          <TabsList className="h-12 w-full flex-row rounded-none border-b border-border bg-card px-2 py-0">
            {(
              [
                {
                  key: "all" as const,
                  label: "All",
                  count: items.length > 0 ? totalCount : undefined,
                },
                {
                  key: "mine" as const,
                  label: "Deleted by me",
                  count: items.length > 0 ? mineCount : undefined,
                },
              ] as const
            ).map((item) => {
              const active = tab === item.key;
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
                          "min-w-5 items-center justify-center overflow-hidden rounded-[999px] px-1.5 py-0.5",
                          active ? "bg-pastel-info" : "bg-muted",
                        )}
                      >
                        <Text
                          className={cn(
                            "text-micro font-bold leading-none",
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
          contentContainerClassName="gap-3.5 px-4 pt-3.5"
          contentContainerStyle={{
            paddingBottom: Math.max(insets.bottom, 16) + 28,
          }}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={trash.isRefetching}
              onRefresh={() => void trash.refetch()}
            />
          }
        >
          {/* Retention Info Banner */}
          <View className="flex-row items-center gap-2.5 rounded-2xl border border-pastel-info-border bg-pastel-info/55 px-3.5 py-3">
            <Icon as={Clock} size={16} className="shrink-0 text-primary" />
            <Text className="flex-1 text-xs font-medium leading-4 text-primary">
              Deleted tasks are kept for 30 days, then permanently removed.
            </Text>
          </View>

          {/* Search Input + Priority Filter Toggle */}
          <View className="flex-row items-center gap-2">
            <View className="h-11 flex-1 flex-row items-center gap-2 rounded-2xl border border-border/80 bg-card px-3.5">
              <Icon as={Search} size={15} className="text-muted-foreground" />
              <Input
                accessibilityLabel="Search deleted tasks"
                placeholder="Search deleted tasks..."
                value={search}
                onChangeText={setSearch}
                className="h-full flex-1 border-0 bg-transparent px-0 py-0 text-sm shadow-none sm:h-full"
                returnKeyType="search"
              />
              {search.length > 0 ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Clear search"
                  onPress={() => setSearch("")}
                  className="size-6 items-center justify-center rounded-full bg-secondary"
                >
                  <Icon as={X} size={12} className="text-muted-foreground" />
                </Pressable>
              ) : null}
            </View>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Toggle priority filters"
              accessibilityState={{ selected: showPriorityFilter }}
              onPress={() => {
                LayoutAnimation.configureNext(
                  LayoutAnimation.Presets.easeInEaseOut,
                );
                setShowPriorityFilter((visible) => !visible);
              }}
              className={cn(
                "relative size-11 items-center justify-center rounded-2xl border",
                showPriorityFilter || priorityFilter !== "all"
                  ? "border-brand-navy bg-brand-navy"
                  : "border-border/80 bg-card",
              )}
            >
              <Icon
                as={SlidersHorizontal}
                size={16}
                className={
                  showPriorityFilter || priorityFilter !== "all"
                    ? "text-white"
                    : "text-foreground"
                }
              />
              {priorityFilter !== "all" ? (
                <View className="absolute right-2 top-2 size-2 rounded-full bg-primary" />
              ) : null}
            </Pressable>
          </View>

          {/* Clean Capsule Priority Filter Pills */}
          {showPriorityFilter ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerClassName="flex-row items-center gap-2 pr-1"
            >
              {PRIORITIES.map((chip) => {
                const active = priorityFilter === chip.value;
                return (
                  <Pressable
                    key={chip.value}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    onPress={() => setPriorityFilter(chip.value)}
                    className={cn(
                      "rounded-full border px-3.5 py-1.5",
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
                  </Pressable>
                );
              })}
            </ScrollView>
          ) : null}

          <ApiFeedback
            error={trash.error ?? restore.error}
            loading={trash.isLoading}
            skeletonVariant="cards"
          />

          {!trash.isLoading && visibleItems.length === 0 ? (
            <EmptyState
              icon={Trash2}
              title={
                items.length === 0 ? "Trash is empty" : "No matching tasks"
              }
              description={
                items.length === 0
                  ? "Deleted tasks from your projects will appear here."
                  : "Try clearing your search or switching filters."
              }
            />
          ) : null}

          {/* Unified 2-Band Deleted Task Cards (No Truncated Timestamps) */}
          <View className="gap-3">
            {visibleItems.map((item) => {
              const { ago, daysLeft } = formatDeletedMeta(item.deleted_at);
              const pStyle = priorityPillStyle(item.priority);
              const deletedByName = item.deleted_by?.full_name ?? "";
              const deletedByPerson = item.deleted_by
                ? {
                    id: item.deleted_by.id ?? item.id,
                    name: deletedByName || "Member",
                    image:
                      (
                        item.deleted_by as {
                          image?: string | null;
                          avatar_url?: string | null;
                        }
                      ).image ??
                      (item.deleted_by as { avatar_url?: string | null })
                        .avatar_url ??
                      null,
                  }
                : null;

              return (
                <View
                  key={item.id}
                  className="overflow-hidden rounded-2xl border border-border/80 bg-card shadow-xs shadow-black/5"
                >
                  {/* Top Band: Task Title + Sprint Breadcrumb on Left, Restore & Overflow on Right */}
                  <View className="flex-row items-start justify-between gap-3 px-4 pb-3 pt-3.5">
                    <View className="min-w-0 flex-1 gap-1.5">
                      <Text
                        numberOfLines={2}
                        className="text-subhead font-bold leading-5 text-foreground"
                      >
                        {item.title}
                      </Text>

                      <View className="flex-row flex-wrap items-center gap-2">
                        <View className="flex-row items-center gap-1">
                          <Icon
                            as={Layers}
                            size={12}
                            className="shrink-0 text-muted-foreground"
                          />
                          <Text
                            numberOfLines={1}
                            className="max-w-36 text-xs text-muted-foreground"
                          >
                            {item.sprint_name}
                          </Text>
                        </View>

                        <View
                          className={cn(
                            "overflow-hidden rounded-[999px] px-2 py-0.5",
                            pStyle.bg,
                          )}
                        >
                          <Text
                            className={cn(
                              "bg-transparent text-micro font-semibold",
                              pStyle.text,
                            )}
                          >
                            {pStyle.label}
                          </Text>
                        </View>
                      </View>
                    </View>

                    <View className="shrink-0 flex-row items-center gap-1.5">
                      <ConfirmAction
                        title="Restore task?"
                        description="This task will be restored to its original sprint."
                        tone="info"
                        confirmLabel="Restore"
                        triggerVariant="ghost"
                        triggerSize="sm"
                        triggerClassName="h-8 rounded-full border-0 bg-pastel-info px-3"
                        triggerTextClassName="text-xs font-bold text-primary"
                        triggerIcon={
                          <Icon
                            as={RotateCcw}
                            size={12}
                            className="text-primary"
                          />
                        }
                        onConfirm={() => restore.mutateAsync(item.id)}
                      >
                        Restore
                      </ConfirmAction>

                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`More options for ${item.title}`}
                        hitSlop={6}
                        onPress={() => setSelectedItem(item)}
                        className="size-8 items-center justify-center rounded-full bg-secondary/70 active:bg-secondary"
                      >
                        <Icon
                          as={MoreVertical}
                          size={15}
                          className="text-foreground"
                        />
                      </Pressable>
                    </View>
                  </View>

                  {/* Tinted Footer Strip: Untruncated Deleted Time & Retention on Left, Deleter Avatar on Right */}
                  <View className="flex-row items-center justify-between gap-2 border-t border-border/50 bg-muted/35 px-4 py-2">
                    <View className="min-w-0 flex-1 flex-row items-center gap-2">
                      {ago ? (
                        <Text className="text-micro font-medium text-muted-foreground">
                          Deleted {ago}
                        </Text>
                      ) : (
                        <Text className="text-micro font-medium text-muted-foreground">
                          Recently deleted
                        </Text>
                      )}

                      {daysLeft !== null ? (
                        <View
                          className={cn(
                            "overflow-hidden rounded-[999px] px-2 py-0.5",
                            daysLeft <= 5
                              ? "bg-destructive/12"
                              : "bg-card",
                          )}
                        >
                          <Text
                            className={cn(
                              "bg-transparent text-micro font-semibold",
                              daysLeft <= 5
                                ? "text-destructive"
                                : "text-muted-foreground",
                            )}
                          >
                            {daysLeft}d left
                          </Text>
                        </View>
                      ) : null}
                    </View>

                    {deletedByPerson ? (
                      <View className="shrink-0 flex-row items-center gap-1.5">
                        <BoardAvatars people={[deletedByPerson]} max={1} />
                        <Text
                          numberOfLines={1}
                          className="max-w-24 text-micro font-semibold text-foreground"
                        >
                          {deletedByName.split(" ")[0]}
                        </Text>
                      </View>
                    ) : null}
                  </View>
                </View>
              );
            })}
          </View>

          <LoadMore {...trash} />
        </ScrollView>
      </View>

      {/* Consistent Deleted Task Details Bottom Sheet */}
      <Dialog
        open={Boolean(selectedItem)}
        onOpenChange={(open) => {
          if (!open) setSelectedItem(null);
        }}
      >
        <DialogContent variant="sheet" className="gap-3.5 px-5 pt-3">
          <View className="mx-auto h-1 w-10 rounded-full bg-border" />
          <DialogHeader className="border-b border-border/70 pb-3 pr-10 text-left">
            <DialogTitle className="text-lg font-bold tracking-tight text-foreground">
              {selectedItem?.title ?? "Deleted task"}
            </DialogTitle>
            <Text className="text-xs text-muted-foreground">
              Deleted task metadata and recovery
            </Text>
          </DialogHeader>

          {selectedItem ? (
            <View className="gap-3.5">
              <View className="divide-y divide-border/50 overflow-hidden rounded-2xl border border-border/80 bg-card">
                <View className="flex-row items-center justify-between gap-2 px-4 py-3">
                  <Text className="text-xs font-medium text-muted-foreground">
                    Sprint
                  </Text>
                  <Text
                    numberOfLines={1}
                    className="max-w-[65%] text-xs font-bold text-foreground"
                  >
                    {selectedItem.sprint_name}
                  </Text>
                </View>

                <View className="flex-row items-center justify-between gap-2 px-4 py-3">
                  <Text className="text-xs font-medium text-muted-foreground">
                    Priority
                  </Text>
                  {(() => {
                    const pStyle = priorityPillStyle(selectedItem.priority);
                    return (
                      <View
                        className={cn(
                          "overflow-hidden rounded-[999px] px-2.5 py-0.5",
                          pStyle.bg,
                        )}
                      >
                        <Text
                          className={cn(
                            "bg-transparent text-micro font-bold",
                            pStyle.text,
                          )}
                        >
                          {pStyle.label}
                        </Text>
                      </View>
                    );
                  })()}
                </View>

                {selectedItem.deleted_by ? (
                  <View className="flex-row items-center justify-between gap-2 px-4 py-3">
                    <Text className="text-xs font-medium text-muted-foreground">
                      Deleted by
                    </Text>
                    <Text className="text-xs font-bold text-foreground">
                      {selectedItem.deleted_by.full_name}
                    </Text>
                  </View>
                ) : null}

                {selectedItem.deleted_at ? (
                  <View className="flex-row items-center justify-between gap-2 px-4 py-3">
                    <Text className="text-xs font-medium text-muted-foreground">
                      Deleted
                    </Text>
                    <Text className="text-xs font-bold text-foreground">
                      {formatDeletedMeta(selectedItem.deleted_at).ago}
                    </Text>
                  </View>
                ) : null}
              </View>

              <View className="border-t border-border/70 pt-3">
                <ConfirmAction
                  title="Restore task?"
                  description="This task will be restored to its original sprint."
                  tone="info"
                  confirmLabel="Restore"
                  triggerVariant="secondary"
                  triggerClassName="h-11 w-full rounded-xl bg-brand-navy active:opacity-90"
                  triggerTextClassName="text-sm font-semibold text-white"
                  triggerIcon={
                    <Icon as={RotateCcw} size={15} className="text-white" />
                  }
                  onConfirm={async () => {
                    await restore.mutateAsync(selectedItem.id);
                    setSelectedItem(null);
                  }}
                >
                  Restore task to sprint
                </ConfirmAction>
              </View>
            </View>
          ) : null}
        </DialogContent>
      </Dialog>
    </FeatureScreen>
  );
}

