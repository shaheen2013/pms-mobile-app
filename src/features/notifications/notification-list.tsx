import { router } from "expo-router";
import {
  BellOff,
  CheckCheck,
  ChevronRight,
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
import { ApiFeedback, LoadMore } from "@/components/ui/api-feedback";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Icon } from "@/components/ui/icon";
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

type NotificationFilter = "all" | "unread" | "comments" | "tasks" | "meetings";

function matchesNotificationFilter(
  row: Notification,
  filter: NotificationFilter,
): boolean {
  if (filter === "all") return true;
  // Server already filters `is_read=false`; avoid dropping rows if `is_unread` is omitted.
  if (filter === "unread") return row.is_unread !== false;
  const type = row.notification_type;
  const objType = row.content_object_summary?.type ?? "";
  if (filter === "comments") {
    return (
      type.startsWith("comment_") ||
      row.title.toLowerCase().includes("mention") ||
      (row.display_message || row.message || "").includes("@")
    );
  }
  if (filter === "tasks") {
    return (
      type.startsWith("task_") ||
      type.startsWith("assignee_") ||
      type.startsWith("watcher_") ||
      objType === "task" ||
      objType === "boardtask"
    );
  }
  if (filter === "meetings") {
    return type === "meeting_scheduled" || objType === "meeting";
  }
  return true;
}

export function NotificationList({
  embedded = false,
}: {
  embedded?: boolean;
} = {}) {
  const [filter, setFilter] = useState<NotificationFilter>("all");
  const query = useNotifications(filter === "unread");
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
      if (matchesNotificationFilter(row, filter)) {
        deduped.push(row);
      }
    }
    return deduped;
  }, [query.data, filter]);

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
    <FlatList
      data={feedRows}
      keyExtractor={(entry) => entry.key}
      contentContainerClassName="gap-2 px-4 pb-10 pt-3"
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
        <View className="gap-2.5 pb-1">
          <View className="flex-row items-center justify-between gap-2">
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerClassName="flex-row items-center gap-1.5 pr-2"
              className="flex-1"
            >
              {(
                [
                  { key: "all", label: "All" },
                  { key: "unread", label: "Unread" },
                  { key: "comments", label: "Comments" },
                  { key: "tasks", label: "Tasks" },
                  { key: "meetings", label: "Meetings" },
                ] as const
              ).map((chip) => {
                const selected = filter === chip.key;
                return (
                  <Pressable
                    key={chip.key}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    onPress={() => setFilter(chip.key)}
                    className={cn(
                      "h-8 flex-row items-center gap-1.5 rounded-full border px-3",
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
                    {chip.key === "unread" && unreadBadgeCount > 0 ? (
                      <View
                        className={cn(
                          "rounded-full px-1.5 py-0.5",
                          selected ? "bg-white/20" : "bg-pastel-info",
                        )}
                      >
                        <Text
                          className={cn(
                            "text-micro font-bold",
                            selected ? "text-white" : "text-primary",
                          )}
                        >
                          {unreadBadgeCount > 99 ? "99+" : unreadBadgeCount}
                        </Text>
                      </View>
                    ) : null}
                  </Pressable>
                );
              })}
            </ScrollView>

            <View className="flex-row items-center gap-1.5">
              {!embedded ? (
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
                  "h-8 gap-1 rounded-full px-3 py-0 shadow-none",
                  hasUnread
                    ? "border-pastel-info-border bg-pastel-info/70"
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
            <View className="pt-2">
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
        const destination = notificationDestination(item);
        const timeAgo = formatShortAgo(item.created_at);
        const segments = parseRichNotificationText(
          item.display_message || item.message || "",
        );

        return (
          <Card
            className={cn(
              "overflow-hidden rounded-2xl py-0 shadow-none",
              item.is_unread
                ? "border-pastel-info-border bg-pastel-info/30"
                : "border-border/70 bg-card",
            )}
          >
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${item.is_unread ? "Unread: " : ""}${item.title}`}
              onPress={() => open(item)}
              className="flex-row items-stretch active:bg-secondary/40"
            >
              {item.is_unread ? (
                <View className="w-1 bg-primary" />
              ) : null}
              <View className="flex-1 flex-row items-start gap-3 p-3">
              {/* Actor avatar + event type overlay icon */}
              <View className="relative pt-0.5">
                {actor.name ? (
                  <Avatar alt={actor.name} className="size-9">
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
                      "size-9 items-center justify-center rounded-full",
                      visual.badgeBg,
                    )}
                  >
                    <Icon
                      as={visual.icon}
                      size={16}
                      className={visual.iconColor}
                    />
                  </View>
                )}
                {actor.name ? (
                  <View
                    className={cn(
                      "absolute -bottom-0.5 -right-0.5 size-4 items-center justify-center rounded-full border-2 border-card",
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

              <View className="min-w-0 flex-1 gap-0.5">
                <View className="flex-row items-start justify-between gap-2">
                  <Text
                    numberOfLines={1}
                    className="flex-1 text-sm font-bold leading-5 text-foreground"
                  >
                    {item.title}
                  </Text>
                  <View className="flex-row items-center gap-1.5 pt-0.5">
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
                          seg.kind === "bold" && "font-semibold text-foreground",
                          seg.kind === "mention" &&
                            "font-semibold text-primary",
                        )}
                      >
                        {seg.text}
                      </Text>
                    ))}
                  </Text>
                ) : null}

                {source || destination ? (
                  <View className="mt-1 flex-row items-center justify-between gap-2">
                    {source ? (
                      <Badge
                        variant="secondary"
                        className="max-w-[85%] border-0 bg-secondary/80 px-2 py-0.5"
                      >
                        <Text
                          numberOfLines={1}
                          className="text-micro font-medium text-muted-foreground"
                        >
                          {source}
                        </Text>
                      </Badge>
                    ) : (
                      <View />
                    )}
                    {destination ? (
                      <Icon
                        as={ChevronRight}
                        size={14}
                        className="text-muted-foreground"
                      />
                    ) : null}
                  </View>
                ) : null}
              </View>
              </View>
            </Pressable>
          </Card>
        );
      }}
      ListEmptyComponent={
        !query.isLoading && !query.isError ? (
          <EmptyState
            icon={BellOff}
            title={
              filter === "unread"
                ? "You’re all caught up"
                : "No notifications yet"
            }
            description={
              filter === "unread"
                ? "All workspace updates have been read."
                : "Mentions, task updates, and board activity will appear here."
            }
          />
        ) : undefined
      }
      ListFooterComponent={<LoadMore {...query} />}
      {...infinite.flatListProps}
    />
  );
}
