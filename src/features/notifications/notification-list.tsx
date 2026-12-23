import { router } from "expo-router";
import {
  BellOff,
  CheckCheck,
  FolderKanban,
  SlidersHorizontal,
} from "lucide-react-native";
import { useMemo, useState } from "react";
import {
  FlatList,
  Pressable,
  RefreshControl,
  ScrollView,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ApiFeedback, LoadMore } from "@/components/ui/api-feedback";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Icon } from "@/components/ui/icon";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Text } from "@/components/ui/text";
import { useInfiniteScroll } from "@/hooks/use-infinite-scroll";
import {
  useNotifications,
  useReadNotifications,
  useUnseenCount,
} from "@/lib/api/hooks/use-notifications";
import { notificationDestination } from "@/lib/api/notifications";
import type { Notification } from "@/lib/api/types/notifications";
import { cn } from "@/lib/utils";
import {
  dateBucketLabel,
  extractActorInfo,
  formatShortAgo,
  notificationSourceLabel,
  notificationVisualMeta,
  parseRichNotificationText,
} from "./notification-format";

type FeedRow =
  | { kind: "header"; key: string; label: string }
  | { kind: "item"; key: string; item: Notification };

type PrimaryTab = "all" | "unread";
type CategoryFilter = "all" | "comments" | "tasks" | "meetings";

function matchesCategoryFilter(
  row: Notification,
  category: CategoryFilter,
): boolean {
  if (category === "all") return true;
  const type = row.notification_type;
  const objType = row.content_object_summary?.type ?? "";
  if (category === "comments") {
    return (
      type.startsWith("comment_") ||
      row.title.toLowerCase().includes("mention") ||
      (row.display_message || row.message || "").includes("@")
    );
  }
  if (category === "tasks") {
    return (
      type.startsWith("task_") ||
      type.startsWith("assignee_") ||
      type.startsWith("watcher_") ||
      objType === "task" ||
      objType === "boardtask"
    );
  }
  if (category === "meetings") {
    return type === "meeting_scheduled" || objType === "meeting";
  }
  return true;
}

export function NotificationList({
  embedded = false,
}: {
  embedded?: boolean;
} = {}) {
  const [primaryTab, setPrimaryTab] = useState<PrimaryTab>("all");
  const [category, setCategory] = useState<CategoryFilter>("all");
  const insets = useSafeAreaInsets();

  const query = useNotifications(primaryTab === "unread");
  const unseenQuery = useUnseenCount();
  const read = useReadNotifications();
  const infinite = useInfiniteScroll(query);

  const rows = useMemo(() => {
    const flat = query.data?.pages.flatMap((page) => page.results) ?? [];
    const seen = new Set<number>();
    const deduped: Notification[] = [];
    for (const row of flat) {
      if (seen.has(row.id)) continue;
      seen.add(row.id);
      if (primaryTab === "unread" && row.is_unread === false) continue;
      if (matchesCategoryFilter(row, category)) {
        deduped.push(row);
      }
    }
    return deduped;
  }, [query.data, primaryTab, category]);

  const allLoadedRows = query.data?.pages.flatMap((page) => page.results) ?? [];
  const unreadInRows = allLoadedRows.filter((row) => row.is_unread).length;
  const unreadBadgeCount =
    typeof unseenQuery.data === "number" ? unseenQuery.data : unreadInRows;
  const hasUnread = unreadBadgeCount > 0;

  const feedRows = useMemo<FeedRow[]>(() => {
    const grouped: FeedRow[] = [];
    let lastBucket = "";
    for (const item of rows) {
      const bucket = dateBucketLabel(item.created_at);
      if (bucket !== lastBucket) {
        grouped.push({ kind: "header", key: `bucket-${bucket}`, label: bucket });
        lastBucket = bucket;
      }
      grouped.push({ kind: "item", key: String(item.id), item });
    }
    return grouped;
  }, [rows]);

  function open(row: Notification) {
    if (row.is_unread) read.mutate(row.id);
    const destination = notificationDestination(row);
    if (destination) router.push(destination);
  }

  return (
    <View className="flex-1 bg-background">
      {/* Sticky Flush Underline Mother Tab Bar (All | Unread) */}
      <Tabs
        value={primaryTab}
        onValueChange={(next) =>
          setPrimaryTab(next === "unread" ? "unread" : "all")
        }
      >
        <TabsList className="h-12 w-full flex-row rounded-none border-b border-border bg-card px-2 py-0">
          {(
            [
              { key: "all" as const, label: "All" },
              {
                key: "unread" as const,
                label: "Unread",
                count: unreadBadgeCount > 0 ? unreadBadgeCount : undefined,
              },
            ] as const
          ).map((item) => {
            const active = primaryTab === item.key;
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
                  {"count" in item && item.count !== undefined ? (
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

      <FlatList
        data={feedRows}
        keyExtractor={(entry) => entry.key}
        contentContainerClassName="gap-3 px-4 pt-3.5"
        contentContainerStyle={{
          paddingBottom: Math.max(insets.bottom, 16) + 24,
        }}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={query.isRefetching && !query.isFetchingNextPage}
            onRefresh={() => {
              void query.refetch();
              void unseenQuery.refetch();
            }}
          />
        }
        ListHeaderComponent={
          <View className="gap-3">
            {/* Unclipped Category Filter Pills */}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerClassName="flex-row items-center gap-2 pr-1"
            >
              {(
                [
                  { key: "all", label: "All types" },
                  { key: "comments", label: "Comments" },
                  { key: "tasks", label: "Tasks" },
                  { key: "meetings", label: "Meetings" },
                ] as const
              ).map((chip) => {
                const selected = category === chip.key;
                return (
                  <Pressable
                    key={chip.key}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    onPress={() => setCategory(chip.key)}
                    className={cn(
                      "rounded-full border px-3.5 py-1.5",
                      selected
                        ? "border-brand-navy bg-brand-navy"
                        : "border-border/80 bg-card",
                    )}
                  >
                    <Text
                      className={cn(
                        "text-xs font-semibold",
                        selected ? "text-white" : "text-foreground",
                      )}
                    >
                      {chip.label}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            {/* Summary & Mark All Read Action Row */}
            <View className="flex-row items-center justify-between gap-2 px-0.5">
              <Text className="text-xs font-medium text-muted-foreground">
                {hasUnread
                  ? `${unreadBadgeCount} unread ${unreadBadgeCount === 1 ? "update" : "updates"}`
                  : "All caught up"}
              </Text>

              <View className="flex-row items-center gap-2">
                {embedded ? (
                  <Button
                    variant="outline"
                    size="icon"
                    className="size-8 rounded-full border-border/80 bg-card shadow-none"
                    accessibilityLabel="Notification preferences"
                    onPress={() => router.push("/notification-preferences")}
                  >
                    <Icon
                      as={SlidersHorizontal}
                      size={14}
                      className="text-muted-foreground"
                    />
                  </Button>
                ) : null}

                <Button
                  variant="outline"
                  size="sm"
                  className={cn(
                    "h-8 gap-1.5 rounded-full px-3 py-0 shadow-none",
                    hasUnread
                      ? "border-pastel-info-border bg-pastel-info/75"
                      : "border-border/80 bg-card",
                  )}
                  disabled={read.isPending || !hasUnread}
                  onPress={() => read.mutate("all")}
                >
                  <Icon
                    as={CheckCheck}
                    size={13}
                    className={
                      hasUnread ? "text-primary" : "text-muted-foreground"
                    }
                  />
                  <Text
                    className={cn(
                      "text-xs font-semibold",
                      hasUnread ? "text-primary" : "text-muted-foreground",
                    )}
                  >
                    Mark all read
                  </Text>
                </Button>
              </View>
            </View>

            <ApiFeedback
              error={query.error ?? read.error}
              loading={query.isLoading}
              skeletonVariant="cards"
              onRetry={() => void query.refetch()}
            />
          </View>
        }
        renderItem={({ item: entry }) => {
          if (entry.kind === "header") {
            return (
              <View className="pt-1.5">
                <Text className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  {entry.label}
                </Text>
              </View>
            );
          }

          const item = entry.item;
          const visual = notificationVisualMeta(item);
          const actor = extractActorInfo(item);
          const source = notificationSourceLabel(item);
          const timeAgo = formatShortAgo(item.created_at);
          const segments = parseRichNotificationText(
            item.display_message || item.message || "",
          );

          return (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${item.is_unread ? "Unread: " : ""}${item.title}`}
              onPress={() => open(item)}
              className={cn(
                "overflow-hidden rounded-2xl border shadow-xs shadow-black/5 active:opacity-90",
                item.is_unread
                  ? "border-pastel-info-border bg-card"
                  : "border-border/80 bg-card",
              )}
            >
              {/* Top Band: Actor Avatar + Event Title + Timestamp/Unread Dot + Rich Message */}
              <View
                className={cn(
                  "flex-row items-start gap-3 px-4 pb-3 pt-3.5",
                  item.is_unread && "bg-pastel-info/25",
                )}
              >
                <View className="relative pt-0.5">
                  {actor.name ? (
                    <Avatar alt={actor.name} className="size-10">
                      {actor.image ? (
                        <AvatarImage source={{ uri: actor.image }} />
                      ) : null}
                      <AvatarFallback className="bg-secondary">
                        <Text className="text-xs font-bold text-foreground">
                          {actor.initials}
                        </Text>
                      </AvatarFallback>
                    </Avatar>
                  ) : (
                    <View
                      className={cn(
                        "size-10 items-center justify-center rounded-xl",
                        visual.badgeBg,
                      )}
                    >
                      <Icon
                        as={visual.icon}
                        size={17}
                        className={visual.iconColor}
                      />
                    </View>
                  )}

                  {actor.name ? (
                    <View
                      className={cn(
                        "absolute -bottom-0.5 -right-0.5 size-4.5 items-center justify-center rounded-full border-2 border-card",
                        visual.badgeBg,
                      )}
                    >
                      <Icon
                        as={visual.icon}
                        size={9}
                        className={visual.iconColor}
                      />
                    </View>
                  ) : null}
                </View>

                <View className="min-w-0 flex-1 gap-1">
                  <View className="flex-row items-start justify-between gap-2">
                    <Text
                      numberOfLines={1}
                      className="flex-1 text-subhead font-bold leading-5 text-foreground"
                    >
                      {item.title}
                    </Text>

                    <View className="shrink-0 flex-row items-center gap-1.5 pt-0.5">
                      {timeAgo ? (
                        <Text className="text-micro font-medium text-muted-foreground">
                          {timeAgo}
                        </Text>
                      ) : null}
                      {item.is_unread ? (
                        <View className="size-2 rounded-full bg-primary" />
                      ) : null}
                    </View>
                  </View>

                  {segments.length > 0 ? (
                    <Text
                      numberOfLines={2}
                      className="text-xs leading-4 text-muted-foreground"
                    >
                      {segments.map((seg, idx) => (
                        <Text
                          key={idx}
                          className={cn(
                            "text-xs leading-4",
                            seg.kind === "bold" &&
                              "font-semibold text-foreground",
                            seg.kind === "mention" &&
                              "font-semibold text-primary",
                          )}
                        >
                          {seg.text}
                        </Text>
                      ))}
                    </Text>
                  ) : null}
                </View>
              </View>

              {/* Tinted Footer Strip: Project/Board Context on Left, Unread/Read Pill on Right */}
              <View className="flex-row items-center justify-between gap-2 border-t border-border/50 bg-muted/35 px-4 py-2">
                <View className="min-w-0 flex-1 flex-row items-center gap-1.5">
                  <Icon
                    as={FolderKanban}
                    size={11}
                    className="text-muted-foreground"
                  />
                  <Text
                    numberOfLines={1}
                    className="flex-1 text-micro font-medium text-muted-foreground"
                  >
                    {source || "Workspace update"}
                  </Text>
                </View>

                <View
                  className={cn(
                    "overflow-hidden rounded-[999px] px-2 py-0.5",
                    item.is_unread ? "bg-pastel-info" : "bg-muted",
                  )}
                >
                  <Text
                    className={cn(
                      "bg-transparent text-micro font-semibold",
                      item.is_unread ? "text-primary" : "text-muted-foreground",
                    )}
                  >
                    {item.is_unread ? "New" : "Read"}
                  </Text>
                </View>
              </View>
            </Pressable>
          );
        }}
        ListEmptyComponent={
          !query.isLoading && !query.isError ? (
            <EmptyState
              icon={BellOff}
              title={
                primaryTab === "unread"
                  ? "You’re all caught up"
                  : "No notifications yet"
              }
              description={
                primaryTab === "unread"
                  ? "All workspace updates have been read."
                  : "Mentions, task updates, and board activity will appear here."
              }
            />
          ) : undefined
        }
        ListFooterComponent={<LoadMore {...query} />}
        {...infinite.flatListProps}
      />
    </View>
  );
}
