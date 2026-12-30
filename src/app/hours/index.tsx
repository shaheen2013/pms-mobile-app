import { useLocalSearchParams } from "expo-router";
import {
  Briefcase,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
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

type HoursTab = "all" | HoursQueue;
type BillabilityFilter = "all" | HoursBillability;
type DateRangeKey = "all" | "7d" | "10d" | "30d";
type TimeFormat = "12h" | "24h";

const DATE_RANGES: {
  key: DateRangeKey;
  label: string;
  description: string;
  days?: number;
}[] = [
  {
    key: "all",
    label: "All time",
    description: "Every logged time entry in this workspace",
  },
  {
    key: "7d",
    label: "Last 7 days",
    description: "Entries logged over the past week",
    days: 7,
  },
  {
    key: "10d",
    label: "Last 10 days",
    description: "Entries logged over the past 10 days",
    days: 10,
  },
  {
    key: "30d",
    label: "Last 30 days",
    description: "Entries logged over the past 30 days",
    days: 30,
  },
];

function formatLocalYmd(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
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

function formatHours(minutes: number): string {
  const rounded = Math.round((minutes / 60) * 10) / 10;
  if (rounded === 0) return "0h";
  return `${rounded.toFixed(1).replace(/\.0$/, "")}h`;
}

function formatClockTime(date: Date, format: TimeFormat): string {
  const hours24 = date.getHours();
  const mins = String(date.getMinutes()).padStart(2, "0");
  if (format === "24h") {
    return `${String(hours24).padStart(2, "0")}:${mins}`;
  }
  const period = hours24 >= 12 ? "PM" : "AM";
  const hours12 = hours24 % 12 === 0 ? 12 : hours24 % 12;
  return `${hours12}:${mins} ${period}`;
}

function formatEntryDateOnly(entry: HoursEntry): string {
  const rawDate = (entry.work_date ?? "").slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(rawDate)) {
    const [y, m, d] = rawDate.split("-").map(Number);
    const parsedWorkDate = new Date(y, m - 1, d);
    return parsedWorkDate.toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  }
  return rawDate;
}

function formatEntryTimeOnly(
  entry: HoursEntry,
  timeFormat: TimeFormat,
): string | null {
  const rawDate = (entry.work_date ?? "").slice(0, 10);
  const createdMs = entry.created_at ? Date.parse(entry.created_at) : NaN;
  if (Number.isFinite(createdMs)) {
    const created = new Date(createdMs);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(rawDate) || formatLocalYmd(created) === rawDate) {
      return formatClockTime(created, timeFormat);
    }
  }
  return null;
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
  const [billabilityFilter, setBillabilityFilter] =
    useState<BillabilityFilter>("all");
  const [dateRange, setDateRange] = useState<DateRangeKey>("all");
  const [timeFormat, setTimeFormat] = useState<TimeFormat>("12h");
  const [dateSheetOpen, setDateSheetOpen] = useState(false);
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
      ...(billabilityFilter !== "all"
        ? { billability: billabilityFilter }
        : {}),
    }),
    [dateFilter, billabilityFilter],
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
      ...(tab !== "all" ? { queue: tab } : {}),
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
  const totalCount = queueCounts.data?.all;
  const pendingCount = queueCounts.data?.pending;
  const approvedCount = queueCounts.data?.approved_unbilled;
  const invoicedCount = queueCounts.data?.invoiced;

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

  return (
    <FeatureScreen
      title="Hours & Billing"
      subtitle="Logged hours, review queues & billing"
    >
      <View className="flex-1 bg-background">
        {/* Sticky Flush Underline Mother Tab Bar */}
        <Tabs
          value={tab}
          onValueChange={(v) => {
            setTab(v as HoursTab);
            setSelected([]);
          }}
        >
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
          {/* Interactive Radio-Tile Summary KPI Cards */}
          {totals ? (
            <View className="flex-row gap-2.5">
              {/* 1. Total */}
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ selected: billabilityFilter === "all" }}
                onPress={() => {
                  setBillabilityFilter("all");
                  setSelected([]);
                }}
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
                onPress={() => {
                  setBillabilityFilter((prev) =>
                    prev === "billable" ? "all" : "billable",
                  );
                  setSelected([]);
                }}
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
                onPress={() => {
                  setBillabilityFilter((prev) =>
                    prev === "non_billable" ? "all" : "non_billable",
                  );
                  setSelected([]);
                }}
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

          {/* Date Range + 12h / 24h Format Filter Row */}
          <View className="flex-row items-center justify-between gap-2">
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Date range: ${activeRangeLabel}`}
              onPress={() => setDateSheetOpen(true)}
              className="flex-row items-center gap-1.5 rounded-full border border-border/80 bg-card px-3.5 py-1.5 active:bg-secondary/60"
            >
              <Icon as={Calendar} size={13} className="text-primary" />
              <Text className="text-xs font-semibold text-foreground">
                {activeRangeLabel}
              </Text>
              <Icon
                as={ChevronDown}
                size={13}
                className="text-muted-foreground"
              />
            </Pressable>

            {/* 12h / 24h Segmented Toggle Pill */}
            <View
              accessibilityRole="radiogroup"
              accessibilityLabel="Time format"
              className="flex-row items-center rounded-full border border-border/80 bg-card p-0.5"
            >
              {(["12h", "24h"] as const).map((fmt) => {
                const active = timeFormat === fmt;
                return (
                  <Pressable
                    key={fmt}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: active }}
                    onPress={() => setTimeFormat(fmt)}
                    className={cn(
                      "rounded-full px-2.5 py-1",
                      active ? "bg-brand-navy" : "bg-transparent",
                    )}
                  >
                    <Text
                      className={cn(
                        "text-micro font-bold uppercase",
                        active ? "text-white" : "text-muted-foreground",
                      )}
                    >
                      {fmt}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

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

          {/* Refined Time Entry Cards */}
          <View className="gap-3">
            {entries.map((entry) => {
              const pill = statusPillTone(entry);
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

              const dateLabel = formatEntryDateOnly(entry);
              const timeLabel = formatEntryTimeOnly(entry, timeFormat);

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
                  {/* Top Band: Headline + Status Pill + Project + Duration & Assignee */}
                  <View className="gap-2.5 px-4 pb-3 pt-3.5">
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
                          "shrink-0 overflow-hidden rounded-[999px] px-2.5 py-0.5",
                          pill.bg,
                        )}
                      >
                        <Text
                          className={cn(
                            "bg-transparent text-micro font-semibold",
                            pill.text,
                          )}
                        >
                          {pill.label}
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
                        className="shrink-0 text-muted-foreground"
                      />
                      <Text
                        numberOfLines={1}
                        className="flex-1 text-xs text-muted-foreground"
                      >
                        {projectBreadcrumb}
                      </Text>
                    </View>

                    {/* Duration + Billability + Member Row */}
                    <View className="flex-row items-center justify-between gap-2 pt-0.5">
                      <View className="flex-row items-center gap-1.5">
                        <View className="flex-row items-center gap-1 overflow-hidden rounded-[999px] bg-pastel-info px-2.5 py-0.5">
                          <Icon as={Clock} size={11} className="text-primary" />
                          <Text className="bg-transparent text-micro font-bold text-primary">
                            {formatHours(entry.minutes)}
                          </Text>
                        </View>

                        <View
                          className={cn(
                            "overflow-hidden rounded-[999px] px-2.5 py-0.5",
                            entry.billability === "billable"
                              ? "bg-pastel-success"
                              : "bg-secondary",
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
                      </View>

                      {personObj ? (
                        <View className="flex-row items-center gap-1.5">
                          <BoardAvatars people={[personObj]} max={1} />
                          <Text
                            numberOfLines={1}
                            className="max-w-28 text-xs font-semibold text-foreground"
                          >
                            {personName}
                          </Text>
                        </View>
                      ) : null}
                    </View>
                  </View>

                  {/* Bottom Footer Strip: Date Only on Left, Time Only on Right */}
                  <View className="flex-row items-center justify-between border-t border-border/50 bg-secondary/35 px-4 py-2">
                    <View className="flex-row items-center gap-1.5">
                      <Icon
                        as={Calendar}
                        size={12}
                        className="text-muted-foreground"
                      />
                      <Text className="text-micro font-semibold text-foreground">
                        {dateLabel}
                      </Text>
                    </View>

                    {timeLabel ? (
                      <View className="flex-row items-center gap-1 rounded-md bg-background/80 px-2 py-0.5">
                        <Icon
                          as={Clock}
                          size={11}
                          className="text-muted-foreground"
                        />
                        <Text
                          style={{ fontVariant: ["tabular-nums"] }}
                          className="text-micro font-bold text-muted-foreground"
                        >
                          {timeLabel}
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

        {/* Safe-Area Sticky Bulk Action Bar */}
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
      </View>

      {/* Date Range Sheet (Consistent Bottom Sheet Pattern) */}
      <Dialog open={dateSheetOpen} onOpenChange={setDateSheetOpen}>
        <DialogContent variant="sheet" className="gap-3.5 px-5 pt-3">
          <View className="mx-auto h-1 w-10 rounded-full bg-border" />
          <DialogHeader className="border-b border-border/70 pb-3.5 pr-10 text-left">
            <View className="flex-row items-center gap-2.5">
              <View className="size-9 shrink-0 items-center justify-center rounded-xl bg-pastel-info">
                <Icon as={Calendar} size={17} className="text-primary" />
              </View>
              <View className="min-w-0 flex-1">
                <DialogTitle className="text-lg font-bold tracking-tight text-foreground">
                  Date range
                </DialogTitle>
                <Text className="text-xs text-muted-foreground">
                  Filter logged hours by work date
                </Text>
              </View>
            </View>
          </DialogHeader>

          <View className="gap-2 pb-2">
            {DATE_RANGES.map((item) => {
              const active = dateRange === item.key;
              return (
                <Pressable
                  key={item.key}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: active }}
                  onPress={() => {
                    setDateRange(item.key);
                    setSelected([]);
                    setDateSheetOpen(false);
                  }}
                  className={cn(
                    "flex-row items-center justify-between gap-3 rounded-2xl border px-3.5 py-3 active:bg-secondary/40",
                    active
                      ? "border-primary/45 bg-pastel-info/45"
                      : "border-border/75 bg-card",
                  )}
                >
                  <View className="min-w-0 flex-1 flex-row items-center gap-3">
                    <View
                      className={cn(
                        "size-8 shrink-0 items-center justify-center rounded-xl",
                        active ? "bg-pastel-info" : "bg-secondary",
                      )}
                    >
                      <Icon
                        as={Calendar}
                        size={15}
                        className={
                          active ? "text-primary" : "text-muted-foreground"
                        }
                      />
                    </View>
                    <View className="min-w-0 flex-1 gap-0.5">
                      <Text
                        numberOfLines={1}
                        className={cn(
                          "text-sm",
                          active
                            ? "font-bold text-primary"
                            : "font-semibold text-foreground",
                        )}
                      >
                        {item.label}
                      </Text>
                      <Text
                        numberOfLines={1}
                        className="text-xs text-muted-foreground"
                      >
                        {item.description}
                      </Text>
                    </View>
                  </View>

                  {active ? (
                    <View className="size-6 shrink-0 items-center justify-center rounded-full bg-pastel-info">
                      <Icon as={Check} size={13} className="text-primary" />
                    </View>
                  ) : null}
                </Pressable>
              );
            })}
          </View>
        </DialogContent>
      </Dialog>

      {/* Return / Invoice Sheet (Consistent Bottom Sheet Pattern) */}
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
          <DialogHeader className="border-b border-border/70 pb-3.5 pr-10 text-left">
            <View className="flex-row items-center gap-2.5">
              <View className="size-9 shrink-0 items-center justify-center rounded-xl bg-pastel-info">
                <Icon
                  as={actionModal?.kind === "invoice" ? Receipt : RotateCcw}
                  size={17}
                  className="text-primary"
                />
              </View>
              <View className="min-w-0 flex-1">
                <DialogTitle className="text-lg font-bold tracking-tight text-foreground">
                  {actionModal?.kind === "invoice"
                    ? "Mark as invoiced"
                    : "Return time entries"}
                </DialogTitle>
                <Text className="text-xs text-muted-foreground">
                  {actionModal?.kind === "invoice"
                    ? "Attach an invoice reference number"
                    : "Send back to the team member with a note"}
                </Text>
              </View>
            </View>
          </DialogHeader>

          <ApiFeedback
            error={
              actionModal?.kind === "invoice"
                ? actions.invoice.error
                : actions.returnEntries.error
            }
          />

          <View className="gap-1.5">
            <Text className="text-micro font-bold uppercase tracking-wider text-muted-foreground">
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
                {actionModal?.kind === "invoice" ? "Mark invoiced" : "Return"}
              </Text>
            </Button>
          </View>
        </DialogContent>
      </Dialog>
    </FeatureScreen>
  );
}
