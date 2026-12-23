import { router } from "expo-router";
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Calendar,
  Check,
  ChevronRight,
  CircleCheck,
  FolderKanban,
  Globe,
  Plus,
  Search,
  X,
} from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
import {
  Animated,
  Easing,
  FlatList,
  LayoutAnimation,
  Pressable,
  RefreshControl,
  ScrollView,
  View,
} from "react-native";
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
  useDialogSheetMetrics,
  useSheetScroll,
} from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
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

  const [view, setView] = useState<BlockerView>("open");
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

  const canSubmit =
    title.trim().length > 0 &&
    needed.trim().length > 0 &&
    (reportScope === "sbu" || Boolean(projectId));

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

  function renderBlockerCard(item: BlockerRow) {
    const ownerPerson = resolveBlockerOwnerPerson(item.owner);
    const isOpen = item.status === "open";
    const projectTitle = item.project_title || item.project_name || null;
    const createdDate = formatShortDate(item.created_at);

    return (
      <Pressable
        key={String(item.id)}
        accessibilityRole="button"
        accessibilityLabel={`Open blocker ${item.title}`}
        onPress={() => router.push(`/blockers/${item.id}`)}
        className="overflow-hidden rounded-2xl border border-border/80 bg-card shadow-xs shadow-black/5 active:opacity-90"
      >
        {/* Top Band: Alert Icon + Title + Pill Status Badge + Context */}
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
                    "overflow-hidden rounded-[999px] px-2.5 py-0.5",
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
        <DialogContent variant="sheet" className="gap-3 px-5 pt-3">
          <ReportBlockerSheetBody
            open={createOpen}
            title={title}
            setTitle={setTitle}
            needed={needed}
            setNeeded={setNeeded}
            description={description}
            setDescription={setDescription}
            reportScope={reportScope}
            onToggleScope={(nextScope) => {
              LayoutAnimation.configureNext(
                LayoutAnimation.Presets.easeInEaseOut,
              );
              setReportScope(nextScope);
            }}
            projectId={projectId}
            setProjectId={setProjectId}
            projects={projects.data ?? []}
            formError={formError}
            canSubmit={canSubmit}
            pending={createBlockerMutation.isPending}
            onClose={() => setCreateOpen(false)}
            onSubmit={() => void handleCreate()}
          />
        </DialogContent>
      </Dialog>
    </FeatureScreen>
  );
}

function ReportBlockerSheetBody({
  open,
  title,
  setTitle,
  needed,
  setNeeded,
  description,
  setDescription,
  reportScope,
  onToggleScope,
  projectId,
  setProjectId,
  projects,
  formError,
  canSubmit,
  pending,
  onClose,
  onSubmit,
}: {
  open: boolean;
  title: string;
  setTitle: (v: string) => void;
  needed: string;
  setNeeded: (v: string) => void;
  description: string;
  setDescription: (v: string) => void;
  reportScope: "sbu" | "product";
  onToggleScope: (scope: "sbu" | "product") => void;
  projectId?: number;
  setProjectId: (id: number) => void;
  projects: Array<{ id: number; title: string }>;
  formError: string | null;
  canSubmit: boolean;
  pending: boolean;
  onClose: () => void;
  onSubmit: () => void;
}) {
  const { isKeyboardVisible } = useDialogSheetMetrics();
  const { onInputFocus } = useSheetScroll();
  const [projectPickerOpen, setProjectPickerOpen] = useState(false);
  const [projectSearch, setProjectSearch] = useState("");
  const slideAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!open) {
      slideAnim.setValue(0);
      setProjectPickerOpen(false);
      setProjectSearch("");
    }
  }, [open, slideAnim]);

  function openProjectPicker() {
    setProjectSearch("");
    slideAnim.setValue(320);
    setProjectPickerOpen(true);
    Animated.timing(slideAnim, {
      toValue: 0,
      duration: 240,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }

  function closeProjectPicker() {
    Animated.timing(slideAnim, {
      toValue: 320,
      duration: 200,
      easing: Easing.in(Easing.cubic),
      useNativeDriver: true,
    }).start(({ finished }) => {
      if (finished) setProjectPickerOpen(false);
    });
  }

  const q = projectSearch.trim().toLowerCase();
  const matchingProjects = projects.filter((p) =>
    !q ? true : p.title.toLowerCase().includes(q),
  );

  if (projectPickerOpen) {
    return (
      <Animated.View
        style={{ transform: [{ translateX: slideAnim }], flexShrink: 1 }}
        className="shrink gap-3"
      >
        <View className="mx-auto h-1 w-10 rounded-full bg-border" />
        <DialogHeader className="border-b border-border/70 pb-3 pr-10 text-left">
          <View className="flex-row items-center gap-2.5">
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Back to blocker form"
              hitSlop={8}
              onPress={closeProjectPicker}
              className="size-8 items-center justify-center rounded-full bg-muted/70 active:bg-muted"
            >
              <Icon as={ArrowLeft} size={16} className="text-foreground" />
            </Pressable>
            <View className="min-w-0 flex-1">
              <DialogTitle className="text-base font-bold tracking-tight text-foreground">
                Select project
              </DialogTitle>
              <Text className="text-micro text-muted-foreground">
                {projects.length} projects in workspace
              </Text>
            </View>
          </View>
        </DialogHeader>

        <View className="h-10 flex-row items-center gap-2 rounded-xl border border-border/80 bg-card px-3">
          <Icon as={Search} size={14} className="text-muted-foreground" />
          <Input
            placeholder="Search projects..."
            value={projectSearch}
            onChangeText={setProjectSearch}
            className="h-full flex-1 border-0 bg-transparent px-0 py-0 text-xs shadow-none sm:h-full"
          />
          {projectSearch.length > 0 ? (
            <Pressable
              onPress={() => setProjectSearch("")}
              className="size-5 items-center justify-center rounded-full bg-secondary"
            >
              <Icon as={X} size={11} className="text-muted-foreground" />
            </Pressable>
          ) : null}
        </View>

        <FlatList
          data={matchingProjects}
          keyExtractor={(p) => String(p.id)}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          initialNumToRender={12}
          maxToRenderPerBatch={15}
          contentContainerClassName="gap-1.5 pb-2"
          ListEmptyComponent={
            <Text className="py-6 text-center text-xs text-muted-foreground">
              No matching projects found.
            </Text>
          }
          renderItem={({ item: p }) => {
            const isSelected = p.id === projectId;
            return (
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ selected: isSelected }}
                onPress={() => {
                  setProjectId(p.id);
                  closeProjectPicker();
                }}
                className={cn(
                  "flex-row items-center gap-3 rounded-2xl border px-3.5 py-2.5 active:bg-secondary/40",
                  isSelected
                    ? "border-planning/40 bg-pastel-planning/45"
                    : "border-border/70 bg-card",
                )}
              >
                <View
                  className={cn(
                    "size-9 items-center justify-center rounded-xl",
                    isSelected ? "bg-pastel-planning" : "bg-muted/70",
                  )}
                >
                  <Icon
                    as={FolderKanban}
                    size={16}
                    className={
                      isSelected ? "text-planning" : "text-muted-foreground"
                    }
                  />
                </View>
                <Text
                  numberOfLines={1}
                  className={cn(
                    "flex-1 text-sm",
                    isSelected
                      ? "font-bold text-planning"
                      : "font-semibold text-foreground",
                  )}
                >
                  {p.title}
                </Text>
                {isSelected ? (
                  <View className="size-6 items-center justify-center rounded-full bg-pastel-planning">
                    <Icon as={Check} size={13} className="text-planning" />
                  </View>
                ) : null}
              </Pressable>
            );
          }}
        />
      </Animated.View>
    );
  }

  return (
    <>
      <View className="mx-auto h-1 w-10 rounded-full bg-border" />
      <DialogHeader className="border-b border-border/70 pb-3 pr-10 text-left">
        <View className="flex-row items-center gap-3">
          <View className="size-10 items-center justify-center rounded-2xl bg-brand-navy">
            <Icon as={AlertTriangle} size={18} className="text-white" />
          </View>
          <View className="min-w-0 flex-1 gap-0.5">
            <DialogTitle className="text-lg font-bold tracking-tight text-foreground">
              Report blocker
            </DialogTitle>
            {!isKeyboardVisible ? (
              <Text
                numberOfLines={1}
                className="text-xs text-muted-foreground"
              >
                Flag a team or product blocker
              </Text>
            ) : null}
          </View>
        </View>
      </DialogHeader>

      <SheetScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerClassName="gap-3 px-0.5 pb-2"
      >
        {/* Blocker Title */}
        <View className="gap-1.5">
          <Text className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
            Blocker title
          </Text>
          <Input
            maxLength={120}
            accessibilityLabel="Blocker title"
            value={title}
            onChangeText={setTitle}
            onFocus={onInputFocus}
            placeholder="e.g. Waiting on payment gateway keys"
            className="h-11 rounded-xl border-border/80 bg-background px-3.5"
          />
        </View>

        {/* What is Needed + Toggleable Quick-Fill Chips */}
        <View className="gap-1.5">
          <Text className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
            What is needed to unblock?
          </Text>
          <Input
            maxLength={200}
            accessibilityLabel="What is needed to unblock"
            value={needed}
            onChangeText={setNeeded}
            onFocus={onInputFocus}
            placeholder="e.g. DevOps approval or staging access"
            className="h-11 rounded-xl border-border/80 bg-background px-3.5"
          />
          <View className="flex-row flex-wrap gap-1.5 pt-0.5">
            {(
              [
                "Approval",
                "API / Backend",
                "Design review",
                "Access / Credentials",
              ] as const
            ).map((preset) => {
              const active = needed.trim() === preset;
              return (
                <Pressable
                  key={preset}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  onPress={() => setNeeded(active ? "" : preset)}
                  className={cn(
                    "flex-row items-center gap-1 rounded-full border px-2.5 py-1",
                    active
                      ? "border-pastel-info-border bg-pastel-info"
                      : "border-border/70 bg-secondary/50 active:bg-secondary",
                  )}
                >
                  <Text
                    className={cn(
                      "text-micro font-semibold",
                      active ? "text-primary" : "text-muted-foreground",
                    )}
                  >
                    {active ? `✓ ${preset}` : `+ ${preset}`}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* Scope Selector */}
        <View className="gap-1.5">
          <Text className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
            Scope
          </Text>
          <View className="flex-row gap-2">
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected: reportScope === "sbu" }}
              onPress={() => onToggleScope("sbu")}
              className={cn(
                "flex-1 flex-row items-center justify-center gap-2 rounded-xl border px-3 py-2.5",
                reportScope === "sbu"
                  ? "border-pastel-info-border bg-pastel-info"
                  : "border-border/80 bg-secondary/40",
              )}
            >
              <Icon
                as={Globe}
                size={15}
                className={
                  reportScope === "sbu"
                    ? "text-primary"
                    : "text-muted-foreground"
                }
              />
              <Text
                className={cn(
                  "text-xs font-semibold",
                  reportScope === "sbu" ? "text-primary" : "text-foreground",
                )}
              >
                SBU (Workspace)
              </Text>
            </Pressable>

            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected: reportScope === "product" }}
              onPress={() => onToggleScope("product")}
              className={cn(
                "flex-1 flex-row items-center justify-center gap-2 rounded-xl border px-3 py-2.5",
                reportScope === "product"
                  ? "border-planning/40 bg-pastel-planning"
                  : "border-border/80 bg-secondary/40",
              )}
            >
              <Icon
                as={FolderKanban}
                size={15}
                className={
                  reportScope === "product"
                    ? "text-planning"
                    : "text-muted-foreground"
                }
              />
              <Text
                className={cn(
                  "text-xs font-semibold",
                  reportScope === "product"
                    ? "text-planning"
                    : "text-foreground",
                )}
              >
                Product
              </Text>
            </Pressable>
          </View>
          <Text className="text-micro text-muted-foreground">
            {reportScope === "sbu"
              ? "Affects the entire workspace across teams."
              : "Tied to a specific product or project."}
          </Text>
        </View>

        {/* Project Selector Trigger */}
        {reportScope === "product" ? (
          <View className="gap-1.5">
            <Text className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              Project
            </Text>
            <Pressable
              accessibilityRole="button"
              onPress={openProjectPicker}
              className="h-11 flex-row items-center justify-between gap-2 rounded-xl border border-border/80 bg-background px-3.5 active:bg-secondary/40"
            >
              <View className="min-w-0 flex-1 flex-row items-center gap-2">
                <Icon
                  as={FolderKanban}
                  size={15}
                  className={
                    projectId ? "text-planning" : "text-muted-foreground"
                  }
                />
                <Text
                  numberOfLines={1}
                  className={cn(
                    "flex-1 text-sm",
                    projectId
                      ? "font-semibold text-foreground"
                      : "text-muted-foreground",
                  )}
                >
                  {projectId
                    ? (projects.find((p) => p.id === projectId)?.title ??
                      "Selected project")
                    : "Choose a project..."}
                </Text>
              </View>
              <Icon
                as={ChevronRight}
                size={16}
                className="text-muted-foreground"
              />
            </Pressable>
          </View>
        ) : null}

        {/* Multi-line Additional Details */}
        <View className="gap-1.5">
          <Text className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
            Additional details
          </Text>
          <Input
            multiline
            numberOfLines={3}
            textAlignVertical="top"
            maxLength={500}
            accessibilityLabel="Additional details"
            value={description}
            onChangeText={setDescription}
            onFocus={onInputFocus}
            placeholder="Context, impact, or steps already tried (optional)"
            className="min-h-[84px] rounded-xl border-border/80 bg-background px-3.5 py-2.5"
          />
        </View>

        {formError ? (
          <View className="flex-row items-center gap-2 rounded-xl bg-destructive/10 px-3 py-2.5">
            <Icon as={AlertCircle} size={15} className="text-destructive" />
            <Text className="flex-1 text-xs font-medium text-destructive">
              {formError}
            </Text>
          </View>
        ) : null}
      </SheetScrollView>

      <View
        style={{ paddingBottom: isKeyboardVisible ? 48 : 0 }}
        className="flex-row gap-2.5 border-t border-border/70 pt-3"
      >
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
          className={cn("h-11 flex-1 rounded-xl", !canSubmit && "opacity-50")}
          disabled={!canSubmit || pending}
          onPress={onSubmit}
        >
          <Icon as={Plus} size={16} className="text-white" />
          <Text className="text-sm font-semibold text-white">
            {pending ? "Submitting..." : "Submit blocker"}
          </Text>
        </Button>
      </View>
    </>
  );
}

