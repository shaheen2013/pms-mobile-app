import { router } from "expo-router";
import {
  ChevronRight,
  Globe,
  Hash,
  Lock,
  Plus,
  Search,
  Users,
  X,
} from "lucide-react-native";
import { useMemo, useState } from "react";
import { FlatList, Pressable, RefreshControl, View } from "react-native";
import { ApiFeedback } from "@/components/ui/api-feedback";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Text } from "@/components/ui/text";
import { useBusinessUnitProjects } from "@/lib/api/hooks/use-business-units";
import {
  useChannelActions,
  useChannelMembers,
  useChannels,
} from "@/lib/api/hooks/use-communication";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/store/use-auth-store";

export function ChannelList() {
  const unitId = Number(useAuthStore((s) => s.selectedWorkspace.id));
  const projects = useBusinessUnitProjects(unitId);
  const [projectId, setProjectId] = useState<number>();
  const [search, setSearch] = useState("");
  const project =
    projects.data?.find((p) => p.id === projectId) ??
    projects.data?.find((p) => p.active) ??
    projects.data?.[0];
  const channels = useChannels(project?.id);
  const actions = useChannelActions(project?.id ?? 0);
  const general = channels.data?.find((c) => c.is_default);
  const candidates = useChannelMembers(project?.id ?? 0, general?.id ?? 0);
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [visibility, setVisibility] = useState<"public" | "private">("public");
  const [members, setMembers] = useState<number[]>([]);
  const [memberSearch, setMemberSearch] = useState("");
  const [error, setError] = useState<string>();

  const filteredChannels = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = channels.data ?? [];
    if (!q) return list;
    return list.filter((c) =>
      `${c.name} ${c.description ?? ""}`.toLowerCase().includes(q),
    );
  }, [channels.data, search]);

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
          setOpen(false);
          setName("");
          setDescription("");
          setMembers([]);
          setMemberSearch("");
        },
      },
    );
  }

  return (
    <View className="flex-1">
      <View className="gap-2.5 px-5 pb-2 pt-3">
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
                  className="h-10 rounded-xl border-border/80 bg-card py-0 shadow-none"
                >
                  <SelectValue placeholder="Select project" />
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
          ) : null}

          <Button
            variant="navy"
            size="sm"
            className="h-10 rounded-xl px-3.5"
            disabled={!project}
            onPress={() => setOpen(true)}
          >
            <Icon as={Plus} size={15} className="text-white" />
            <Text className="text-xs font-semibold text-white">New</Text>
          </Button>
        </View>

        {(channels.data?.length ?? 0) > 2 ? (
          <View className="flex-row items-center rounded-xl border border-border/80 bg-card px-3">
            <Icon as={Search} size={15} className="text-muted-foreground" />
            <Input
              accessibilityLabel="Search channels"
              placeholder="Search channels..."
              value={search}
              onChangeText={setSearch}
              className="h-10 flex-1 border-0 bg-transparent px-2 shadow-none"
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
        ) : null}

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
        contentContainerClassName="gap-2.5 px-5 pb-10 pt-1"
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={channels.isRefetching}
            onRefresh={() => void channels.refetch()}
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
                search.trim() ? "No matching channels" : "No channels yet"
              }
              description={
                search.trim()
                  ? `No channels found for "${search.trim()}".`
                  : "Create a channel to start collaborating with your project team."
              }
            />
          ) : undefined
        }
        renderItem={({ item }) => {
          const isPrivate = item.visibility === "private";
          const hasUnread = item.unread_count > 0;
          return (
            <Card
              className={cn(
                "overflow-hidden rounded-2xl py-0 shadow-none",
                hasUnread
                  ? "border-pastel-info-border bg-pastel-info/25"
                  : "border-border/70 bg-card",
              )}
            >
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
                    },
                  });
                }}
                className="flex-row items-center gap-3 p-3.5 active:bg-secondary/40"
              >
                <View
                  className={cn(
                    "size-10 items-center justify-center rounded-xl",
                    isPrivate ? "bg-pastel-planning" : "bg-pastel-info",
                  )}
                >
                  <Icon
                    as={isPrivate ? Lock : Hash}
                    size={18}
                    className={
                      isPrivate ? "text-planning" : "text-brand-primary"
                    }
                  />
                </View>

                <View className="min-w-0 flex-1 gap-0.5">
                  <View className="flex-row items-center gap-1.5">
                    <Text
                      numberOfLines={1}
                      className="shrink text-sm font-bold text-foreground"
                    >
                      {item.name}
                    </Text>
                    {item.is_default ? (
                      <Badge
                        variant="secondary"
                        className="border-0 bg-secondary px-1.5 py-0.5"
                      >
                        <Text className="text-micro font-semibold text-muted-foreground">
                          Default
                        </Text>
                      </Badge>
                    ) : null}
                  </View>

                  {item.description ? (
                    <Text
                      numberOfLines={1}
                      className="text-xs text-muted-foreground"
                    >
                      {item.description}
                    </Text>
                  ) : null}

                  <View className="mt-0.5 flex-row items-center gap-2">
                    <View className="flex-row items-center gap-1">
                      <Icon
                        as={Users}
                        size={11}
                        className="text-muted-foreground"
                      />
                      <Text className="text-caption text-muted-foreground">
                        {item.member_count}{" "}
                        {item.member_count === 1 ? "member" : "members"}
                      </Text>
                    </View>
                    <Text className="text-caption capitalize text-muted-foreground">
                      · {item.visibility}
                    </Text>
                  </View>
                </View>

                <View className="flex-row items-center gap-2">
                  {hasUnread ? (
                    <View className="min-w-6 items-center justify-center rounded-full bg-brand-primary px-2 py-0.5">
                      <Text className="text-xs font-bold text-white">
                        {item.unread_count > 99 ? "99+" : item.unread_count}
                      </Text>
                    </View>
                  ) : null}
                  <Icon
                    as={ChevronRight}
                    size={16}
                    className="text-muted-foreground"
                  />
                </View>
              </Pressable>
            </Card>
          );
        }}
      />

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent variant="sheet" className="gap-3.5 px-5 pb-6 pt-3">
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
                <Text className="text-xs text-muted-foreground">
                  Start a focused conversation space for {project?.title ?? "your project"}
                </Text>
              </View>
            </View>
          </DialogHeader>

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
                placeholder="Channel name (e.g. design-review)"
                className="h-11 flex-1 border-0 bg-transparent px-2 shadow-none"
              />
            </View>

            <Input
              maxLength={255}
              accessibilityLabel="Channel description"
              value={description}
              onChangeText={setDescription}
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
                      ? "text-brand-primary"
                      : "text-muted-foreground"
                  }
                />
                <Text
                  className={cn(
                    "text-xs font-semibold",
                    visibility === "public"
                      ? "text-brand-primary"
                      : "text-foreground",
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
                className="h-9 rounded-lg border-border/80 bg-background"
              />
              <FlatList
                data={filteredCandidates}
                className="max-h-40"
                keyExtractor={(m) => String(m.id)}
                showsVerticalScrollIndicator={false}
                renderItem={({ item }) => (
                  <View className="flex-row items-center gap-3 py-2">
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
                )}
              />
            </View>
          ) : null}

          <ApiFeedback
            error={
              error
                ? new Error(error)
                : (actions.error ??
                  (visibility === "private" ? candidates.error : null))
            }
          />

          <View className="flex-row gap-2.5 border-t border-border/70 pt-3">
            <Button
              variant="outline"
              disabled={actions.isPending}
              className="h-11 rounded-xl border-border/80 px-4"
              onPress={() => setOpen(false)}
            >
              <Text className="text-sm font-semibold text-muted-foreground">
                Cancel
              </Text>
            </Button>
            <Button
              variant="navy"
              className="h-11 flex-1 rounded-xl"
              disabled={actions.isPending}
              onPress={create}
            >
              <Icon as={Plus} size={16} className="text-white" />
              <Text className="text-sm font-semibold text-white">
                {actions.isPending ? "Creating..." : "Create channel"}
              </Text>
            </Button>
          </View>
        </DialogContent>
      </Dialog>
    </View>
  );
}
