import { useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import {
  BellOff,
  CheckCheck,
  ChevronRight,
  SlidersHorizontal,
} from "lucide-react-native";
import { useMemo, useState } from "react";
import { FlatList, Pressable, RefreshControl, View } from "react-native";
import { ApiFeedback, LoadMore } from "@/components/ui/api-feedback";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Icon } from "@/components/ui/icon";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Text } from "@/components/ui/text";
import { useInfiniteScroll } from "@/hooks/use-infinite-scroll";
import {
  useNotifications,
  useReadNotifications,
} from "@/lib/api/hooks/use-notifications";
import { notificationDestination } from "@/lib/api/notifications";
import { qk } from "@/lib/api/query-keys";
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

export function NotificationList() {
  const [filter, setFilter] = useState("all");
  const qc = useQueryClient();
  const query = useNotifications(filter === "unread");
  const read = useReadNotifications();
  const infinite = useInfiniteScroll(query);

  const rows = useMemo(
    () =>
      query.data?.pages
        .flatMap((page) => page.results)
        .filter((row) => filter !== "unread" || row.is_unread) ?? [],
    [query.data, filter],
  );

  const cachedUnseen = qc.getQueryData<number>(qk.notifications.unseenCount);
  const unreadInRows = rows.filter((row) => row.is_unread).length;
  const unreadBadgeCount =
    typeof cachedUnseen === "number"
      ? Math.max(cachedUnseen, unreadInRows)
      : unreadInRows;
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
      contentContainerClassName="gap-2.5 px-5 pb-10 pt-3"
      showsVerticalScrollIndicator={false}
      refreshControl={
        <RefreshControl
          refreshing={query.isRefetching && !query.isFetchingNextPage}
          onRefresh={() => void query.refetch()}
        />
      }
      ListHeaderComponent={
        <View className="gap-3 pb-1">
          <Tabs value={filter} onValueChange={setFilter}>
            <TabsList className="w-full">
              <TabsTrigger value="all" className="flex-1">
                <Text>All</Text>
              </TabsTrigger>
              <TabsTrigger value="unread" className="flex-1">
                <View className="flex-row items-center gap-1.5">
                  <Text>Unread</Text>
                  {unreadBadgeCount > 0 ? (
                    <View className="rounded-full bg-pastel-info px-1.5 py-0.5">
                      <Text className="text-micro font-bold text-brand-primary">
                        {unreadBadgeCount > 99 ? "99+" : unreadBadgeCount}
                      </Text>
                    </View>
                  ) : null}
                </View>
              </TabsTrigger>
            </TabsList>
          </Tabs>

          <View className="flex-row items-center justify-between gap-2">
            <Button
              variant="outline"
              size="sm"
              className="h-9 rounded-xl border-border/80 px-3"
              onPress={() => router.push("/notification-preferences")}
            >
              <Icon
                as={SlidersHorizontal}
                size={14}
                className="text-muted-foreground"
              />
              <Text className="text-xs font-semibold">Preferences</Text>
            </Button>

            <Button
              variant="outline"
              size="sm"
              className={cn(
                "h-9 rounded-xl px-3",
                hasUnread
                  ? "border-pastel-info-border bg-pastel-info/60"
                  : "border-border/80",
              )}
              disabled={read.isPending || !hasUnread}
              onPress={() => read.mutate("all")}
            >
              <Icon
                as={CheckCheck}
                size={14}
                className={
                  hasUnread ? "text-brand-primary" : "text-muted-foreground"
                }
              />
              <Text
                className={cn(
                  "text-xs font-semibold",
                  hasUnread ? "text-brand-primary" : "text-muted-foreground",
                )}
              >
                Mark all read
              </Text>
            </Button>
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
              className="flex-row items-start gap-3 p-3.5 active:bg-secondary/40"
            >
              {/* Actor avatar + event type overlay icon */}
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
                      "size-10 items-center justify-center rounded-full",
                      visual.badgeBg,
                    )}
                  >
                    <Icon
                      as={visual.icon}
                      size={18}
                      className={visual.iconColor}
                    />
                  </View>
                )}
                {actor.name ? (
                  <View
                    className={cn(
                      "absolute -bottom-0.5 -right-0.5 size-5 items-center justify-center rounded-full border-2 border-card",
                      visual.badgeBg,
                    )}
                  >
                    <Icon
                      as={visual.icon}
                      size={10}
                      className={visual.iconColor}
                    />
                  </View>
                ) : null}
              </View>

              <View className="min-w-0 flex-1 gap-1">
                <View className="flex-row items-start justify-between gap-2">
                  <Text
                    numberOfLines={2}
                    className="flex-1 text-sm font-semibold leading-5 text-foreground"
                  >
                    {item.title}
                  </Text>
                  <View className="flex-row items-center gap-1.5 pt-0.5">
                    {timeAgo ? (
                      <Text className="text-xs font-medium text-muted-foreground">
                        {timeAgo}
                      </Text>
                    ) : null}
                    {item.is_unread ? (
                      <View className="size-2 rounded-full bg-brand-primary" />
                    ) : null}
                  </View>
                </View>

                {segments.length > 0 ? (
                  <Text
                    numberOfLines={3}
                    className="text-xs leading-5 text-muted-foreground"
                  >
                    {segments.map((seg, idx) => (
                      <Text
                        key={idx}
                        className={cn(
                          "text-xs leading-5",
                          seg.kind === "bold" && "font-semibold text-foreground",
                          seg.kind === "mention" &&
                            "font-semibold text-brand-primary",
                        )}
                      >
                        {seg.text}
                      </Text>
                    ))}
                  </Text>
                ) : null}

                <View className="mt-1 flex-row items-center justify-between gap-2">
                  <View className="flex-row flex-wrap items-center gap-1.5">
                    {source ? (
                      <Badge
                        variant="secondary"
                        className="border-0 bg-secondary px-2 py-0.5"
                      >
                        <Text
                          numberOfLines={1}
                          className="text-caption font-medium text-muted-foreground"
                        >
                          {source}
                        </Text>
                      </Badge>
                    ) : null}
                    {item.is_unread ? (
                      <Badge
                        variant="secondary"
                        className="border-0 bg-pastel-info px-2 py-0.5"
                      >
                        <Text className="text-micro font-bold text-brand-primary">
                          New
                        </Text>
                      </Badge>
                    ) : null}
                  </View>
                  {destination ? (
                    <Icon
                      as={ChevronRight}
                      size={15}
                      className="text-muted-foreground"
                    />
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
