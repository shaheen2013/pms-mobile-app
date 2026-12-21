import { useLocalSearchParams } from "expo-router";
import { CheckCircle2, Clock, Receipt, RotateCcw } from "lucide-react-native";
import { useMemo, useState } from "react";
import { RefreshControl, ScrollView, View } from "react-native";
import { FeatureScreen } from "@/components/layout/feature-screen";
import { ApiFeedback, LoadMore } from "@/components/ui/api-feedback";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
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
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Text } from "@/components/ui/text";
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

function formatHours(minutes: number): string {
  const hrs = minutes / 60;
  return `${hrs.toFixed(1)}h`;
}

function reviewTone(status: HoursEntry["review_status"]) {
  if (status === "approved") {
    return {
      bg: "bg-pastel-success border-success/30",
      text: "text-success",
      label: "Approved",
    };
  }
  if (status === "returned") {
    return {
      bg: "bg-destructive/10 border-destructive/25",
      text: "text-destructive",
      label: "Returned",
    };
  }
  return {
    bg: "bg-pastel-warning border-warning/30",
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
  const [selected, setSelected] = useState<number[]>([]);
  const [tab, setTab] = useState<HoursTab>(() => resolveHoursTab(params.tab));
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
  const entries =
    entriesQuery.data?.pages.flatMap((page) => page.results) ?? [];

  const totals = summary.data?.totals;
  const selectedEntries = entries.filter(entry => selected.includes(entry.id) && entry.review_status === "pending");
  const selectedIds = selectedEntries.map(entry => entry.id);

  return (
    <FeatureScreen
      title="Hours & Billing"
      subtitle="Logged hours, review queues & billing"
    >
      <ScrollView
        className="flex-1 bg-background"
        contentContainerClassName="gap-4 px-4 pb-8 pt-5"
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

      {totals ? (
        <View className="flex-row gap-2.5">
          <Card className="flex-1 gap-1 rounded-2xl p-3.5 shadow-none">
            <Text className="text-xs font-medium text-muted-foreground">
              Total
            </Text>
            <Text className="text-xl font-bold text-foreground">
              {formatHours(totals.actual_minutes)}
            </Text>
            <Text className="text-xs text-muted-foreground">
              {totals.worked_days} days
            </Text>
          </Card>
          <Card className="flex-1 gap-1 rounded-2xl border-success/25 bg-pastel-success/40 p-3.5 shadow-none">
            <Text className="text-xs font-medium text-success">Billable</Text>
            <Text className="text-xl font-bold text-success">
              {formatHours(totals.billable_minutes)}
            </Text>
            <Text className="text-xs text-muted-foreground">
              Client work
            </Text>
          </Card>
          <Card className="flex-1 gap-1 rounded-2xl bg-secondary/50 p-3.5 shadow-none">
            <Text className="text-xs font-medium text-muted-foreground">
              Non-billable
            </Text>
            <Text className="text-xl font-bold text-foreground">
              {formatHours(totals.non_billable_minutes)}
            </Text>
            <Text className="text-xs text-muted-foreground">Internal</Text>
          </Card>
        </View>
      ) : null}

      <Tabs value={tab} onValueChange={(v) => setTab(v as HoursTab)}>
        <TabsList>
          <TabsTrigger value="all">
            <Text>All</Text>
          </TabsTrigger>
          <TabsTrigger value="pending">
            <Text>Pending</Text>
          </TabsTrigger>
          <TabsTrigger value="approved_unbilled">
            <Text>Approved</Text>
          </TabsTrigger>
          <TabsTrigger value="invoiced">
            <Text>Invoiced</Text>
          </TabsTrigger>
        </TabsList>
      </Tabs>

      <Input
        accessibilityLabel="Search time entries"
        placeholder="Search by person, project, or note..."
        value={search}
        onChangeText={setSearch}
        className="h-11 rounded-xl bg-card"
      />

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

      <View className="gap-3">
        {entries.map((entry) => {
          const review = reviewTone(entry.review_status);
          return (
            <Card key={entry.id} className={cn("gap-3 rounded-2xl p-4 shadow-none", selected.includes(entry.id) && "border-primary bg-pastel-info/35")}>
              <View className="flex-row items-start justify-between gap-2">
                {canReview && entry.review_status === "pending" ? <Checkbox accessibilityLabel={`Select time entry ${entry.id}`} checked={selected.includes(entry.id)} onCheckedChange={checked => setSelected(previous => checked ? [...previous.filter(id => id !== entry.id), entry.id] : previous.filter(id => id !== entry.id))} className="mt-1 size-5 rounded-full" /> : null}
                <View className="min-w-0 flex-1 gap-0.5">
                  <Text
                    numberOfLines={1}
                    className="text-sm font-bold text-foreground"
                  >
                    {entry.person?.full_name ?? "Member"}
                  </Text>
                  <Text
                    numberOfLines={1}
                    className="text-xs text-muted-foreground"
                  >
                    {entry.project?.name ?? "Project"}
                    {entry.milestone?.name ? ` · ${entry.milestone.name}` : ""}
                  </Text>
                </View>
                <Badge variant="outline" className={cn("border", review.bg)}>
                  <Text className={cn("text-xs font-semibold", review.text)}>
                    {review.label}
                  </Text>
                </Badge>
              </View>

              <View className="gap-1 rounded-xl bg-secondary/45 px-3 py-2.5">
                <Text
                  numberOfLines={1}
                  className="text-xs font-semibold text-foreground"
                >
                  {entry.work_item?.key ? `${entry.work_item.key} · ` : ""}
                  {entry.work_item?.title ?? "Time entry"}
                </Text>
                {entry.work_note ? (
                  <Text
                    numberOfLines={2}
                    className="text-xs text-muted-foreground"
                  >
                    {entry.work_note}
                  </Text>
                ) : null}
              </View>

              <View className="flex-row items-center justify-between gap-2">
                <View className="flex-row items-center gap-2">
                  <Badge variant="secondary" className="border-0 bg-pastel-info">
                    <Icon
                      as={Clock}
                      size={11}
                      className="text-primary"
                    />
                    <Text className="text-xs font-bold text-primary">
                      {formatHours(entry.minutes)}
                    </Text>
                  </Badge>
                  <Text className="text-xs text-muted-foreground">
                    {entry.work_date}
                  </Text>
                </View>

                <Badge
                  variant="outline"
                  className={cn(
                    entry.billability === "billable"
                      ? "border-success/30 bg-pastel-success"
                      : "border-border bg-secondary/40",
                  )}
                >
                  <Text
                    className={cn(
                      "text-xs font-semibold",
                      entry.billability === "billable"
                        ? "text-success"
                        : "text-muted-foreground",
                    )}
                  >
                    {entry.billability === "billable"
                      ? "Billable"
                      : "Non-billable"}
                  </Text>
                </Badge>
              </View>

              {canReview && entry.review_status === "pending" ? (
                <View className="flex-row gap-2 border-t border-border/60 pt-2.5">
                  <Button
                    variant="navy"
                    size="sm"
                    className="flex-1 rounded-xl"
                    disabled={actions.approve.isPending}
                    onPress={() => actions.approve.mutate([entry.id])}
                  >
                    <Icon as={CheckCircle2} size={14} className="text-white" />
                    <Text className="text-xs font-semibold text-white">
                      Approve
                    </Text>
                  </Button>
                  <Button
                    variant="outline"
                    className="flex-1 gap-1.5 rounded-xl"
                    disabled={actions.returnEntries.isPending}
                    onPress={() => {
                      setActionInput("");
                      setActionInputError(null);
                      setActionModal({ kind: "return", entryIds: [entry.id] });
                    }}
                  >
                    <Icon
                      as={RotateCcw}
                      size={13}
                      className="text-foreground"
                    />
                    <Text>Return</Text>
                  </Button>
                </View>
              ) : canInvoice &&
                entry.review_status === "approved" &&
                entry.billing_status === "unbilled" &&
                entry.billability === "billable" ? (
                <View className="flex-row border-t border-border/60 pt-2.5">
                  <Button
                    variant="outline"
                    className="flex-1 gap-1.5 rounded-xl"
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
                    <Icon as={Receipt} size={13} className="text-foreground" />
                    <Text>Mark invoiced</Text>
                  </Button>
                </View>
              ) : null}
            </Card>
          );
        })}
      </View>

      <LoadMore {...entriesQuery} />
      </ScrollView>
      {canReview && selectedIds.length > 0 ? <View className="flex-row items-center gap-3 border-t border-border bg-background px-4 py-4">
        <View className="flex-1"><Text className="font-bold">{selectedIds.length} selected</Text><Text className="text-xs text-muted-foreground">{formatHours(selectedEntries.reduce((total, entry) => total + entry.minutes, 0))}</Text></View>
        <Button variant="outline" className="rounded-full" disabled={actions.returnEntries.isPending} onPress={() => { setActionInput(""); setActionInputError(null); setActionModal({ kind: "return", entryIds: selectedIds, clearSelection: true }); }}><Text>Return</Text></Button>
        <Button variant="navy" className="rounded-full" disabled={actions.approve.isPending || actions.returnEntries.isPending} onPress={() => actions.approve.mutate(selectedIds, {onSuccess: () => setSelected([])})}><Text>Approve</Text></Button>
      </View> : null}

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
              <Text className="text-xs text-destructive">{actionInputError}</Text>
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
                {actionModal?.kind === "invoice"
                  ? "Mark invoiced"
                  : "Return"}
              </Text>
            </Button>
          </View>
        </DialogContent>
      </Dialog>
    </FeatureScreen>
  );
}
