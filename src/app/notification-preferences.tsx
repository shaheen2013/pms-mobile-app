import {
  Bell,
  ChevronDown,
  ChevronUp,
  Search,
  Smartphone,
  X,
} from "lucide-react-native";
import { useMemo, useState } from "react";
import { Pressable, View } from "react-native";
import { FeatureScreen } from "@/components/layout/feature-screen";
import { Page } from "@/components/layout/page";
import { ApiFeedback } from "@/components/ui/api-feedback";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { Text } from "@/components/ui/text";
import {
  useNotificationPreferences,
  useUpdateNotificationPreferenceChannels,
  useUpdateNotificationPreferences,
} from "@/lib/api/hooks/use-notifications";
import { cn } from "@/lib/utils";

export default function NotificationPreferencesScreen() {
  const query = useNotificationPreferences();
  const update = useUpdateNotificationPreferences();
  const updateChannels = useUpdateNotificationPreferenceChannels();
  const [search, setSearch] = useState("");
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({});

  const rows = useMemo(() => query.data ?? [], [query.data]);
  const trimmed = search.trim().toLowerCase();

  const filteredRows = useMemo(
    () =>
      trimmed
        ? rows.filter((row) =>
            `${row.event_label} ${row.group_label}`
              .toLowerCase()
              .includes(trimmed),
          )
        : rows,
    [rows, trimmed],
  );

  const groups = useMemo(
    () => [...new Set(filteredRows.map((row) => row.group))],
    [filteredRows],
  );

  const firstGroup = groups[0];
  const totalEnabled = rows.filter((row) => row.is_enabled).length;
  const allRowsEnabled = rows.length > 0 && totalEnabled === rows.length;
  const busy = update.isPending || updateChannels.isPending;

  function togglePush(id: number, currentChannels: string[]) {
    const hasPush = currentChannels.includes("webpush");
    const next = hasPush
      ? currentChannels.filter((c) => c !== "webpush")
      : [...currentChannels, "webpush"];
    updateChannels.mutate({ ids: [id], channels: next });
  }

  return (
    <FeatureScreen
      title="Notification preferences"
      subtitle="Control which workspace updates you receive"
    >
      <Page>
        <View className="flex-row items-center rounded-xl border border-border/80 bg-card px-3">
          <Icon as={Search} size={16} className="text-muted-foreground" />
          <Input
            accessibilityLabel="Search notification preferences"
            placeholder="Search notification settings..."
            value={search}
            onChangeText={setSearch}
            className="h-11 flex-1 border-0 bg-transparent px-2 shadow-none"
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

        <ApiFeedback
          error={query.error ?? update.error ?? updateChannels.error}
          loading={query.isLoading}
          skeletonVariant="cards"
          onRetry={() => void query.refetch()}
        />

        {rows.length > 0 && !trimmed ? (
          <Card className="flex-row items-center justify-between gap-3 rounded-2xl border-pastel-info-border bg-pastel-info/35 p-4 shadow-none">
            <View className="flex-1 flex-row items-center gap-3">
              <View className="size-10 items-center justify-center rounded-xl bg-brand-navy">
                <Icon as={Bell} size={18} className="text-white" />
              </View>
              <View className="flex-1 gap-0.5">
                <Text className="text-sm font-bold text-foreground">
                  All notifications
                </Text>
                <Text className="text-xs text-muted-foreground">
                  {totalEnabled} of {rows.length} events enabled
                </Text>
              </View>
            </View>
            <Button
              variant={allRowsEnabled ? "outline" : "navy"}
              size="sm"
              className="h-9 rounded-xl px-3"
              disabled={busy}
              onPress={() =>
                update.mutate({
                  ids: rows.map((row) => row.id),
                  enabled: !allRowsEnabled,
                })
              }
            >
              <Text
                className={cn(
                  "text-xs font-semibold",
                  allRowsEnabled ? "text-foreground" : "text-white",
                )}
              >
                {allRowsEnabled ? "Mute all" : "Enable all"}
              </Text>
            </Button>
          </Card>
        ) : null}

        {groups.map((group) => {
          const members = filteredRows.filter((row) => row.group === group);
          const enabledCount = members.filter((row) => row.is_enabled).length;
          const allEnabled = enabledCount === members.length;
          const isOpen =
            Boolean(trimmed) ||
            (group in openGroups ? openGroups[group] : group === firstGroup);

          return (
            <Card
              key={group}
              className="gap-0 overflow-hidden rounded-2xl border-border/70 py-0 shadow-none"
            >
              <View className="flex-row items-center justify-between gap-2 bg-secondary/40 px-4 py-3">
                <Pressable
                  accessibilityRole="button"
                  onPress={() =>
                    setOpenGroups((prev) => ({
                      ...prev,
                      [group]: !isOpen,
                    }))
                  }
                  className="flex-1 flex-row items-center gap-2"
                >
                  <Icon
                    as={isOpen ? ChevronUp : ChevronDown}
                    size={16}
                    className="text-muted-foreground"
                  />
                  <Text
                    numberOfLines={1}
                    className="shrink text-sm font-bold text-foreground"
                  >
                    {members[0].group_label}
                  </Text>
                  <Badge
                    variant="secondary"
                    className={cn(
                      "border-0 px-2 py-0.5",
                      enabledCount > 0 ? "bg-pastel-info" : "bg-secondary",
                    )}
                  >
                    <Text
                      className={cn(
                        "text-caption font-semibold",
                        enabledCount > 0
                          ? "text-brand-primary"
                          : "text-muted-foreground",
                      )}
                    >
                      {enabledCount}/{members.length}
                    </Text>
                  </Badge>
                </Pressable>

                <Button
                  variant="outline"
                  size="sm"
                  className="h-8 rounded-lg border-border/80 bg-background px-2.5"
                  disabled={busy}
                  onPress={() =>
                    update.mutate({
                      ids: members.map((row) => row.id),
                      enabled: !allEnabled,
                    })
                  }
                >
                  <Text className="text-xs font-semibold">
                    {allEnabled ? "Disable all" : "Enable all"}
                  </Text>
                </Button>
              </View>

              {isOpen ? (
                <View>
                  {members.map((row, idx) => {
                    const offersPush =
                      row.available_channels?.includes("webpush") ?? false;
                    const rowChannels = row.channels ?? [];
                    const pushActive = rowChannels.includes("webpush");

                    return (
                      <View
                        key={row.id}
                        className={cn(
                          "flex-row items-center gap-3 px-4 py-3",
                          idx > 0 && "border-t border-border/60",
                        )}
                      >
                        <Text
                          numberOfLines={2}
                          className={cn(
                            "flex-1 text-sm font-medium",
                            row.is_enabled
                              ? "text-foreground"
                              : "text-muted-foreground",
                          )}
                        >
                          {row.event_label}
                        </Text>

                        {offersPush ? (
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={`Push for ${row.event_label}`}
                            accessibilityState={{ selected: pushActive }}
                            disabled={busy || !row.is_enabled}
                            onPress={() => togglePush(row.id, rowChannels)}
                            className={cn(
                              "flex-row items-center gap-1 rounded-full border px-2.5 py-1",
                              !row.is_enabled && "opacity-40",
                              pushActive
                                ? "border-pastel-info-border bg-pastel-info"
                                : "border-border/80 bg-secondary/40",
                            )}
                          >
                            <Icon
                              as={Smartphone}
                              size={11}
                              className={
                                pushActive
                                  ? "text-brand-primary"
                                  : "text-muted-foreground"
                              }
                            />
                            <Text
                              className={cn(
                                "text-caption font-semibold",
                                pushActive
                                  ? "text-brand-primary"
                                  : "text-muted-foreground",
                              )}
                            >
                              Push
                            </Text>
                          </Pressable>
                        ) : null}

                        <Checkbox
                          checked={row.is_enabled}
                          disabled={busy}
                          accessibilityLabel={row.event_label}
                          onCheckedChange={(enabled) =>
                            update.mutate({ ids: [row.id], enabled })
                          }
                        />
                      </View>
                    );
                  })}
                </View>
              ) : null}
            </Card>
          );
        })}

        {!query.isLoading && !query.isError && filteredRows.length === 0 ? (
          <ApiFeedback
            empty={
              trimmed
                ? `No notification events matching "${search.trim()}".`
                : "No notification preferences available."
            }
          />
        ) : null}
      </Page>
    </FeatureScreen>
  );
}
