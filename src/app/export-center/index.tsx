import {
  AlertCircle,
  Check,
  CheckCircle2,
  Clock,
  Download,
  FileSpreadsheet,
  FolderKanban,
  RotateCcw,
} from "lucide-react-native";
import { useMemo, useState } from "react";
import { Pressable, RefreshControl, ScrollView, View } from "react-native";
import { FeatureScreen } from "@/components/layout/feature-screen";
import { ApiFeedback, LoadMore } from "@/components/ui/api-feedback";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Icon } from "@/components/ui/icon";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Text } from "@/components/ui/text";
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
  return new Date(ms).toLocaleDateString(undefined, {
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
      bg: "bg-destructive/10",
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

  const [tab, setTab] = useState<ExportTab>("new");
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
    // When exporter metadata is missing, allow the attempt and let the server decide.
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

  function renderSectionGroup(
    title: string,
    items: ProductExportSection[],
  ) {
    return (
      <View className="gap-2">
        <Text className="px-0.5 text-xs font-semibold text-muted-foreground">
          {title}
        </Text>
        <Card className="overflow-hidden rounded-2xl border-border/80 bg-card py-0 shadow-none">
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
                  idx > 0 && "border-t border-border/60",
                )}
              >
                <Text
                  className={cn(
                    "flex-1 text-sm",
                    checked
                      ? "font-semibold text-foreground"
                      : "font-medium text-muted-foreground",
                  )}
                >
                  {label}
                </Text>
                <View
                  className={cn(
                    "size-5 items-center justify-center rounded-md border",
                    checked
                      ? "border-primary bg-primary"
                      : "border-border bg-card",
                  )}
                >
                  {checked ? (
                    <Icon as={Check} size={13} className="text-white" />
                  ) : null}
                </View>
              </Pressable>
            );
          })}
        </Card>
      </View>
    );
  }

  return (
    <FeatureScreen
      title="Export Center"
      subtitle="Export product workbooks & history"
    >
      <ScrollView
        className="flex-1 bg-background"
        contentContainerClassName="gap-3.5 px-4 pb-8 pt-5"
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={projectsQuery.isRefetching || historyQuery.isRefetching}
            onRefresh={() => {
              void projectsQuery.refetch();
              void historyQuery.refetch();
            }}
          />
        }
      >
        {/* Segmented Tabs */}
        <View className="flex-row rounded-2xl border border-border/80 bg-card p-1">
          {(
            [
              { key: "new" as const, label: "New Export" },
              {
                key: "history" as const,
                label: "History",
                count: historyCount,
              },
            ] as const
          ).map((item) => {
            const active = tab === item.key;
            return (
              <Pressable
                key={item.key}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                onPress={() => setTab(item.key)}
                className={cn(
                  "flex-1 flex-row items-center justify-center gap-1.5 rounded-xl py-2.5",
                  active && "bg-brand-navy",
                )}
              >
                <Text
                  className={cn(
                    "text-xs font-semibold",
                    active ? "text-white" : "text-muted-foreground",
                  )}
                >
                  {item.label}
                </Text>
                {"count" in item && item.count > 0 ? (
                  <Text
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

        <ApiFeedback
          error={
            projectsQuery.error ??
            historyQuery.error ??
            createExport.error ??
            regenerate.error
          }
          loading={
            tab === "new"
              ? projectsQuery.isLoading
              : historyQuery.isLoading
          }
          skeletonVariant="cards"
        />

        {successMessage ? (
          <View className="flex-row items-center gap-2 rounded-2xl border border-success/30 bg-pastel-success px-3.5 py-3">
            <Icon as={CheckCircle2} size={16} className="text-success" />
            <Text className="flex-1 text-xs font-semibold text-success">
              {successMessage}
            </Text>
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
              {/* Product Picker */}
              <View className="gap-1.5">
                <Text className="px-0.5 text-xs font-semibold text-muted-foreground">
                  Product
                </Text>
                <Select
                  value={
                    resolvedProject
                      ? {
                          value: String(resolvedProject.id),
                          label: resolvedProject.title,
                        }
                      : undefined
                  }
                  onValueChange={(option) => {
                    if (option?.value) setSelectedProjectId(Number(option.value));
                  }}
                >
                  <SelectTrigger
                    accessibilityLabel="Select product to export"
                    className="h-12 rounded-xl border-border/80 bg-card px-3.5 shadow-none"
                  >
                    <SelectValue placeholder="Choose a product" />
                  </SelectTrigger>
                  <SelectContent>
                    {selectableProjects.map((project) => (
                      <SelectItem
                        key={project.id}
                        value={String(project.id)}
                        label={project.title}
                      />
                    ))}
                  </SelectContent>
                </Select>
              </View>

              {/* Output Format */}
              <View className="gap-1.5">
                <Text className="px-0.5 text-xs font-semibold text-muted-foreground">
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

              {/* Sections Header + Select All / Clear */}
              <View className="flex-row items-center justify-between px-0.5">
                <Text className="text-xs font-semibold text-foreground">
                  Worksheets ({sections.length + 1} included)
                </Text>
                <Pressable
                  accessibilityRole="button"
                  onPress={() =>
                    setSections(
                      sections.length === ALL_SECTIONS.length
                        ? []
                        : [...ALL_SECTIONS],
                    )
                  }
                >
                  <Text className="text-xs font-semibold text-primary">
                    {sections.length === ALL_SECTIONS.length
                      ? "Clear sections"
                      : "Select all"}
                  </Text>
                </Pressable>
              </View>

              {renderSectionGroup("Delivery", DELIVERY_SECTIONS)}
              {renderSectionGroup("Knowledge & Vault", KNOWLEDGE_SECTIONS)}

              {/* Include Archived Switch */}
              <Card className="flex-row items-center justify-between gap-3 rounded-2xl border-border/80 bg-card px-4 py-3.5 shadow-none">
                <View className="flex-1 gap-0.5">
                  <Text className="text-sm font-semibold text-foreground">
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
              </Card>

              <Button
                variant="navy"
                className="h-12 gap-2 rounded-full"
                disabled={!resolvedProject || createExport.isPending}
                onPress={handleExport}
              >
                <Icon as={Download} size={16} className="text-white" />
                <Text className="text-sm font-semibold text-white">
                  {createExport.isPending ? "Generating export..." : "Export workbook"}
                </Text>
              </Button>
            </View>
          )
        ) : null}

        {/* History Tab */}
        {tab === "history" ? (
          <View className="gap-3">
            {!historyQuery.isLoading && runs.length === 0 ? (
              <EmptyState
                icon={FileSpreadsheet}
                title="No exports yet"
                description="Exports you run in this workspace will appear here for quick regeneration."
              />
            ) : null}

            {runs.length > 0 ? (
              <Card className="overflow-hidden rounded-2xl border-border/80 bg-card py-0 shadow-none">
                {runs.map((run, idx) => {
                  const tone = statusTone(run.status);
                  const sizeLabel = formatBytes(run.size_bytes);
                  const ago = formatRunAgo(run.created_at);
                  const isRegenerating =
                    regenerate.isPending && regeneratingId === run.id;
                  const metaParts = [
                    run.product,
                    `${run.sheets.length} sheets`,
                    sizeLabel,
                    ago,
                  ].filter(Boolean);

                  return (
                    <View
                      key={run.id}
                      className={cn(
                        "gap-2 px-4 py-3.5",
                        idx > 0 && "border-t border-border/60",
                      )}
                    >
                      <View className="flex-row items-start justify-between gap-2">
                        <View className="min-w-0 flex-1 gap-1">
                          <Text
                            numberOfLines={1}
                            className="text-subhead font-bold text-foreground"
                          >
                            {run.file_name}
                          </Text>
                          <Text
                            numberOfLines={1}
                            className="text-xs text-muted-foreground"
                          >
                            {metaParts.join(" · ")}
                          </Text>
                        </View>

                        <Badge
                          variant="secondary"
                          className={cn(
                            "rounded-full border-0 px-2.5 py-0.5",
                            tone.bg,
                          )}
                        >
                          <Text
                            className={cn("text-micro font-semibold", tone.text)}
                          >
                            {tone.label}
                          </Text>
                        </Badge>
                      </View>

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

                      <View className="flex-row items-center justify-between gap-2 pt-0.5">
                        <View className="flex-row items-center gap-1.5">
                          <Badge
                            variant="secondary"
                            className="rounded-md border-0 bg-secondary px-2 py-0.5"
                          >
                            <Text className="text-micro font-bold uppercase text-muted-foreground">
                              {run.format}
                            </Text>
                          </Badge>
                          {run.exporter ? (
                            <View className="flex-row items-center gap-1">
                              <Icon
                                as={Clock}
                                size={11}
                                className="text-muted-foreground"
                              />
                              <Text
                                numberOfLines={1}
                                className="text-xs text-muted-foreground"
                              >
                                {run.exporter}
                              </Text>
                            </View>
                          ) : null}
                        </View>

                        {canRegenerateRun(run) ? (
                          <Button
                            variant="outline"
                            size="sm"
                            className="h-8 gap-1 rounded-full border-0 bg-pastel-info px-3"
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
                              size={12}
                              className="text-primary"
                            />
                            <Text className="text-xs font-semibold text-primary">
                              {isRegenerating ? "Working..." : "Regenerate"}
                            </Text>
                          </Button>
                        ) : (
                          <Badge
                            variant="secondary"
                            className="rounded-full border-0 bg-muted px-2.5 py-1"
                          >
                            <Text className="text-micro font-medium text-muted-foreground">
                              Owner only
                            </Text>
                          </Badge>
                        )}
                      </View>
                    </View>
                  );
                })}
              </Card>
            ) : null}

            <LoadMore {...historyQuery} />
          </View>
        ) : null}
      </ScrollView>
    </FeatureScreen>
  );
}
