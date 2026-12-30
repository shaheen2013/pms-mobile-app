import { router } from "expo-router";
import {
  AlertCircle,
  Globe,
  Hash,
  Lock,
  Pin,
  Plus,
  Search,
  Star,
  Users,
  X,
} from "lucide-react-native";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Animated,
  Easing,
  FlatList,
  Pressable,
  RefreshControl,
  ScrollView,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ApiFeedback } from "@/components/ui/api-feedback";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  SheetScrollView,
  useDialogSheetMetrics,
  useSheetScroll,
} from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from "@/components/ui/select";
import { Text } from "@/components/ui/text";
import { getApiErrorMessage } from "@/lib/api/config";
import { useBusinessUnitProjects } from "@/lib/api/hooks/use-business-units";
import {
  useChannelActions,
  useChannelMembers,
  useChannels,
} from "@/lib/api/hooks/use-communication";
import {
  useFavorites,
  useToggleFavorite,
} from "@/lib/api/hooks/use-search-favorites";
import type { Channel, ChannelMember } from "@/lib/api/types/communication";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/store/use-auth-store";

type ChannelFilter = "all" | "saved" | "public" | "private";

interface ToastState {
  id: number;
  title: string;
  tone: "saved" | "removed" | "error";
}

function getChannelPreview(channel: Channel): {
  subtitle: string | null;
  timeText: string | null;
} {
  const raw = channel as Channel & {
    last_message?: {
      body?: string;
      text?: string;
      sender_name?: string;
      sender?: { full_name?: string; name?: string };
      created_at?: string;
    } | null;
    last_message_at?: string | null;
    updated_at?: string | null;
  };

  const msg = raw.last_message;
  const body = (msg?.body ?? msg?.text ?? "").trim();
  const sender =
    msg?.sender_name?.trim() ||
    msg?.sender?.full_name?.trim() ||
    msg?.sender?.name?.trim() ||
    "";

  const cleanDesc =
    channel.description?.trim() &&
    channel.description.trim().toLowerCase() !==
      (channel.name ?? "").trim().toLowerCase()
      ? channel.description.trim()
      : null;

  const subtitle = body
    ? sender
      ? `${sender}: ${body}`
      : body
    : cleanDesc;

  const iso = msg?.created_at ?? raw.last_message_at ?? raw.updated_at;
  if (!iso) return { subtitle, timeText: null };

  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return { subtitle, timeText: null };

  const diffMin = Math.max(1, Math.floor((Date.now() - ms) / 60_000));
  if (diffMin < 60) return { subtitle, timeText: `${diffMin}m ago` };
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return { subtitle, timeText: `${diffHr}h ago` };
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return { subtitle, timeText: `${diffDay}d ago` };

  return {
    subtitle,
    timeText: new Date(ms).toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
    }),
  };
}

export function ChannelList({
  selectedProjectId,
  onSelectProjectId,
}: {
  selectedProjectId?: number;
  onSelectProjectId?: (id: number) => void;
} = {}) {
  const insets = useSafeAreaInsets();
  const unitId = Number(useAuthStore((s) => s.selectedWorkspace.id));
  const projects = useBusinessUnitProjects(unitId);
  const [localProjectId, setLocalProjectId] = useState<number>();
  const resolvedProjectId = selectedProjectId ?? localProjectId;

  const setProjectId = (id: number) => {
    setLocalProjectId(id);
    onSelectProjectId?.(id);
  };

  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<ChannelFilter>("all");
  const project =
    projects.data?.find((p) => p.id === resolvedProjectId) ??
    projects.data?.find((p) => p.active) ??
    projects.data?.[0];
  const channels = useChannels(project?.id);
  const favoritesQuery = useFavorites("", Boolean(unitId));
  const toggleFav = useToggleFavorite();
  const actions = useChannelActions(project?.id ?? 0);
  const general = channels.data?.find((c) => c.is_default);
  const candidates = useChannelMembers(project?.id ?? 0, general?.id ?? 0);

  const [starredOverrides, setStarredOverrides] = useState<
    Record<number, boolean>
  >({});
  const [pendingIds, setPendingIds] = useState<Record<number, boolean>>({});
  const [toast, setToast] = useState<ToastState | null>(null);
  const [toastAnim] = useState(() => new Animated.Value(0));
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback(
    (next: Omit<ToastState, "id">) => {
      if (toastTimerRef.current) {
        clearTimeout(toastTimerRef.current);
      }
      setToast({ ...next, id: Date.now() });
      toastAnim.setValue(0);
      Animated.timing(toastAnim, {
        toValue: 1,
        duration: 180,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }).start();

      toastTimerRef.current = setTimeout(() => {
        Animated.timing(toastAnim, {
          toValue: 0,
          duration: 160,
          easing: Easing.in(Easing.cubic),
          useNativeDriver: true,
        }).start(({ finished }) => {
          if (finished) setToast(null);
        });
      }, 2000);
    },
    [toastAnim],
  );

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [visibility, setVisibility] = useState<"public" | "private">("public");
  const [members, setMembers] = useState<number[]>([]);
  const [memberSearch, setMemberSearch] = useState("");
  const [error, setError] = useState<string>();

  const starredChannelIds = useMemo(() => {
    const ids = new Set<number>();
    const favs = favoritesQuery.data?.pages.flatMap((p) => p.results) ?? [];
    for (const f of favs) {
      const kind = (f.content_type.split(".").pop() ?? "").toLowerCase();
      if (kind.includes("channel")) {
        ids.add(f.channel_id ?? f.target_id);
      }
    }
    return ids;
  }, [favoritesQuery.data]);

  const isChannelStarred = useCallback(
    (c: Channel) => {
      if (Object.prototype.hasOwnProperty.call(starredOverrides, c.id)) {
        return starredOverrides[c.id];
      }
      return Boolean(c.is_favorite) || starredChannelIds.has(c.id);
    },
    [starredChannelIds, starredOverrides],
  );

  const handleToggleStar = useCallback(
    (channel: Channel) => {
      if (pendingIds[channel.id]) return;
      const currentlyStarred = isChannelStarred(channel);
      const nextStarred = !currentlyStarred;

      setStarredOverrides((prev) => ({
        ...prev,
        [channel.id]: nextStarred,
      }));
      setPendingIds((prev) => ({ ...prev, [channel.id]: true }));

      toggleFav.mutate(
        {
          content_type: "communication.channel",
          target_id: channel.id,
          name: channel.name,
        },
        {
          onSuccess: async (res) => {
            const confirmed =
              typeof res?.is_favorite === "boolean"
                ? res.is_favorite
                : nextStarred;
            setStarredOverrides((prev) => ({
              ...prev,
              [channel.id]: confirmed,
            }));
            showToast({
              title: confirmed
                ? `Saved #${channel.name} to favorites`
                : `Removed #${channel.name} from favorites`,
              tone: confirmed ? "saved" : "removed",
            });
            await Promise.allSettled([
              favoritesQuery.refetch(),
              channels.refetch(),
            ]);
            setStarredOverrides((prev) => {
              const copy = { ...prev };
              delete copy[channel.id];
              return copy;
            });
          },
          onError: (err) => {
            setStarredOverrides((prev) => {
              const copy = { ...prev };
              delete copy[channel.id];
              return copy;
            });
            showToast({
              title: getApiErrorMessage(err, "Could not update saved channel"),
              tone: "error",
            });
          },
          onSettled: () => {
            setPendingIds((prev) => {
              const copy = { ...prev };
              delete copy[channel.id];
              return copy;
            });
          },
        },
      );
    },
    [
      channels,
      favoritesQuery,
      isChannelStarred,
      pendingIds,
      showToast,
      toggleFav,
    ],
  );

  const counts = useMemo(() => {
    const list = channels.data ?? [];
    let saved = 0;
    let pub = 0;
    let priv = 0;
    for (const c of list) {
      if (isChannelStarred(c)) saved += 1;
      if (c.visibility === "private") priv += 1;
      else pub += 1;
    }
    return { all: list.length, saved, public: pub, private: priv };
  }, [channels.data, isChannelStarred]);

  const filteredChannels = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = channels.data ?? [];
    return list
      .filter((c) => {
        if (filter === "saved" && !isChannelStarred(c)) return false;
        if (filter === "public" && c.visibility === "private") return false;
        if (filter === "private" && c.visibility !== "private") return false;
        if (!q) return true;
        return `${c.name} ${c.description ?? ""}`.toLowerCase().includes(q);
      })
      .sort((a, b) => {
        const unreadA = (a.unread_count ?? 0) > 0 ? 1 : 0;
        const unreadB = (b.unread_count ?? 0) > 0 ? 1 : 0;
        if (unreadB !== unreadA) return unreadB - unreadA;

        const starA = isChannelStarred(a) ? 1 : 0;
        const starB = isChannelStarred(b) ? 1 : 0;
        if (starB !== starA) return starB - starA;

        if (a.is_default !== b.is_default) return a.is_default ? -1 : 1;
        return 0;
      });
  }, [channels.data, filter, isChannelStarred, search]);

  const filteredCandidates = useMemo(() => {
    const q = memberSearch.trim().toLowerCase();
    const list = candidates.data ?? [];
    if (!q) return list;
    return list.filter((m) => m.name.toLowerCase().includes(q));
  }, [candidates.data, memberSearch]);

  function create() {
    if (!name.trim()) {
      setError("Enter a channel name.");
      return;
    }
    setError(undefined);
    actions.mutate(
      {
        kind: "create",
        input: {
          name: name.trim(),
          description: description.trim(),
          visibility,
          member_ids: visibility === "private" ? members : [],
        },
      },
      {
        onSuccess: () => {
          const createdName = name.trim();
          setOpen(false);
          setName("");
          setDescription("");
          setMembers([]);
          setMemberSearch("");
          showToast({
            title: `Created #${createdName}`,
            tone: "saved",
          });
        },
      },
    );
  }

  return (
    <View className="flex-1">
      <View className="gap-2.5 px-4 pb-2 pt-1">
        {/* Project Selector + New Channel Button */}
        <View className="flex-row items-center gap-2">
          {project ? (
            <View className="flex-1">
              <Select
                value={{ value: String(project.id), label: project.title }}
                onValueChange={(option) => {
                  if (option) {
                    setProjectId(Number(option.value));
                    setMembers([]);
                  }
                }}
              >
                <SelectTrigger
                  accessibilityLabel="Select project"
                  className="h-10 flex-row items-center justify-between rounded-full border-border/80 bg-card px-3.5 py-0 shadow-none sm:h-10"
                >
                  <View className="min-w-0 flex-1 flex-row items-center gap-1">
                    <Text className="text-xs text-muted-foreground">Project</Text>
                    <Text
                      numberOfLines={1}
                      className="flex-1 text-xs font-bold text-foreground"
                    >
                      {project.title}
                    </Text>
                  </View>
                </SelectTrigger>

                <SelectContent>
                  {projects.data?.map((p) => (
                    <SelectItem
                      key={p.id}
                      value={String(p.id)}
                      label={p.title}
                    />
                  ))}
                </SelectContent>
              </Select>
            </View>
          ) : (
            <View className="flex-1" />
          )}

          <Button
            variant="navy"
            size="sm"
            accessibilityLabel="Create channel"
            className="h-10 gap-1 rounded-full px-3.5"
            disabled={!project}
            onPress={() => {
              setError(undefined);
              setOpen(true);
            }}
          >
            <Icon as={Plus} size={14} className="text-white" />
            <Text className="text-xs font-semibold text-white">Channel</Text>
          </Button>
        </View>

        {/* Search Input */}
        <View className="h-11 flex-row items-center gap-2 rounded-2xl border border-border/80 bg-card px-3.5">
          <Icon as={Search} size={15} className="text-muted-foreground" />
          <Input
            accessibilityLabel="Search channels"
            placeholder="Search channels"
            value={search}
            onChangeText={setSearch}
            className="h-full flex-1 border-0 bg-transparent px-0 py-0 text-sm shadow-none sm:h-full"
          />
          {search.length > 0 ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Clear channel search"
              onPress={() => setSearch("")}
              className="size-6 items-center justify-center rounded-full bg-secondary"
            >
              <Icon as={X} size={12} className="text-muted-foreground" />
            </Pressable>
          ) : null}
        </View>

        {/* Filter Chips: All | Saved | Public | Private */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerClassName="flex-row items-center gap-1.5 pr-1"
        >
          {(
            [
              { key: "all" as const, label: "All", count: counts.all },
              { key: "saved" as const, label: "Saved", count: counts.saved },
              { key: "public" as const, label: "Public", count: counts.public },
              {
                key: "private" as const,
                label: "Private",
                count: counts.private,
              },
            ] as const
          ).map((item) => {
            const active = filter === item.key;
            return (
              <Pressable
                key={item.key}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                onPress={() => setFilter(item.key)}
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
                  {item.label}
                </Text>
                <View
                  className={cn(
                    "min-w-4 items-center justify-center rounded-full px-1.5 py-0.5",
                    active ? "bg-white/20" : "bg-muted",
                  )}
                >
                  <Text
                    className={cn(
                      "text-micro font-bold leading-none",
                      active ? "text-white" : "text-muted-foreground",
                    )}
                  >
                    {item.count > 99 ? "99+" : item.count}
                  </Text>
                </View>
              </Pressable>
            );
          })}
        </ScrollView>

        <ApiFeedback
          error={projects.error}
          loading={projects.isLoading}
          empty={
            !projects.isLoading && !projects.isError && !project
              ? "No projects available in this workspace."
              : undefined
          }
          onRetry={() => void projects.refetch()}
        />
      </View>

      <FlatList
        data={filteredChannels}
        keyExtractor={(c) => String(c.id)}
        contentContainerClassName="gap-2.5 px-4 pb-16 pt-1"
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={channels.isRefetching}
            onRefresh={() => {
              setStarredOverrides({});
              void channels.refetch();
              void favoritesQuery.refetch();
            }}
          />
        }
        ListHeaderComponent={
          <ApiFeedback
            error={channels.error}
            loading={channels.isLoading}
            skeletonVariant="cards"
            onRetry={() => void channels.refetch()}
          />
        }
        ListEmptyComponent={
          !channels.isLoading && !channels.isError && project ? (
            <EmptyState
              icon={Hash}
              title={
                search.trim() || filter !== "all"
                  ? "No matching channels"
                  : "No channels yet"
              }
              description={
                search.trim()
                  ? `No channels found for "${search.trim()}".`
                  : filter !== "all"
                    ? "Try switching filters or clearing your search."
                    : "Create a channel to start collaborating with your project team."
              }
            />
          ) : undefined
        }
        renderItem={({ item }) => {
          const isPrivate = item.visibility === "private";
          const hasUnread = (item.unread_count ?? 0) > 0;
          const starred = isChannelStarred(item);
          const { subtitle, timeText } = getChannelPreview(item);

          return (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Open channel ${item.name}`}
              onPress={() => {
                if (!project) return;
                router.push({
                  pathname: "/channels/[channelId]",
                  params: {
                    channelId: String(item.id),
                    projectId: String(project.id),
                    unitId: String(unitId),
                    channelName: item.name,
                    memberCount: String(item.member_count),
                    unreadCount: String(item.unread_count ?? 0),
                  },
                });
              }}
              className={cn(
                "overflow-hidden rounded-2xl border border-border/80 shadow-xs shadow-black/5 active:opacity-90",
                hasUnread ? "bg-pastel-info/35" : "bg-card",
              )}
            >
              {/* Top Band: Squircle Icon, Channel Name + Subtitle, Unread Pill & High-Contrast Star */}
              <View className="flex-row items-center gap-3 px-4 py-3.5">
                <View
                  className={cn(
                    "size-10 items-center justify-center rounded-xl",
                    isPrivate
                      ? "bg-pastel-warning"
                      : hasUnread
                        ? "bg-primary/15"
                        : "bg-pastel-info",
                  )}
                >
                  <Icon
                    as={isPrivate ? Lock : Hash}
                    size={18}
                    className={isPrivate ? "text-warning" : "text-primary"}
                  />
                </View>

                <View className="min-w-0 flex-1 gap-0.5">
                  <View className="flex-row items-center gap-1.5">
                    <Text
                      numberOfLines={1}
                      className={cn(
                        "shrink text-subhead text-foreground",
                        hasUnread ? "font-bold" : "font-medium",
                      )}
                    >
                      {item.name}
                    </Text>

                    {item.is_default ? (
                      <Icon
                        as={Pin}
                        size={12}
                        className="text-muted-foreground"
                      />
                    ) : null}
                  </View>

                  <Text
                    numberOfLines={1}
                    className={cn(
                      "text-xs",
                      subtitle && hasUnread
                        ? "font-semibold text-foreground/85"
                        : "text-muted-foreground",
                    )}
                  >
                    {subtitle ??
                      (isPrivate
                        ? "Private team channel"
                        : "Project discussion channel")}
                  </Text>
                </View>

                <View className="flex-row items-center gap-2">
                  {hasUnread ? (
                    <View className="min-w-6 items-center justify-center rounded-full bg-primary px-2 py-0.5">
                      <Text className="text-micro font-bold leading-none text-white">
                        {item.unread_count > 99 ? "99+" : item.unread_count}
                      </Text>
                    </View>
                  ) : null}

                  <Pressable
                    hitSlop={8}
                    accessibilityRole="button"
                    accessibilityLabel={
                      starred ? `Unstar ${item.name}` : `Star ${item.name}`
                    }
                    onPress={(e) => {
                      e.stopPropagation();
                      handleToggleStar(item);
                    }}
                    className={cn(
                      "size-9 items-center justify-center rounded-full border active:scale-95",
                      starred
                        ? "border-warning/45 bg-pastel-warning"
                        : "border-border/80 bg-background",
                    )}
                  >
                    <Icon
                      as={Star}
                      size={16}
                      color={starred ? "#D97706" : undefined}
                      stroke={starred ? "#D97706" : undefined}
                      fill={starred ? "#F59E0B" : "none"}
                      className={!starred ? "text-foreground/70" : undefined}
                    />
                  </Pressable>
                </View>
              </View>

              {/* Tinted Footer Strip: Members + Timestamp on Left, Visibility Badge on Right */}
              <View
                className={cn(
                  "flex-row items-center justify-between border-t px-4 py-2",
                  hasUnread
                    ? "border-border/60 bg-pastel-info/55"
                    : "border-border/50 bg-muted/35",
                )}
              >
                <View className="flex-row items-center gap-1.5">
                  <Icon
                    as={Users}
                    size={12}
                    className={
                      hasUnread ? "text-primary/80" : "text-muted-foreground"
                    }
                  />
                  <Text
                    className={cn(
                      "text-micro font-medium",
                      hasUnread ? "text-foreground/80" : "text-muted-foreground",
                    )}
                  >
                    {item.member_count}{" "}
                    {item.member_count === 1 ? "member" : "members"}
                    {timeText ? ` · ${timeText}` : ""}
                  </Text>
                </View>

                <View
                  className={cn(
                    "rounded-full px-2.5 py-0.5",
                    isPrivate ? "bg-pastel-warning" : "bg-muted",
                  )}
                >
                  <Text
                    className={cn(
                      "bg-transparent text-micro font-semibold",
                      isPrivate ? "text-warning" : "text-muted-foreground",
                    )}
                  >
                    {isPrivate ? "Private" : "Public"}
                  </Text>
                </View>
              </View>
            </Pressable>
          );
        }}
      />

      {/* Subtle Light-Card Floating Toast (Lower Bottom Position) */}
      {toast ? (
        <Animated.View
          pointerEvents="none"
          style={{
            bottom: Math.max(insets.bottom, 4) + 2,
            opacity: toastAnim,
            transform: [
              {
                translateY: toastAnim.interpolate({
                  inputRange: [0, 1],
                  outputRange: [10, 0],
                }),
              },
            ],
          }}
          className="absolute inset-x-4 z-50 items-center"
        >
          <View
            style={{
              shadowColor: "#0F172A",
              shadowOffset: { width: 0, height: 4 },
              shadowOpacity: 0.08,
              shadowRadius: 10,
              elevation: 4,
            }}
            className="flex-row items-center gap-2 rounded-full border border-border/90 bg-card px-3.5 py-2"
          >
            <View
              className={cn(
                "size-6 items-center justify-center rounded-full",
                toast.tone === "saved"
                  ? "bg-pastel-warning"
                  : toast.tone === "error"
                    ? "bg-destructive/12"
                    : "bg-secondary",
              )}
            >
              <Icon
                as={toast.tone === "error" ? AlertCircle : Star}
                size={13}
                color={toast.tone === "saved" ? "#D97706" : undefined}
                stroke={toast.tone === "saved" ? "#D97706" : undefined}
                fill={toast.tone === "saved" ? "#F59E0B" : "none"}
                className={
                  toast.tone === "error"
                    ? "text-destructive"
                    : toast.tone === "removed"
                      ? "text-muted-foreground"
                      : undefined
                }
              />
            </View>

            <Text
              numberOfLines={1}
              className="text-xs font-semibold text-foreground"
            >
              {toast.title}
            </Text>
          </View>
        </Animated.View>
      ) : null}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent variant="sheet" className="gap-3 px-5 pt-3">
          <CreateChannelSheetBody
            projectTitle={project?.title}
            name={name}
            setName={setName}
            description={description}
            setDescription={setDescription}
            visibility={visibility}
            setVisibility={setVisibility}
            members={members}
            setMembers={setMembers}
            memberSearch={memberSearch}
            setMemberSearch={setMemberSearch}
            filteredCandidates={filteredCandidates}
            error={error}
            actionsError={actions.error}
            candidatesError={candidates.error}
            pending={actions.isPending}
            onClose={() => setOpen(false)}
            onCreate={create}
          />
        </DialogContent>
      </Dialog>
    </View>
  );
}

function CreateChannelSheetBody({
  projectTitle,
  name,
  setName,
  description,
  setDescription,
  visibility,
  setVisibility,
  members,
  setMembers,
  memberSearch,
  setMemberSearch,
  filteredCandidates,
  error,
  actionsError,
  candidatesError,
  pending,
  onClose,
  onCreate,
}: {
  projectTitle?: string;
  name: string;
  setName: (v: string) => void;
  description: string;
  setDescription: (v: string) => void;
  visibility: "public" | "private";
  setVisibility: (v: "public" | "private") => void;
  members: number[];
  setMembers: React.Dispatch<React.SetStateAction<number[]>>;
  memberSearch: string;
  setMemberSearch: (v: string) => void;
  filteredCandidates: ChannelMember[];
  error?: string;
  actionsError: unknown;
  candidatesError: unknown;
  pending: boolean;
  onClose: () => void;
  onCreate: () => void;
}) {
  const { isKeyboardVisible } = useDialogSheetMetrics();
  const { onInputFocus } = useSheetScroll();

  return (
    <>
      <View className="mx-auto h-1 w-10 rounded-full bg-border" />
      <DialogHeader className="border-b border-border/70 pb-3 pr-10 text-left">
        <View className="flex-row items-center gap-3">
          <View className="size-10 items-center justify-center rounded-2xl bg-brand-navy">
            <Icon
              as={visibility === "private" ? Lock : Hash}
              size={18}
              className="text-white"
            />
          </View>
          <View className="flex-1 gap-0.5">
            <DialogTitle className="text-lg font-bold tracking-tight">
              Create channel
            </DialogTitle>
            {!isKeyboardVisible ? (
              <Text className="text-xs text-muted-foreground">
                Start a focused conversation space for{" "}
                {projectTitle ?? "your project"}
              </Text>
            ) : null}
          </View>
        </View>
      </DialogHeader>

      <SheetScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerClassName="gap-3 pb-3"
      >
        <View className="gap-2.5">
          <View className="flex-row items-center rounded-xl border border-border/80 bg-background px-3">
            <Icon
              as={visibility === "private" ? Lock : Hash}
              size={15}
              className="text-muted-foreground"
            />
            <Input
              maxLength={80}
              accessibilityLabel="Channel name"
              value={name}
              onChangeText={setName}
              onFocus={onInputFocus}
              placeholder="Channel name (e.g. design-review)"
              className="h-11 flex-1 border-0 bg-transparent px-2 shadow-none"
            />
          </View>

          <Input
            maxLength={255}
            accessibilityLabel="Channel description"
            value={description}
            onChangeText={setDescription}
            onFocus={onInputFocus}
            placeholder="What is this channel about? (optional)"
            className="h-11 rounded-xl border-border/80 bg-background"
          />
        </View>

        <View className="gap-1.5">
          <Text className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
            Visibility
          </Text>
          <View className="flex-row gap-2">
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected: visibility === "public" }}
              onPress={() => setVisibility("public")}
              className={cn(
                "flex-1 flex-row items-center justify-center gap-2 rounded-xl border px-3 py-2.5",
                visibility === "public"
                  ? "border-pastel-info-border bg-pastel-info"
                  : "border-border/80 bg-secondary/40",
              )}
            >
              <Icon
                as={Globe}
                size={15}
                className={
                  visibility === "public"
                    ? "text-primary"
                    : "text-muted-foreground"
                }
              />
              <Text
                className={cn(
                  "text-xs font-semibold",
                  visibility === "public" ? "text-primary" : "text-foreground",
                )}
              >
                Public
              </Text>
            </Pressable>

            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected: visibility === "private" }}
              onPress={() => setVisibility("private")}
              className={cn(
                "flex-1 flex-row items-center justify-center gap-2 rounded-xl border px-3 py-2.5",
                visibility === "private"
                  ? "border-planning/40 bg-pastel-planning"
                  : "border-border/80 bg-secondary/40",
              )}
            >
              <Icon
                as={Lock}
                size={15}
                className={
                  visibility === "private"
                    ? "text-planning"
                    : "text-muted-foreground"
                }
              />
              <Text
                className={cn(
                  "text-xs font-semibold",
                  visibility === "private"
                    ? "text-planning"
                    : "text-foreground",
                )}
              >
                Private
              </Text>
            </Pressable>
          </View>
        </View>

        {visibility === "private" ? (
          <View className="gap-2 rounded-2xl border border-border/70 bg-secondary/25 p-3">
            <View className="flex-row items-center justify-between">
              <Text className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                Invite members
              </Text>
              {members.length > 0 ? (
                <Badge
                  variant="secondary"
                  className="border-0 bg-pastel-planning px-2 py-0.5"
                >
                  <Text className="text-xs font-semibold text-planning">
                    {members.length} selected
                  </Text>
                </Badge>
              ) : null}
            </View>
            <Input
              placeholder="Filter project members..."
              value={memberSearch}
              onChangeText={setMemberSearch}
              onFocus={onInputFocus}
              className="h-9 rounded-lg border-border/80 bg-background"
            />
            {filteredCandidates.map((item) => (
              <View key={item.id} className="flex-row items-center gap-3 py-1.5">
                <Checkbox
                  checked={members.includes(item.id)}
                  accessibilityLabel={`Invite ${item.name}`}
                  onCheckedChange={(checked) =>
                    setMembers((old) =>
                      checked
                        ? [...old, item.id]
                        : old.filter((id) => id !== item.id),
                    )
                  }
                />
                <Text className="flex-1 text-sm font-medium text-foreground">
                  {item.name}
                </Text>
              </View>
            ))}
          </View>
        ) : null}

        <ApiFeedback
          error={
            error
              ? new Error(error)
              : (actionsError ??
                (visibility === "private" ? candidatesError : null))
          }
        />
      </SheetScrollView>

      <View className="flex-row gap-2.5 border-t border-border/70 pt-3">
        <Button
          variant="outline"
          disabled={pending}
          className="h-11 rounded-xl border-border/80 px-4"
          onPress={onClose}
        >
          <Text className="text-sm font-semibold text-muted-foreground">
            Cancel
          </Text>
        </Button>
        <Button
          variant="navy"
          className="h-11 flex-1 rounded-xl"
          disabled={pending}
          onPress={onCreate}
        >
          <Icon as={Plus} size={16} className="text-white" />
          <Text className="text-sm font-semibold text-white">
            {pending ? "Creating..." : "Create channel"}
          </Text>
        </Button>
      </View>
    </>
  );
}
