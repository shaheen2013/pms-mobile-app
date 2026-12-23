import { router } from "expo-router";
import {
  ChevronRight,
  Pencil,
  Search,
  Star,
  StarOff,
  X,
} from "lucide-react-native";
import { useMemo, useState } from "react";
import { Pressable, RefreshControl, ScrollView, View } from "react-native";
import { FeatureScreen } from "@/components/layout/feature-screen";
import { ApiFeedback, LoadMore } from "@/components/ui/api-feedback";
import { Button } from "@/components/ui/button";
import { ConfirmAlertDialog } from "@/components/ui/confirm-action";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { Text } from "@/components/ui/text";
import {
  favoriteDisplayName,
  favoriteShortType,
  favoriteVisualMeta,
  resolveFavoriteHref,
} from "@/features/favorites/favorite-helpers";
import {
  useDeleteFavorite,
  useFavorites,
  useRenameFavorite,
} from "@/lib/api/hooks/use-search-favorites";
import type { FavoriteItem } from "@/lib/api/types";
import { cn } from "@/lib/utils";

export default function FavoritesScreen() {
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [renaming, setRenaming] = useState<FavoriteItem | null>(null);
  const [customName, setCustomName] = useState("");
  const [removing, setRemoving] = useState<FavoriteItem | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const favorites = useFavorites(search);
  const renameFavorite = useRenameFavorite();
  const removeFavorite = useDeleteFavorite();

  const allItems = useMemo(
    () => favorites.data?.pages.flatMap((page) => page.results) ?? [],
    [favorites.data],
  );

  const typeCounts = useMemo(() => {
    const map = new Map<string, { label: string; count: number }>();
    for (const item of allItems) {
      const meta = favoriteVisualMeta(item.content_type);
      const prev = map.get(meta.key);
      map.set(meta.key, {
        label: meta.label,
        count: (prev?.count ?? 0) + 1,
      });
    }
    return [...map.entries()].map(([key, val]) => ({
      key,
      label: val.label,
      count: val.count,
    }));
  }, [allItems]);

  const items = useMemo(() => {
    if (typeFilter === "all") return allItems;
    return allItems.filter(
      (item) => favoriteShortType(item.content_type) === typeFilter,
    );
  }, [allItems, typeFilter]);

  function openRename(item: FavoriteItem) {
    setRenaming(item);
    setCustomName(item.custom_name?.trim() || item.name);
  }

  function submitRename() {
    if (!renaming) return;
    const next = customName.trim();
    if (!next) return;
    renameFavorite.mutate(
      {
        id: renaming.id,
        customName: next,
      },
      {
        onSuccess: () => setRenaming(null),
      },
    );
  }

  return (
    <FeatureScreen
      title="Favorites"
      subtitle={
        allItems.length > 0
          ? `${allItems.length} pinned ${allItems.length === 1 ? "item" : "items"}`
          : "Your pinned boards, tasks & projects"
      }
    >
      <ScrollView
        className="flex-1 bg-background"
        contentContainerClassName="gap-4 px-4 pb-10 pt-4"
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={favorites.isRefetching && !favorites.isFetchingNextPage}
            onRefresh={() => void favorites.refetch()}
          />
        }
      >
        {/* Search bar */}
        <View className="flex-row items-center rounded-2xl border border-border/80 bg-card px-3">
          <Icon as={Search} size={16} className="text-muted-foreground" />
          <Input
            accessibilityLabel="Search favorites"
            placeholder="Search pinned boards, tasks, projects..."
            value={search}
            onChangeText={setSearch}
            className="h-11 flex-1 border-0 bg-transparent px-2 text-sm shadow-none"
          />
          {search.length > 0 ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Clear search"
              onPress={() => setSearch("")}
              className="size-7 items-center justify-center rounded-full bg-secondary"
            >
              <Icon as={X} size={13} className="text-muted-foreground" />
            </Pressable>
          ) : null}
        </View>

        {/* Type filter pills */}
        {typeCounts.length > 1 ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerClassName="gap-1.5"
          >
            <Pressable
              accessibilityRole="button"
              onPress={() => setTypeFilter("all")}
              className={cn(
                "flex-row items-center gap-1.5 rounded-full border px-3 py-1.5",
                typeFilter === "all"
                  ? "border-brand-navy bg-brand-navy"
                  : "border-border/80 bg-card",
              )}
            >
              <Text
                className={cn(
                  "text-xs font-semibold",
                  typeFilter === "all" ? "text-white" : "text-foreground",
                )}
              >
                All
              </Text>
              <View
                className={cn(
                  "rounded-full px-1.5 py-0.5",
                  typeFilter === "all" ? "bg-white/20" : "bg-secondary",
                )}
              >
                <Text
                  className={cn(
                    "text-micro font-bold",
                    typeFilter === "all"
                      ? "text-white"
                      : "text-muted-foreground",
                  )}
                >
                  {allItems.length}
                </Text>
              </View>
            </Pressable>

            {typeCounts.map((entry) => {
              const active = typeFilter === entry.key;
              return (
                <Pressable
                  key={entry.key}
                  accessibilityRole="button"
                  onPress={() => setTypeFilter(entry.key)}
                  className={cn(
                    "flex-row items-center gap-1.5 rounded-full border px-3 py-1.5",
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
                    {entry.label}
                  </Text>
                  <View
                    className={cn(
                      "rounded-full px-1.5 py-0.5",
                      active ? "bg-white/20" : "bg-secondary",
                    )}
                  >
                    <Text
                      className={cn(
                        "text-micro font-bold",
                        active ? "text-white" : "text-muted-foreground",
                      )}
                    >
                      {entry.count}
                    </Text>
                  </View>
                </Pressable>
              );
            })}
          </ScrollView>
        ) : null}

        <ApiFeedback
          error={
            favorites.error ??
            removeFavorite.error ??
            renameFavorite.error ??
            (notice ? new Error(notice) : undefined)
          }
          loading={favorites.isLoading}
          skeletonVariant="cards"
          onRetry={() => {
            setNotice(null);
            void favorites.refetch();
          }}
        />

        {!favorites.isLoading && items.length === 0 ? (
          <EmptyState
            icon={Star}
            title={
              search.trim() || typeFilter !== "all"
                ? "No matching favorites"
                : "No favorites yet"
            }
            description={
              search.trim() || typeFilter !== "all"
                ? "Try clearing your search or switching the category filter."
                : "Tap the star icon on any board, task, or project to pin it here for 1-tap access."
            }
          />
        ) : null}

        <View className="gap-2.5">
          {items.map((item) => {
            const href = resolveFavoriteHref(item);
            const displayTitle = favoriteDisplayName(item);
            const meta = favoriteVisualMeta(item.content_type);

            return (
              <View
                key={item.id}
                className={cn(
                  "flex-row items-center gap-2 rounded-2xl border border-border/75 bg-card p-3.5",
                  !href && "opacity-75",
                )}
              >
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Open favorite ${displayTitle}`}
                  onPress={() => {
                    if (href) {
                      setNotice(null);
                      router.push(href);
                    } else {
                      setNotice(
                        `"${displayTitle}" cannot be opened because its link data is missing.`,
                      );
                    }
                  }}
                  className="min-w-0 flex-1 flex-row items-center gap-3 active:opacity-75"
                >
                  <View
                    className={cn(
                      "size-11 items-center justify-center rounded-xl",
                      meta.iconBg,
                    )}
                  >
                    <Icon as={meta.icon} size={19} className={meta.iconColor} />
                  </View>

                  <View className="min-w-0 flex-1 gap-1">
                    <Text
                      numberOfLines={1}
                      className="text-sm font-bold text-foreground"
                    >
                      {displayTitle}
                    </Text>
                    <View className="flex-row items-center gap-1.5">
                      <View className={cn("rounded-full px-2 py-0.5", meta.pillBg)}>
                        <Text
                          className={cn("text-micro font-bold", meta.pillText)}
                        >
                          {meta.label}
                        </Text>
                      </View>
                      {item.subtitle ? (
                        <Text
                          numberOfLines={1}
                          className="flex-1 text-xs text-muted-foreground"
                        >
                          {item.subtitle}
                        </Text>
                      ) : !href ? (
                        <Text className="text-xs text-muted-foreground">
                          Link unavailable
                        </Text>
                      ) : null}
                    </View>
                  </View>
                </Pressable>

                <View className="flex-row items-center gap-1">
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Rename favorite ${displayTitle}`}
                    hitSlop={4}
                    onPress={() => openRename(item)}
                    className="size-8 items-center justify-center rounded-full bg-secondary/70 active:bg-secondary"
                  >
                    <Icon
                      as={Pencil}
                      size={14}
                      className="text-muted-foreground"
                    />
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Remove favorite ${displayTitle}`}
                    disabled={removeFavorite.isPending}
                    hitSlop={4}
                    onPress={() => setRemoving(item)}
                    className="size-8 items-center justify-center rounded-full bg-pastel-warning/70 active:bg-pastel-warning"
                  >
                    <Icon as={StarOff} size={14} className="text-warning" />
                  </Pressable>
                  {href ? (
                    <Icon
                      as={ChevronRight}
                      size={16}
                      className="text-muted-foreground"
                    />
                  ) : null}
                </View>
              </View>
            );
          })}
        </View>

        <LoadMore {...favorites} />
      </ScrollView>

      {/* Rename favorite sheet */}
      <Dialog
        open={!!renaming}
        onOpenChange={(open) => {
          if (!open) setRenaming(null);
        }}
      >
        <DialogContent variant="sheet" className="gap-3 px-5 pb-6 pt-3">
          <View className="mx-auto h-1 w-10 rounded-full bg-border" />
          <DialogHeader className="pr-10 text-left">
            <DialogTitle className="text-lg font-bold">
              Rename favorite
            </DialogTitle>
            <DialogDescription>
              Set a short label for quick recognition in your favorites list.
            </DialogDescription>
          </DialogHeader>
          <ApiFeedback error={renameFavorite.error} />
          <Input
            accessibilityLabel="Favorite custom name"
            placeholder={renaming?.name ?? "Custom name"}
            value={customName}
            onChangeText={setCustomName}
            autoFocus
            className="h-11 rounded-xl"
          />
          <View className="flex-row gap-2 pt-1">
            <Button
              variant="outline"
              className="flex-1 rounded-xl"
              onPress={() => setRenaming(null)}
            >
              <Text>Cancel</Text>
            </Button>
            <Button
              variant="navy"
              className="flex-1 rounded-xl"
              disabled={renameFavorite.isPending || !customName.trim()}
              onPress={submitRename}
            >
              <Text className="text-white">
                {renameFavorite.isPending ? "Saving..." : "Save"}
              </Text>
            </Button>
          </View>
        </DialogContent>
      </Dialog>

      {/* Confirm remove favorite dialog */}
      <ConfirmAlertDialog
        open={!!removing}
        onOpenChange={(open) => {
          if (!open) setRemoving(null);
        }}
        title="Remove from favorites?"
        description={
          removing
            ? `"${favoriteDisplayName(removing)}" will be removed from your favorites. You can star it again anytime.`
            : undefined
        }
        confirmLabel="Remove"
        pending={removeFavorite.isPending}
        error={removeFavorite.error}
        onConfirm={() => {
          if (!removing) return;
          removeFavorite.mutate(removing.id, {
            onSuccess: () => setRemoving(null),
          });
        }}
      />
    </FeatureScreen>
  );
}
