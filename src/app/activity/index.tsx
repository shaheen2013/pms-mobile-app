import { useLocalSearchParams } from "expo-router";
import {
  Check,
  ChevronDown,
  Filter,
  RotateCcw,
  Search,
  Users,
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
import { ActivityGroupList } from "@/components/ui/activity-groups";
import { ApiFeedback, LoadMore } from "@/components/ui/api-feedback";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  SheetScrollView,
} from "@/components/ui/dialog";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { Text } from "@/components/ui/text";
import { BoardAvatars } from "@/features/boards/board-ui";
import { useUnitActivityLogs } from "@/lib/api/hooks/use-workspace-tools";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/store/use-auth-store";

type ActivityFilterSheet = null | "member" | "type";

function formatActionLabel(raw: string): string {
  const cleaned = raw.replace(/[_-]+/g, " ").trim();
  if (!cleaned) return "Activity";
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
}

export default function UnitActivityScreen() {
  const { projectId } = useLocalSearchParams<{ projectId?: string }>();
  const unitId = Number(useAuthStore((s) => s.selectedWorkspace.id));
  const parsedProjectId = projectId ? Number(projectId) : undefined;
  const scopeKey = `${unitId}:${parsedProjectId ?? ""}`;
  const insets = useSafeAreaInsets();

  const [search, setSearch] = useState("");
  const [sheet, setSheet] = useState<ActivityFilterSheet>(null);
  const [memberQuery, setMemberQuery] = useState("");
  const [actorFilter, setActorFilter] = useState<{
    scope: string;
    value?: string;
  }>({ scope: scopeKey });
  const [actionFilter, setActionFilter] = useState<{
    scope: string;
    value?: string;
  }>({ scope: scopeKey });

  const actor = actorFilter.scope === scopeKey ? actorFilter.value : undefined;
  const action =
    actionFilter.scope === scopeKey ? actionFilter.value : undefined;
  const setActor = (value?: string) =>
    setActorFilter({ scope: scopeKey, value });
  const setAction = (value?: string) =>
    setActionFilter({ scope: scopeKey, value });

  const activity = useUnitActivityLogs(unitId, parsedProjectId);

  const items = useMemo(
    () =>
      (activity.data?.pages.flatMap((page) => page.results) ?? []).map(
        (log) => {
          const rawLog = log as typeof log & {
            target?: string | { title?: string; name?: string } | null;
            object_repr?: string | null;
          };
          const targetTitle =
            typeof rawLog.target === "string"
              ? rawLog.target
              : rawLog.target?.title ||
                rawLog.target?.name ||
                rawLog.object_repr ||
                "";
          const baseText = log.display_text.replace(/\*\*/g, "").trim();
          const fullText =
            targetTitle &&
            !baseText.toLowerCase().includes(targetTitle.toLowerCase())
              ? `${baseText} · ${targetTitle}`
              : baseText;

          return {
            id: log.id,
            action: log.action,
            description: fullText,
            created_at: log.created_at ?? "",
            user: log.actor_detail
              ? {
                  id: log.actor_detail.id,
                  full_name: log.actor_detail.name,
                  image: log.actor_detail.image ?? null,
                }
              : null,
          };
        },
      ),
    [activity.data],
  );

  const uniqueMembers = useMemo(() => {
    const map = new Map<
      string,
      { id: number; name: string; image: string | null }
    >();
    for (const item of items) {
      if (!item.user?.full_name) continue;
      if (!map.has(item.user.full_name)) {
        map.set(item.user.full_name, {
          id: item.user.id,
          name: item.user.full_name,
          image: item.user.image ?? null,
        });
      }
    }
    return [...map.values()];
  }, [items]);

  const uniqueActions = useMemo(
    () => [...new Set(items.map((item) => item.action).filter(Boolean))],
    [items],
  );

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (actor && item.user?.full_name !== actor) return false;
      if (action && item.action !== action) return false;
      if (
        q &&
        !`${item.user?.full_name ?? ""} ${item.description} ${item.action}`
          .toLowerCase()
          .includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [items, actor, action, search]);

  const hasActiveFilters = Boolean(actor || action || search.trim());

  const filteredMembersList = useMemo(() => {
    const q = memberQuery.trim().toLowerCase();
    if (!q) return uniqueMembers;
    return uniqueMembers.filter((m) => m.name.toLowerCase().includes(q));
  }, [uniqueMembers, memberQuery]);

  return (
    <FeatureScreen
      title="Activity Logs"
      subtitle={
        parsedProjectId
          ? "Recent project activity"
          : "Workspace activity by team member"
      }
    >
      <ScrollView
        className="flex-1 bg-background"
        contentContainerClassName="gap-3.5 px-4 pt-4"
        contentContainerStyle={{
          paddingBottom: Math.max(insets.bottom, 16) + 28,
        }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={activity.isRefetching}
            onRefresh={() => void activity.refetch()}
          />
        }
      >
        {/* Search Input with Clear Button */}
        <View className="h-11 flex-row items-center gap-2 rounded-2xl border border-border/80 bg-card px-3.5">
          <Icon as={Search} size={15} className="text-muted-foreground" />
          <Input
            accessibilityLabel="Search activity logs"
            placeholder="Search member, task, or activity..."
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

        {/* Bottom-Sheet Filter Pills Row */}
        <View className="flex-row flex-wrap items-center gap-2">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Filter activity by member"
            onPress={() => {
              setMemberQuery("");
              setSheet("member");
            }}
            className={cn(
              "h-9 flex-row items-center gap-1.5 rounded-full border px-3.5",
              actor
                ? "border-brand-navy bg-brand-navy"
                : "border-border/80 bg-card",
            )}
          >
            <Icon
              as={Users}
              size={13}
              className={actor ? "text-white" : "text-muted-foreground"}
            />
            <Text
              numberOfLines={1}
              className={cn(
                "max-w-36 text-xs font-semibold",
                actor ? "text-white" : "text-foreground",
              )}
            >
              {actor ?? "Everyone"}
            </Text>
            <Icon
              as={ChevronDown}
              size={13}
              className={actor ? "text-white" : "text-muted-foreground"}
            />
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Filter activity by type"
            onPress={() => setSheet("type")}
            className={cn(
              "h-9 flex-row items-center gap-1.5 rounded-full border px-3.5",
              action
                ? "border-brand-navy bg-brand-navy"
                : "border-border/80 bg-card",
            )}
          >
            <Icon
              as={Filter}
              size={12}
              className={action ? "text-white" : "text-muted-foreground"}
            />
            <Text
              numberOfLines={1}
              className={cn(
                "max-w-36 text-xs font-semibold",
                action ? "text-white" : "text-foreground",
              )}
            >
              {action ? formatActionLabel(action) : "All types"}
            </Text>
            <Icon
              as={ChevronDown}
              size={13}
              className={action ? "text-white" : "text-muted-foreground"}
            />
          </Pressable>

          {hasActiveFilters ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Reset activity filters"
              onPress={() => {
                LayoutAnimation.configureNext(
                  LayoutAnimation.Presets.easeInEaseOut,
                );
                setActor(undefined);
                setAction(undefined);
                setSearch("");
              }}
              className="h-9 flex-row items-center gap-1 rounded-full bg-pastel-info px-3"
            >
              <Icon as={RotateCcw} size={12} className="text-primary" />
              <Text className="text-xs font-bold text-primary">Reset</Text>
            </Pressable>
          ) : null}
        </View>

        <ApiFeedback
          error={activity.error}
          loading={activity.isLoading}
          skeletonVariant="compact"
        />

        <ActivityGroupList
          items={filteredItems}
          emptyText={
            hasActiveFilters
              ? "No activity matches your current filters."
              : "No workspace activity recorded yet."
          }
          showEmpty={!activity.isLoading && !activity.isError}
        />

        <LoadMore {...activity} />
      </ScrollView>

      {/* Bottom Sheet 1: Filter by Team Member */}
      <Dialog
        open={sheet === "member"}
        onOpenChange={(open) => {
          if (!open) setSheet(null);
        }}
      >
        <DialogContent variant="sheet" className="gap-3 px-5 pt-3">
          <View className="mx-auto h-1 w-10 rounded-full bg-border" />
          <DialogHeader className="border-b border-border/70 pb-3 pr-10 text-left">
            <DialogTitle className="text-lg font-bold tracking-tight text-foreground">
              Filter by member
            </DialogTitle>
            <Text className="text-xs text-muted-foreground">
              Show activity from a specific team member
            </Text>
          </DialogHeader>

          {uniqueMembers.length > 5 ? (
            <View className="h-10 flex-row items-center gap-2 rounded-xl border border-border/80 bg-background px-3">
              <Icon as={Search} size={14} className="text-muted-foreground" />
              <Input
                value={memberQuery}
                onChangeText={setMemberQuery}
                placeholder="Search members..."
                className="h-full flex-1 border-0 bg-transparent px-0 py-0 text-sm shadow-none sm:h-full"
              />
            </View>
          ) : null}

          <SheetScrollView
            showsVerticalScrollIndicator={false}
            contentContainerClassName="gap-1.5 pb-2"
          >
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected: !actor }}
              onPress={() => {
                setActor(undefined);
                setSheet(null);
              }}
              className={cn(
                "flex-row items-center justify-between rounded-2xl border px-3.5 py-3 active:bg-secondary/40",
                !actor
                  ? "border-primary/45 bg-pastel-info/45"
                  : "border-border/75 bg-card",
              )}
            >
              <Text
                className={cn(
                  "text-sm",
                  !actor
                    ? "font-bold text-primary"
                    : "font-semibold text-foreground",
                )}
              >
                Everyone
              </Text>
              {!actor ? (
                <View className="size-6 items-center justify-center rounded-full bg-pastel-info">
                  <Icon as={Check} size={13} className="text-primary" />
                </View>
              ) : null}
            </Pressable>

            {filteredMembersList.map((member) => {
              const selected = actor === member.name;
              return (
                <Pressable
                  key={member.name}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  onPress={() => {
                    setActor(member.name);
                    setSheet(null);
                  }}
                  className={cn(
                    "flex-row items-center justify-between gap-2.5 rounded-2xl border px-3.5 py-2.5 active:bg-secondary/40",
                    selected
                      ? "border-primary/45 bg-pastel-info/45"
                      : "border-border/75 bg-card",
                  )}
                >
                  <View className="min-w-0 flex-1 flex-row items-center gap-2.5">
                    <BoardAvatars people={[member]} max={1} />
                    <Text
                      numberOfLines={1}
                      className={cn(
                        "flex-1 text-sm",
                        selected
                          ? "font-bold text-primary"
                          : "font-semibold text-foreground",
                      )}
                    >
                      {member.name}
                    </Text>
                  </View>
                  {selected ? (
                    <View className="size-6 items-center justify-center rounded-full bg-pastel-info">
                      <Icon as={Check} size={13} className="text-primary" />
                    </View>
                  ) : null}
                </Pressable>
              );
            })}
          </SheetScrollView>
        </DialogContent>
      </Dialog>

      {/* Bottom Sheet 2: Filter by Activity Type */}
      <Dialog
        open={sheet === "type"}
        onOpenChange={(open) => {
          if (!open) setSheet(null);
        }}
      >
        <DialogContent variant="sheet" className="gap-3 px-5 pt-3">
          <View className="mx-auto h-1 w-10 rounded-full bg-border" />
          <DialogHeader className="border-b border-border/70 pb-3 pr-10 text-left">
            <DialogTitle className="text-lg font-bold tracking-tight text-foreground">
              Activity type
            </DialogTitle>
            <Text className="text-xs text-muted-foreground">
              Filter logs by event category
            </Text>
          </DialogHeader>

          <SheetScrollView
            showsVerticalScrollIndicator={false}
            contentContainerClassName="gap-1.5 pb-2"
          >
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected: !action }}
              onPress={() => {
                setAction(undefined);
                setSheet(null);
              }}
              className={cn(
                "flex-row items-center justify-between rounded-2xl border px-3.5 py-3 active:bg-secondary/40",
                !action
                  ? "border-primary/45 bg-pastel-info/45"
                  : "border-border/75 bg-card",
              )}
            >
              <Text
                className={cn(
                  "text-sm",
                  !action
                    ? "font-bold text-primary"
                    : "font-semibold text-foreground",
                )}
              >
                All types
              </Text>
              {!action ? (
                <View className="size-6 items-center justify-center rounded-full bg-pastel-info">
                  <Icon as={Check} size={13} className="text-primary" />
                </View>
              ) : null}
            </Pressable>

            {uniqueActions.map((typeKey) => {
              const selected = action === typeKey;
              return (
                <Pressable
                  key={typeKey}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  onPress={() => {
                    setAction(typeKey);
                    setSheet(null);
                  }}
                  className={cn(
                    "flex-row items-center justify-between rounded-2xl border px-3.5 py-3 active:bg-secondary/40",
                    selected
                      ? "border-primary/45 bg-pastel-info/45"
                      : "border-border/75 bg-card",
                  )}
                >
                  <Text
                    className={cn(
                      "text-sm",
                      selected
                        ? "font-bold text-primary"
                        : "font-semibold text-foreground",
                    )}
                  >
                    {formatActionLabel(typeKey)}
                  </Text>
                  {selected ? (
                    <View className="size-6 items-center justify-center rounded-full bg-pastel-info">
                      <Icon as={Check} size={13} className="text-primary" />
                    </View>
                  ) : null}
                </Pressable>
              );
            })}
          </SheetScrollView>
        </DialogContent>
      </Dialog>
    </FeatureScreen>
  );
}
