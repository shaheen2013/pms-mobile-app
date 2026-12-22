import { router } from "expo-router";
import {
  AlertCircle,
  AlertTriangle,
  Calendar,
  CircleCheck,
  FolderKanban,
  Plus,
  Search,
  X,
} from "lucide-react-native";
import { useState } from "react";
import { Pressable, RefreshControl, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { FeatureScreen } from "@/components/layout/feature-screen";
import { ApiFeedback } from "@/components/ui/api-feedback";
import { CardListSkeleton } from "@/components/ui/app-skeletons";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  SheetScrollView,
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
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Text } from "@/components/ui/text";
import { BoardAvatars } from "@/features/boards/board-ui";
import { resolveBlockerName } from "@/lib/api/blockers";
import { getApiErrorMessage } from "@/lib/api/config";
import {
  useBlockerCounts,
  useBlockers,
  useCreateBlocker,
} from "@/lib/api/hooks/use-boards-blockers";
import { useBusinessUnitProjects } from "@/lib/api/hooks/use-business-units";
import type { BlockerView } from "@/lib/api/types";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/store/use-auth-store";

type BlockerRow = {
  id: number | string;
  title: string;
  status: string;
  status_label?: string | null;
  scope?: string | null;
  owner?: unknown;
  project_title?: string | null;
  project_name?: string | null;
  needed?: string | null;
  created_at?: string | null;
};

function formatShortDate(raw?: string | null): string {
  if (!raw) return "";
  const trimmed = raw.trim().slice(0, 10);
  const parsed = new Date(`${trimmed}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return trimmed;
  return parsed.toLocaleDateString([], { month: "short", day: "numeric" });
}

function resolveBlockerOwnerPerson(owner: unknown) {
  const name = resolveBlockerName(owner as never);
  if (!name) return null;
  if (owner && typeof owner === "object") {
    const raw = owner as {
      id?: number | string;
      image?: string | null;
      avatar_url?: string | null;
    };
    const numericId = Number(raw.id);
    return {
      id: Number.isFinite(numericId) ? numericId : 0,
      name,
      image: raw.image ?? raw.avatar_url ?? null,
    };
  }
  return { id: 0, name, image: null };
}

export default function BlockersListScreen() {
  const selectedWorkspace = useAuthStore((s) => s.selectedWorkspace);
  const parsedUnitId = Number(selectedWorkspace.id);
  const unitId =
    Number.isFinite(parsedUnitId) && parsedUnitId > 0
      ? parsedUnitId
      : undefined;
  const insets = useSafeAreaInsets();
  const { onInputFocus } = useSheetScroll();

  const [view, setView] = useState<BlockerView>("open");
  const [sectionLimits, setSectionLimits] = useState<Record<string, number>>({});

  const [search, setSearch] = useState("");
  const [scopeFilter, setScopeFilter] = useState<"all" | "sbu" | "product">(
    "all",
  );
  const filters = {
    search: search || undefined,
    scope: scopeFilter === "all" ? undefined : scopeFilter,
  };
  const blockersQuery = useBlockers(unitId, view, filters);
  const countsQuery = useBlockerCounts(unitId, filters);
  const createBlockerMutation = useCreateBlocker(unitId ?? 0);

  const [createOpen, setCreateOpen] = useState(false);
  const [reportScope, setReportScope] = useState<"sbu" | "product">("sbu");
  const [projectId, setProjectId] = useState<number>();
  const projects = useBusinessUnitProjects(unitId);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [needed, setNeeded] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  const blockers = (blockersQuery.data ?? []) as BlockerRow[];
  const counts = countsQuery.data;

  async function handleCreate() {
    if (!title.trim() || !needed.trim()) {
      setFormError("Enter blocker title and what is needed to unblock.");
      return;
    }
    if (!unitId) return;
    if (reportScope === "product" && !projectId) {
      setFormError("Choose a project for a product blocker.");
      return;
    }
    setFormError(null);
    try {
      await createBlockerMutation.mutateAsync({
        title: title.trim(),
        description: description.trim(),
        needed: needed.trim(),
        scope: reportScope,
        project: reportScope === "product" ? projectId : null,
      });
      setTitle("");
      setDescription("");
      setNeeded("");
      setCreateOpen(false);
    } catch (err) {
      setFormError(getApiErrorMessage(err, "Unable to report blocker."));
    }
  }

  function renderBlockerCard(item: BlockerRow, keyPrefix = "") {
    const ownerPerson = resolveBlockerOwnerPerson(item.owner);
    const isOpen = item.status === "open";
    const projectTitle = item.project_title || item.project_name || null;
    const createdDate = formatShortDate(item.created_at);

    return (
      <Pressable
        key={`${keyPrefix}${item.id}`}
        accessibilityRole="button"
        accessibilityLabel={`Open blocker ${item.title}`}
        onPress={() => router.push(`/blockers/${item.id}`)}
        className="overflow-hidden rounded-2xl border border-border/80 bg-card shadow-xs shadow-black/5 active:opacity-90"
      >
        {/* Top Band: Alert Icon + Title + Single-Layer Status Pill + Context */}
        <View className="gap-2.5 px-4 pb-3 pt-3.5">
          <View className="flex-row items-start gap-3">
            <View
              className={cn(
                "size-10 items-center justify-center rounded-xl",
                isOpen ? "bg-destructive/12" : "bg-pastel-success",
              )}
            >
              <Icon
                as={isOpen ? AlertTriangle : CircleCheck}
                size={18}
                className={isOpen ? "text-destructive" : "text-success"}
              />
            </View>

            <View className="min-w-0 flex-1 gap-1">
              <View className="flex-row items-start justify-between gap-2">
                <Text
                  className="flex-1 text-subhead font-bold leading-5 text-foreground"
                  numberOfLines={2}
                >
                  {item.title}
                </Text>

                <View
                  className={cn(
                    "rounded-full px-2.5 py-0.5",
                    isOpen ? "bg-destructive/12" : "bg-pastel-success",
                  )}
                >
                  <Text
                    className={cn(
                      "bg-transparent text-micro font-semibold capitalize",
                      isOpen ? "text-destructive" : "text-success",
                    )}
                  >
                    {item.status_label || item.status}
                  </Text>
                </View>
              </View>

              <View className="flex-row items-center gap-1.5">
                <Icon
                  as={FolderKanban}
                  size={12}
                  className="text-muted-foreground"
                />
                <Text
                  className="flex-1 text-xs text-muted-foreground"
                  numberOfLines={1}
                >
                  {projectTitle
                    ? `Product · ${projectTitle}`
                    : item.scope === "product"
                      ? "Product blocker"
                      : "Workspace (SBU) blocker"}
                </Text>
              </View>
            </View>
          </View>

          {item.needed ? (
            <View className="rounded-xl bg-muted/45 px-3 py-2">
              <Text
                className="text-xs leading-4 text-muted-foreground"
                numberOfLines={2}
              >
                <Text className="text-xs font-semibold text-foreground">
                  Needed:{" "}
                </Text>
                {item.needed}
              </Text>
            </View>
          ) : null}
        </View>

        {/* Tinted Footer Strip: Date / Scope on Left, Overlapping Owner Avatars on Right */}
        <View className="flex-row items-center justify-between gap-2 border-t border-border/50 bg-muted/35 px-4 py-2">
          <View className="flex-row items-center gap-1.5">
            <Icon
              as={Calendar}
              size={11}
              className="text-muted-foreground"
            />
            <Text className="text-micro font-medium text-muted-foreground">
              {createdDate
                ? `Reported ${createdDate}`
                : item.scope === "product"
                  ? "Product scope"
                  : "SBU scope"}
            </Text>
          </View>

          {ownerPerson ? (
            <BoardAvatars people={[ownerPerson]} max={3} />
          ) : (
            <Text className="text-micro font-medium text-muted-foreground">
              Unassigned
            </Text>
          )}
        </View>
      </Pressable>
    );
  }

  const totalCount =
    typeof counts?.open === "number" && typeof counts?.resolved === "number"
      ? counts.open + counts.resolved
      : undefined;

  return (
    <FeatureScreen
      title="Blockers"
      subtitle={`${selectedWorkspace.name} · ${counts?.open ?? 0} open · ${counts?.resolved ?? 0} resolved`}
      actions={
        <Button
          variant="navyGhost"
          size="icon"
          className="size-10 rounded-full bg-white/15"
          accessibilityLabel="Report blocker"
          onPress={() => {
            setFormError(null);
            setCreateOpen(true);
          }}
        >
          <Icon as={Plus} size={20} className="text-white" />
        </Button>
      }
    >
      <View className="flex-1 bg-background">
        {/* Sticky Flush Underline Mother Tab Bar */}
        <Tabs
          value={view}
          onValueChange={(next) => setView(next as BlockerView)}
        >
          <TabsList className="h-12 w-full flex-row rounded-none border-b border-border bg-card px-2 py-0">
            {(
              [
                
                { key: "open" as const, label: "Open", count: counts?.open },
                {
                  key: "resolved" as const,
                  label: "Resolved",
                  count: counts?.resolved,
                },
                {
                  key: "mine" as const,
                  label: "Mine",
                  count: (counts as { mine?: number } | undefined)?.mine,
                },
                
              ] as const
            ).map((item) => {
              const selected = view === item.key;
              return (
                <TabsTrigger
                  key={item.key}
                  value={item.key}
                  className="relative h-full flex-1 rounded-none border-0 bg-transparent px-1 shadow-none dark:border-transparent dark:bg-transparent"
                >
                  <View className="flex-row items-center justify-center gap-1">
                    <Text
                      numberOfLines={1}
                      className={
                        selected
                          ? "text-xs font-bold text-foreground"
                          : "text-xs font-medium text-muted-foreground"
                      }
                    >
                      {item.label}
                    </Text>
                    {item.count !== undefined ? (
                      <View
  className={cn(
    "min-w-5 items-center justify-center overflow-hidden rounded-[999px] px-1.5 py-0.5",
    selected ? "bg-pastel-info" : "bg-muted",
  )}
>
  <Text
    className={cn(
      "text-micro font-bold leading-none",
      selected ? "text-primary" : "text-muted-foreground",
    )}
  >
    {item.count > 99 ? "99+" : item.count}
  </Text>
</View>

                    ) : null}
                  </View>
                  {selected ? (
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
          contentContainerClassName="gap-3 px-4 pt-3.5"
          contentContainerStyle={{
            paddingBottom: Math.max(insets.bottom, 16) + 24,
          }}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          refreshControl={
            <RefreshControl
              refreshing={blockersQuery.isRefetching}
              onRefresh={() => {
                void blockersQuery.refetch();
                void countsQuery.refetch();
              }}
            />
          }
        >
          {/* Search Input */}
          <View className="h-11 flex-row items-center gap-2 rounded-2xl border border-border/80 bg-card px-3.5">
            <Icon as={Search} size={15} className="text-muted-foreground" />
            <Input
              accessibilityLabel="Search blockers"
              placeholder="Search blockers"
              value={search}
              onChangeText={setSearch}
              className="h-full flex-1 border-0 bg-transparent px-0 py-0 text-sm shadow-none sm:h-full"
            />
            {search.length > 0 ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Clear blocker search"
                onPress={() => setSearch("")}
                className="size-6 items-center justify-center rounded-full bg-secondary"
              >
                <Icon as={X} size={12} className="text-muted-foreground" />
              </Pressable>
            ) : null}
          </View>

          {/* Scope Filter Pills */}
          <View className="flex-row items-center gap-2">
            {(
              [
                { key: "all" as const, label: "All scopes" },
                { key: "sbu" as const, label: "SBU" },
                { key: "product" as const, label: "Product" },
              ] as const
            ).map((scope) => {
              const active = scopeFilter === scope.key;
              return (
                <Pressable
                  key={scope.key}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  onPress={() => setScopeFilter(scope.key)}
                  className={cn(
                    "rounded-full border px-3.5 py-1.5",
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
                    {scope.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {blockersQuery.isError ? (
            <ApiFeedback
              error={blockersQuery.error}
              onRetry={() => {
                void blockersQuery.refetch();
                void countsQuery.refetch();
              }}
            />
          ) : null}

          {blockersQuery.isLoading && blockers.length === 0 ? (
            <CardListSkeleton count={3} />
          ) : null}

          {blockers.map((item) => renderBlockerCard(item))}




          {!blockersQuery.isLoading &&
          !blockersQuery.isError &&
          blockers.length === 0 ? (
            <EmptyState
              icon={CircleCheck}
              title="No blockers found"
              description={
                search.trim() || scopeFilter !== "all"
                  ? "Try clearing your search or switching scope filters."
                  : "There are no blockers in this view right now."
              }
            />
          ) : null}
        </ScrollView>
      </View>

      {/* Report Blocker Bottom Sheet */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent
          variant="sheet"
          className="gap-3 px-5 pt-3"
          style={{ paddingBottom: Math.max(insets.bottom, 16) }}
        >
          <View className="mx-auto h-1 w-10 rounded-full bg-border" />
          <DialogHeader className="border-b border-border/70 pb-3 pr-10 text-left">
            <DialogTitle className="text-lg font-bold tracking-tight">
              Report blocker
            </DialogTitle>
            <Text className="text-xs text-muted-foreground">
              Flag an issue slowing down your team or product
            </Text>
          </DialogHeader>

          <SheetScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerClassName="gap-3 pb-2"
          >
            <Input
              value={title}
              onChangeText={setTitle}
              onFocus={onInputFocus}
              placeholder="Blocker title"
              className="h-11 rounded-xl border-border/80 bg-background"
            />
            <Input
              value={needed}
              onChangeText={setNeeded}
              onFocus={onInputFocus}
              placeholder="What is needed to unblock?"
              className="h-11 rounded-xl border-border/80 bg-background"
            />
            <Input
              value={description}
              onChangeText={setDescription}
              onFocus={onInputFocus}
              placeholder="Additional details (optional)"
              className="h-11 rounded-xl border-border/80 bg-background"
            />

            <View className="gap-1.5">
              <Text className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                Scope
              </Text>
              <View className="flex-row gap-2">
                {(
                  [
                    { key: "sbu" as const, label: "SBU (Workspace)" },
                    { key: "product" as const, label: "Product" },
                  ] as const
                ).map((value) => {
                  const selected = reportScope === value.key;
                  return (
                    <Pressable
                      key={value.key}
                      accessibilityRole="button"
                      accessibilityState={{ selected }}
                      onPress={() => setReportScope(value.key)}
                      className={cn(
                        "flex-1 items-center justify-center rounded-xl border py-2.5",
                        selected
                          ? "border-brand-navy bg-brand-navy"
                          : "border-border/80 bg-secondary/40",
                      )}
                    >
                      <Text
                        className={cn(
                          "text-xs font-semibold",
                          selected ? "text-white" : "text-foreground",
                        )}
                      >
                        {value.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {reportScope === "product" ? (
              <Select
                value={
                  projectId
                    ? {
                        value: String(projectId),
                        label:
                          projects.data?.find((p) => p.id === projectId)
                            ?.title ?? "Project",
                      }
                    : undefined
                }
                onValueChange={(option) => {
                  if (option) setProjectId(Number(option.value));
                }}
              >
                <SelectTrigger className="h-11 rounded-xl border-border/80 bg-background">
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
            ) : null}

            {formError ? (
              <View className="flex-row items-center gap-2 rounded-xl bg-destructive/10 px-3 py-2">
                <Icon as={AlertCircle} size={14} className="text-destructive" />
                <Text className="flex-1 text-xs font-medium text-destructive">
                  {formError}
                </Text>
              </View>
            ) : null}
          </SheetScrollView>

          <View className="flex-row gap-2.5 border-t border-border/70 pt-3">
            <Button
              variant="outline"
              disabled={createBlockerMutation.isPending}
              className="h-11 rounded-xl border-border/80 px-4"
              onPress={() => setCreateOpen(false)}
            >
              <Text className="text-sm font-semibold text-muted-foreground">
                Cancel
              </Text>
            </Button>
            <Button
              variant="navy"
              className="h-11 flex-1 rounded-xl"
              disabled={createBlockerMutation.isPending}
              onPress={() => void handleCreate()}
            >
              <Text className="text-sm font-semibold text-white">
                {createBlockerMutation.isPending
                  ? "Submitting..."
                  : "Submit blocker"}
              </Text>
            </Button>
          </View>
        </DialogContent>
      </Dialog>
    </FeatureScreen>
  );
}
