import { RotateCcw, Trash2, Search } from "lucide-react-native";
import { useState } from "react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { RefreshControl, ScrollView, View } from "react-native";
import { FeatureScreen } from "@/components/layout/feature-screen";
import { ApiFeedback, LoadMore } from "@/components/ui/api-feedback";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { ConfirmAction } from "@/components/ui/confirm-action";
import { EmptyState } from "@/components/ui/empty-state";
import { Icon } from "@/components/ui/icon";
import { Text } from "@/components/ui/text";
import {
  useRestoreTrashTask,
  useTrashTasks,
} from "@/lib/api/hooks/use-workspace-tools";

export default function TrashScreen() {
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const trash = useTrashTasks();
  const restore = useRestoreTrashTask();
  const items = trash.data?.pages.flatMap((page) => page.results) ?? [];

  const visibleItems = items.filter(item => `${item.title} ${item.sprint_name}`.toLowerCase().includes(search.trim().toLowerCase()) && (filter !== "high" || item.priority === "high"));

  return (
    <FeatureScreen
      title="Trash & Restore"
      subtitle="Recover recently deleted tasks"
    >
      <ScrollView
        className="flex-1 bg-background"
        contentContainerClassName="gap-4 px-4 pb-8 pt-5"
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={trash.isRefetching}
            onRefresh={() => void trash.refetch()}
          />
        }
      >

      <View className="flex-row items-center rounded-2xl border border-border px-3"><Icon as={Search} size={18} className="text-muted-foreground" /><Input accessibilityLabel="Search deleted tasks" placeholder="Search deleted tasks" value={search} onChangeText={setSearch} className="h-12 flex-1 border-0 bg-transparent shadow-none" /></View>
      <View className="flex-row gap-2">{[["all", "All"], ["high", "High priority"]].map(([value,label]) => <Button key={value} variant={filter === value ? "navy" : "outline"} className="rounded-full" onPress={() => setFilter(value)}><Text>{label}</Text></Button>)}</View>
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
              : "Try clearing your search or priority filter."
          }
        />
      ) : null}

      <View className="gap-3">
        {visibleItems.map((item) => (
          <Card key={item.id} className="gap-3 rounded-2xl p-4 shadow-none">
            <View className="flex-row items-start justify-between gap-2">
              <View className="min-w-0 flex-1 gap-1">
                <Text className="text-base font-semibold text-foreground">
                  {item.title}
                </Text>
                <Text className="text-xs text-muted-foreground">
                  Sprint: {item.sprint_name}
                  {item.deleted_by
                    ? ` · Deleted by ${item.deleted_by.full_name}`
                    : ""}
                </Text>
              </View>
              <Badge variant="secondary" className="border-0 bg-secondary">
                <Text className="text-xs capitalize text-muted-foreground">
                  {item.priority}
                </Text>
              </Badge>
            </View>
            <ConfirmAction
              title="Restore task?"
              description="This task will be restored to its original sprint."
              tone="info"
              confirmLabel="Restore"
              triggerVariant="outline"
              triggerClassName="self-start rounded-full border-0 bg-blue-50"
              onConfirm={() => restore.mutateAsync(item.id)}
            >
              <Icon as={RotateCcw} size={13} className="text-foreground" />{" "}
              Restore task
            </ConfirmAction>
          </Card>
        ))}
      </View>

      <LoadMore {...trash} />
      </ScrollView>
    </FeatureScreen>
  );
}
