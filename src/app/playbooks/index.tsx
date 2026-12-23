import { BookOpen, CheckCircle2, Search } from "lucide-react-native";
import { useState } from "react";
import { RefreshControl, ScrollView, View } from "react-native";
import { FeatureScreen } from "@/components/layout/feature-screen";
import { ApiFeedback, LoadMore } from "@/components/ui/api-feedback";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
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
import { messageText } from "@/lib/api/communication";
import {
  useMarkPlaybookRead,
  usePlaybooks,
} from "@/lib/api/hooks/use-workspace-tools";
import type { PlaybookItem } from "@/lib/api/types";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/store/use-auth-store";

export default function PlaybooksScreen() {
  const unitId = Number(useAuthStore((s) => s.selectedWorkspace.id));
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<PlaybookItem | null>(null);
  const playbooks = usePlaybooks(unitId, search);
  const markRead = useMarkPlaybookRead(unitId);
  const items = playbooks.data?.pages.flatMap((page) => page.results) ?? [];

  return (
    <FeatureScreen
      title="Guidance & Playbooks"
      subtitle="Team SOPs, standards & onboarding"
    >
      <ScrollView
        className="flex-1 bg-background"
        contentContainerClassName="gap-4 px-5 pb-8 pt-5"
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={playbooks.isRefetching}
            onRefresh={() => void playbooks.refetch()}
          />
        }
      >

      <View className="flex-row items-center rounded-xl border border-border/80 bg-card px-3">
        <Icon as={Search} size={16} className="text-muted-foreground" />
        <Input
          accessibilityLabel="Search playbooks"
          placeholder="Search playbooks..."
          value={search}
          onChangeText={setSearch}
          className="h-11 flex-1 border-0 bg-transparent px-2 shadow-none"
        />
      </View>

      <ApiFeedback
        error={playbooks.error ?? markRead.error}
        loading={playbooks.isLoading}
        skeletonVariant="cards"
      />

      {!playbooks.isLoading && items.length === 0 ? (
        <EmptyState
          icon={BookOpen}
          title="No playbooks yet"
          description="Published team guides and SOPs will appear here."
        />
      ) : null}

      <View className="gap-3">
        {items.map((item) => (
          <Card key={item.id} className="gap-2.5 rounded-2xl p-4 shadow-none">
            <View className="flex-row items-start justify-between gap-2">
              <View className="flex-1 gap-1">
                <Text className="text-base font-semibold text-foreground">
                  {item.title}
                </Text>
                <View className="flex-row flex-wrap items-center gap-1.5">
                  {item.section ? (
                    <Badge
                      variant="secondary"
                      className="border-0 bg-pastel-info"
                    >
                      <Text className="text-xs font-semibold text-primary">
                        {item.section}
                      </Text>
                    </Badge>
                  ) : null}
                  {item.is_required_reading ? (
                    <Badge
                      variant="outline"
                      className="border-warning/30 bg-pastel-warning"
                    >
                      <Text className="text-xs font-semibold text-warning">
                        Required
                      </Text>
                    </Badge>
                  ) : null}
                  {item.is_read ? (
                    <Badge
                      variant="outline"
                      className="border-success/30 bg-pastel-success"
                    >
                      <Icon
                        as={CheckCircle2}
                        size={11}
                        className="text-success"
                      />
                      <Text className="text-xs font-semibold text-success">
                        Read
                      </Text>
                    </Badge>
                  ) : null}
                </View>
              </View>
            </View>
            {item.description ? (
              <Text
                numberOfLines={2}
                className="text-xs leading-5 text-muted-foreground"
              >
                {messageText(item.description)}
              </Text>
            ) : null}
            <Button
              variant="outline"
              size="sm"
              className="self-start rounded-xl"
              onPress={() => setSelected(item)}
            >
              <Text className="text-xs font-semibold">Read playbook</Text>
            </Button>
          </Card>
        ))}
      </View>

      <LoadMore {...playbooks} />

      <Dialog
        open={Boolean(selected)}
        onOpenChange={(open) => {
          if (!open) setSelected(null);
        }}
      >
        <DialogContent variant="sheet" className="gap-3 px-5 pb-6 pt-3">
          <View className="mx-auto h-1 w-10 rounded-full bg-border" />
          <DialogHeader className="pr-10 text-left">
            <DialogTitle className="text-lg font-bold">
              {selected?.title}
            </DialogTitle>
          </DialogHeader>
          <ApiFeedback error={markRead.error} />
          <ScrollView className="max-h-96" showsVerticalScrollIndicator={false}>
            <Text className="text-sm leading-6 text-foreground">
              {(selected?.description
                ? messageText(selected.description).trim()
                : "") || "No detailed content provided."}
            </Text>
          </ScrollView>
          {selected && !selected.is_read ? (
            <Button
              variant="navy"
              className="h-11 rounded-xl"
              disabled={markRead.isPending}
              onPress={() =>
                markRead.mutate(selected.id, {
                  onSuccess: () => setSelected(null),
                })
              }
            >
              <Icon as={CheckCircle2} size={16} className="text-white" />
              <Text className={cn("text-sm font-semibold text-white")}>
                Mark as read
              </Text>
            </Button>
          ) : null}
        </DialogContent>
      </Dialog>
      </ScrollView>
    </FeatureScreen>
  );
}
