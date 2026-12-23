import {
  Clock,
  Layers,
  MoreVertical,
  RotateCcw,
  Search,
  Trash2,
  X,
} from "lucide-react-native";
import { useMemo, useState } from "react";
import { Pressable, RefreshControl, ScrollView, View } from "react-native";
import { FeatureScreen } from "@/components/layout/feature-screen";
import { ApiFeedback, LoadMore } from "@/components/ui/api-feedback";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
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
import { Text } from "@/components/ui/text";
import { useCurrentEmployee } from "@/lib/api/hooks/use-business-units";
import {
  useRestoreTrashTask,
  useTrashTasks,
} from "@/lib/api/hooks/use-workspace-tools";
import type { TrashTask } from "@/lib/api/types";
import { cn } from "@/lib/utils";

type TrashFilter = "all" | "mine" | "high";

function formatDeletedAgo(raw?: string | null): string {
  if (!raw) return "";
  const ms = Date.parse(raw);
  if (!Number.isFinite(ms)) return "";
  const diffMin = Math.max(1, Math.floor((Date.now() - ms) / 60_000));
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 30) return `${diffDay}d ago`;
  return new Date(ms).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });
}

export default function TrashScreen() {
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<TrashFilter>("all");
  const [selectedItem, setSelectedItem] = useState<TrashTask | null>(null);
  const me = useCurrentEmployee();
  const trash = useTrashTasks();
  const restore = useRestoreTrashTask();

  const items = useMemo(
    () => trash.data?.pages.flatMap((page) => page.results) ?? [],
    [trash.data],
  );

  const visibleItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (
        q &&
        !`${item.title} ${item.sprint_name} ${item.deleted_by?.full_name ?? ""}`
          .toLowerCase()
          .includes(q)
      ) {
        return false;
      }
      if (filter === "high") {
        return item.priority === "high" || item.priority === "urgent";
      }
      if (filter === "mine") {
        const deletedBy = item.deleted_by;
        if (!deletedBy || !me.data) return false;
        return (
          deletedBy.id === me.data.id ||
          (Boolean(deletedBy.email) &&
            deletedBy.email.toLowerCase() === me.data.email?.toLowerCase())
        );
      }
      return true;
    });
  }, [items, search, filter, me.data]);

  const filterChips: { key: TrashFilter; label: string }[] = [
    { key: "all", label: "All" },
    { key: "mine", label: "Deleted by me" },
    { key: "high", label: "High priority" },
  ];

  return (
    <FeatureScreen
      title="Trash & Restore"
      subtitle="Recover recently deleted tasks"
    >
      <ScrollView
        className="flex-1 bg-background"
        contentContainerClassName="gap-3.5 px-4 pb-8 pt-5"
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
            Deleted tasks are kept for 30 days, then removed for good.
          </Text>
        </View>

        {/* Search Input */}
        <View className="flex-row items-center rounded-xl border border-border/80 bg-card px-3">
          <Icon as={Search} size={16} className="text-muted-foreground" />
          <Input
            accessibilityLabel="Search deleted tasks"
            placeholder="Search deleted tasks"
            value={search}
            onChangeText={setSearch}
            className="h-11 flex-1 border-0 bg-transparent px-2 text-sm shadow-none"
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

        {/* Filter Chips */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerClassName="flex-row items-center gap-2 pr-1"
        >
          {filterChips.map((chip) => {
            const active = filter === chip.key;
            return (
              <Pressable
                key={chip.key}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                onPress={() => setFilter(chip.key)}
                className={cn(
                  "rounded-full px-3.5 py-2",
                  active
                    ? "bg-brand-navy"
                    : "border border-border/70 bg-secondary/70",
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

        <ApiFeedback
          error={trash.error ?? restore.error}
          loading={trash.isLoading}
          skeletonVariant="cards"
        />

        {!trash.isLoading && visibleItems.length === 0 ? (
          <EmptyState
            icon={Trash2}
            title={items.length === 0 ? "Trash is empty" : "No matching tasks"}
            description={
              items.length === 0
                ? "Deleted tasks from your projects will appear here."
                : "Try clearing your search or switching filters."
            }
          />
        ) : null}

        {/* Grouped List Card */}
        {visibleItems.length > 0 ? (
          <Card className="overflow-hidden rounded-2xl border-border/80 bg-card py-0 shadow-none">
            {visibleItems.map((item, idx) => {
              const deletedAgo = formatDeletedAgo(item.deleted_at);
              const metaParts = [
                item.deleted_by?.full_name
                  ? `Deleted by ${item.deleted_by.full_name}`
                  : "Deleted",
                deletedAgo,
              ].filter(Boolean);

              return (
                <View
                  key={item.id}
                  className={cn(
                    "flex-row items-start justify-between gap-2.5 px-4 py-3.5",
                    idx > 0 && "border-t border-border/60",
                  )}
                >
                  <View className="min-w-0 flex-1 gap-1">
                    <Text
                      numberOfLines={2}
                      className="text-subhead font-bold leading-5 text-foreground"
                    >
                      {item.title}
                    </Text>

                    <View className="flex-row items-center gap-1.5">
                      <Icon
                        as={Layers}
                        size={12}
                        className="shrink-0 text-muted-foreground"
                      />
                      <Text
                        numberOfLines={1}
                        className="flex-1 text-xs text-muted-foreground"
                      >
                        {item.sprint_name}
                      </Text>
                    </View>

                    <Text
                      numberOfLines={1}
                      className="text-xs text-muted-foreground"
                    >
                      {metaParts.join(" · ")}
                    </Text>
                  </View>

                  <View className="flex-row items-center gap-1 pt-0.5">
                    <ConfirmAction
                      title="Restore task?"
                      description="This task will be restored to its original sprint."
                      tone="info"
                      confirmLabel="Restore"
                      triggerVariant="ghost"
                      triggerSize="sm"
                      triggerClassName="h-8 rounded-full border-0 bg-pastel-info px-3"
                      triggerTextClassName="text-xs font-semibold text-primary"
                      triggerIcon={
                        <Icon as={RotateCcw} size={12} className="text-primary" />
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
                      className="size-8 items-center justify-center rounded-full active:bg-secondary"
                    >
                      <Icon
                        as={MoreVertical}
                        size={16}
                        className="text-primary"
                      />
                    </Pressable>
                  </View>
                </View>
              );
            })}
          </Card>
        ) : null}

        <LoadMore {...trash} />
      </ScrollView>

      {/* Deleted Task Details Sheet */}
      <Dialog
        open={Boolean(selectedItem)}
        onOpenChange={(open) => {
          if (!open) setSelectedItem(null);
        }}
      >
        <DialogContent variant="sheet" className="gap-4 px-5 pb-6 pt-4">
          <DialogHeader className="text-left">
            <DialogTitle className="text-lg font-bold">
              {selectedItem?.title ?? "Deleted task"}
            </DialogTitle>
          </DialogHeader>
          {selectedItem ? (
            <View className="gap-3">
              <View className="gap-2 rounded-2xl border border-border/70 bg-secondary/40 p-3.5">
                <View className="flex-row items-center justify-between gap-2">
                  <Text className="text-xs font-medium text-muted-foreground">
                    Sprint
                  </Text>
                  <Text
                    numberOfLines={1}
                    className="max-w-[65%] text-xs font-semibold text-foreground"
                  >
                    {selectedItem.sprint_name}
                  </Text>
                </View>
                <View className="flex-row items-center justify-between gap-2">
                  <Text className="text-xs font-medium text-muted-foreground">
                    Priority
                  </Text>
                  <Badge variant="secondary" className="border-0 bg-card px-2 py-0.5">
                    <Text className="text-xs font-semibold capitalize text-foreground">
                      {selectedItem.priority}
                    </Text>
                  </Badge>
                </View>
                {selectedItem.deleted_by ? (
                  <View className="flex-row items-center justify-between gap-2">
                    <Text className="text-xs font-medium text-muted-foreground">
                      Deleted by
                    </Text>
                    <Text className="text-xs font-semibold text-foreground">
                      {selectedItem.deleted_by.full_name}
                    </Text>
                  </View>
                ) : null}
                {selectedItem.deleted_at ? (
                  <View className="flex-row items-center justify-between gap-2">
                    <Text className="text-xs font-medium text-muted-foreground">
                      Deleted
                    </Text>
                    <Text className="text-xs font-semibold text-foreground">
                      {formatDeletedAgo(selectedItem.deleted_at)}
                    </Text>
                  </View>
                ) : null}
              </View>

              <ConfirmAction
                title="Restore task?"
                description="This task will be restored to its original sprint."
                tone="info"
                confirmLabel="Restore"
                triggerVariant="secondary"
                triggerClassName="h-11 w-full rounded-xl bg-brand-navy active:opacity-90"
                triggerTextClassName="text-sm font-semibold text-white"
                triggerIcon={
                  <Icon as={RotateCcw} size={14} className="text-white" />
                }
                onConfirm={async () => {
                  await restore.mutateAsync(selectedItem.id);
                  setSelectedItem(null);
                }}
              >
                Restore task
              </ConfirmAction>
            </View>
          ) : null}
        </DialogContent>
      </Dialog>
    </FeatureScreen>
  );
}
