import {
  Bell,
  ChevronDown,
  ChevronUp,
  Mail,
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

function channelMeta(key: string) {
  switch (key) {
    case "websocket":
    case "in_app":
      return { label: "In-app", icon: Bell };
    case "email":
      return { label: "Email", icon: Mail };
    case "webpush":
    case "push":
      return { label: "Push", icon: Smartphone };
    default:
      return {
        label: key
          .replace(/_/g, " ")
          .replace(/\b\w/g, (c) => c.toUpperCase()),
        icon: Bell,
      };
  }
}

export default function NotificationPreferencesScreen() {
  const query = useNotificationPreferences();
  const update = useUpdateNotificationPreferences();
  const updateChannels = useUpdateNotificationPreferenceChannels();
  const [search, setSearch] = useState("");
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});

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

  const busy = update.isPending || updateChannels.isPending;

  function toggleChannel(
    id: number,
    current: string[],
    channelKey: string,
  ) {
    const next = current.includes(channelKey)
      ? current.filter((c) => c !== channelKey)
      : [...current, channelKey];
    updateChannels.mutate({ ids: [id], channels: next });
  }

  return (
    <FeatureScreen
      title="Notification preferences"
      subtitle="Choose which updates and channels you receive"
    >
      <Page>
        <View className="flex-row items-center rounded-xl border border-border/80 bg-card px-3">
          <Icon as={Search} size={16} className="text-muted-foreground" />
          <Input
            accessibilityLabel="Search notification preferences"
            placeholder="Search notification events..."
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

        {groups.map((group) => {
          const members = filteredRows.filter((row) => row.group === group);
          const enabledCount = members.filter((row) => row.is_enabled).length;
          const allEnabled = enabledCount === members.length;
          const isCollapsed = Boolean(collapsed[group]) && !trimmed;

          return (
            <Card
              key={group}
              className="gap-0 overflow-hidden rounded-2xl py-0 shadow-none"
            >
              <View className="flex-row items-center justify-between gap-2 bg-secondary/40 px-4 py-3">
                <Pressable
                  accessibilityRole="button"
                  onPress={() =>
                    setCollapsed((prev) => ({
                      ...prev,
                      [group]: !prev[group],
                    }))
                  }
                  className="flex-1 flex-row items-center gap-2"
                >
                  <Icon
                    as={isCollapsed ? ChevronDown : ChevronUp}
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
                  className="h-8 rounded-lg px-2.5"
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

              {!isCollapsed ? (
                <View>
                  {members.map((row, idx) => (
                    <View
                      key={row.id}
                      className={cn(
                        "gap-2 px-4 py-3",
                        idx > 0 && "border-t border-border/60",
                      )}
                    >
                      <View className="flex-row items-center gap-3">
                        <Checkbox
                          checked={row.is_enabled}
                          disabled={busy}
                          accessibilityLabel={row.event_label}
                          onCheckedChange={(enabled) =>
                            update.mutate({ ids: [row.id], enabled })
                          }
                        />
                        <Text className="flex-1 text-sm font-medium text-foreground">
                          {row.event_label}
                        </Text>
                      </View>

                      {(() => {
                        const available =
                          row.available_channels &&
                          row.available_channels.length > 0
                            ? row.available_channels
                            : Array.isArray(row.channels)
                              ? [...new Set(["websocket", "email", ...row.channels])]
                              : [];
                        if (available.length === 0) return null;
                        const rowChannels = row.channels ?? [];
                        return (
                          <View className="flex-row flex-wrap gap-2 pl-8">
                            {available.map((channelKey) => {
                              const meta = channelMeta(channelKey);
                              const active = rowChannels.includes(channelKey);
                              return (
                                <Pressable
                                  key={channelKey}
                                  accessibilityRole="button"
                                  accessibilityState={{ selected: active }}
                                  disabled={busy || !row.is_enabled}
                                  onPress={() =>
                                    toggleChannel(
                                      row.id,
                                      rowChannels,
                                      channelKey,
                                    )
                                  }
                                  className={cn(
                                    "flex-row items-center gap-1 rounded-full border px-2.5 py-1",
                                    !row.is_enabled && "opacity-45",
                                    active
                                      ? "border-pastel-info-border bg-pastel-info"
                                      : "border-border/80 bg-secondary/40",
                                  )}
                                >
                                  <Icon
                                    as={meta.icon}
                                    size={11}
                                    className={
                                      active
                                        ? "text-brand-primary"
                                        : "text-muted-foreground"
                                    }
                                  />
                                  <Text
                                    className={cn(
                                      "text-xs font-semibold",
                                      active
                                        ? "text-brand-primary"
                                        : "text-muted-foreground",
                                    )}
                                  >
                                    {meta.label}
                                  </Text>
                                </Pressable>
                              );
                            })}
                          </View>
                        );
                      })()}
                    </View>
                  ))}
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
