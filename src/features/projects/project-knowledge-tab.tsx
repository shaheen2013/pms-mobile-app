import {
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Compass,
  ExternalLink,
  FileText,
  FolderOpen,
  Search,
  Swords,
  X,
} from "lucide-react-native";
import { useMemo, useState } from "react";
import { Linking, Pressable, ScrollView, View } from "react-native";

import { ApiFeedback } from "@/components/ui/api-feedback";
import { Button } from "@/components/ui/button";
import { CommentRichText, formatCommentBody } from "@/components/ui/comment-ui";
import {
  Dialog,
  DialogContent,
  DialogTitle,
} from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { Text } from "@/components/ui/text";
import {
  formatRelativeTimeAgo,
  formatShortDate,
} from "@/features/milestones/project-ui-helpers";
import type {
  CompetitorItem,
  DiscoveryLogItem,
  ProjectBriefItem,
  ProjectDocumentItem,
} from "@/lib/api/types";
import { hasRichTextMedia } from "@/lib/rich-text";
import { cn } from "@/lib/utils";

type KnowledgeFilter =
  | "all"
  | "briefs"
  | "discovery"
  | "competitors"
  | "documents";

type KnowledgeDetailItem =
  | { kind: "brief"; item: ProjectBriefItem }
  | { kind: "discovery"; item: DiscoveryLogItem }
  | { kind: "competitor"; item: CompetitorItem }
  | { kind: "document"; item: ProjectDocumentItem };

function isPdfDoc(doc: ProjectDocumentItem): boolean {
  const ref = `${doc.file ?? ""} ${doc.file_title ?? ""} ${doc.document_title ?? ""} ${doc.title ?? ""}`.toLowerCase();
  return ref.includes(".pdf");
}

function getDocExtension(doc: ProjectDocumentItem): string {
  const ref = doc.file || doc.file_title || doc.document_title || doc.title || "";
  const match = /\.([a-z0-9]{2,5})(?:$|\?)/i.exec(ref);
  if (match) return match[1].toUpperCase();
  if (doc.url) return "LINK";
  return "DOC";
}

/** One-line plain text for a field saved as BlockNote JSON or plain text. */
function previewText(raw?: string | null): string {
  return formatCommentBody(raw).replace(/\s+/g, " ");
}

/** First value with something to show; an empty BlockNote document has none. */
function firstWithContent(
  ...values: (string | null | undefined)[]
): string | undefined {
  return (
    values.find((value) => previewText(value) || hasRichTextMedia(value)) ??
    undefined
  );
}

function briefTitle(b: ProjectBriefItem): string {
  return (
    b.question_label ||
    previewText(b.question) ||
    b.title ||
    b.section ||
    `Brief #${b.id}`
  );
}

function discoveryTitle(d: DiscoveryLogItem): string {
  return previewText(d.question) || d.title || `Discovery #${d.id}`;
}

function KnowledgeRichText({
  raw,
  emptyText,
}: {
  raw?: string;
  emptyText: string;
}) {
  if (!raw) {
    return <Text className="text-sm leading-6 text-foreground">{emptyText}</Text>;
  }
  return <CommentRichText raw={raw} textClassName="leading-6" />;
}

export function ProjectKnowledgeTab({
  canViewBrief,
  canViewDiscovery,
  canViewCompetitor,
  canViewDocuments,
  briefs,
  discovery,
  competitors,
  documents,
  loading,
  error,
}: {
  canViewBrief: boolean;
  canViewDiscovery: boolean;
  canViewCompetitor: boolean;
  canViewDocuments: boolean;
  briefs: ProjectBriefItem[];
  discovery: DiscoveryLogItem[];
  competitors: CompetitorItem[];
  documents: ProjectDocumentItem[];
  loading: boolean;
  error: unknown;
}) {
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<KnowledgeFilter>("all");
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [expandedAll, setExpandedAll] = useState<Record<string, boolean>>({});
  const [detail, setDetail] = useState<KnowledgeDetailItem | null>(null);

  const q = search.trim().toLowerCase();

  const filteredBriefs = useMemo(
    () =>
      briefs.filter((b) => {
        if (!q) return true;
        return `${previewText(b.question)} ${b.question_label ?? ""} ${previewText(b.answer)} ${b.title ?? ""} ${b.section ?? ""} ${previewText(b.content)} ${previewText(b.description)}`
          .toLowerCase()
          .includes(q);
      }),
    [briefs, q],
  );

  const filteredDiscovery = useMemo(
    () =>
      discovery.filter((d) => {
        if (!q) return true;
        return `${previewText(d.question)} ${previewText(d.finding)} ${d.status_display ?? ""} ${d.milestone_name ?? ""} ${d.sprint_name ?? ""} ${d.title ?? ""} ${d.status ?? ""} ${previewText(d.findings)} ${previewText(d.summary)} ${previewText(d.description)}`
          .toLowerCase()
          .includes(q);
      }),
    [discovery, q],
  );

  const filteredCompetitors = useMemo(
    () =>
      competitors.filter((c) => {
        if (!q) return true;
        return `${c.name ?? ""} ${c.title ?? ""} ${c.notes ?? ""} ${c.strengths ?? ""} ${c.weaknesses ?? ""}`
          .toLowerCase()
          .includes(q);
      }),
    [competitors, q],
  );

  const filteredDocuments = useMemo(
    () =>
      documents.filter((doc) => {
        if (!q) return true;
        return `${doc.document_title ?? ""} ${doc.title ?? ""} ${doc.file_title ?? ""} ${doc.note ?? ""}`
          .toLowerCase()
          .includes(q);
      }),
    [documents, q],
  );

  const chips: {
    key: KnowledgeFilter;
    label: string;
    count?: number;
    visible: boolean;
  }[] = [
    { key: "all", label: "All", visible: true },
    {
      key: "briefs",
      label: "Briefs",
      count: filteredBriefs.length,
      visible: canViewBrief,
    },
    {
      key: "discovery",
      label: "Discovery",
      count: filteredDiscovery.length,
      visible: canViewDiscovery,
    },
    {
      key: "competitors",
      label: "Competitors",
      count: filteredCompetitors.length,
      visible: canViewCompetitor,
    },
    {
      key: "documents",
      label: "Documents",
      count: filteredDocuments.length,
      visible: canViewDocuments,
    },
  ];

  const toggleCollapse = (key: string) =>
    setCollapsed((prev) => ({ ...prev, [key]: !prev[key] }));

  const toggleViewAll = (key: string) =>
    setExpandedAll((prev) => ({ ...prev, [key]: !prev[key] }));

  const showBriefs =
    canViewBrief && (filter === "all" || filter === "briefs");
  const showDiscovery =
    canViewDiscovery && (filter === "all" || filter === "discovery");
  const showCompetitors =
    canViewCompetitor && (filter === "all" || filter === "competitors");
  const showDocuments =
    canViewDocuments && (filter === "all" || filter === "documents");

  const hasAnySection =
    showBriefs || showDiscovery || showCompetitors || showDocuments;

  return (
    <View className="gap-3.5">
      {/* Search Bar */}
      <View className="h-11 flex-row items-center gap-2 rounded-2xl bg-secondary px-3.5">
        <Icon as={Search} size={16} className="text-muted-foreground" />
        <Input
          accessibilityLabel="Search product knowledge"
          placeholder="Search briefs, logs, documents"
          value={search}
          onChangeText={setSearch}
          className="h-full flex-1 border-0 bg-transparent px-0 py-0 text-sm shadow-none sm:h-full"
        />
        {search.length > 0 ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Clear knowledge search"
            onPress={() => setSearch("")}
            className="size-6 items-center justify-center rounded-full bg-background/80"
          >
            <Icon as={X} size={12} className="text-muted-foreground" />
          </Pressable>
        ) : null}
      </View>

      {/* Filter Chips */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerClassName="gap-1.5 pr-2"
      >
        {chips
          .filter((c) => c.visible)
          .map((chip) => {
            const active = filter === chip.key;
            return (
              <Pressable
                key={chip.key}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                onPress={() => setFilter(chip.key)}
                className={cn(
                  "flex-row items-center gap-1 rounded-full border px-3 py-1.5",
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
                  {chip.label}
                </Text>
                {chip.count !== undefined ? (
                  <Text
                    className={cn(
                      "text-micro font-semibold",
                      active ? "text-white/75" : "text-muted-foreground",
                    )}
                  >
                    {chip.count}
                  </Text>
                ) : null}
              </Pressable>
            );
          })}
      </ScrollView>

      <ApiFeedback error={error} loading={loading} skeletonVariant="cards" />

      {!loading && !hasAnySection ? (
        <EmptyState
          icon={FolderOpen}
          title="No knowledge access"
          description="You do not have permission to view product knowledge sections."
        />
      ) : null}

      {/* Product Briefs Section */}
      {showBriefs ? (
        <KnowledgeAccordionCard
          title="Product Briefs"
          count={filteredBriefs.length}
          icon={FileText}
          iconClassName="text-primary"
          collapsed={Boolean(collapsed.briefs)}
          onToggleCollapse={() => toggleCollapse("briefs")}
          expanded={Boolean(expandedAll.briefs) || filter === "briefs"}
          onToggleExpand={() => toggleViewAll("briefs")}
          emptyText="No product briefs added yet."
          items={filteredBriefs}
          renderItem={(b) => ({
            id: b.id,
            title: briefTitle(b),
            subtitle:
              previewText(b.answer) ||
              (b.updated_at
                ? `Updated ${formatRelativeTimeAgo(b.updated_at)}`
                : b.created_at
                  ? `Added ${formatRelativeTimeAgo(b.created_at)}`
                  : previewText(b.content) ||
                    previewText(b.description) ||
                    "Product brief"),
            badge: (
              <View className="size-9 items-center justify-center rounded-xl bg-pastel-info">
                <Icon as={FileText} size={16} className="text-primary" />
              </View>
            ),
            onPress: () => setDetail({ kind: "brief", item: b }),
          })}
        />
      ) : null}

      {/* Discovery Logs Section */}
      {showDiscovery ? (
        <KnowledgeAccordionCard
          title="Discovery Logs"
          count={filteredDiscovery.length}
          icon={Compass}
          iconClassName="text-planning"
          collapsed={Boolean(collapsed.discovery)}
          onToggleCollapse={() => toggleCollapse("discovery")}
          expanded={Boolean(expandedAll.discovery) || filter === "discovery"}
          onToggleExpand={() => toggleViewAll("discovery")}
          emptyText="No discovery logs recorded yet."
          items={filteredDiscovery}
          renderItem={(d) => ({
            id: d.id,
            title: discoveryTitle(d),
            subtitle:
              previewText(d.finding) ||
              previewText(d.findings) ||
              previewText(d.summary) ||
              previewText(d.description) ||
              (d.milestone_name
                ? `${d.milestone_name}${d.status_display ? ` · ${d.status_display}` : ""}`
                : d.created_at
                  ? `Added ${formatRelativeTimeAgo(d.created_at)}`
                  : "Discovery log"),
            badge: (
              <View className="size-9 items-center justify-center rounded-xl bg-pastel-planning">
                <Icon as={Compass} size={16} className="text-planning" />
              </View>
            ),
            onPress: () => setDetail({ kind: "discovery", item: d }),
          })}
        />
      ) : null}

      {/* Competitors Section */}
      {showCompetitors ? (
        <KnowledgeAccordionCard
          title="Competitors"
          count={filteredCompetitors.length}
          icon={Swords}
          iconClassName="text-warning"
          collapsed={Boolean(collapsed.competitors)}
          onToggleCollapse={() => toggleCollapse("competitors")}
          expanded={Boolean(expandedAll.competitors) || filter === "competitors"}
          onToggleExpand={() => toggleViewAll("competitors")}
          emptyText="No competitors tracked yet."
          items={filteredCompetitors}
          renderItem={(c) => ({
            id: c.id,
            title: c.name || c.title || `Competitor #${c.id}`,
            subtitle: c.website || c.url || c.notes || c.strengths || "Competitor profile",
            badge: (
              <View className="size-9 items-center justify-center rounded-xl bg-pastel-warning">
                <Icon as={Swords} size={16} className="text-warning" />
              </View>
            ),
            onPress: () => setDetail({ kind: "competitor", item: c }),
          })}
        />
      ) : null}

      {/* Documents Section */}
      {showDocuments ? (
        <KnowledgeAccordionCard
          title="Documents"
          count={filteredDocuments.length}
          icon={FolderOpen}
          iconClassName="text-warning"
          collapsed={Boolean(collapsed.documents)}
          onToggleCollapse={() => toggleCollapse("documents")}
          expanded={Boolean(expandedAll.documents) || filter === "documents"}
          onToggleExpand={() => toggleViewAll("documents")}
          emptyText="No documents uploaded yet."
          items={filteredDocuments}
          renderItem={(doc) => {
            const pdf = isPdfDoc(doc);
            const ext = getDocExtension(doc);
            const dateStr = doc.created_at
              ? `Added ${formatShortDate(doc.created_at)}`
              : "";
            return {
              id: doc.id,
              title:
                doc.document_title ||
                doc.file_title ||
                doc.title ||
                `Document #${doc.id}`,
              subtitle: [ext, dateStr].filter(Boolean).join(" · ") || doc.note || "Document",
              badge: pdf ? (
                <View className="size-9 items-center justify-center rounded-xl bg-destructive/10">
                  <Text className="text-micro font-extrabold text-destructive">
                    PDF
                  </Text>
                </View>
              ) : (
                <View className="size-9 items-center justify-center rounded-xl bg-pastel-success">
                  <Icon as={FileText} size={16} className="text-success" />
                </View>
              ),
              onPress: () => setDetail({ kind: "document", item: doc }),
            };
          }}
        />
      ) : null}

      {/* Knowledge Item Detail Sheet */}
      <Dialog open={!!detail} onOpenChange={(open) => !open && setDetail(null)}>
        {detail ? (
          <DialogContent variant="sheet" className="gap-3 px-5 pb-6 pt-3">
            <View className="mx-auto h-1 w-10 rounded-full bg-border" />
            <KnowledgeDetailContent detail={detail} />
          </DialogContent>
        ) : null}
      </Dialog>
    </View>
  );
}

function KnowledgeAccordionCard<T>({
  title,
  count,
  icon,
  iconClassName,
  collapsed,
  onToggleCollapse,
  expanded,
  onToggleExpand,
  emptyText,
  items,
  renderItem,
}: {
  title: string;
  count: number;
  icon: typeof FileText;
  iconClassName: string;
  collapsed: boolean;
  onToggleCollapse: () => void;
  expanded: boolean;
  onToggleExpand: () => void;
  emptyText: string;
  items: T[];
  renderItem: (item: T) => {
    id: number;
    title: string;
    subtitle: string;
    badge: React.ReactNode;
    onPress: () => void;
  };
}) {
  const previewLimit = 3;
  const visibleItems = expanded ? items : items.slice(0, previewLimit);

  return (
    <View className="overflow-hidden rounded-2xl border border-border/80 bg-card">
      <Pressable
        accessibilityRole="button"
        onPress={onToggleCollapse}
        className="flex-row items-center justify-between gap-2 px-4 py-3.5 active:bg-secondary/40"
      >
        <View className="flex-row items-center gap-2">
          <Icon as={icon} size={16} className={iconClassName} />
          <Text className="text-sm font-bold text-foreground">{title}</Text>
          <Text className="text-xs font-semibold text-muted-foreground">
            {count}
          </Text>
        </View>
        <Icon
          as={collapsed ? ChevronDown : ChevronUp}
          size={16}
          className="text-muted-foreground"
        />
      </Pressable>

      {!collapsed ? (
        <View className="border-t border-border/60">
          {items.length === 0 ? (
            <View className="px-4 py-3.5">
              <Text className="text-xs text-muted-foreground">{emptyText}</Text>
            </View>
          ) : (
            <>
              <View className="divide-y divide-border/50">
                {visibleItems.map((raw) => {
                  const row = renderItem(raw);
                  return (
                    <Pressable
                      key={row.id}
                      accessibilityRole="button"
                      onPress={row.onPress}
                      className="flex-row items-center gap-3 px-4 py-3 active:bg-secondary/40"
                    >
                      {row.badge}
                      <View className="min-w-0 flex-1 gap-0.5">
                        <Text
                          numberOfLines={1}
                          className="text-sm font-semibold text-foreground"
                        >
                          {row.title}
                        </Text>
                        <Text
                          numberOfLines={1}
                          className="text-xs text-muted-foreground"
                        >
                          {row.subtitle}
                        </Text>
                      </View>
                      <Icon
                        as={ChevronRight}
                        size={16}
                        className="text-muted-foreground"
                      />
                    </Pressable>
                  );
                })}
              </View>

              {items.length > previewLimit ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={onToggleExpand}
                  className="border-t border-border/50 px-4 py-2.5 active:bg-secondary/40"
                >
                  <Text className="text-xs font-bold text-primary">
                    {expanded
                      ? "Show less"
                      : `View all ${items.length} ›`}
                  </Text>
                </Pressable>
              ) : null}
            </>
          )}
        </View>
      ) : null}
    </View>
  );
}

function KnowledgeDetailContent({ detail }: { detail: KnowledgeDetailItem }) {
  if (detail.kind === "brief") {
    const b = detail.item;
    return (
      <ScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        className="max-h-96"
        contentContainerClassName="gap-3 pb-2"
      >
        <View className="pr-10">
          <Text className="text-xs font-semibold text-primary">
            Product Brief
          </Text>
          <DialogTitle className="mt-0.5 text-lg font-bold text-foreground">
            {briefTitle(b)}
          </DialogTitle>
          {b.question_label && previewText(b.question) ? (
            <Text className="mt-0.5 text-sm text-muted-foreground">
              {previewText(b.question)}
            </Text>
          ) : null}
          {b.updated_at ? (
            <Text className="mt-1 text-xs text-muted-foreground">
              Updated {formatRelativeTimeAgo(b.updated_at)}
            </Text>
          ) : null}
        </View>
        <KnowledgeRichText
          raw={firstWithContent(b.answer, b.content, b.description)}
          emptyText="No detailed content provided."
        />
      </ScrollView>
    );
  }

  if (detail.kind === "discovery") {
    const d = detail.item;
    return (
      <ScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        className="max-h-96"
        contentContainerClassName="gap-3 pb-2"
      >
        <View className="pr-10">
          <Text className="text-xs font-semibold text-planning">
            Discovery Log
          </Text>
          <DialogTitle className="mt-0.5 text-lg font-bold text-foreground">
            {discoveryTitle(d)}
          </DialogTitle>
          {d.milestone_name || d.created_at || d.status_display || d.status ? (
            <Text className="mt-1 text-xs text-muted-foreground">
              {[
                d.milestone_name,
                d.sprint_name,
                d.created_at ? `Added ${formatRelativeTimeAgo(d.created_at)}` : "",
                d.status_display || d.status,
              ]
                .filter(Boolean)
                .join(" · ")}
            </Text>
          ) : null}
        </View>
        <KnowledgeRichText
          raw={firstWithContent(
            d.finding,
            d.findings,
            d.summary,
            d.description,
          )}
          emptyText="No findings recorded."
        />
      </ScrollView>
    );
  }

  if (detail.kind === "competitor") {
    const c = detail.item;
    const link = c.website || c.url;
    return (
      <ScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        className="max-h-96"
        contentContainerClassName="gap-3 pb-2"
      >
        <View className="pr-10">
          <Text className="text-xs font-semibold text-warning">
            Competitor Research
          </Text>
          <DialogTitle className="mt-0.5 text-lg font-bold text-foreground">
            {c.name || c.title || `Competitor #${c.id}`}
          </DialogTitle>
        </View>
        {c.strengths ? (
          <View className="gap-1 rounded-xl bg-pastel-success/55 p-3">
            <Text className="text-xs font-bold text-success">Strengths</Text>
            <Text className="text-sm text-foreground">{c.strengths}</Text>
          </View>
        ) : null}
        {c.weaknesses ? (
          <View className="gap-1 rounded-xl bg-pastel-warning/65 p-3">
            <Text className="text-xs font-bold text-warning">Weaknesses</Text>
            <Text className="text-sm text-foreground">{c.weaknesses}</Text>
          </View>
        ) : null}
        {c.notes ? (
          <Text className="text-sm leading-6 text-foreground">{c.notes}</Text>
        ) : null}
        {link ? (
          <Button
            variant="outline"
            className="rounded-xl"
            onPress={() => void Linking.openURL(link)}
          >
            <Icon as={ExternalLink} size={15} className="text-primary" />
            <Text className="text-primary">Open website</Text>
          </Button>
        ) : null}
      </ScrollView>
    );
  }

  const doc = detail.item;
  const docUrl = doc.file || doc.url;
  return (
    <ScrollView
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      className="max-h-96"
      contentContainerClassName="gap-3 pb-2"
    >
      <View className="pr-10">
        <Text className="text-xs font-semibold text-primary">Document</Text>
        <DialogTitle className="mt-0.5 text-lg font-bold text-foreground">
          {doc.document_title ||
            doc.file_title ||
            doc.title ||
            `Document #${doc.id}`}
        </DialogTitle>
        {doc.created_at ? (
          <Text className="mt-1 text-xs text-muted-foreground">
            Added {formatShortDate(doc.created_at)}
          </Text>
        ) : null}
      </View>
      {doc.note ? (
        <Text className="text-sm leading-6 text-foreground">{doc.note}</Text>
      ) : null}
      {docUrl ? (
        <Button
          variant="navy"
          className="rounded-xl"
          onPress={() => void Linking.openURL(docUrl)}
        >
          <Icon as={ExternalLink} size={15} className="text-white" />
          <Text className="text-white">Open document</Text>
        </Button>
      ) : null}
    </ScrollView>
  );
}
