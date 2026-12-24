import {
  Bell,
  Check,
  ChevronDown,
  ChevronRight,
  Search,
  X,
} from "lucide-react-native";
import { useMemo, useState } from "react";
import {
  LayoutAnimation,
  Pressable,
  RefreshControl,
  ScrollView,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { FeatureScreen } from "@/components/layout/feature-screen";
import { ApiFeedback } from "@/components/ui/api-feedback";
import { EmptyState } from "@/components/ui/empty-state";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Text } from "@/components/ui/text";
import {
  useNotificationPreferenceModules,
  useSaveNotificationPreferences,
} from "@/lib/api/hooks/use-notifications";
import type {
  NotificationPreferenceEvent,
  NotificationPreferenceModule,
  NotificationPreferenceTriState,
  SaveNotificationPreferenceInput,
} from "@/lib/api/types/notifications";
import { cn } from "@/lib/utils";

type PrefFilter = "all" | "on" | "off";

const CHANNEL_META: { key: string; label: string }[] = [
  { key: "webpush", label: "Push" },
  { key: "email", label: "Email" },
  { key: "websocket", label: "In-app" },
];

function isEventChannelOn(
  event: NotificationPreferenceEvent,
  channelKey: string,
): boolean {
  if (!event.is_enabled) return false;
  if (channelKey === "websocket") return Boolean(event.in_app);
  if (channelKey === "webpush") return Boolean(event.push);
  return (event.channels ?? []).includes(channelKey);
}

function buildChannelSaveInput(
  event: NotificationPreferenceEvent,
  channelKey: string,
  on: boolean,
): SaveNotificationPreferenceInput {
  const channels = new Set<string>(event.channels ?? []);
  if (!event.is_enabled) {
    channels.delete("websocket");
    channels.delete("webpush");
  }
  if (on) channels.add(channelKey);
  else channels.delete(channelKey);
  return {
    event: event.event_key,
    is_enabled: true,
    channels: Array.from(channels),
  };
}

function isEventInAppOn(event: NotificationPreferenceEvent): boolean {
  return Boolean(event.is_enabled && event.in_app);
}

function triStateOf(
  events: NotificationPreferenceEvent[],
): NotificationPreferenceTriState {
  if (events.length === 0) return null;
  const onCount = events.filter(isEventInAppOn).length;
  if (onCount === 0) return "off";
  if (onCount === events.length) return "on";
  return "mixed";
}

function moduleEvents(
  mod: NotificationPreferenceModule,
): NotificationPreferenceEvent[] {
  return mod.groups.flatMap((group) => group.events);
}

function stripBoardPrefix(label: string): string {
  const stripped = label.replace(/^board\s+/i, "");
  return stripped
    ? stripped.charAt(0).toUpperCase() + stripped.slice(1)
    : label;
}

export default function NotificationPreferencesScreen() {
  const query = useNotificationPreferenceModules();
  const save = useSaveNotificationPreferences();
  const insets = useSafeAreaInsets();

  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<PrefFilter>("all");
  const [openModules, setOpenModules] = useState<Record<string, boolean>>({});
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({});

  const modules = useMemo(() => query.data?.modules ?? [], [query.data]);
  const availableChannels = useMemo(() => {
    const server = query.data?.available_channels ?? [];
    if (server.length === 0) return CHANNEL_META;
    const matched = CHANNEL_META.filter((c) => server.includes(c.key));
    return matched.length > 0 ? matched : CHANNEL_META;
  }, [query.data]);

  const allEvents = useMemo(
    () => modules.flatMap((mod) => moduleEvents(mod)),
    [modules],
  );
  const trimmed = search.trim().toLowerCase();

  const filteredModules = useMemo(() => {
    return modules
      .map((mod) => {
        const modMatches =
          !trimmed || mod.label.toLowerCase().includes(trimmed);
        const groups = mod.groups
          .map((group) => {
            const groupMatches =
              modMatches || group.label.toLowerCase().includes(trimmed);
            const events = group.events.filter((ev) => {
              const matchesSearch =
                groupMatches ||
                ev.event_label.toLowerCase().includes(trimmed);
              if (!matchesSearch) return false;
              if (filter === "on") return isEventInAppOn(ev);
              if (filter === "off") return !isEventInAppOn(ev);
              return true;
            });
            return events.length > 0 ? { ...group, events } : null;
          })
          .filter((group): group is NonNullable<typeof group> => group !== null);
        return groups.length > 0 ? { ...mod, groups } : null;
      })
      .filter((mod): mod is NonNullable<typeof mod> => mod !== null);
  }, [modules, trimmed, filter]);

  const firstModuleKey = filteredModules[0]?.key;
  const totalCount = allEvents.length;
  const totalEnabled = allEvents.filter(isEventInAppOn).length;
  const totalDisabled = totalCount - totalEnabled;
  const allState = triStateOf(allEvents);
  const busy = save.isPending;

  function flipEvents(events: NotificationPreferenceEvent[], on: boolean) {
    if (!events.length) return;
    save.mutate(events.map((ev) => buildChannelSaveInput(ev, "websocket", on)));
  }

  function flipChannel(channelKey: string) {
    if (!allEvents.length) return;
    const anyOn = allEvents.some((ev) => isEventChannelOn(ev, channelKey));
    save.mutate(
      allEvents.map((ev) => buildChannelSaveInput(ev, channelKey, !anyOn)),
    );
  }

  const filterTabs: { key: PrefFilter; label: string; count?: number }[] = [
    { key: "all", label: "All", count: totalCount > 0 ? totalCount : undefined },
    {
      key: "on",
      label: "Enabled",
      count: totalCount > 0 ? totalEnabled : undefined,
    },
    {
      key: "off",
      label: "Disabled",
      count: totalCount > 0 ? totalDisabled : undefined,
    },
  ];

  return (
    <FeatureScreen
      title="Notification preferences"
      subtitle="Choose which updates you receive"
    >
      <View className="flex-1 bg-background">
        {/* Sticky Flush Underline Mother Tab Bar */}
        <Tabs
          value={filter}
          onValueChange={(next) => setFilter(next as PrefFilter)}
        >
          <TabsList className="h-12 w-full flex-row rounded-none border-b border-border bg-card px-2 py-0">
            {filterTabs.map((item) => {
              const active = filter === item.key;
              return (
                <TabsTrigger
                  key={item.key}
                  value={item.key}
                  className="relative h-full flex-1 rounded-none border-0 bg-transparent px-1 shadow-none dark:border-transparent dark:bg-transparent"
                >
                  <View className="flex-row items-center justify-center gap-1.5">
                    <Text
                      numberOfLines={1}
                      className={
                        active
                          ? "text-sm font-bold text-foreground"
                          : "text-sm font-medium text-muted-foreground"
                      }
                    >
                      {item.label}
                    </Text>
                    {item.count !== undefined ? (
                      <View
                        className={cn(
                          "min-w-5 items-center justify-center overflow-hidden rounded-[999px] px-1.5 py-0.5",
                          active ? "bg-pastel-info" : "bg-muted",
                        )}
                      >
                        <Text
                          className={cn(
                            "text-micro font-bold leading-none",
                            active ? "text-primary" : "text-muted-foreground",
                          )}
                        >
                          {item.count > 99 ? "99+" : item.count}
                        </Text>
                      </View>
                    ) : null}
                  </View>
                  {active ? (
                    <View
                      pointerEvents="none"
                      className="absolute inset-x-0 bottom-0 h-[2.5px] bg-primary"
                    />
                  ) : null}
                </TabsTrigger>
              );
            })}
          </TabsList>
        </Tabs>

        <ScrollView
          className="flex-1"
          contentContainerClassName="gap-3.5 px-4 pt-3.5"
          contentContainerStyle={{
            paddingBottom: Math.max(insets.bottom, 16) + 28,
          }}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={query.isRefetching}
              onRefresh={() => void query.refetch()}
            />
          }
        >
          <ApiFeedback
            error={query.error ?? save.error}
            loading={query.isLoading}
            skeletonVariant="cards"
            onRetry={() => void query.refetch()}
          />

          {/* 2-Band Light-Themed Master Notifications Card + Integrated Channels */}
          {allEvents.length > 0 ? (
            <View className="overflow-hidden rounded-2xl border border-border/80 bg-card shadow-xs shadow-black/5">
              {/* Top Band: Light Bell Squircle + Title + Status Pill + Master Switch */}
              <View className="flex-row items-center justify-between gap-3 px-4 pb-3.5 pt-3.5">
                <View className="min-w-0 flex-1 flex-row items-center gap-3">
                  <View className="size-10 shrink-0 items-center justify-center rounded-xl bg-pastel-info">
                    <Icon as={Bell} size={18} className="text-primary" />
                  </View>
                  <View className="min-w-0 flex-1 gap-1">
                    <Text className="text-base font-extrabold text-foreground">
                      Notifications
                    </Text>
                    <View className="flex-row items-center gap-1.5">
                      <View
                        className={cn(
                          "overflow-hidden rounded-[999px] px-2 py-0.5",
                          allState === "off"
                            ? "bg-muted"
                            : "bg-pastel-success",
                        )}
                      >
                        <Text
                          className={cn(
                            "bg-transparent text-micro font-bold",
                            allState === "off"
                              ? "text-muted-foreground"
                              : "text-success",
                          )}
                        >
                          {allState === "off" ? "Off" : "Active"}
                        </Text>
                      </View>
                      <Text className="text-xs font-medium text-muted-foreground">
                        {totalEnabled} of {allEvents.length} events
                      </Text>
                    </View>
                  </View>
                </View>

                <Switch
                  checked={allState !== "off"}
                  disabled={busy}
                  accessibilityLabel="All in-app notifications"
                  onCheckedChange={(enabled) => flipEvents(allEvents, enabled)}
                />
              </View>

              {/* Tinted Footer Strip: Delivery Channels ("Deliver by") */}
              <View className="gap-2 border-t border-border/50 bg-muted/35 px-4 py-3">
                <Text className="text-micro font-bold uppercase tracking-wider text-muted-foreground">
                  Deliver by
                </Text>
                <View className="flex-row flex-wrap gap-2">
                  {availableChannels.map((ch) => {
                    const activeCount = allEvents.filter((ev) =>
                      isEventChannelOn(ev, ch.key),
                    ).length;
                    const active = activeCount > 0;
                    return (
                      <Pressable
                        key={ch.key}
                        accessibilityRole="checkbox"
                        accessibilityState={{ checked: active }}
                        disabled={busy}
                        onPress={() => flipChannel(ch.key)}
                        className={cn(
                          "flex-row items-center gap-1.5 rounded-full border px-3.5 py-1.5",
                          active
                            ? "border-brand-navy bg-brand-navy"
                            : "border-border/80 bg-card",
                          busy && "opacity-60",
                        )}
                      >
                        {active ? (
                          <Icon as={Check} size={12} className="text-white" />
                        ) : null}
                        <Text
                          className={cn(
                            "text-xs font-semibold",
                            active ? "text-white" : "text-foreground",
                          )}
                        >
                          {ch.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            </View>
          ) : null}

          {/* Consistent Search Input with Clear Button */}
          <View className="h-11 flex-row items-center gap-2 rounded-2xl border border-border/80 bg-card px-3.5">
            <Icon as={Search} size={15} className="text-muted-foreground" />
            <Input
              accessibilityLabel="Search notification preferences"
              placeholder="Search notification settings..."
              value={search}
              onChangeText={setSearch}
              className="h-full flex-1 border-0 bg-transparent px-0 py-0 text-sm shadow-none sm:h-full"
              returnKeyType="search"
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

          {/* Accordion Module Cards */}
          <View className="gap-3">
            {filteredModules.map((mod) => {
              const isBoards = mod.key === "boards";
              const hoistedGroup = isBoards
                ? mod.groups.find((group) => group.key === "board")
                : undefined;
              const visibleGroups = isBoards
                ? mod.groups.filter((group) => group.key !== "board")
                : mod.groups;

              const events = moduleEvents(mod);
              const enabledCount = events.filter(isEventInAppOn).length;
              const modState = triStateOf(events);
              const isModOpen =
                Boolean(trimmed) ||
                filter !== "all" ||
                (mod.key in openModules
                  ? openModules[mod.key]
                  : mod.key === firstModuleKey);

              const renderEventRow = (
                event: NotificationPreferenceEvent,
                showBorder: boolean,
              ) => {
                const checked = isEventInAppOn(event);
                const label = isBoards
                  ? stripBoardPrefix(event.event_label)
                  : event.event_label;
                return (
                  <View
                    key={event.event_key}
                    className={cn(
                      "flex-row items-center gap-3 px-4 py-3",
                      showBorder && "border-t border-border/55",
                    )}
                  >
                    <Text
                      numberOfLines={2}
                      className={cn(
                        "flex-1 text-sm font-medium",
                        checked ? "text-foreground" : "text-muted-foreground",
                      )}
                    >
                      {label}
                    </Text>
                    <Switch
                      checked={checked}
                      disabled={busy}
                      accessibilityLabel={event.event_label}
                      onCheckedChange={(enabled) =>
                        flipEvents([event], enabled)
                      }
                    />
                  </View>
                );
              };

              return (
                <View
                  key={mod.key}
                  className="overflow-hidden rounded-2xl border border-border/80 bg-card shadow-xs shadow-black/5"
                >
                  {/* Module Header */}
                  <View className="flex-row items-center justify-between gap-2 px-4 py-3.5">
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => {
                        LayoutAnimation.configureNext(
                          LayoutAnimation.Presets.easeInEaseOut,
                        );
                        setOpenModules((prev) => ({
                          ...prev,
                          [mod.key]: !isModOpen,
                        }));
                      }}
                      className="flex-1 flex-row items-center gap-2"
                    >
                      <Icon
                        as={isModOpen ? ChevronDown : ChevronRight}
                        size={16}
                        className="text-muted-foreground"
                      />
                      <Text
                        numberOfLines={1}
                        className="shrink text-sm font-bold text-foreground"
                      >
                        {mod.label}
                      </Text>
                    </Pressable>

                    <View className="flex-row items-center gap-2.5">
                      <View className="overflow-hidden rounded-[999px] bg-muted px-2 py-0.5">
                        <Text className="text-micro font-bold text-muted-foreground">
                          {enabledCount}/{events.length}
                        </Text>
                      </View>
                      <Switch
                        checked={modState === "on"}
                        disabled={busy}
                        accessibilityLabel={`${mod.label} notifications`}
                        onCheckedChange={(enabled) =>
                          flipEvents(events, enabled)
                        }
                      />
                    </View>
                  </View>

                  {isModOpen ? (
                    <View className="border-t border-border/60">
                      {hoistedGroup?.events.map((event, idx) =>
                        renderEventRow(event, idx > 0),
                      )}

                      {visibleGroups.map((group, groupIdx) => {
                        const groupKey = `${mod.key}:${group.key}`;
                        const groupEnabledCount =
                          group.events.filter(isEventInAppOn).length;
                        const groupState = triStateOf(group.events);
                        const isGroupOpen =
                          Boolean(trimmed) ||
                          filter !== "all" ||
                          (groupKey in openGroups
                            ? openGroups[groupKey]
                            : false);

                        return (
                          <View
                            key={groupKey}
                            className={cn(
                              (groupIdx > 0 ||
                                (hoistedGroup?.events.length ?? 0) > 0) &&
                                "border-t border-border/60",
                            )}
                          >
                            <View className="flex-row items-center justify-between gap-2 bg-muted/35 px-4 py-3">
                              <Pressable
                                accessibilityRole="button"
                                onPress={() => {
                                  LayoutAnimation.configureNext(
                                    LayoutAnimation.Presets.easeInEaseOut,
                                  );
                                  setOpenGroups((prev) => ({
                                    ...prev,
                                    [groupKey]: !isGroupOpen,
                                  }));
                                }}
                                className="flex-1 flex-row items-center gap-2"
                              >
                                <Icon
                                  as={isGroupOpen ? ChevronDown : ChevronRight}
                                  size={15}
                                  className="text-muted-foreground"
                                />
                                <Text
                                  numberOfLines={1}
                                  className="shrink text-sm font-semibold text-foreground"
                                >
                                  {group.label}
                                </Text>
                              </Pressable>

                              <View className="flex-row items-center gap-2.5">
                                <View className="overflow-hidden rounded-[999px] bg-card px-2 py-0.5">
                                  <Text className="text-micro font-bold text-muted-foreground">
                                    {groupEnabledCount}/{group.events.length}
                                  </Text>
                                </View>
                                <Switch
                                  checked={groupState === "on"}
                                  disabled={busy}
                                  accessibilityLabel={`${group.label} notifications`}
                                  onCheckedChange={(enabled) =>
                                    flipEvents(group.events, enabled)
                                  }
                                />
                              </View>
                            </View>

                            {isGroupOpen
                              ? group.events.map((event) =>
                                  renderEventRow(event, true),
                                )
                              : null}
                          </View>
                        );
                      })}
                    </View>
                  ) : null}
                </View>
              );
            })}
          </View>

          {!query.isLoading &&
          !query.isError &&
          filteredModules.length === 0 ? (
            <EmptyState
              icon={Bell}
              title="No matching preferences"
              description={
                trimmed
                  ? `No notification events matching "${search.trim()}".`
                  : filter !== "all"
                    ? "No notification events in this filter."
                    : "No notification preferences available."
              }
            />
          ) : null}
        </ScrollView>
      </View>
    </FeatureScreen>
  );
}
