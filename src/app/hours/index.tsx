import { useLocalSearchParams } from "expo-router";
import {
  Calendar,
  Check,
  ChevronDown,
  Clock,
  Receipt,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react-native";
import { useMemo, useState } from "react";
import { Pressable, RefreshControl, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { FeatureScreen } from "@/components/layout/feature-screen";
import { ApiFeedback, LoadMore } from "@/components/ui/api-feedback";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { Text } from "@/components/ui/text";
import {
  useHoursActions,
  useHoursEntries,
  useHoursQueueCounts,
  useHoursSummary,
} from "@/lib/api/hooks/use-hours";
import type {
  HoursBillability,
  HoursEntry,
  HoursFilters,
  HoursQueue,
} from "@/lib/api/types";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/store/use-auth-store";

type HoursTab = "pending" | "approved_unbilled" | "invoiced" | "all";
type DateRangeKey = "7d" | "10d" | "30d" | "all";

const DATE_RANGES: { key: DateRangeKey; label: string; days?: number }[] = [
  { key: "all", label: "All time" },
  { key: "7d", label: "Last 7 days", days: 7 },
  { key: "10d", label: "Last 10 days", days: 10 },
  { key: "30d", label: "Last 30 days", days: 30 },
];

function formatLocalYmd(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function formatHours(minutes: number): string {
  const rounded = Math.round((minutes / 60) * 10) / 10;
  if (rounded === 0) return "0h";
  return `${rounded.toFixed(1).replace(/\.0$/, "")}h`;
}

function formatEntryDate(entry: HoursEntry): string {
  // Always anchor on the entry's real work_date so backdated logs never show the wrong day.
  if (/^\d{4}-\d{2}-\d{2}$/.test(entry.work_date)) {
    const [y, m, d] = entry.work_date.split("-").map(Number);
    const workDateLabel = new Date(y, m - 1, d).toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
    });
    const createdMs = entry.created_at ? Date.parse(entry.created_at) : NaN;
    if (Number.isFinite(createdMs)) {
      const created = new Date(createdMs);
      if (formatLocalYmd(created) === entry.work_date) {
        const time = created.toLocaleTimeString(undefined, {
          hour: "numeric",
          minute: "2-digit",
        });
        return `${workDateLabel}, ${time}`;
      }
    }
    return workDateLabel;
  }
  return entry.work_date;
}

function statusPillTone(entry: HoursEntry) {
  if (entry.billing_status === "invoiced") {
    return {
      bg: "bg-pastel-info",
      text: "text-primary",
      label: "Invoiced",
    };
  }
  if (entry.review_status === "approved") {
    return {
      bg: "bg-pastel-success",
      text: "text-success",
      label: "Approved",
    };
  }
  if (entry.review_status === "returned") {
    return {
      bg: "bg-destructive/10",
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
  if (
    raw === "pending" ||
    raw === "approved_unbilled" ||
    raw === "invoiced" ||
    raw === "all"
  ) {
    return raw;
  }
  return "pending";
}

function buildDateFilter(
  range: DateRangeKey,
): Pick<HoursFilters, "work_date_after" | "work_date_before"> {
  const config = DATE_RANGES.find((r) => r.key === range);
  if (!config?.days) return {};
  const end = new Date();
  const start = new Date();
  start.setDate(end.getDate() - (config.days - 1));
  return {
    work_date_after: formatLocalYmd(start),
    work_date_before: formatLocalYmd(end),
  };
}

export default function HoursScreen() {
  const params = useLocalSearchParams<{ tab?: string }>();
  const insets = useSafeAreaInsets();
  const unitId = Number(useAuthStore((s) => s.selectedWorkspace.id));
  const [selectedState, setSelectedState] = useState<{
    unitId: number;
    ids: number[];
  }>({ unitId, ids: [] });
  const selected = useMemo(
    () => (selectedState.unitId === unitId ? selectedState.ids : []),
    [selectedState, unitId],
  );
  const setSelected = (next: number[] | ((prev: number[]) => number[])) =>
    setSelectedState((prev) => {
      const base = prev.unitId === unitId ? prev.ids : [];
      return {
        unitId,
        ids: typeof next === "function" ? next(base) : next,
      };
    });
  const [tab, setTab] = useState<HoursTab>(() => resolveHoursTab(params.tab));
  const [dateRange, setDateRange] = useState<DateRangeKey>("all");
  const [dateSheetOpen, setDateSheetOpen] = useState(false);
  const [billability, setBillability] = useState<"all" | HoursBillability>("all");
  const [filterSheetOpen, setFilterSheetOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [actionModal, setActionModal] = useState<
    | { kind: "return"; entryIds: number[]; clearSelection?: boolean }
    | { kind: "invoice"; entryIds: number[]; defaultRef: string }
    | null
  >(null);
  const [actionInput, setActionInput] = useState("");
  const [actionInputError, setActionInputError] = useState<string | null>(null);

  const dateFilter = useMemo(() => buildDateFilter(dateRange), [dateRange]);
  const summaryFilters = useMemo<HoursFilters>(
    () => ({
      ...dateFilter,
      ...(billability !== "all" ? { billability } : {}),
    }),
    [dateFilter, billability],
  );
  const countFilters = useMemo<HoursFilters>(
    () => ({
      ...summaryFilters,
      ...(search.trim() ? { search: search.trim() } : {}),
    }),
    [summaryFilters, search],
  );
  const filters = useMemo<HoursFilters>(
    () => ({
      ...countFilters,
      ...(tab !== "all" ? { queue: tab as HoursQueue } : {}),
    }),
    [countFilters, tab],
  );

  const summary = useHoursSummary(unitId, summaryFilters);
  const queueCounts = useHoursQueueCounts(unitId, countFilters);
  const entriesQuery = useHoursEntries(unitId, filters);
  const actions = useHoursActions(unitId);

  const canReview = queueCounts.data?.permissions.can_review ?? false;
  const canInvoice = queueCounts.data?.permissions.can_invoice ?? false;

  const entries = useMemo(
    () => entriesQuery.data?.pages.flatMap((page) => page.results) ?? [],
    [entriesQuery.data],
  );

  const totals = summary.data?.totals;
  const selectedEntries = entries.filter(
    (entry) => selected.includes(entry.id) && entry.review_status === "pending",
  );
  const selectedIds = selectedEntries.map((entry) => entry.id);
  const selectedMinutes = selectedEntries.reduce(
    (total, entry) => total + entry.minutes,
    0,
  );
  const activeRangeLabel =
    DATE_RANGES.find((r) => r.key === dateRange)?.label ?? "All time";

  const queueTabs: { key: HoursTab; label: string; count?: number }[] = [
    { key: "pending", label: "Pending", count: queueCounts.data?.pending },
    {
      key: "approved_unbilled",
      label: "Approved",
      count: queueCounts.data?.approved_unbilled,
    },
    { key: "invoiced", label: "Invoiced", count: queueCounts.data?.invoiced },
    { key: "all", label: "All", count: queueCounts.data?.all },
  ];

  function toggleSelected(entryId: number) {
    setSelected((prev) =>
      prev.includes(entryId)
        ? prev.filter((id) => id !== entryId)
        : [...prev, entryId],
    );
  }

  return (
    <FeatureScreen
      title="Hours & Billing"
      subtitle="Logged hours, review queues & billing"
    >
      <ScrollView
        className="flex-1 bg-background"
        contentContainerClassName="gap-3 px-4 pb-8 pt-4"
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={
              summary.isRefetching ||
              queueCounts.isRefetching ||
              entriesQuery.isRefetching
            }
            onRefresh={() => {
              void summary.refetch();
              void queueCounts.refetch();
              void entriesQuery.refetch();
            }}
          />
        }
      >
        {/* Summary KPI Strip */}
        <Card className="flex-row items-center rounded-2xl border-border/75 bg-card px-4 py-3 shadow-none">
          <View className="flex-1 gap-0.5">
            <Text className="text-xs font-medium text-muted-foreground">
              Total
            </Text>
            <Text className="text-xl font-bold tracking-tight text-foreground">
              {totals ? formatHours(totals.actual_minutes) : "—"}
            </Text>
          </View>
          <View className="h-9 w-px bg-border/60" />
          <View className="flex-1 gap-0.5 pl-4">
            <Text className="text-xs font-medium text-muted-foreground">
              Billable
            </Text>
            <Text className="text-xl font-bold tracking-tight text-success">
              {totals ? formatHours(totals.billable_minutes) : "—"}
            </Text>
          </View>
          <View className="h-9 w-px bg-border/60" />
          <View className="flex-1 gap-0.5 pl-4">
            <Text className="text-xs font-medium text-muted-foreground">
              Non-billable
            </Text>
            <Text className="text-xl font-bold tracking-tight text-foreground">
              {totals ? formatHours(totals.non_billable_minutes) : "—"}
            </Text>
          </View>
        </Card>

        {/* Date Range Pill */}
        <View className="flex-row items-center">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Date range: ${activeRangeLabel}`}
            onPress={() => setDateSheetOpen(true)}
            className="flex-row items-center gap-1.5 rounded-full border border-border/80 bg-card px-3 py-1.5 active:bg-secondary/60"
          >
            <Icon as={Calendar} size={13} className="text-muted-foreground" />
            <Text className="text-xs font-semibold text-foreground">
              {activeRangeLabel}
            </Text>
            <Icon as={ChevronDown} size={13} className="text-muted-foreground" />
          </Pressable>
        </View>

        {/* Unified Segmented Queue Pill Bar (all 4 live counts visible) */}
        <View className="flex-row items-center rounded-full border border-border/50 bg-secondary/75 p-1">
          {queueTabs.map((item) => {
            const active = tab === item.key;
            return (
              <Pressable
                key={item.key}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                onPress={() => {
                  setTab(item.key);
                  setSelected([]);
                }}
                className={cn(
                  "flex-1 flex-row items-center justify-center gap-1 rounded-full px-1.5 py-2",
                  active && "bg-brand-navy",
                )}
              >
                <Text
                  numberOfLines={1}
                  className={cn(
                    "text-caption font-semibold",
                    active ? "text-white" : "text-foreground/80",
                  )}
                >
                  {item.label}
                </Text>
                {item.count !== undefined ? (
                  <Text
                    numberOfLines={1}
                    className={cn(
                      "text-micro font-semibold",
                      active ? "text-white/80" : "text-muted-foreground",
                    )}
                  >
                    {item.count}
                  </Text>
                ) : null}
              </Pressable>
            );
          })}
        </View>

        {/* Pill Search Bar + Circular Filter Button */}
        <View className="flex-row items-center gap-2">
          <View className="flex-1 flex-row items-center rounded-full border border-border/80 bg-card px-3.5">
            <Icon as={Search} size={16} className="text-muted-foreground" />
            <Input
              accessibilityLabel="Search time entries"
              placeholder="Search person, project or note"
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
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Filter billability"
            onPress={() => setFilterSheetOpen(true)}
            className={cn(
              "size-11 items-center justify-center rounded-full border active:bg-secondary/70",
              billability !== "all"
                ? "border-primary bg-pastel-info/55"
                : "border-border/80 bg-card",
            )}
          >
            <Icon
              as={SlidersHorizontal}
              size={17}
              className={
                billability !== "all" ? "text-primary" : "text-foreground"
              }
            />
          </Pressable>
        </View>

        {billability !== "all" ? (
          <View className="flex-row items-center">
            <Pressable
              accessibilityRole="button"
              onPress={() => setBillability("all")}
              className="flex-row items-center gap-1.5 rounded-full bg-pastel-info px-3 py-1"
            >
              <Text className="text-xs font-semibold text-primary">
                {billability === "billable"
                  ? "Billable only"
                  : "Non-billable only"}
              </Text>
              <Icon as={X} size={12} className="text-primary" />
            </Pressable>
          </View>
        ) : null}

        <ApiFeedback
          error={
            entriesQuery.error ??
            summary.error ??
            queueCounts.error ??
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
            description="Try switching review queues, date range, or clearing your search."
          />
        ) : null}

        {/* Time Entry Cards */}
        <View className="gap-2.5">
          {entries.map((entry) => {
            const pill = statusPillTone(entry);
            const selectable = canReview && entry.review_status === "pending";
            const isSelected = selectable && selected.includes(entry.id);
            const canMarkInvoiced =
              canInvoice &&
              entry.review_status === "approved" &&
              entry.billing_status === "unbilled" &&
              entry.billability === "billable";
            const subtitle = [
              entry.milestone?.name || entry.project?.name,
              entry.work_item?.title || entry.work_note,
            ]
              .filter(Boolean)
              .join(" · ");

            return (
              <Pressable
                key={entry.id}
                accessibilityRole={selectable ? "checkbox" : "button"}
                accessibilityState={
                  selectable ? { checked: isSelected } : undefined
                }
                accessibilityLabel={
                  selectable
                    ? `Select time entry ${entry.id}`
                    : `${entry.person?.full_name ?? "Member"} ${formatHours(entry.minutes)}`
                }
                disabled={!selectable}
                onPress={() => {
                  if (selectable) toggleSelected(entry.id);
                }}
                className={cn(
                  "rounded-2xl border bg-card px-3.5 py-3",
                  isSelected
                    ? "border-primary bg-pastel-info/15"
                    : "border-border/75",
                )}
              >
                <View className="flex-row items-start gap-3">
                  {selectable ? (
                    <View
                      className={cn(
                        "mt-0.5 size-6 items-center justify-center rounded-full border",
                        isSelected
                          ? "border-primary bg-primary"
                          : "border-border bg-card",
                      )}
                    >
                      {isSelected ? (
                        <Icon as={Check} size={13} className="text-white" />
                      ) : null}
                    </View>
                  ) : null}

                  <View className="min-w-0 flex-1 gap-1">
                    <View className="flex-row items-start justify-between gap-2">
                      <Text
                        numberOfLines={2}
                        className="flex-1 text-subhead font-bold leading-5 text-foreground"
                      >
                        {entry.person?.full_name ?? "Member"}
                      </Text>
                      <Text className="text-subhead font-bold text-brand-navy dark:text-primary">
                        {formatHours(entry.minutes)}
                      </Text>
                    </View>

                    {subtitle ? (
                      <Text
                        numberOfLines={1}
                        className="text-xs text-muted-foreground"
                      >
                        {subtitle}
                      </Text>
                    ) : null}

                    <View className="mt-1 flex-row items-center justify-between gap-2">
                      <View className="flex-row flex-wrap items-center gap-2">
                        <View className="flex-row items-center gap-1">
                          <Icon
                            as={Calendar}
                            size={12}
                            className="text-muted-foreground"
                          />
                          <Text className="text-xs text-muted-foreground">
                            {formatEntryDate(entry)}
                          </Text>
                        </View>
                        <Badge
                          variant="secondary"
                          className={cn(
                            "rounded-full border-0 px-2.5 py-0.5",
                            pill.bg,
                          )}
                        >
                          <Text
                            className={cn("text-micro font-semibold", pill.text)}
                          >
                            {pill.label}
                          </Text>
                        </Badge>
                      </View>

                      {canMarkInvoiced ? (
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-7 gap-1 rounded-full px-2.5"
                          disabled={actions.invoice.isPending}
                          onPress={() => {
                            const defaultRef = `INV-${entry.work_date.replace(/-/g, "")}`;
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
                            size={12}
                            className="text-foreground"
                          />
                          <Text className="text-micro font-semibold">
                            Invoice
                          </Text>
                        </Button>
                      ) : null}
                    </View>
                  </View>
                </View>
              </Pressable>
            );
          })}
        </View>

        <LoadMore {...entriesQuery} />
      </ScrollView>

      {/* Sticky Bulk Action Bar */}
      {canReview && selectedIds.length > 0 ? (
        <View
          style={{ paddingBottom: Math.max(insets.bottom, 12) }}
          className="flex-row items-center gap-3 border-t border-border/75 bg-card px-4 pt-3"
        >
          <View className="flex-1">
            <Text className="text-sm font-bold text-foreground">
              {selectedIds.length} selected
            </Text>
            <Text className="text-xs text-muted-foreground">
              {formatHours(selectedMinutes)}
            </Text>
          </View>
          <Button
            variant="outline"
            className="h-10 rounded-full px-5"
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
            <Text className="text-sm font-semibold">Return</Text>
          </Button>
          <Button
            variant="navy"
            className="h-10 gap-1.5 rounded-full px-5"
            disabled={
              actions.approve.isPending || actions.returnEntries.isPending
            }
            onPress={() =>
              actions.approve.mutate(selectedIds, {
                onSuccess: () => setSelected([]),
              })
            }
          >
            <Icon as={Check} size={15} className="text-white" />
            <Text className="text-sm font-semibold text-white">Approve</Text>
          </Button>
        </View>
      ) : null}

      {/* Date Range Sheet */}
      <Dialog open={dateSheetOpen} onOpenChange={setDateSheetOpen}>
        <DialogContent variant="sheet" className="gap-3 px-5 pb-6 pt-4">
          <DialogHeader className="text-left">
            <DialogTitle className="text-lg font-bold">Date range</DialogTitle>
          </DialogHeader>
          <View className="overflow-hidden rounded-2xl border border-border/80 bg-card">
            {DATE_RANGES.map((item, idx) => {
              const active = dateRange === item.key;
              return (
                <Pressable
                  key={item.key}
                  accessibilityRole="button"
                  onPress={() => {
                    setDateRange(item.key);
                    setSelected([]);
                    setDateSheetOpen(false);
                  }}
                  className={cn(
                    "flex-row items-center justify-between px-4 py-3.5 active:bg-secondary/60",
                    idx > 0 && "border-t border-border/60",
                  )}
                >
                  <Text
                    className={cn(
                      "text-sm",
                      active
                        ? "font-bold text-primary"
                        : "font-medium text-foreground",
                    )}
                  >
                    {item.label}
                  </Text>
                  {active ? (
                    <Icon as={Check} size={16} className="text-primary" />
                  ) : null}
                </Pressable>
              );
            })}
          </View>
        </DialogContent>
      </Dialog>

      {/* Billability Filter Sheet */}
      <Dialog open={filterSheetOpen} onOpenChange={setFilterSheetOpen}>
        <DialogContent variant="sheet" className="gap-3 px-5 pb-6 pt-4">
          <DialogHeader className="text-left">
            <DialogTitle className="text-lg font-bold">
              Filter entries
            </DialogTitle>
          </DialogHeader>
          <View className="overflow-hidden rounded-2xl border border-border/80 bg-card">
            {(
              [
                { key: "all", label: "All entries" },
                { key: "billable", label: "Billable only" },
                { key: "non_billable", label: "Non-billable only" },
              ] as const
            ).map((item, idx) => {
              const active = billability === item.key;
              return (
                <Pressable
                  key={item.key}
                  accessibilityRole="button"
                  onPress={() => {
                    setBillability(item.key);
                    setSelected([]);
                    setFilterSheetOpen(false);
                  }}
                  className={cn(
                    "flex-row items-center justify-between px-4 py-3.5 active:bg-secondary/60",
                    idx > 0 && "border-t border-border/60",
                  )}
                >
                  <Text
                    className={cn(
                      "text-sm",
                      active
                        ? "font-bold text-primary"
                        : "font-medium text-foreground",
                    )}
                  >
                    {item.label}
                  </Text>
                  {active ? (
                    <Icon as={Check} size={16} className="text-primary" />
                  ) : null}
                </Pressable>
              );
            })}
          </View>
        </DialogContent>
      </Dialog>

      {/* Return / Invoice Modal */}
      <Dialog
        open={Boolean(actionModal)}
        onOpenChange={(open) => {
          if (!open) {
            setActionModal(null);
            setActionInputError(null);
          }
        }}
      >
        <DialogContent variant="sheet" className="gap-4 px-5 pb-6 pt-4">
          <DialogHeader className="text-left">
            <DialogTitle className="text-lg font-bold">
              {actionModal?.kind === "invoice"
                ? "Mark as invoiced"
                : "Return time entries"}
            </DialogTitle>
          </DialogHeader>
          <ApiFeedback
            error={
              actionModal?.kind === "invoice"
                ? actions.invoice.error
                : actions.returnEntries.error
            }
          />
          <View className="gap-1.5">
            <Text className="text-xs font-semibold text-muted-foreground">
              {actionModal?.kind === "invoice"
                ? "Invoice reference (1–50 characters)"
                : "Return reason (3–500 characters)"}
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
              maxLength={actionModal?.kind === "invoice" ? 50 : 500}
              value={actionInput}
              onChangeText={(text) => {
                setActionInput(text);
                setActionInputError(null);
              }}
              className={cn(
                "rounded-xl",
                actionModal?.kind === "return" && "min-h-20 py-2.5",
              )}
            />
            {actionInputError ? (
              <Text className="text-xs text-destructive">
                {actionInputError}
              </Text>
            ) : null}
          </View>
          <View className="flex-row gap-2">
            <Button
              variant="outline"
              className="flex-1 rounded-xl"
              onPress={() => {
                setActionModal(null);
                setActionInputError(null);
              }}
            >
              <Text>Cancel</Text>
            </Button>
            <Button
              variant="navy"
              className="flex-1 rounded-xl"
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
              <Text>
                {actionModal?.kind === "invoice" ? "Mark invoiced" : "Return"}
              </Text>
            </Button>
          </View>
        </DialogContent>
      </Dialog>
    </FeatureScreen>
  );
}
