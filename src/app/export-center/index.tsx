import {
  AlertCircle,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  Download,
  FileSpreadsheet,
  FolderKanban,
  RotateCcw,
  Search,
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
import { ApiFeedback, LoadMore } from "@/components/ui/api-feedback";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  SheetScrollView,
} from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Text } from "@/components/ui/text";
import { BoardAvatars } from "@/features/boards/board-ui";
import {
  EXPORT_SHEETS,
  type ExportFormat,
  type ExportStatus,
  type ProductExportSection,
} from "@/lib/api/exports";
import {
  useBusinessUnitProjects,
  useCurrentEmployee,
} from "@/lib/api/hooks/use-business-units";
import {
  useCreateProductExport,
  useExportHistory,
  useRegenerateExportRun,
} from "@/lib/api/hooks/use-exports";
import { useUnitPermissions } from "@/lib/api/hooks/use-permissions";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/store/use-auth-store";

type ExportTab = "new" | "history";

const DELIVERY_SECTIONS: ProductExportSection[] = [
  "milestones",
  "features",
  "tasks",
  "subtasks",
  "acceptance_criteria",
];

const KNOWLEDGE_SECTIONS: ProductExportSection[] = [
  "product_brief",
  "discovery_log",
  "competitors",
  "meetings",
  "documents",
  "credentials",
];

const ALL_SECTIONS: ProductExportSection[] = [
  ...DELIVERY_SECTIONS,
  ...KNOWLEDGE_SECTIONS,
];

const FORMAT_OPTIONS: { key: ExportFormat; label: string }[] = [
  { key: "xlsx", label: "Excel (.xlsx)" },
  { key: "csv", label: "CSV" },
  { key: "pdf", label: "PDF" },
];

function formatBytes(bytes: number | null): string | null {
  if (!bytes || bytes <= 0) return null;
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatRunAgo(raw?: string | null): string {
  if (!raw) return "";
  const ms = Date.parse(raw);
  if (!Number.isFinite(ms)) return "";
  const diffMin = Math.max(1, Math.floor((Date.now() - ms) / 60_000));
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay}d ago`;
  return new Date(ms).toLocaleDateString([], {
    month: "short",
    day: "numeric",
  });
}

function statusTone(status: ExportStatus) {
  if (status === "ready") {
    return { bg: "bg-pastel-success", text: "text-success", label: "Ready" };
  }
  if (status === "failed") {
    return {
      bg: "bg-destructive/12",
      text: "text-destructive",
      label: "Failed",
    };
  }
  return {
    bg: "bg-pastel-warning",
    text: "text-warning",
    label: "Processing",
  };
}

export default function ExportCenterScreen() {
  const selectedWorkspace = useAuthStore((s) => s.selectedWorkspace);
  const unitId = Number(selectedWorkspace.id);
  const insets = useSafeAreaInsets();

  const [tab, setTab] = useState<ExportTab>("new");
  const [productSheetOpen, setProductSheetOpen] = useState(false);
  const [productSearch, setProductSearch] = useState("");
  const [selectedProjectState, setSelectedProjectState] = useState<{
    unitId: number;
    id?: number;
  }>({ unitId });
  const [format, setFormat] = useState<ExportFormat>("xlsx");
  const [sections, setSections] = useState<ProductExportSection[]>([
    "milestones",
    "features",
    "tasks",
    "subtasks",
  ]);
  const [includeArchived, setIncludeArchived] = useState(false);
  const [successBanner, setSuccessBanner] = useState<{
    unitId: number;
    text: string;
  } | null>(null);
  const [regeneratingId, setRegeneratingId] = useState<number | null>(null);

  const selectedProjectId =
    selectedProjectState.unitId === unitId
      ? selectedProjectState.id
      : undefined;
  const setSelectedProjectId = (id?: number) =>
    setSelectedProjectState({ unitId, id });
  const successMessage =
    successBanner?.unitId === unitId ? successBanner.text : null;
  const setSuccessMessage = (text: string | null) =>
    setSuccessBanner(text ? { unitId, text } : null);

  const projectsQuery = useBusinessUnitProjects(unitId);
  const historyQuery = useExportHistory(unitId);
  const createExport = useCreateProductExport(unitId);
  const regenerate = useRegenerateExportRun(unitId);
  const me = useCurrentEmployee();
  const perms = useUnitPermissions(unitId);

  function canRegenerateRun(run: {
    exporter_id: number | null;
    exporter_email: string | null;
    exporter: string | null;
  }): boolean {
    if (perms.isSuperuser) return true;
    if (!run.exporter_id && !run.exporter_email && !run.exporter) return true;
    if (!me.data?.id && !me.data?.email) return true;
    if (run.exporter_id && run.exporter_id === me.data.id) return true;
    if (
      run.exporter_email &&
      me.data.email &&
      run.exporter_email.toLowerCase() === me.data.email.toLowerCase()
    ) {
      return true;
    }
    if (
      run.exporter &&
      (run.exporter.toLowerCase() === me.data.full_name?.toLowerCase() ||
        run.exporter.toLowerCase() === me.data.email?.toLowerCase())
    ) {
      return true;
    }
    return false;
  }

  const selectableProjects = useMemo(() => {
    const list = projectsQuery.data ?? [];
    const active = list.filter((p) => p.active);
    return active.length > 0 ? active : list;
  }, [projectsQuery.data]);

  const filteredSheetProjects = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    if (!q) return selectableProjects;
    return selectableProjects.filter((p) => p.title.toLowerCase().includes(q));
  }, [selectableProjects, productSearch]);

  const resolvedProject = useMemo(() => {
    if (selectedProjectId) {
      const found = selectableProjects.find((p) => p.id === selectedProjectId);
      if (found) return found;
    }
    return selectableProjects[0];
  }, [selectableProjects, selectedProjectId]);

  const runs = useMemo(
    () => historyQuery.data?.pages.flatMap((page) => page.results) ?? [],
    [historyQuery.data],
  );
  const historyCount = historyQuery.data?.pages[0]?.count ?? runs.length;

  function toggleSection(section: ProductExportSection) {
    setSections((prev) =>
      prev.includes(section)
        ? prev.filter((item) => item !== section)
        : [...prev, section],
    );
  }

  function handleExport() {
    if (!resolvedProject) return;
    setSuccessMessage(null);
    createExport.mutate(
      {
        input: {
          product_id: resolvedProject.id,
          sections,
          include_archived: includeArchived,
          format,
        },
        productName: resolvedProject.title,
      },
      {
        onSuccess: (res) => {
          setSuccessMessage(
            res.shared
              ? `Exported ${res.fileName}.`
              : "Export request queued. Check History shortly.",
          );
        },
      },
    );
  }

  function renderSectionGroup(title: string, items: ProductExportSection[]) {
    return (
      <View className="gap-2">
        <Text className="px-0.5 text-xs font-bold uppercase tracking-wider text-muted-foreground">
          {title}
        </Text>
        <View className="overflow-hidden rounded-2xl border border-border/80 bg-card shadow-xs shadow-black/5">
          {items.map((section, idx) => {
            const checked = sections.includes(section);
            const label = EXPORT_SHEETS[section].label;
            return (
              <Pressable
                key={section}
                accessibilityRole="checkbox"
                accessibilityState={{ checked }}
                onPress={() => toggleSection(section)}
                className={cn(
                  "flex-row items-center justify-between gap-3 px-4 py-3 active:bg-secondary/50",
                  checked && "bg-pastel-info/20",
                  idx > 0 && "border-t border-border/60",
                )}
              >
                <Text
                  className={cn(
                    "flex-1 text-sm",
                    checked
                      ? "font-bold text-foreground"
                      : "font-medium text-muted-foreground",
                  )}
                >
                  {label}
                </Text>
                <View
                  className={cn(
                    "size-5.5 items-center justify-center rounded-full border",
                    checked
                      ? "border-primary bg-primary"
                      : "border-border bg-background",
                  )}
                >
                  {checked ? (
                    <Icon as={Check} size={12} className="text-white" />
                  ) : null}
                </View>
              </Pressable>
            );
          })}
        </View>
      </View>
    );
  }

  return (
    <FeatureScreen
      title="Export Center"
      subtitle="Export product workbooks & history"
    >
      <View className="flex-1 bg-background">
        {/* Sticky Flush Underline Mother Tab Bar */}
        <Tabs
          value={tab}
          onValueChange={(next) => setTab(next as ExportTab)}
        >
          <TabsList className="h-12 w-full flex-row rounded-none border-b border-border bg-card px-2 py-0">
            {(
              [
                { key: "new" as const, label: "New Export" },
                {
                  key: "history" as const,
                  label: "History",
                  count: historyCount > 0 ? historyCount : undefined,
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
                  <View className="flex-row items-center justify-center gap-1.5">
                    <Text
                      numberOfLines={1}
                      className={
                        active
                          ? "text-sm font-bold text-foreground"
                          : "text-sm font-medium text-muted-foreground"
                      }
                    >
                      {item.label}
                    </Text>
                    {"count" in item && item.count !== undefined ? (
                      <View
                        className={cn(
                          "min-w-5 items-center justify-center overflow-hidden rounded-[999px] px-1.5 py-0.5",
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
            paddingBottom: Math.max(insets.bottom, 16) + 28,
          }}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={
                projectsQuery.isRefetching || historyQuery.isRefetching
              }
              onRefresh={() => {
                void projectsQuery.refetch();
                void historyQuery.refetch();
              }}
            />
          }
        >
          <ApiFeedback
            error={
              projectsQuery.error ??
              historyQuery.error ??
              createExport.error ??
              regenerate.error
            }
            loading={
              tab === "new" ? projectsQuery.isLoading : historyQuery.isLoading
            }
            skeletonVariant="cards"
          />

          {successMessage ? (
            <View className="flex-row items-center gap-2.5 rounded-2xl border border-success/30 bg-pastel-success px-3.5 py-3">
              <Icon as={CheckCircle2} size={16} className="text-success" />
              <Text className="flex-1 text-xs font-semibold text-success">
                {successMessage}
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Dismiss export notice"
                hitSlop={8}
                onPress={() => setSuccessMessage(null)}
              >
                <Icon as={X} size={14} className="text-success" />
              </Pressable>
            </View>
          ) : null}

          {/* New Export Tab */}
          {tab === "new" ? (
            selectableProjects.length === 0 && !projectsQuery.isLoading ? (
              <EmptyState
                icon={FolderKanban}
                title="No products available"
                description="Add or activate a product in this workspace to run an export."
              />
            ) : (
              <View className="gap-4">
                {/* Product Bottom-Sheet Selector Card */}
                <View className="gap-1.5">
                  <Text className="px-0.5 text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    Product
                  </Text>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Select product to export"
                    onPress={() => {
                      setProductSearch("");
                      setProductSheetOpen(true);
                    }}
                    className="flex-row items-center justify-between gap-3 rounded-2xl border border-border/80 bg-card px-3.5 py-3 shadow-xs shadow-black/5 active:bg-secondary/40"
                  >
                    <View className="min-w-0 flex-1 flex-row items-center gap-3">
                      <View className="size-9 shrink-0 items-center justify-center rounded-xl bg-pastel-info">
                        <Icon
                          as={FolderKanban}
                          size={17}
                          className="text-primary"
                        />
                      </View>
                      <Text
                        numberOfLines={1}
                        className="flex-1 text-sm font-bold text-foreground"
                      >
                        {resolvedProject?.title ?? "Choose a product"}
                      </Text>
                    </View>
                    <View className="size-7 items-center justify-center rounded-full bg-secondary">
                      <Icon
                        as={ChevronDown}
                        size={14}
                        className="text-foreground"
                      />
                    </View>
                  </Pressable>
                </View>

                {/* Output Format */}
                <View className="gap-1.5">
                  <Text className="px-0.5 text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    Format
                  </Text>
                  <View className="flex-row gap-2">
                    {FORMAT_OPTIONS.map((opt) => {
                      const active = format === opt.key;
                      return (
                        <Pressable
                          key={opt.key}
                          accessibilityRole="radio"
                          accessibilityState={{ selected: active }}
                          onPress={() => setFormat(opt.key)}
                          className={cn(
                            "flex-1 items-center justify-center rounded-full border py-2.5",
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
                            {opt.label}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>

                {/* Worksheets Header + Select All / Clear */}
                <View className="flex-row items-center justify-between px-0.5 pt-0.5">
                  <View className="flex-row items-center gap-2">
                    <Text className="text-xs font-bold uppercase tracking-wider text-foreground">
                      Worksheets
                    </Text>
                    <View className="overflow-hidden rounded-[999px] bg-pastel-info px-2 py-0.5">
                      <Text className="text-micro font-bold text-primary">
                        {sections.length} selected
                      </Text>
                    </View>
                  </View>

                  <Pressable
                    accessibilityRole="button"
                    onPress={() => {
                      LayoutAnimation.configureNext(
                        LayoutAnimation.Presets.easeInEaseOut,
                      );
                      setSections(
                        sections.length === ALL_SECTIONS.length
                          ? []
                          : [...ALL_SECTIONS],
                      );
                    }}
                  >
                    <Text className="text-xs font-bold text-primary">
                      {sections.length === ALL_SECTIONS.length
                        ? "Clear all"
                        : "Select all"}
                    </Text>
                  </Pressable>
                </View>

                {renderSectionGroup("Delivery", DELIVERY_SECTIONS)}
                {renderSectionGroup("Knowledge & Vault", KNOWLEDGE_SECTIONS)}

                {/* Include Archived Switch */}
                <View className="flex-row items-center justify-between gap-3 rounded-2xl border border-border/80 bg-card px-4 py-3.5 shadow-xs shadow-black/5">
                  <View className="flex-1 gap-0.5">
                    <Text className="text-sm font-bold text-foreground">
                      Include archived items
                    </Text>
                    <Text className="text-xs text-muted-foreground">
                      Export archived tasks and milestones as well
                    </Text>
                  </View>
                  <Switch
                    checked={includeArchived}
                    accessibilityLabel="Include archived items"
                    onCheckedChange={setIncludeArchived}
                  />
                </View>
              </View>
            )
          ) : null}

          {/* History Tab: Enhanced 2-Band Export Cards */}
          {tab === "history" ? (
            <View className="gap-3">
              {!historyQuery.isLoading && runs.length === 0 ? (
                <EmptyState
                  icon={FileSpreadsheet}
                  title="No exports yet"
                  description="Exports you run in this workspace will appear here for quick regeneration."
                />
              ) : null}

              {runs.map((run) => {
                const tone = statusTone(run.status);
                const sizeLabel = formatBytes(run.size_bytes);
                const ago = formatRunAgo(run.created_at);
                const isRegenerating =
                  regenerate.isPending && regeneratingId === run.id;

                const sheetLabels = run.sheets
                  .map((key) =>
                    key in EXPORT_SHEETS
                      ? EXPORT_SHEETS[key as ProductExportSection].label
                      : key.replace(/_/g, " "),
                  )
                  .filter(Boolean);

                const exporterPerson = run.exporter
                  ? {
                      id: run.exporter_id ?? run.id,
                      name: run.exporter,
                      image: null,
                    }
                  : null;

                return (
                  <View
                    key={run.id}
                    className="overflow-hidden rounded-2xl border border-border/80 bg-card shadow-xs shadow-black/5"
                  >
                    {/* Top Band: Format Squircle + Product Title + Status Pill + File/Sheet Summary */}
                    <View className="gap-2.5 px-4 pb-3 pt-3.5">
                      <View className="flex-row items-start justify-between gap-2.5">
                        <View className="min-w-0 flex-1 flex-row items-center gap-3">
                          <View className="size-10 shrink-0 items-center justify-center rounded-xl bg-pastel-info">
                            <Icon
                              as={FileSpreadsheet}
                              size={18}
                              className="text-primary"
                            />
                          </View>

                          <View className="min-w-0 flex-1 gap-0.5">
                            <View className="flex-row items-center gap-1.5">
                              <Text
                                numberOfLines={1}
                                className="shrink text-subhead font-bold text-foreground"
                              >
                                {run.product || run.file_name}
                              </Text>
                              <View className="shrink-0 overflow-hidden rounded-[999px] bg-secondary px-2 py-0.5">
                                <Text className="bg-transparent text-micro font-bold uppercase text-foreground">
                                  {run.format}
                                </Text>
                              </View>
                            </View>

                            <Text
                              numberOfLines={1}
                              className="text-xs text-muted-foreground"
                            >
                              {[run.file_name, sizeLabel]
                                .filter(Boolean)
                                .join(" · ")}
                            </Text>
                          </View>
                        </View>

                        <View
                          className={cn(
                            "shrink-0 overflow-hidden rounded-[999px] px-2.5 py-0.5",
                            tone.bg,
                          )}
                        >
                          <Text
                            className={cn(
                              "bg-transparent text-micro font-bold",
                              tone.text,
                            )}
                          >
                            {tone.label}
                          </Text>
                        </View>
                      </View>

                      {/* Included Worksheet Pills */}
                      {sheetLabels.length > 0 ? (
                        <View className="flex-row flex-wrap items-center gap-1.5">
                          {sheetLabels.slice(0, 3).map((label) => (
                            <View
                              key={label}
                              className="overflow-hidden rounded-[999px] bg-muted/80 px-2.5 py-0.5"
                            >
                              <Text className="text-micro font-medium text-muted-foreground">
                                {label}
                              </Text>
                            </View>
                          ))}
                          {sheetLabels.length > 3 ? (
                            <View className="overflow-hidden rounded-[999px] bg-pastel-info/70 px-2 py-0.5">
                              <Text className="text-micro font-bold text-primary">
                                +{sheetLabels.length - 3} more
                              </Text>
                            </View>
                          ) : null}
                        </View>
                      ) : null}

                      {run.error ? (
                        <View className="flex-row items-center gap-1.5 rounded-xl bg-destructive/10 px-3 py-2">
                          <Icon
                            as={AlertCircle}
                            size={13}
                            className="text-destructive"
                          />
                          <Text
                            numberOfLines={2}
                            className="flex-1 text-xs text-destructive"
                          >
                            {run.error}
                          </Text>
                        </View>
                      ) : null}
                    </View>

                    {/* Tinted Footer Strip: Exporter Avatar + Timestamp on Left, Regenerate CTA on Right */}
                    <View className="flex-row items-center justify-between gap-2 border-t border-border/50 bg-muted/35 px-4 py-2">
                      <View className="min-w-0 flex-1 flex-row items-center gap-2">
                        {exporterPerson ? (
                          <BoardAvatars people={[exporterPerson]} max={1} />
                        ) : (
                          <Icon
                            as={Clock}
                            size={12}
                            className="text-muted-foreground"
                          />
                        )}
                        <Text
                          numberOfLines={1}
                          className="flex-1 text-micro font-medium text-muted-foreground"
                        >
                          {[run.exporter?.split(" ")[0], ago]
                            .filter(Boolean)
                            .join(" · ") || "Completed"}
                        </Text>
                      </View>

                      {canRegenerateRun(run) ? (
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-7 gap-1 rounded-full border-0 bg-pastel-info px-3"
                          disabled={regenerate.isPending}
                          onPress={() => {
                            setSuccessMessage(null);
                            setRegeneratingId(run.id);
                            regenerate.mutate(run, {
                              onSuccess: (res) => {
                                setSuccessMessage(
                                  res.shared
                                    ? `Regenerated ${res.fileName}.`
                                    : "Regeneration started.",
                                );
                              },
                              onSettled: () => setRegeneratingId(null),
                            });
                          }}
                        >
                          <Icon
                            as={RotateCcw}
                            size={11}
                            className="text-primary"
                          />
                          <Text className="text-micro font-bold text-primary">
                            {isRegenerating ? "Working..." : "Regenerate"}
                          </Text>
                        </Button>
                      ) : (
                        <View className="overflow-hidden rounded-[999px] bg-card px-2.5 py-0.5">
                          <Text className="text-micro font-medium text-muted-foreground">
                            Owner only
                          </Text>
                        </View>
                      )}
                    </View>
                  </View>
                );
              })}

              <LoadMore {...historyQuery} />
            </View>
          ) : null}
        </ScrollView>

        {/* Sticky Bottom Export CTA Bar (New Export Tab) */}
        {tab === "new" && selectableProjects.length > 0 ? (
          <View
            style={{ paddingBottom: Math.max(insets.bottom, 12) }}
            className="border-t border-border/80 bg-card px-4 pt-3 shadow-sm shadow-black/5"
          >
            <Button
              variant="navy"
              className="h-11 w-full gap-2 rounded-xl"
              disabled={!resolvedProject || createExport.isPending}
              onPress={handleExport}
            >
              <Icon as={Download} size={16} className="text-white" />
              <Text className="text-sm font-semibold text-white">
                {createExport.isPending
                  ? "Generating export..."
                  : "Export workbook"}
              </Text>
            </Button>
          </View>
        ) : null}
      </View>

      {/* Bottom Sheet: Select Product to Export */}
      <Dialog open={productSheetOpen} onOpenChange={setProductSheetOpen}>
        <DialogContent variant="sheet" className="gap-3 px-5 pt-3">
          <View className="mx-auto h-1 w-10 rounded-full bg-border" />
          <DialogHeader className="border-b border-border/70 pb-3 pr-10 text-left">
            <DialogTitle className="text-lg font-bold tracking-tight text-foreground">
              Choose product
            </DialogTitle>
            <Text className="text-xs text-muted-foreground">
              Select a workspace product to export
            </Text>
          </DialogHeader>

          {selectableProjects.length > 5 ? (
            <View className="h-10 flex-row items-center gap-2 rounded-xl border border-border/80 bg-background px-3">
              <Icon as={Search} size={14} className="text-muted-foreground" />
              <Input
                value={productSearch}
                onChangeText={setProductSearch}
                placeholder="Search products..."
                className="h-full flex-1 border-0 bg-transparent px-0 py-0 text-sm shadow-none sm:h-full"
              />
            </View>
          ) : null}

          <SheetScrollView
            showsVerticalScrollIndicator={false}
            contentContainerClassName="gap-1.5 pb-2"
          >
            {filteredSheetProjects.map((project) => {
              const selected = resolvedProject?.id === project.id;
              return (
                <Pressable
                  key={project.id}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  onPress={() => {
                    setSelectedProjectId(project.id);
                    setProductSheetOpen(false);
                  }}
                  className={cn(
                    "flex-row items-center justify-between gap-3 rounded-2xl border px-3.5 py-3 active:bg-secondary/40",
                    selected
                      ? "border-primary/45 bg-pastel-info/45"
                      : "border-border/75 bg-card",
                  )}
                >
                  <View className="min-w-0 flex-1 flex-row items-center gap-3">
                    <View
                      className={cn(
                        "size-9 shrink-0 items-center justify-center rounded-xl",
                        selected ? "bg-brand-navy" : "bg-pastel-info",
                      )}
                    >
                      <Icon
                        as={FolderKanban}
                        size={16}
                        className={selected ? "text-white" : "text-primary"}
                      />
                    </View>
                    <Text
                      numberOfLines={1}
                      className={cn(
                        "flex-1 text-sm",
                        selected
                          ? "font-bold text-primary"
                          : "font-semibold text-foreground",
                      )}
                    >
                      {project.title}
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
    </FeatureScreen>
  );
}
