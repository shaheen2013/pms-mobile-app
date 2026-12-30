import { router } from "expo-router";
import { StatusBar } from "expo-status-bar";
import * as WebBrowser from "expo-web-browser";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileText,
  Play,
  PlayCircle,
  Search,
  Share2,
  X,
} from "lucide-react-native";
import { useEffect, useMemo, useState } from "react";
import {
  BackHandler,
  LayoutAnimation,
  Pressable,
  RefreshControl,
  ScrollView,
  Share,
  View,
} from "react-native";
import {
  SafeAreaView,
  useSafeAreaInsets,
} from "react-native-safe-area-context";

import { ApiFeedback, LoadMore } from "@/components/ui/api-feedback";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Text } from "@/components/ui/text";
import { messageText } from "@/lib/api/communication";
import { resolveMediaUrl } from "@/lib/api/config";
import {
  useMarkPlaybookRead,
  usePlaybooks,
} from "@/lib/api/hooks/use-workspace-tools";
import type { PlaybookItem } from "@/lib/api/types";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/store/use-auth-store";

type GuidanceTab = "all" | "required" | "completed";

interface ExtractedMedia {
  bodyText: string;
  videos: { url: string; label: string }[];
  links: { url: string; label: string }[];
}

function formatSectionLabel(raw?: string | null): string {
  if (!raw) return "";
  const map: Record<string, string> = {
    by_role: "Role-based",
    all: "All team",
    general: "General",
    onboarding: "Onboarding",
    sop: "SOP",
  };
  const key = raw.trim().toLowerCase();
  if (map[key]) return map[key];
  const cleaned = raw.replace(/[_-]+/g, " ").trim();
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
}

function estimateReadMinutes(text: string): number {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.ceil(words / 180));
}

function isVideoUrl(url: string): boolean {
  return /\.(mp4|mov|m4v|webm|avi|mkv)(\?|$)|youtube\.com|youtu\.be|vimeo\.com|loom\.com|wistia\.com/i.test(
    url,
  );
}

function fileNameFromUrl(url: string, fallback: string): string {
  try {
    const clean = url.split("?")[0];
    const last = decodeURIComponent(clean.split("/").pop() ?? "");
    return last && last.length <= 60 ? last : fallback;
  } catch {
    return fallback;
  }
}

/**
 * Inspects all known & dynamic fields on a PlaybookItem so videos, files,
 * external URLs, and rich text body are always discovered regardless of field name.
 */
function extractPlaybookContent(item: PlaybookItem): ExtractedMedia {
  const rec = item as PlaybookItem & Record<string, unknown>;

  const rawBodyCandidate =
    rec.description ?? rec.content ?? rec.body ?? rec.details ?? "";
  const rawBody =
    typeof rawBodyCandidate === "string"
      ? messageText(rawBodyCandidate).trim()
      : rawBodyCandidate && typeof rawBodyCandidate === "object"
        ? messageText(JSON.stringify(rawBodyCandidate)).trim()
        : "";

  const videos: { url: string; label: string }[] = [];
  const links: { url: string; label: string }[] = [];
  const seenUrls = new Set<string>();

  const pushCandidate = (
    rawVal: unknown,
    forceVideo = false,
    explicitLabel?: string,
  ) => {
    if (!rawVal) return;

    if (Array.isArray(rawVal)) {
      for (const entry of rawVal) {
        pushCandidate(entry, forceVideo, explicitLabel);
      }
      return;
    }

    if (typeof rawVal === "object") {
      const obj = rawVal as Record<string, unknown>;
      const nestedUrl =
        obj.url ?? obj.file ?? obj.video ?? obj.video_url ?? obj.link;
      const nestedLabel =
        typeof obj.name === "string"
          ? obj.name
          : typeof obj.title === "string"
            ? obj.title
            : typeof obj.original_name === "string"
              ? obj.original_name
              : explicitLabel;
      if (nestedUrl) {
        pushCandidate(nestedUrl, forceVideo, nestedLabel);
      }
      return;
    }

    if (typeof rawVal !== "string") return;
    const trimmed = rawVal.trim().replace(/[.,;:"']+$/, "");
    if (!trimmed) return;

    const candidate =
      trimmed.startsWith("http://") || trimmed.startsWith("https://")
        ? trimmed
        : resolveMediaUrl(trimmed);
    if (!candidate || !/^https?:\/\//i.test(candidate) || seenUrls.has(candidate))
      return;
    const resolved = candidate;
    seenUrls.add(resolved);

    if (forceVideo || isVideoUrl(resolved)) {
      videos.push({
        url: resolved,
        label: explicitLabel || fileNameFromUrl(resolved, "Video walkthrough"),
      });
    } else {
      links.push({
        url: resolved,
        label: explicitLabel || fileNameFromUrl(resolved, resolved),
      });
    }
  };

  // 1. Check dedicated video fields
  pushCandidate(rec.video, true, "Video walkthrough");
  pushCandidate(rec.video_url, true, "Video walkthrough");
  pushCandidate(rec.video_link, true, "Video walkthrough");
  pushCandidate(rec.video_file, true, "Video walkthrough");

  // 2. Check file / attachment / URL fields
  pushCandidate(rec.file, false);
  pushCandidate(rec.attachment, false);
  pushCandidate(rec.attachments, false);
  pushCandidate(rec.media, false);
  pushCandidate(rec.url, false);
  pushCandidate(rec.link, false);
  pushCandidate(rec.external_url, false);

  // 3. Extract inline URLs inside the body text
  const inlineMatches = rawBody.match(/https?:\/\/[^\s)]+/gi) ?? [];
  for (const match of inlineMatches) {
    pushCandidate(match, false);
  }

  const bodyText = rawBody.trim();

  return { bodyText, videos, links };
}

export default function PlaybooksScreen() {
  const unitId = Number(useAuthStore((s) => s.selectedWorkspace.id));
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState<GuidanceTab>("all");
  const [search, setSearch] = useState("");
  const [activePlaybookId, setActivePlaybookId] = useState<number | null>(null);

  const playbooks = usePlaybooks(unitId, search);
  const markRead = useMarkPlaybookRead(unitId);

  const allItems = useMemo(
    () => playbooks.data?.pages.flatMap((page) => page.results) ?? [],
    [playbooks.data],
  );

  const activePlaybook = useMemo(
    () =>
      activePlaybookId !== null
        ? allItems.find((item) => item.id === activePlaybookId) ?? null
        : null,
    [allItems, activePlaybookId],
  );

  useEffect(() => {
    if (!activePlaybook) return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
      setActivePlaybookId(null);
      return true;
    });
    return () => sub.remove();
  }, [activePlaybook]);

  const requiredCount = useMemo(
    () => allItems.filter((i) => i.is_required_reading).length,
    [allItems],
  );
  const completedCount = useMemo(
    () => allItems.filter((i) => i.is_read).length,
    [allItems],
  );
  const totalCount = playbooks.data?.pages[0]?.count ?? allItems.length;

  const visibleItems = useMemo(() => {
    if (tab === "required") {
      return allItems.filter((i) => i.is_required_reading);
    }
    if (tab === "completed") {
      return allItems.filter((i) => i.is_read);
    }
    return allItems;
  }, [allItems, tab]);

  function openReader(id: number) {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    markRead.reset();
    setActivePlaybookId(id);
  }

  function closeReader() {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    markRead.reset();
    setActivePlaybookId(null);
  }

  async function handleShareActive() {
    if (!activePlaybook) return;
    const extracted = extractPlaybookContent(activePlaybook);
    const shareParts = [
      activePlaybook.title,
      extracted.bodyText,
      ...extracted.videos.map((v) => v.url),
      ...extracted.links.map((l) => l.url),
    ].filter(Boolean);
    try {
      await Share.share({
        title: activePlaybook.title,
        message: shareParts.join("\n\n"),
      });
    } catch {
      // Dismissed
    }
  }

  // ---------------------------------------------------------------------------
  // VIEW 2: Full-Screen Playbook Reader (Supports Text, Video & Resource Links)
  // ---------------------------------------------------------------------------
  if (activePlaybook) {
    const { bodyText, videos, links } = extractPlaybookContent(activePlaybook);
    const wordCount = bodyText.split(/\s+/).filter(Boolean).length;
    const readMins = estimateReadMinutes(bodyText);
    const sectionLabel = formatSectionLabel(activePlaybook.section);

    return (
      <View className="flex-1 bg-muted dark:bg-background">
        <StatusBar style="light" />
        <View className="mx-auto w-full max-w-2xl flex-1 bg-header-surface">
          {/* Balanced Navy Header */}
          <SafeAreaView
            edges={["top"]}
            className="flex-row items-center gap-3 px-4 py-3.5"
          >
            <Button
              variant="navyGhost"
              size="icon"
              className="size-10 rounded-full bg-white/15"
              accessibilityLabel="Back to playbooks"
              onPress={closeReader}
            >
              <Icon as={ArrowLeft} size={20} className="text-white" />
            </Button>
            <View className="min-w-0 flex-1 gap-0.5">
              <Text className="text-lg font-bold text-white" numberOfLines={1}>
                {activePlaybook.title}
              </Text>
              <Text className="text-xs text-blue-200" numberOfLines={1}>
                {sectionLabel || "Guidance & Playbooks"}
                {videos.length > 0 ? " · Video guidance" : ` · ${readMins} min read`}
              </Text>
            </View>
            <Button
              variant="navyGhost"
              size="icon"
              className="size-10 rounded-full bg-white/15"
              accessibilityLabel="Share playbook"
              onPress={() => void handleShareActive()}
            >
              <Icon as={Share2} size={17} className="text-white" />
            </Button>
          </SafeAreaView>

          <View className="flex-1 overflow-hidden rounded-t-[28px] bg-background">
            <ScrollView
              className="flex-1"
              contentContainerClassName="gap-4 px-4 pt-4"
              contentContainerStyle={{
                paddingBottom: Math.max(insets.bottom, 16) + 28,
              }}
              showsVerticalScrollIndicator={false}
            >
              <ApiFeedback error={markRead.error} />

              {/* Hero Playbook Metadata Card */}
              <View className="overflow-hidden rounded-2xl border border-border/80 bg-card shadow-xs shadow-black/5">
                <View className="gap-2.5 px-4 pb-3.5 pt-4">
                  <Text
                    role="heading"
                    aria-level={1}
                    className="text-xl font-extrabold leading-7 text-foreground"
                  >
                    {activePlaybook.title}
                  </Text>

                  <View className="flex-row flex-wrap items-center gap-2">
                    {sectionLabel ? (
                      <View className="overflow-hidden rounded-[999px] bg-pastel-info px-2.5 py-0.5">
                        <Text className="bg-transparent text-micro font-bold text-primary">
                          {sectionLabel}
                        </Text>
                      </View>
                    ) : null}

                    {videos.length > 0 ? (
                      <View className="flex-row items-center gap-1 overflow-hidden rounded-[999px] bg-pastel-planning px-2.5 py-0.5">
                        <Icon
                          as={PlayCircle}
                          size={11}
                          className="text-planning"
                        />
                        <Text className="bg-transparent text-micro font-bold text-planning">
                          Video
                        </Text>
                      </View>
                    ) : null}

                    {activePlaybook.is_required_reading ? (
                      <View className="overflow-hidden rounded-[999px] bg-pastel-warning px-2.5 py-0.5">
                        <Text className="bg-transparent text-micro font-bold text-warning">
                          Required reading
                        </Text>
                      </View>
                    ) : null}

                    {activePlaybook.is_read ? (
                      <View className="flex-row items-center gap-1 overflow-hidden rounded-[999px] bg-pastel-success px-2.5 py-0.5">
                        <Icon
                          as={CheckCircle2}
                          size={11}
                          className="text-success"
                        />
                        <Text className="bg-transparent text-micro font-bold text-success">
                          Completed
                        </Text>
                      </View>
                    ) : null}
                  </View>
                </View>

                <View className="flex-row items-center justify-between border-t border-border/50 bg-muted/35 px-4 py-2">
                  <View className="flex-row items-center gap-1.5">
                    <Icon
                      as={Clock}
                      size={12}
                      className="text-muted-foreground"
                    />
                    <Text className="text-xs font-medium text-muted-foreground">
                      {videos.length > 0
                        ? `${videos.length} ${videos.length === 1 ? "video" : "videos"} attached`
                        : `${readMins} min read · ${wordCount} ${wordCount === 1 ? "word" : "words"}`}
                    </Text>
                  </View>
                </View>
              </View>

              {/* Video Guidance Cards (Shown Prominently Above Text) */}
              {videos.map((vid) => (
                <Pressable
                  key={vid.url}
                  accessibilityRole="button"
                  accessibilityLabel={`Watch ${vid.label}`}
                  onPress={() => {
                    if (/^https?:\/\//i.test(vid.url)) {
                      void WebBrowser.openBrowserAsync(vid.url).catch(
                        () => undefined,
                      );
                    }
                  }}
                  className="overflow-hidden rounded-2xl border border-planning/35 bg-card shadow-xs shadow-black/5 active:opacity-90"
                >
                  <View className="flex-row items-center gap-3.5 bg-pastel-planning/45 px-4 py-4">
                    <View className="size-12 shrink-0 items-center justify-center rounded-2xl bg-brand-navy">
                      <Icon
                        as={Play}
                        size={20}
                        className="text-white"
                        fill="#ffffff"
                      />
                    </View>
                    <View className="min-w-0 flex-1 gap-0.5">
                      <Text className="text-micro font-bold uppercase tracking-wider text-planning">
                        Video Guidance
                      </Text>
                      <Text
                        numberOfLines={1}
                        className="text-sm font-bold text-foreground"
                      >
                        {vid.label}
                      </Text>
                      <Text
                        numberOfLines={1}
                        className="text-xs text-muted-foreground"
                      >
                        Tap to watch video walkthrough
                      </Text>
                    </View>
                    <View className="overflow-hidden rounded-full bg-card px-3 py-1.5 border border-border/70">
                      <Text className="text-xs font-bold text-primary">
                        Watch
                      </Text>
                    </View>
                  </View>
                </Pressable>
              ))}

              {/* Comfortable Full-Page Reading Body & Resource Links */}
              {bodyText || links.length > 0 || videos.length === 0 ? (
                <View className="gap-3.5 rounded-2xl border border-border/80 bg-card p-5 shadow-xs shadow-black/5">
                  {bodyText ? (
                    <Text
                      selectable
                      className="text-base leading-7 text-foreground"
                    >
                      {bodyText}
                    </Text>
                  ) : links.length === 0 && videos.length === 0 ? (
                    <Text className="text-sm italic leading-6 text-muted-foreground">
                      No detailed content provided for this playbook.
                    </Text>
                  ) : null}

                  {links.length > 0 ? (
                    <View className="gap-2">
                      <Text className="text-micro font-bold uppercase tracking-wider text-muted-foreground">
                        Attached resources
                      </Text>
                      {links.map((link) => (
                        <Pressable
                          key={link.url}
                          accessibilityRole="link"
                          onPress={() => {
                            if (/^https?:\/\//i.test(link.url)) {
                              void WebBrowser.openBrowserAsync(link.url).catch(
                                () => undefined,
                              );
                            }
                          }}
                          className="flex-row items-center gap-3 rounded-xl border border-pastel-info-border bg-pastel-info/55 px-3.5 py-3 active:opacity-80"
                        >
                          <View className="size-8 shrink-0 items-center justify-center rounded-lg bg-card">
                            <Icon
                              as={
                                link.url.match(/\.(pdf|doc|docx|xls|xlsx|csv)$/i)
                                  ? FileText
                                  : ExternalLink
                              }
                              size={15}
                              className="text-primary"
                            />
                          </View>
                          <Text
                            numberOfLines={1}
                            className="flex-1 text-xs font-bold text-primary"
                          >
                            {link.label}
                          </Text>
                        </Pressable>
                      ))}
                    </View>
                  ) : null}
                </View>
              ) : null}
            </ScrollView>

            {/* Sticky Safe-Area Bottom Acknowledgment Bar */}
            <View
              style={{ paddingBottom: Math.max(insets.bottom, 12) }}
              className="border-t border-border/80 bg-card px-4 pt-3 shadow-sm shadow-black/5"
            >
              {activePlaybook.is_read ? (
                <View className="h-11 flex-row items-center justify-center gap-2 rounded-xl border border-success/30 bg-pastel-success/75">
                  <Icon as={CheckCircle2} size={17} className="text-success" />
                  <Text className="text-sm font-bold text-success">
                    Marked as read
                  </Text>
                </View>
              ) : (
                <Button
                  variant="navy"
                  className="h-11 w-full gap-2 rounded-xl"
                  disabled={markRead.isPending}
                  onPress={() => markRead.mutate(activePlaybook.id)}
                >
                  <Icon as={CheckCircle2} size={16} className="text-white" />
                  <Text className="text-sm font-semibold text-white">
                    {markRead.isPending ? "Saving..." : "Mark as read"}
                  </Text>
                </Button>
              )}
            </View>
          </View>
        </View>
      </View>
    );
  }

  // ---------------------------------------------------------------------------
  // VIEW 1: Guidance & Playbooks List
  // ---------------------------------------------------------------------------
  return (
    <View className="flex-1 bg-muted dark:bg-background">
      <StatusBar style="light" />
      <View className="mx-auto w-full max-w-2xl flex-1 bg-header-surface">
        {/* Balanced Navy Header */}
        <SafeAreaView
          edges={["top"]}
          className="flex-row items-center gap-3 px-4 py-3.5"
        >
          <Button
            variant="navyGhost"
            size="icon"
            className="size-10 rounded-full bg-white/15"
            accessibilityLabel="Go back"
            onPress={() => router.back()}
          >
            <Icon as={ArrowLeft} size={20} className="text-white" />
          </Button>
          <View className="min-w-0 flex-1 gap-0.5">
            <Text className="text-lg font-bold text-white" numberOfLines={1}>
              Guidance & Playbooks
            </Text>
            <Text className="text-xs text-blue-200" numberOfLines={1}>
              Team SOPs, standards & onboarding
            </Text>
          </View>
        </SafeAreaView>

        <View className="flex-1 overflow-hidden rounded-t-[28px] bg-background">
          {/* Sticky Flush Underline Mother Tab Bar */}
          <Tabs
            value={tab}
            onValueChange={(next) => setTab(next as GuidanceTab)}
          >
            <TabsList className="h-12 w-full flex-row rounded-none border-b border-border bg-card px-2 py-0">
              {(
                [
                  {
                    key: "all" as const,
                    label: "All",
                    count: allItems.length > 0 ? totalCount : undefined,
                  },
                  {
                    key: "required" as const,
                    label: "Required",
                    count: allItems.length > 0 ? requiredCount : undefined,
                  },
                  {
                    key: "completed" as const,
                    label: "Completed",
                    count: allItems.length > 0 ? completedCount : undefined,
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
                      {item.count !== undefined ? (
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
                refreshing={playbooks.isRefetching}
                onRefresh={() => void playbooks.refetch()}
              />
            }
          >
            {/* Search Input with Clear Button */}
            <View className="h-11 flex-row items-center gap-2 rounded-2xl border border-border/80 bg-card px-3.5">
              <Icon as={Search} size={15} className="text-muted-foreground" />
              <Input
                accessibilityLabel="Search playbooks"
                placeholder="Search SOPs, guides, or topics..."
                value={search}
                onChangeText={setSearch}
                className="h-full flex-1 border-0 bg-transparent px-0 py-0 text-sm shadow-none sm:h-full"
                returnKeyType="search"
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
              error={playbooks.error}
              loading={playbooks.isLoading}
              skeletonVariant="cards"
            />

            {!playbooks.isLoading && visibleItems.length === 0 ? (
              <EmptyState
                icon={BookOpen}
                title={
                  tab === "required"
                    ? "No required reading"
                    : tab === "completed"
                      ? "No completed playbooks yet"
                      : "No playbooks found"
                }
                description={
                  search.trim()
                    ? "Try clearing your search to view all playbooks."
                    : "Published team guides and SOPs will appear here."
                }
              />
            ) : null}

            {/* Unified 2-Band Playbook Cards */}
            <View className="gap-3">
              {visibleItems.map((item) => {
                const { bodyText, videos, links } = extractPlaybookContent(item);
                const isVideo =
                  videos.length > 0 || /video/i.test(item.title);
                const readMins = estimateReadMinutes(bodyText);
                const sectionLabel = formatSectionLabel(item.section);

                return (
                  <Pressable
                    key={item.id}
                    accessibilityRole="button"
                    accessibilityLabel={`Read playbook ${item.title}`}
                    onPress={() => openReader(item.id)}
                    className="overflow-hidden rounded-2xl border border-border/80 bg-card shadow-xs shadow-black/5 active:opacity-90"
                  >
                    {/* Top Band: Squircle Icon + Title + Badges + Clean Summary */}
                    <View className="gap-2.5 px-4 pb-3 pt-3.5">
                      <View className="flex-row items-start justify-between gap-2.5">
                        <View className="min-w-0 flex-1 flex-row items-center gap-3">
                          <View
                            className={cn(
                              "size-10 shrink-0 items-center justify-center rounded-xl",
                              isVideo
                                ? "bg-pastel-planning"
                                : "bg-pastel-info",
                            )}
                          >
                            <Icon
                              as={isVideo ? PlayCircle : BookOpen}
                              size={18}
                              className={
                                isVideo ? "text-planning" : "text-primary"
                              }
                            />
                          </View>

                          <View className="min-w-0 flex-1 gap-1">
                            <Text
                              numberOfLines={2}
                              className="text-subhead font-bold leading-5 text-foreground"
                            >
                              {item.title}
                            </Text>

                            <View className="flex-row flex-wrap items-center gap-1.5">
                              {sectionLabel ? (
                                <View className="overflow-hidden rounded-[999px] bg-pastel-info px-2.5 py-0.5">
                                  <Text className="bg-transparent text-micro font-bold text-primary">
                                    {sectionLabel}
                                  </Text>
                                </View>
                              ) : null}

                              {item.is_required_reading ? (
                                <View className="overflow-hidden rounded-[999px] bg-pastel-warning px-2.5 py-0.5">
                                  <Text className="bg-transparent text-micro font-bold text-warning">
                                    Required
                                  </Text>
                                </View>
                              ) : null}

                              {item.is_read ? (
                                <View className="flex-row items-center gap-1 overflow-hidden rounded-[999px] bg-pastel-success px-2.5 py-0.5">
                                  <Icon
                                    as={CheckCircle2}
                                    size={10}
                                    className="text-success"
                                  />
                                  <Text className="bg-transparent text-micro font-bold text-success">
                                    Read
                                  </Text>
                                </View>
                              ) : null}
                            </View>
                          </View>
                        </View>
                      </View>

                      {bodyText ? (
                        <Text
                          numberOfLines={2}
                          className="text-xs leading-5 text-muted-foreground"
                        >
                          {bodyText}
                        </Text>
                      ) : videos.length > 0 || links.length > 0 ? (
                        <View className="flex-row items-center gap-1.5">
                          <Icon
                            as={videos.length > 0 ? PlayCircle : ExternalLink}
                            size={12}
                            className={
                              videos.length > 0
                                ? "text-planning"
                                : "text-primary"
                            }
                          />
                          <Text
                            className={cn(
                              "text-xs font-medium",
                              videos.length > 0
                                ? "text-planning"
                                : "text-primary",
                            )}
                          >
                            {videos.length > 0
                              ? "Includes video walkthrough"
                              : "Includes attached resource"}
                          </Text>
                        </View>
                      ) : null}
                    </View>

                    {/* Tinted Footer Strip: Read Time / Video Tag on Left, Subtle Pastel Read CTA on Right */}
                    <View className="flex-row items-center justify-between gap-2 border-t border-border/50 bg-muted/35 px-4 py-2">
                      <View className="flex-row items-center gap-1.5">
                        <Icon
                          as={videos.length > 0 ? PlayCircle : Clock}
                          size={11}
                          className="text-muted-foreground"
                        />
                        <Text className="text-micro font-medium text-muted-foreground">
                          {videos.length > 0
                            ? "Video guidance"
                            : `${readMins} min read`}
                        </Text>
                      </View>

                      <View className="flex-row items-center gap-1 overflow-hidden rounded-full bg-pastel-info px-3 py-1">
                        <Text className="bg-transparent text-xs font-bold text-primary">
                          {item.is_read ? "Read again" : "Read playbook"}
                        </Text>
                        <Icon
                          as={ArrowRight}
                          size={12}
                          className="text-primary"
                        />
                      </View>
                    </View>
                  </Pressable>
                );
              })}
            </View>

            <LoadMore {...playbooks} />
          </ScrollView>
        </View>
      </View>
    </View>
  );
}
