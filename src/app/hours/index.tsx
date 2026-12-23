import { useLocalSearchParams } from "expo-router";
import {
  Briefcase,
  CheckCircle2,
  Clock,
  FolderKanban,
  Layers,
  Receipt,
  RotateCcw,
  Search,
  X,
} from "lucide-react-native";
import { useMemo, useState } from "react";
import { Pressable, RefreshControl, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { FeatureScreen } from "@/components/layout/feature-screen";
import { ApiFeedback, LoadMore } from "@/components/ui/api-feedback";
import { Button } from "@/components/ui/button";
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
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Text } from "@/components/ui/text";
import { BoardAvatars } from "@/features/boards/board-ui";
import {
  useHoursActions,
  useHoursEntries,
  useHoursPermissions,
  useHoursSummary,
} from "@/lib/api/hooks/use-hours";
import type { HoursEntry, HoursQueue } from "@/lib/api/types";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/store/use-auth-store";

type HoursTab = "all" | HoursQueue;
type BillabilityFilter = "all" | "billable" | "non_billable";

function formatHours(minutes: number): string {
  const hrs = minutes / 60;
  return `${hrs.toFixed(1)}h`;
}

function formatWorkDateTime(raw?: string | null): string {
  if (!raw) return "";
  const trimmed = raw.trim();
  const parsed = new Date(
    trimmed.length === 10 ? `${trimmed}T00:00:00` : trimmed,
  );
  if (Number.isNaN(parsed.getTime())) return trimmed;

  const hasTime = trimmed.includes("T") && trimmed.length > 10;
  if (hasTime) {
    return parsed.toLocaleDateString([], {
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    });
  }
  return parsed.toLocaleDateString([], {
    month: "short",
    day: "numeric",
  });
}

function reviewTone(status: HoursEntry["review_status"]) {
  if (status === "approved") {
    return {
      bg: "bg-pastel-success",
      text: "text-success",
      label: "Approved",
    };
  }
  if (status === "returned") {
    return {
      bg: "bg-destructive/12",
      text: "text-destructive",
      label: "Returned",
    };
  }
  return {
    bg: "bg-pastel-warning",
    text: "text-warning",
    label: "Pending",
  };
}

function resolveHoursTab(raw?: string): HoursTab {
  if (raw === "pending" || raw === "approved_unbilled" || raw === "invoiced") {
    return raw;
  }
  return "all";
}

export default function HoursScreen() {
  const params = useLocalSearchParams<{ tab?: string }>();
  const unitId = Number(useAuthStore((s) => s.selectedWorkspace.id));
  const insets = useSafeAreaInsets();

  const [selected, setSelected] = useState<number[]>([]);
  const [tab, setTab] = useState<HoursTab>(() => resolveHoursTab(params.tab));
  const [billabilityFilter, setBillabilityFilter] =
    useState<BillabilityFilter>("all");
  const [search, setSearch] = useState("");
  const [actionModal, setActionModal] = useState<
    | { kind: "return"; entryIds: number[]; clearSelection?: boolean }
    | { kind: "invoice"; entryIds: number[]; defaultRef: string }
    | null
  >(null);
  const [actionInput, setActionInput] = useState("");
  const [actionInputError, setActionInputError] = useState<string | null>(null);

  const filters = useMemo(
    () => ({
      ...(tab !== "all" ? { queue: tab } : {}),
      ...(search.trim() ? { search: search.trim() } : {}),
    }),
    [tab, search],
  );

  const summary = useHoursSummary(unitId);
  const hoursPerms = useHoursPermissions(unitId);
  const canReview = hoursPerms.data?.can_review ?? false;
  const canInvoice = hoursPerms.data?.can_invoice ?? false;
  const entriesQuery = useHoursEntries(unitId, filters);
  const actions = useHoursActions(unitId);

  const rawEntries =
    entriesQuery.data?.pages.flatMap((page) => page.results) ?? [];
  const entries = useMemo(() => {
    if (billabilityFilter === "all") return rawEntries;
    return rawEntries.filter((e) => e.billability === billabilityFilter);
  }, [rawEntries, billabilityFilter]);

  const totals = summary.data?.totals;
  const totalCount =
    tab === "all" ? entriesQuery.data?.pages[0]?.count : undefined;
  const pendingCount =
    tab === "pending" ? entriesQuery.data?.pages[0]?.count : undefined;
  const approvedCount =
    tab === "approved_unbilled"
      ? entriesQuery.data?.pages[0]?.count
      : undefined;
  const invoicedCount =
    tab === "invoiced" ? entriesQuery.data?.pages[0]?.count : undefined;

  const selectedEntries = entries.filter(
    (entry) => selected.includes(entry.id) && entry.review_status === "pending",
  );
  const selectedIds = selectedEntries.map((entry) => entry.id);

  return (
    <FeatureScreen
      title="Hours & Billing"
      subtitle="Logged hours, review queues & billing"
    >
      <View className="flex-1 bg-background">
        {/* Sticky Flush Underline Mother Tab Bar */}
        <Tabs value={tab} onValueChange={(v) => setTab(v as HoursTab)}>
          <TabsList className="h-12 w-full flex-row rounded-none border-b border-border bg-card px-2 py-0">
            {(
              [
                { key: "all" as const, label: "All", count: totalCount },
                {
                  key: "pending" as const,
                  label: "Pending",
                  count: pendingCount,
                },
                {
                  key: "approved_unbilled" as const,
                  label: "Approved",
                  count: approvedCount,
                },
                {
                  key: "invoiced" as const,
                  label: "Invoiced",
                  count: invoicedCount,
                },
              ] as const
            ).map((item) => {
              const active = tab === item.key;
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
                        active
                          ? "text-xs font-bold text-foreground"
                          : "text-xs font-medium text-muted-foreground"
                      }
                    >
                      {item.label}
                    </Text>
                    {item.count !== undefined ? (
                      <View
                        className={cn(
                          "min-w-4.5 items-center justify-center overflow-hidden rounded-[999px] px-1.5 py-0.5",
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
            paddingBottom: Math.max(insets.bottom, 16) + 24,
          }}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={summary.isRefetching || entriesQuery.isRefetching}
              onRefresh={() => {
                void summary.refetch();
                void entriesQuery.refetch();
              }}
            />
          }
        >
          {/* Interactive Radio-Tile Summary KPI Cards */}
          {totals ? (
            <View className="flex-row gap-2.5">
              {/* 1. Total */}
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ selected: billabilityFilter === "all" }}
                onPress={() => setBillabilityFilter("all")}
                className={cn(
                  "flex-1 justify-between rounded-2xl border p-3 shadow-xs shadow-black/5",
                  billabilityFilter === "all"
                    ? "border-primary/50 bg-pastel-info/45"
                    : "border-border/80 bg-card",
                )}
              >
                <View className="flex-row items-center justify-between">
                  <View className="size-7 items-center justify-center rounded-lg bg-pastel-info">
                    <Icon as={Clock} size={14} className="text-primary" />
                  </View>
                  <View
                    className={cn(
                      "size-4 items-center justify-center rounded-full border",
                      billabilityFilter === "all"
                        ? "border-primary bg-primary"
                        : "border-border",
                    )}
                  >
                    {billabilityFilter === "all" ? (
                      <View className="size-1.5 rounded-full bg-white" />
                    ) : null}
                  </View>
                </View>

                <View className="mt-2.5 gap-0.5">
                  <Text
                    numberOfLines={1}
                    className="text-lg font-bold tracking-tight text-foreground"
                  >
                    {formatHours(totals.actual_minutes)}
                  </Text>
                  <Text
                    numberOfLines={1}
                    className="text-micro font-medium text-muted-foreground"
                  >
                    Total · {totals.worked_days}d
                  </Text>
                </View>
              </Pressable>

              {/* 2. Billable */}
              <Pressable
                accessibilityRole="button"
                accessibilityState={{
                  selected: billabilityFilter === "billable",
                }}
                onPress={() =>
                  setBillabilityFilter((prev) =>
                    prev === "billable" ? "all" : "billable",
                  )
                }
                className={cn(
                  "flex-1 justify-between rounded-2xl border p-3 shadow-xs shadow-black/5",
                  billabilityFilter === "billable"
                    ? "border-success/50 bg-pastel-success/45"
                    : "border-border/80 bg-card",
                )}
              >
                <View className="flex-row items-center justify-between">
                  <View className="size-7 items-center justify-center rounded-lg bg-pastel-success">
                    <Icon as={Briefcase} size={14} className="text-success" />
                  </View>
                  <View
                    className={cn(
                      "size-4 items-center justify-center rounded-full border",
                      billabilityFilter === "billable"
                        ? "border-success bg-success"
                        : "border-border",
                    )}
                  >
                    {billabilityFilter === "billable" ? (
                      <View className="size-1.5 rounded-full bg-white" />
                    ) : null}
                  </View>
                </View>

                <View className="mt-2.5 gap-0.5">
                  <Text
                    numberOfLines={1}
                    className="text-lg font-bold tracking-tight text-foreground"
                  >
                    {formatHours(totals.billable_minutes)}
                  </Text>
                  <Text
                    numberOfLines={1}
                    className="text-micro font-medium text-muted-foreground"
                  >
                    Billable
                  </Text>
                </View>
              </Pressable>

              {/* 3. Non-billable */}
              <Pressable
                accessibilityRole="button"
                accessibilityState={{
                  selected: billabilityFilter === "non_billable",
                }}
                onPress={() =>
                  setBillabilityFilter((prev) =>
                    prev === "non_billable" ? "all" : "non_billable",
                  )
                }
                className={cn(
                  "flex-1 justify-between rounded-2xl border p-3 shadow-xs shadow-black/5",
                  billabilityFilter === "non_billable"
                    ? "border-warning/50 bg-pastel-warning/45"
                    : "border-border/80 bg-card",
                )}
              >
                <View className="flex-row items-center justify-between">
                  <View className="size-7 items-center justify-center rounded-lg bg-pastel-warning">
                    <Icon as={Layers} size={14} className="text-warning" />
                  </View>
                  <View
                    className={cn(
                      "size-4 items-center justify-center rounded-full border",
                      billabilityFilter === "non_billable"
                        ? "border-warning bg-warning"
                        : "border-border",
                    )}
                  >
                    {billabilityFilter === "non_billable" ? (
                      <View className="size-1.5 rounded-full bg-white" />
                    ) : null}
                  </View>
                </View>

                <View className="mt-2.5 gap-0.5">
                  <Text
                    numberOfLines={1}
                    className="text-lg font-bold tracking-tight text-foreground"
                  >
                    {formatHours(totals.non_billable_minutes)}
                  </Text>
                  <Text
                    numberOfLines={1}
                    className="text-micro font-medium text-muted-foreground"
                  >
                    Non-billable
                  </Text>
                </View>
              </Pressable>
            </View>
          ) : null}

          {/* Consistent Search Input with Clear Button */}
          <View className="h-11 flex-row items-center gap-2 rounded-2xl border border-border/80 bg-card px-3.5">
            <Icon as={Search} size={15} className="text-muted-foreground" />
            <Input
              accessibilityLabel="Search time entries"
              placeholder="Search by person, project, or note..."
              value={search}
              onChangeText={setSearch}
              className="h-full flex-1 border-0 bg-transparent px-0 py-0 text-sm shadow-none sm:h-full"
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
            error={
              entriesQuery.error ??
              summary.error ??
              actions.approve.error ??
              actions.returnEntries.error ??
              actions.invoice.error
            }
            loading={entriesQuery.isLoading || summary.isLoading}
            skeletonVariant="cards"
          />

          {!entriesQuery.isLoading && entries.length === 0 ? (
            <EmptyState
              icon={Clock}
              title="No time entries found"
              description="Try switching review queues or clearing your search filter."
            />
          ) : null}

                    {/* Best-in-Class 2-Band Time Entry Cards */}
          <View className="gap-3">
            {entries.map((entry) => {
              const review = reviewTone(entry.review_status);
              const isSelected = selected.includes(entry.id);
              const isPendingReview =
                canReview && entry.review_status === "pending";
              const isInvoiceable =
                canInvoice &&
                entry.review_status === "approved" &&
                entry.billing_status === "unbilled" &&
                entry.billability === "billable";

              const personName = entry.person?.full_name ?? "Member";
              const personObj = entry.person
                ? {
                    id: entry.person.id ?? entry.id,
                    name: personName,
                    image:
                      (
                        entry.person as {
                          image?: string | null;
                          avatar_url?: string | null;
                        }
                      ).image ??
                      (entry.person as { avatar_url?: string | null })
                        .avatar_url ??
                      null,
                  }
                : null;

              const rawWorkTitle = entry.work_item?.title?.trim();
              const hasRealWorkItem =
                Boolean(rawWorkTitle) &&
                rawWorkTitle?.toLowerCase() !== "time entry";
              const cleanNote = entry.work_note?.trim() || "";

              const primaryHeadline = hasRealWorkItem
                ? `${entry.work_item?.key ? `${entry.work_item.key} · ` : ""}${rawWorkTitle}`
                : cleanNote || "Logged work session";

              const secondaryNote =
                hasRealWorkItem &&
                cleanNote &&
                cleanNote.toLowerCase() !== rawWorkTitle?.toLowerCase()
                  ? cleanNote
                  : null;

              const projectBreadcrumb = [
                entry.project?.name ?? "Project",
                entry.milestone?.name,
              ]
                .filter(Boolean)
                .join(" · ");

              const toggleSelect = () => {
                if (!isPendingReview) return;
                setSelected((previous) =>
                  previous.includes(entry.id)
                    ? previous.filter((id) => id !== entry.id)
                    : [...previous, entry.id],
                );
              };

              return (
                <Pressable
                  key={entry.id}
                  accessibilityRole={isPendingReview ? "checkbox" : undefined}
                  accessibilityState={
                    isPendingReview ? { checked: isSelected } : undefined
                  }
                  disabled={!isPendingReview}
                  onPress={toggleSelect}
                  className={cn(
                    "overflow-hidden rounded-2xl border bg-card shadow-xs shadow-black/5",
                    isSelected
                      ? "border-primary bg-pastel-info/20"
                      : "border-border/80",
                    isPendingReview && "active:opacity-95",
                  )}
                >
                  {/* Top Band: Selection + Title-First Headline + Status Pill + Project Breadcrumb */}
                  <View className="gap-2 px-4 pb-3 pt-3.5">
                    <View className="flex-row items-start justify-between gap-2.5">
                      <View className="min-w-0 flex-1 flex-row items-start gap-2.5">
                        {isPendingReview ? (
                          <Checkbox
                            accessibilityLabel={`Select time entry ${entry.id}`}
                            checked={isSelected}
                            onCheckedChange={toggleSelect}
                            className="mt-0.5 size-5 rounded-full"
                          />
                        ) : null}

                        <Text
                          numberOfLines={2}
                          className="flex-1 text-subhead font-bold leading-5 text-foreground"
                        >
                          {primaryHeadline}
                        </Text>
                      </View>

                      <View
                        className={cn(
                          "overflow-hidden rounded-[999px] px-2.5 py-0.5",
                          review.bg,
                        )}
                      >
                        <Text
                          className={cn(
                            "bg-transparent text-micro font-semibold",
                            review.text,
                          )}
                        >
                          {review.label}
                        </Text>
                      </View>
                    </View>

                    {secondaryNote ? (
                      <Text
                        numberOfLines={2}
                        className="text-xs leading-4 text-muted-foreground"
                      >
                        {secondaryNote}
                      </Text>
                    ) : null}

                    <View className="flex-row items-center gap-1.5">
                      <Icon
                        as={FolderKanban}
                        size={12}
                        className="text-muted-foreground"
                      />
                      <Text
                        numberOfLines={1}
                        className="flex-1 text-xs text-muted-foreground"
                      >
                        {projectBreadcrumb}
                      </Text>
                    </View>
                  </View>

                  {/* Tinted Footer Strip: Hours + Date + Billability on Left, Person Avatar + Name on Right */}
                  <View className="flex-row items-center justify-between gap-2 border-t border-border/50 bg-muted/35 px-4 py-2">
                    <View className="min-w-0 flex-1 flex-row flex-wrap items-center gap-1.5">
                      <View className="flex-row items-center gap-1 overflow-hidden rounded-[999px] bg-pastel-info px-2 py-0.5">
                        <Icon as={Clock} size={11} className="text-primary" />
                        <Text className="bg-transparent text-micro font-bold text-primary">
                          {formatHours(entry.minutes)}
                        </Text>
                      </View>

                      <View
                        className={cn(
                          "overflow-hidden rounded-[999px] px-2 py-0.5",
                          entry.billability === "billable"
                            ? "bg-pastel-success"
                            : "bg-muted",
                        )}
                      >
                        <Text
                          className={cn(
                            "bg-transparent text-micro font-semibold",
                            entry.billability === "billable"
                              ? "text-success"
                              : "text-muted-foreground",
                          )}
                        >
                          {entry.billability === "billable"
                            ? "Billable"
                            : "Non-billable"}
                        </Text>
                      </View>

                      <Text
                        numberOfLines={1}
                        className="text-micro font-medium text-muted-foreground"
                      >
                      {formatWorkDateTime(entry.work_date)}
                      </Text>
                    </View>

                    {personObj ? (
                      <View className="flex-row items-center gap-1.5 pl-1">
                        <BoardAvatars people={[personObj]} max={1} />
                        <Text
                          numberOfLines={1}
                          className="max-w-24 text-micro font-semibold text-foreground"
                        >
                          {personName.split(" ")[0]}
                        </Text>
                      </View>
                    ) : null}
                  </View>

                  {/* Action Row (Pending Review or Ready to Invoice) */}
                  {isPendingReview ? (
                    <View className="flex-row gap-2 border-t border-border/50 bg-card px-4 py-2.5">
                      <Button
                        variant="navy"
                        size="sm"
                        className="h-9 flex-1 rounded-xl"
                        disabled={actions.approve.isPending}
                        onPress={() => actions.approve.mutate([entry.id])}
                      >
                        <Icon
                          as={CheckCircle2}
                          size={14}
                          className="text-white"
                        />
                        <Text className="text-xs font-semibold text-white">
                          Approve
                        </Text>
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-9 flex-1 gap-1.5 rounded-xl border-border/80"
                        disabled={actions.returnEntries.isPending}
                        onPress={() => {
                          setActionInput("");
                          setActionInputError(null);
                          setActionModal({
                            kind: "return",
                            entryIds: [entry.id],
                          });
                        }}
                      >
                        <Icon
                          as={RotateCcw}
                          size={13}
                          className="text-foreground"
                        />
                        <Text className="text-xs font-semibold text-foreground">
                          Return
                        </Text>
                      </Button>
                    </View>
                  ) : isInvoiceable ? (
                    <View className="flex-row border-t border-border/50 bg-card px-4 py-2.5">
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-9 flex-1 gap-1.5 rounded-xl border-border/80"
                        disabled={actions.invoice.isPending}
                        onPress={() => {
                          const defaultRef = `INV-${entry.work_date.slice(0, 10).replace(/-/g, "")}`;
                          setActionInput(defaultRef);
                          setActionInputError(null);
                          setActionModal({
                            kind: "invoice",
                            entryIds: [entry.id],
                            defaultRef,
                          });
                        }}
                      >
                        <Icon
                          as={Receipt}
                          size={13}
                          className="text-foreground"
                        />
                        <Text className="text-xs font-semibold text-foreground">
                          Mark invoiced
                        </Text>
                      </Button>
                    </View>
                  ) : null}
                </Pressable>
              );
            })}
          </View>


          <LoadMore {...entriesQuery} />
        </ScrollView>

        {/* Sticky Bulk Selection Bar with Safe-Area Clearance */}
        {canReview && selectedIds.length > 0 ? (
          <View
            style={{ paddingBottom: Math.max(insets.bottom, 14) }}
            className="flex-row items-center gap-2.5 border-t border-border/80 bg-card px-4 pt-3 shadow-sm shadow-black/5"
          >
            <View className="flex-1">
              <Text className="text-sm font-bold text-foreground">
                {selectedIds.length} selected
              </Text>
              <Text className="text-xs text-muted-foreground">
                {formatHours(
                  selectedEntries.reduce(
                    (total, entry) => total + entry.minutes,
                    0,
                  ),
                )}{" "}
                pending review
              </Text>
            </View>
            <Button
              variant="outline"
              className="h-10 rounded-xl border-border/80 px-3.5"
              disabled={actions.returnEntries.isPending}
              onPress={() => {
                setActionInput("");
                setActionInputError(null);
                setActionModal({
                  kind: "return",
                  entryIds: selectedIds,
                  clearSelection: true,
                });
              }}
            >
              <Text className="text-xs font-semibold text-foreground">
                Return
              </Text>
            </Button>
            <Button
              variant="navy"
              className="h-10 rounded-xl px-4"
              disabled={
                actions.approve.isPending || actions.returnEntries.isPending
              }
              onPress={() =>
                actions.approve.mutate(selectedIds, {
                  onSuccess: () => setSelected([]),
                })
              }
            >
              <Text className="text-xs font-semibold text-white">Approve</Text>
            </Button>
          </View>
        ) : null}
      </View>

      {/* Return / Invoice Bottom Sheet */}
      <Dialog
        open={Boolean(actionModal)}
        onOpenChange={(open) => {
          if (!open) {
            setActionModal(null);
            setActionInputError(null);
          }
        }}
      >
        <DialogContent variant="sheet" className="gap-3.5 px-5 pt-3">
          <View className="mx-auto h-1 w-10 rounded-full bg-border" />
          <DialogHeader className="border-b border-border/70 pb-3 pr-10 text-left">
            <DialogTitle className="text-lg font-bold tracking-tight text-foreground">
              {actionModal?.kind === "invoice"
                ? "Mark as invoiced"
                : "Return time entries"}
            </DialogTitle>
            <Text className="text-xs text-muted-foreground">
              {actionModal?.kind === "invoice"
                ? "Attach an invoice reference number for billing"
                : "Send back to the team member with a note"}
            </Text>
          </DialogHeader>

          <View className="gap-1.5">
            <Text className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              {actionModal?.kind === "invoice"
                ? "Invoice reference"
                : "Return reason"}
            </Text>
            <Input
              accessibilityLabel={
                actionModal?.kind === "invoice"
                  ? "Invoice reference"
                  : "Return reason"
              }
              placeholder={
                actionModal?.kind === "invoice"
                  ? "e.g. INV-2026-001"
                  : "Explain what needs clarification..."
              }
              multiline={actionModal?.kind === "return"}
              textAlignVertical={
                actionModal?.kind === "return" ? "top" : "center"
              }
              maxLength={actionModal?.kind === "invoice" ? 50 : 500}
              value={actionInput}
              onChangeText={(text) => {
                setActionInput(text);
                setActionInputError(null);
              }}
              className={cn(
                "rounded-xl border-border/80 bg-background px-3.5",
                actionModal?.kind === "return" ? "min-h-24 py-2.5" : "h-11",
              )}
            />
            {actionInputError ? (
              <Text className="text-xs font-medium text-destructive">
                {actionInputError}
              </Text>
            ) : null}
          </View>

          <View className="flex-row gap-2.5 border-t border-border/70 pt-3">
            <Button
              variant="outline"
              className="h-11 rounded-xl border-border/80 px-4"
              onPress={() => {
                setActionModal(null);
                setActionInputError(null);
              }}
            >
              <Text className="text-sm font-semibold text-muted-foreground">
                Cancel
              </Text>
            </Button>
            <Button
              variant="navy"
              className="h-11 flex-1 rounded-xl"
              disabled={
                actions.returnEntries.isPending || actions.invoice.isPending
              }
              onPress={() => {
                if (!actionModal) return;
                const trimmed = actionInput.trim();
                if (actionModal.kind === "return") {
                  if (trimmed.length < 3) {
                    setActionInputError("Enter at least 3 characters.");
                    return;
                  }
                  actions.returnEntries.mutate(
                    { entryIds: actionModal.entryIds, reason: trimmed },
                    {
                      onSuccess: () => {
                        if (actionModal.clearSelection) setSelected([]);
                        setActionModal(null);
                      },
                    },
                  );
                } else {
                  if (trimmed.length < 1) {
                    setActionInputError("Enter an invoice reference.");
                    return;
                  }
                  actions.invoice.mutate(
                    {
                      entryIds: actionModal.entryIds,
                      invoiceReference: trimmed,
                    },
                    { onSuccess: () => setActionModal(null) },
                  );
                }
              }}
            >
              <Text className="text-sm font-semibold text-white">
                {actionModal?.kind === "invoice"
                  ? "Mark invoiced"
                  : "Return entries"}
              </Text>
            </Button>
          </View>
        </DialogContent>
      </Dialog>
    </FeatureScreen>
  );
}
