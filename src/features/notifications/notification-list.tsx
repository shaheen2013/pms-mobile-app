import { router } from "expo-router";
import { useState } from "react";
import { FlatList, RefreshControl, View } from "react-native";
import { ApiFeedback, LoadMore } from "@/components/ui/api-feedback";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Text } from "@/components/ui/text";
import {
  useNotifications,
  useReadNotifications,
} from "@/lib/api/hooks/use-notifications";
import { notificationDestination } from "@/lib/api/notifications";
import type { Notification } from "@/lib/api/types/notifications";

export function NotificationList() {
  const [filter, setFilter] = useState("all");
  const query = useNotifications(filter === "unread");
  const read = useReadNotifications();
  const rows =
    query.data?.pages
      .flatMap((page) => page.results)
      .filter((row) => filter !== "unread" || row.is_unread) ?? [];

  function open(row: Notification) {
    if (row.is_unread) read.mutate(row.id);
    const destination = notificationDestination(row);
    if (destination) router.push(destination);
  }

  return (
    <FlatList
      data={rows}
      keyExtractor={(row) => String(row.id)}
      contentContainerClassName="gap-3 p-5 pb-10"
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
                <Text>Unread</Text>
              </TabsTrigger>
            </TabsList>
          </Tabs>
          <View className="flex-row justify-end gap-2">
            <Button
              variant="outline"
              size="sm"
              onPress={() => router.push("/notification-preferences")}
            >
              <Text>Preferences</Text>
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={read.isPending || !rows.some((row) => row.is_unread)}
              onPress={() => read.mutate("all")}
            >
              <Text>Mark all read</Text>
            </Button>
          </View>
          <ApiFeedback
            error={query.error ?? read.error}
            loading={query.isLoading}
            onRetry={() => void query.refetch()}
          />
        </View>
      }
      renderItem={({ item }) => (
        <Card
          className={`rounded-xl py-0 shadow-none ${item.is_unread ? "border-primary/30 bg-primary/5" : ""}`}
        >
          <Button
            variant="ghost"
            className="h-auto flex-col items-stretch gap-2 p-4"
            onPress={() => open(item)}
            accessibilityLabel={`${item.is_unread ? "Unread: " : ""}${item.title}`}
          >
            <View className="flex-row items-center gap-2">
              <Text className="flex-1 text-sm font-semibold">{item.title}</Text>
              {item.is_unread ? (
                <Badge variant="secondary">
                  <Text className="text-[10px]">New</Text>
                </Badge>
              ) : null}
            </View>
            <Text className="text-sm leading-5 text-muted-foreground">
              {item.display_message || item.message}
            </Text>
            <Text className="text-[11px] text-muted-foreground">
              {new Date(item.created_at).toLocaleString()}
            </Text>
          </Button>
        </Card>
      )}
      ListEmptyComponent={
        !query.isLoading && !query.isError ? (
          <ApiFeedback
            empty={
              filter === "unread"
                ? "You’re all caught up."
                : "No notifications yet."
            }
          />
        ) : undefined
      }
      ListFooterComponent={<LoadMore {...query} />}
      onEndReached={() => {
        if (query.hasNextPage && !query.isFetchingNextPage)
          void query.fetchNextPage();
      }}
      onEndReachedThreshold={0.3}
    />
  );
}
