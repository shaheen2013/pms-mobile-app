import {
  Bell,
  Check,
  ChevronDown,
  ChevronRight,
  Search,
  X,
} from "lucide-react-native";
import { useMemo, useState } from "react";
import { Pressable, View } from "react-native";
import { FeatureScreen } from "@/components/layout/feature-screen";
import { Page } from "@/components/layout/page";
import { ApiFeedback } from "@/components/ui/api-feedback";
import { Card } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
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
  const totalEnabled = allEvents.filter(isEventInAppOn).length;
  const allState = triStateOf(allEvents);
  const busy = save.isPending;

  function flipEvents(events: NotificationPreferenceEvent[], on: boolean) {
    if (!events.length) return;
    save.mutate(events.map((ev) => buildChannelSaveInput(ev, "websocket", on)));
  }

  function flipChannel(channelKey: string) {
    if (!allEvents.length) return;
    // Match the chip's active state (`activeCount > 0`): tapping an active chip turns it off cleanly.
    const anyOn = allEvents.some((ev) => isEventChannelOn(ev, channelKey));
    save.mutate(
      allEvents.map((ev) => buildChannelSaveInput(ev, channelKey, !anyOn)),
    );
  }

  const filterTabs: { key: PrefFilter; label: string }[] = [
    { key: "all", label: "All" },
    { key: "on", label: "Enabled" },
    { key: "off", label: "Disabled" },
  ];

  return (
    <FeatureScreen
      title="Notification preferences"
      subtitle="Choose which updates you receive"
    >
      <Page>
        <ApiFeedback
          error={query.error ?? save.error}
          loading={query.isLoading}
          skeletonVariant="cards"
          onRetry={() => void query.refetch()}
        />

        {/* Hero Master Card */}
        {allEvents.length > 0 ? (
          <Card className="gap-3 rounded-2xl border-pastel-info-border bg-pastel-info/35 p-4 shadow-none">
            <View className="flex-row items-center justify-between gap-3">
              <View className="flex-1 flex-row items-center gap-3">
                <View className="size-10 items-center justify-center rounded-xl bg-brand-navy">
                  <Icon as={Bell} size={18} className="text-white" />
                </View>
                <View className="flex-1 gap-0.5">
                  <Text className="text-sm font-bold text-foreground">
                    Notifications
                  </Text>
                  <Text className="text-xs text-muted-foreground">
                    {allState === "off" ? "Off" : "On"} · {totalEnabled} of{" "}
                    {allEvents.length} events
                  </Text>
                </View>
              </View>
              <Switch
                checked={allState !== "off"}
                disabled={busy}
                accessibilityLabel="All in-app notifications"
                onCheckedChange={(enabled) => flipEvents(allEvents, enabled)}
              />
            </View>
          </Card>
        ) : null}

        {/* Deliver by Channel Chips */}
        {allEvents.length > 0 ? (
          <View className="gap-2">
            <Text className="text-xs font-medium text-muted-foreground">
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
                      "flex-row items-center gap-1.5 rounded-full px-3.5 py-2",
                      active
                        ? "bg-brand-navy"
                        : "border border-border/80 bg-card",
                      busy && "opacity-60",
                    )}
                  >
                    {active ? (
                      <Icon as={Check} size={13} className="text-white" />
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
        ) : null}

        {/* Segmented Filter Tabs */}
        {allEvents.length > 0 ? (
          <View className="flex-row rounded-2xl border border-border/70 bg-secondary/70 p-1">
            {filterTabs.map((item) => {
              const active = filter === item.key;
              return (
                <Pressable
                  key={item.key}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: active }}
                  onPress={() => setFilter(item.key)}
                  className={cn(
                    "flex-1 items-center justify-center rounded-xl py-2",
                    active && "bg-brand-navy",
                  )}
                >
                  <Text
                    className={cn(
                      "text-xs font-semibold",
                      active ? "text-white" : "text-muted-foreground",
                    )}
                  >
                    {item.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        ) : null}

        {/* Search */}
        <View className="flex-row items-center rounded-xl border border-border/80 bg-card px-3">
          <Icon as={Search} size={16} className="text-muted-foreground" />
          <Input
            accessibilityLabel="Search notification preferences"
            placeholder="Search notification settings..."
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
                    onCheckedChange={(enabled) => flipEvents([event], enabled)}
                  />
                </View>
              );
            };

            return (
              <Card
                key={mod.key}
                className="gap-0 overflow-hidden rounded-2xl border-border/80 bg-card py-0 shadow-none"
              >
                {/* Module Header */}
                <View className="flex-row items-center justify-between gap-2 px-4 py-3.5">
                  <Pressable
                    accessibilityRole="button"
                    onPress={() =>
                      setOpenModules((prev) => ({
                        ...prev,
                        [mod.key]: !isModOpen,
                      }))
                    }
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
                    <Text className="text-xs font-medium text-muted-foreground">
                      {enabledCount} of {events.length}
                    </Text>
                    <Switch
                      checked={modState === "on"}
                      disabled={busy}
                      accessibilityLabel={`${mod.label} notifications`}
                      onCheckedChange={(enabled) => flipEvents(events, enabled)}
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
                          <View className="flex-row items-center justify-between gap-2 bg-muted/25 px-4 py-3">
                            <Pressable
                              accessibilityRole="button"
                              onPress={() =>
                                setOpenGroups((prev) => ({
                                  ...prev,
                                  [groupKey]: !isGroupOpen,
                                }))
                              }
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
                              <Text className="text-xs font-medium text-muted-foreground">
                                {groupEnabledCount} of {group.events.length}
                              </Text>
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
              </Card>
            );
          })}
        </View>

        {!query.isLoading &&
        !query.isError &&
        filteredModules.length === 0 ? (
          <ApiFeedback
            empty={
              trimmed
                ? `No notification events matching "${search.trim()}".`
                : filter !== "all"
                  ? "No notification events in this filter."
                  : "No notification preferences available."
            }
          />
        ) : null}
      </Page>
    </FeatureScreen>
  );
}
