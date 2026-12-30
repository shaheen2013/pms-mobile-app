import {
  Check,
  Copy,
  Eye,
  FolderKanban,
  KeyRound,
  Lock,
  Search,
  ShieldCheck,
  Users,
  X,
} from "lucide-react-native";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  AppState,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  Share,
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
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Text } from "@/components/ui/text";
import { BoardAvatars } from "@/features/boards/board-ui";
import {
  useCredentialCategories,
  useRevealCredential,
  useVaultCredentials,
} from "@/lib/api/hooks/use-workspace-tools";
import type { VaultCredential } from "@/lib/api/types";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/store/use-auth-store";

type VaultTab = "all" | "team" | "private";

interface RevealedModalState {
  item: VaultCredential;
  details: string;
}

export default function VaultScreen() {
  const unitId = Number(useAuthStore((s) => s.selectedWorkspace.id));
  const insets = useSafeAreaInsets();

  const [tab, setTab] = useState<VaultTab>("all");
  const [search, setSearch] = useState("");
  const [categoryId, setCategoryId] = useState<number | undefined>();
  const [revealingId, setRevealingId] = useState<number | null>(null);
  const [modalState, setModalState] = useState<RevealedModalState | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(15);
  const [copied, setCopied] = useState(false);

  const categories = useCredentialCategories(unitId);
  const credentials = useVaultCredentials(unitId, {
    search,
    categoryId,
  });
  const revealMutation = useRevealCredential(unitId);

  const allItems = useMemo(
    () => credentials.data?.pages.flatMap((page) => page.results) ?? [],
    [credentials.data],
  );

  const teamCount = useMemo(
    () => allItems.filter((i) => i.visibility !== "only_me").length,
    [allItems],
  );
  const privateCount = useMemo(
    () => allItems.filter((i) => i.visibility === "only_me").length,
    [allItems],
  );
  const totalCount = credentials.data?.pages[0]?.count ?? allItems.length;

  const visibleItems = useMemo(() => {
    if (tab === "team") {
      return allItems.filter((i) => i.visibility !== "only_me");
    }
    if (tab === "private") {
      return allItems.filter((i) => i.visibility === "only_me");
    }
    return allItems;
  }, [allItems, tab]);

  const generation = useRef(0);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  function closeSecretSheet() {
    generation.current += 1;
    if (copyTimerRef.current) {
      clearTimeout(copyTimerRef.current);
      copyTimerRef.current = null;
    }
    setModalState(null);
    setCopied(false);
    setSecondsLeft(15);
  }

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      if (state !== "active") {
        closeSecretSheet();
      }
    });
    return () => {
      closeSecretSheet();
      subscription.remove();
    };
  }, [unitId]);

  useEffect(() => {
    if (!modalState) return;
    const interval = setInterval(() => {
      setSecondsLeft((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    const timeout = setTimeout(() => {
      closeSecretSheet();
    }, 15_000);
    return () => {
      clearInterval(interval);
      clearTimeout(timeout);
    };
  }, [modalState]);

  async function handleOpenReveal(item: VaultCredential) {
    const requestGen = ++generation.current;
    setRevealingId(item.id);
    setCopied(false);
    try {
      const detail = await revealMutation.mutateAsync(item.id);
      if (
        requestGen !== generation.current ||
        AppState.currentState !== "active"
      ) {
        return;
      }
      setSecondsLeft(15);
      setModalState({
        item,
        details: detail.details?.trim() || "No secret details saved.",
      });
    } catch {
      // Handled by ApiFeedback
    } finally {
      setRevealingId((curr) => (curr === item.id ? null : curr));
    }
  }

  async function handleCopySecret() {
    if (!modalState) return;
    if (
      Platform.OS === "web" &&
      typeof navigator !== "undefined" &&
      navigator.clipboard
    ) {
      try {
        await navigator.clipboard.writeText(modalState.details);
        setCopied(true);
        if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
        copyTimerRef.current = setTimeout(() => {
          setCopied(false);
          copyTimerRef.current = null;
        }, 2000);
      } catch {
        // Clipboard permission denied on web
      }
      return;
    }
    try {
      await Share.share({
        title: modalState.item.service_label,
        message: modalState.details,
      });
    } catch {
      // User dismissed native sheet
    }
  }

  return (
    <FeatureScreen
      title="Credential Vault"
      subtitle="Secrets auto-hide 15s after reveal"
    >
      <View className="flex-1 bg-background">
        {/* Sticky Flush Underline Mother Tab Bar */}
        <Tabs value={tab} onValueChange={(next) => setTab(next as VaultTab)}>
          <TabsList className="h-12 w-full flex-row rounded-none border-b border-border bg-card px-2 py-0">
            {(
              [
                {
                  key: "all" as const,
                  label: "All",
                  count: allItems.length > 0 ? totalCount : undefined,
                },
                {
                  key: "team" as const,
                  label: "Team",
                  count: allItems.length > 0 ? teamCount : undefined,
                },
                {
                  key: "private" as const,
                  label: "Private",
                  count: allItems.length > 0 ? privateCount : undefined,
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
              refreshing={credentials.isRefetching}
              onRefresh={() => void credentials.refetch()}
            />
          }
        >
          {/* Search Input with Clear Button */}
          <View className="h-11 flex-row items-center gap-2 rounded-2xl border border-border/80 bg-card px-3.5">
            <Icon as={Search} size={15} className="text-muted-foreground" />
            <Input
              accessibilityLabel="Search vault credentials"
              placeholder="Search service or project..."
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

          {/* Clean Capsule Category Filter Pills */}
          {categories.data && categories.data.length > 0 ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerClassName="flex-row items-center gap-2 pr-1"
            >
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ selected: categoryId === undefined }}
                onPress={() => setCategoryId(undefined)}
                className={cn(
                  "rounded-full border px-3.5 py-1.5",
                  categoryId === undefined
                    ? "border-brand-navy bg-brand-navy"
                    : "border-border/80 bg-card",
                )}
              >
                <Text
                  className={cn(
                    "text-xs font-semibold",
                    categoryId === undefined ? "text-white" : "text-foreground",
                  )}
                >
                  All categories
                </Text>
              </Pressable>

              {categories.data.map((cat) => {
                const active = categoryId === cat.id;
                return (
                  <Pressable
                    key={cat.id}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    onPress={() => setCategoryId(cat.id)}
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
                      {cat.name}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          ) : null}

          <ApiFeedback
            error={credentials.error ?? revealMutation.error}
            loading={credentials.isLoading}
            skeletonVariant="cards"
          />

          {!credentials.isLoading && visibleItems.length === 0 ? (
            <EmptyState
              icon={KeyRound}
              title="No credentials found"
              description={
                search.trim() || categoryId !== undefined || tab !== "all"
                  ? "Try clearing your search or switching visibility/category filters."
                  : "Credentials shared with you or your project team will appear here."
              }
            />
          ) : null}

          {/* Unified 2-Band Credential Cards (Subtle Pastel Reveal Pill) */}
          <View className="gap-3">
            {visibleItems.map((item) => {
              const isPrivate = item.visibility === "only_me";
              const isFetchingThis =
                revealMutation.isPending && revealingId === item.id;

              const ownerName = item.added_by?.full_name ?? "Member";
              const ownerPerson = item.added_by
                ? {
                    id: item.added_by.id ?? item.id,
                    name: ownerName,
                    image:
                      (
                        item.added_by as {
                          image?: string | null;
                          avatar_url?: string | null;
                        }
                      ).image ??
                      (item.added_by as { avatar_url?: string | null })
                        .avatar_url ??
                      null,
                  }
                : null;

              return (
                <View
                  key={item.id}
                  className="overflow-hidden rounded-2xl border border-border/80 bg-card shadow-xs shadow-black/5"
                >
                  {/* Top Band: Purple Key Squircle + Service Title + Project + Visibility Pill */}
                  <View className="px-4 pb-3 pt-3.5">
                    <View className="flex-row items-start justify-between gap-2.5">
                      <View className="min-w-0 flex-1 flex-row items-center gap-3">
                        <View className="size-10 shrink-0 items-center justify-center rounded-xl bg-pastel-planning">
                          <Icon
                            as={KeyRound}
                            size={18}
                            className="text-planning"
                          />
                        </View>
                        <View className="min-w-0 flex-1 gap-0.5">
                          <Text
                            numberOfLines={1}
                            className="text-subhead font-bold text-foreground"
                          >
                            {item.service_label}
                          </Text>
                          <View className="flex-row items-center gap-1">
                            <Icon
                              as={FolderKanban}
                              size={11}
                              className="shrink-0 text-muted-foreground"
                            />
                            <Text
                              numberOfLines={1}
                              className="flex-1 text-xs text-muted-foreground"
                            >
                              {item.project_name ?? "Business Unit"}
                            </Text>
                          </View>
                        </View>
                      </View>

                      <View
                        className={cn(
                          "shrink-0 flex-row items-center gap-1 overflow-hidden rounded-[999px] px-2.5 py-0.5",
                          isPrivate ? "bg-pastel-warning" : "bg-pastel-info",
                        )}
                      >
                        <Icon
                          as={isPrivate ? Lock : Users}
                          size={10}
                          className={
                            isPrivate ? "text-warning" : "text-primary"
                          }
                        />
                        <Text
                          className={cn(
                            "bg-transparent text-micro font-bold",
                            isPrivate ? "text-warning" : "text-primary",
                          )}
                        >
                          {isPrivate ? "Private" : "Team"}
                        </Text>
                      </View>
                    </View>
                  </View>

                  {/* Tinted Footer Strip: Category Pill + Owner Avatar on Left, Subtle Pastel Reveal Pill on Right */}
                  <View className="flex-row items-center justify-between gap-2 border-t border-border/50 bg-muted/35 px-4 py-2">
                    <View className="min-w-0 flex-1 flex-row items-center gap-2">
                      {item.category ? (
                        <View className="overflow-hidden rounded-[999px] border border-border/60 bg-card px-2.5 py-0.5">
                          <Text className="text-micro font-semibold text-muted-foreground">
                            {item.category.name}
                          </Text>
                        </View>
                      ) : null}

                      {ownerPerson ? (
                        <View className="min-w-0 flex-row items-center gap-1.5">
                          <BoardAvatars people={[ownerPerson]} max={1} />
                          <Text
                            numberOfLines={1}
                            className="max-w-24 text-micro font-medium text-muted-foreground"
                          >
                            {ownerName.split(" ")[0]}
                          </Text>
                        </View>
                      ) : null}
                    </View>

                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Reveal ${item.service_label}`}
                      disabled={revealMutation.isPending}
                      onPress={() => void handleOpenReveal(item)}
                      className={cn(
                        "h-8 flex-row items-center gap-1.5 overflow-hidden rounded-full bg-pastel-info px-3.5 active:opacity-75",
                        revealMutation.isPending && "opacity-60",
                      )}
                    >
                      <Icon as={Eye} size={13} className="text-primary" />
                      <Text className="bg-transparent text-xs font-bold text-primary">
                        {isFetchingThis ? "Opening..." : "Reveal"}
                      </Text>
                    </Pressable>
                  </View>
                </View>
              );
            })}
          </View>

          <LoadMore {...credentials} />
        </ScrollView>
      </View>

      {/* Drag-to-Dismiss Secret Reveal Bottom Sheet */}
      <Dialog
        open={Boolean(modalState)}
        onOpenChange={(open) => {
          if (!open) closeSecretSheet();
        }}
      >
        <DialogContent variant="sheet" className="gap-3.5 px-5 pt-3">
          <View className="mx-auto h-1 w-10 rounded-full bg-border" />
          <DialogHeader className="border-b border-border/70 pb-3 pr-10 text-left">
            <DialogTitle className="text-lg font-bold tracking-tight text-foreground">
              {modalState?.item.service_label ?? "Credential details"}
            </DialogTitle>
            <Text className="text-xs text-muted-foreground">
              {modalState?.item.project_name ?? "Business Unit"}
              {modalState?.item.category?.name
                ? ` · ${modalState.item.category.name}`
                : ""}
            </Text>
          </DialogHeader>

          {modalState ? (
            <>
              <SheetScrollView
                showsVerticalScrollIndicator={false}
                contentContainerClassName="gap-3 pb-1"
              >
                {/* Security Countdown Strip */}
                <View className="flex-row items-center justify-between rounded-2xl border border-success/25 bg-pastel-success/65 px-3.5 py-2.5">
                  <View className="flex-row items-center gap-2">
                    <Icon as={ShieldCheck} size={15} className="text-success" />
                    <Text className="text-xs font-bold text-success">
                      Auto-hides in {secondsLeft}s
                    </Text>
                  </View>

                  <View className="overflow-hidden rounded-[999px] bg-card px-2.5 py-0.5">
                    <Text className="text-micro font-bold text-foreground">
                      {modalState.item.visibility === "only_me"
                        ? "Private"
                        : "Team"}
                    </Text>
                  </View>
                </View>

                {/* Decrypted Secret Box */}
                <View className="gap-1.5 rounded-2xl border border-border/80 bg-secondary/45 p-4">
                  <Text className="text-micro font-bold uppercase tracking-wider text-muted-foreground">
                    Secret details
                  </Text>
                  <Text
                    selectable
                    className="text-sm font-medium leading-6 text-foreground"
                  >
                    {modalState.details}
                  </Text>
                </View>
              </SheetScrollView>

              {/* Sticky Bottom Sheet Footer */}
              <View className="flex-row gap-2.5 border-t border-border/70 pt-3">
                <Button
                  variant="outline"
                  className="h-11 rounded-xl border-border/80 px-4"
                  onPress={closeSecretSheet}
                >
                  <Text className="text-sm font-semibold text-muted-foreground">
                    Hide now
                  </Text>
                </Button>

                <Button
                  variant="navy"
                  className="h-11 flex-1 gap-2 rounded-xl"
                  onPress={() => void handleCopySecret()}
                >
                  <Icon
                    as={copied ? Check : Copy}
                    size={15}
                    className="text-white"
                  />
                  <Text className="text-sm font-semibold text-white">
                    {copied
                      ? "Copied"
                      : Platform.OS === "web"
                        ? "Copy secret"
                        : "Copy / Share"}
                  </Text>
                </Button>
              </View>
            </>
          ) : null}
        </DialogContent>
      </Dialog>
    </FeatureScreen>
  );
}
