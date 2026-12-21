import {
  Ban,
  Bell,
  BookOpen,
  Box,
  CalendarClock,
  ChevronDown,
  ChevronUp,
  KeyRound,
  Library,
  Search,
  SquareKanban,
  X,
  type LucideIcon,
} from "lucide-react-native";
import { useMemo, useState } from "react";
import { Pressable, View } from "react-native";
import { FeatureScreen } from "@/components/layout/feature-screen";
import { Page } from "@/components/layout/page";
import { ApiFeedback } from "@/components/ui/api-feedback";
import { Badge } from "@/components/ui/badge";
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

const MODULE_ICONS: Record<string, LucideIcon> = {
  boards: SquareKanban,
  products: Box,
  knowledgebase: Library,
  blockers: Ban,
  meetings: CalendarClock,
  guidance: BookOpen,
  credentials: KeyRound,
};

function moduleIconOf(key: string): LucideIcon {
  return MODULE_ICONS[key] ?? Bell;
}

/** Builds POST /pms/notification-preferences/ payload while preserving other channels (e.g. email). */
function buildSaveInput(
  event: NotificationPreferenceEvent,
  on: boolean,
): SaveNotificationPreferenceInput {
  const channels = new Set<string>(event.channels ?? []);
  if (!event.is_enabled) {
    channels.delete("websocket");
    channels.delete("webpush");
  }
  if (on) channels.add("websocket");
  else channels.delete("websocket");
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

function MixedPill() {
  return (
    <Badge
      variant="secondary"
      className="border border-pastel-warning-border bg-pastel-warning px-1.5 py-0.5"
    >
      <Text className="text-micro font-semibold text-warning">Some</Text>
    </Badge>
  );
}

export default function NotificationPreferencesScreen() {
  const query = useNotificationPreferenceModules();
  const save = useSaveNotificationPreferences();
  const [search, setSearch] = useState("");
  const [openModules, setOpenModules] = useState<Record<string, boolean>>({});
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({});

  const modules = useMemo(() => query.data?.modules ?? [], [query.data]);
  const allEvents = useMemo(
    () => modules.flatMap((mod) => moduleEvents(mod)),
    [modules],
  );
  const trimmed = search.trim().toLowerCase();

  const filteredModules = useMemo(() => {
    if (!trimmed) return modules;
    return modules
      .map((mod) => {
        const modMatches = mod.label.toLowerCase().includes(trimmed);
        if (modMatches) return mod;
        const groups = mod.groups
          .map((group) => {
            const groupMatches = group.label.toLowerCase().includes(trimmed);
            if (groupMatches) return group;
            const events = group.events.filter((ev) =>
              ev.event_label.toLowerCase().includes(trimmed),
            );
            return events.length > 0 ? { ...group, events } : null;
          })
          .filter((group): group is NonNullable<typeof group> => group !== null);
        return groups.length > 0 ? { ...mod, groups } : null;
      })
      .filter((mod): mod is NonNullable<typeof mod> => mod !== null);
  }, [modules, trimmed]);

  const firstModuleKey = filteredModules[0]?.key;
  const totalEnabled = allEvents.filter(isEventInAppOn).length;
  const allState = triStateOf(allEvents);
  const busy = save.isPending;

  function flipEvents(events: NotificationPreferenceEvent[], on: boolean) {
    if (!events.length) return;
    save.mutate(events.map((ev) => buildSaveInput(ev, on)));
  }

  return (
    <FeatureScreen
      title="Notification preferences"
      subtitle="Choose which in-app updates you receive"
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
          error={query.error ?? save.error}
          loading={query.isLoading}
          skeletonVariant="cards"
          onRetry={() => void query.refetch()}
        />

        {allEvents.length > 0 && !trimmed ? (
          <Card className="flex-row items-center justify-between gap-3 rounded-2xl border-pastel-info-border bg-pastel-info/35 p-4 shadow-none">
            <View className="flex-1 flex-row items-center gap-3">
              <View className="size-10 items-center justify-center rounded-xl bg-brand-navy">
                <Icon as={Bell} size={18} className="text-white" />
              </View>
              <View className="flex-1 gap-0.5">
                <View className="flex-row items-center gap-2">
                  <Text className="text-sm font-bold text-foreground">
                    In-app notifications
                  </Text>
                  {allState === "mixed" ? <MixedPill /> : null}
                </View>
                <Text className="text-xs text-muted-foreground">
                  {totalEnabled} of {allEvents.length} events on
                </Text>
              </View>
            </View>
            <Switch
              checked={allState === "on"}
              disabled={busy}
              accessibilityLabel="All in-app notifications"
              onCheckedChange={(enabled) => flipEvents(allEvents, enabled)}
            />
          </Card>
        ) : null}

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
            (mod.key in openModules
              ? openModules[mod.key]
              : mod.key === firstModuleKey);
          const ModIcon = moduleIconOf(mod.key);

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
                  showBorder && "border-t border-border/60",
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
              className="gap-0 overflow-hidden rounded-2xl border-border/70 py-0 shadow-none"
            >
              <View className="flex-row items-center justify-between gap-2 bg-secondary/40 px-4 py-3">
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
                    as={isModOpen ? ChevronUp : ChevronDown}
                    size={16}
                    className="text-muted-foreground"
                  />
                  <Icon
                    as={ModIcon}
                    size={15}
                    className="text-muted-foreground"
                  />
                  <Text
                    numberOfLines={1}
                    className="shrink text-sm font-bold text-foreground"
                  >
                    {mod.label}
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
                          ? "text-primary"
                          : "text-muted-foreground",
                      )}
                    >
                      {enabledCount}/{events.length}
                    </Text>
                  </Badge>
                  {modState === "mixed" ? <MixedPill /> : null}
                </Pressable>

                <Switch
                  checked={modState === "on"}
                  disabled={busy}
                  accessibilityLabel={`${mod.label} notifications`}
                  onCheckedChange={(enabled) => flipEvents(events, enabled)}
                />
              </View>

              {isModOpen ? (
                <View>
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
                      (groupKey in openGroups ? openGroups[groupKey] : true);

                    return (
                      <View
                        key={groupKey}
                        className={cn(
                          (groupIdx > 0 ||
                            (hoistedGroup?.events.length ?? 0) > 0) &&
                            "border-t border-border/70",
                        )}
                      >
                        <View className="flex-row items-center justify-between gap-2 bg-muted/35 px-4 py-2.5">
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
                              as={isGroupOpen ? ChevronUp : ChevronDown}
                              size={14}
                              className="text-muted-foreground"
                            />
                            <Text
                              numberOfLines={1}
                              className="shrink text-xs font-semibold text-foreground"
                            >
                              {group.label}
                            </Text>
                            <Text className="text-micro text-muted-foreground">
                              {groupEnabledCount}/{group.events.length}
                            </Text>
                            {groupState === "mixed" ? <MixedPill /> : null}
                          </Pressable>

                          <Switch
                            checked={groupState === "on"}
                            disabled={busy}
                            accessibilityLabel={`${group.label} notifications`}
                            onCheckedChange={(enabled) =>
                              flipEvents(group.events, enabled)
                            }
                          />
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

        {!query.isLoading &&
        !query.isError &&
        filteredModules.length === 0 ? (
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
