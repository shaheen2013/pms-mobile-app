import { router } from "expo-router";
import {
  ChevronRight,
  FolderKanban,
  Search,
  Star,
  Trash2,
} from "lucide-react-native";
import { useState } from "react";
import { RefreshControl, ScrollView, View } from "react-native";
import { FeatureScreen } from "@/components/layout/feature-screen";
import { ApiFeedback, LoadMore } from "@/components/ui/api-feedback";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { Text } from "@/components/ui/text";
import {
  useDeleteFavorite,
  useFavorites,
} from "@/lib/api/hooks/use-search-favorites";
import type { FavoriteItem } from "@/lib/api/types";

function resolveFavoriteHref(
  item: FavoriteItem,
): Parameters<typeof router.push>[0] | null {
  if (item.board_id) {
    return {
      pathname: "/boards/[boardId]",
      params: {
        boardId: String(item.board_id),
        ...(item.unit_id ? { unitId: String(item.unit_id) } : {}),
      },
    };
  }
  if (item.channel_id) {
    return {
      pathname: "/channels/[channelId]",
      params: {
        channelId: String(item.channel_id),
        ...(item.project_id ? { projectId: String(item.project_id) } : {}),
      },
    };
  }
  if (item.milestone_id && item.project_id) {
    return {
      pathname: "/milestones/[milestoneId]",
      params: {
        milestoneId: String(item.milestone_id),
        projectId: String(item.project_id),
        ...(item.unit_id ? { unitId: String(item.unit_id) } : {}),
      },
    };
  }
  if (item.project_id) {
    return {
      pathname: "/projects/[projectId]",
      params: { projectId: String(item.project_id) },
    };
  }
  return null;
}

function formatContentType(raw: string): string {
  const short = raw.split(".").pop() ?? raw;
  return short.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

export default function FavoritesScreen() {
  const [search, setSearch] = useState("");
  const favorites = useFavorites(search);
  const removeFavorite = useDeleteFavorite();
  const items = favorites.data?.pages.flatMap((page) => page.results) ?? [];

  return (
    <FeatureScreen
      title="Favorites"
      subtitle="Your pinned boards, projects, and tasks"
    >
      <ScrollView
        className="flex-1 bg-background"
        contentContainerClassName="gap-4 px-5 pb-8 pt-5"
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={favorites.isRefetching}
            onRefresh={() => void favorites.refetch()}
          />
        }
      >
      <View className="flex-row items-center rounded-xl border border-border/80 bg-card px-3">
        <Icon as={Search} size={16} className="text-muted-foreground" />
        <Input
          accessibilityLabel="Search favorites"
          placeholder="Filter favorites..."
          value={search}
          onChangeText={setSearch}
          className="h-11 flex-1 border-0 bg-transparent px-2 shadow-none"
        />
      </View>

      <ApiFeedback
        error={favorites.error ?? removeFavorite.error}
        loading={favorites.isLoading}
        skeletonVariant="cards"
      />

      {!favorites.isLoading && items.length === 0 ? (
        <EmptyState
          icon={Star}
          title="No favorites yet"
          description="Star boards or workspace items to pin them here for fast access."
        />
      ) : null}

      <View className="gap-3">
        {items.map((item) => {
          const href = resolveFavoriteHref(item);
          const displayTitle = item.custom_name?.trim() || item.name;
          return (
            <Card key={item.id} className="gap-3 rounded-2xl p-4 shadow-none">
              <View className="flex-row items-start gap-3">
                <View className="size-10 items-center justify-center rounded-xl bg-pastel-warning">
                  <Icon as={Star} size={18} className="text-warning" />
                </View>
                <View className="min-w-0 flex-1 gap-1">
                  <Text
                    numberOfLines={1}
                    className="text-base font-semibold text-foreground"
                  >
                    {displayTitle}
                  </Text>
                  {item.subtitle ? (
                    <Text
                      numberOfLines={1}
                      className="text-xs text-muted-foreground"
                    >
                      {item.subtitle}
                    </Text>
                  ) : null}
                  <View className="mt-1 flex-row items-center gap-1.5">
                    <Badge
                      variant="secondary"
                      className="border-0 bg-pastel-info"
                    >
                      <Icon
                        as={FolderKanban}
                        size={11}
                        className="text-brand-primary"
                      />
                      <Text className="text-xs font-semibold text-brand-primary">
                        {formatContentType(item.content_type)}
                      </Text>
                    </Badge>
                  </View>
                </View>
                <Button
                  variant="ghost"
                  size="icon"
                  accessibilityLabel={`Remove favorite ${displayTitle}`}
                  disabled={removeFavorite.isPending}
                  onPress={() => removeFavorite.mutate(item.id)}
                >
                  <Icon
                    as={Trash2}
                    size={16}
                    className="text-muted-foreground"
                  />
                </Button>
              </View>
              {href ? (
                <Button
                  variant="outline"
                  className="h-10 justify-between rounded-xl px-3"
                  onPress={() => router.push(href)}
                >
                  <Text className="text-xs font-semibold text-foreground">
                    Open item
                  </Text>
                  <Icon
                    as={ChevronRight}
                    size={15}
                    className="text-muted-foreground"
                  />
                </Button>
              ) : null}
            </Card>
          );
        })}
      </View>

      <LoadMore {...favorites} />
      </ScrollView>
    </FeatureScreen>
  );
}
