import {
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Search,
  ShieldCheck,
  Users,
} from "lucide-react-native";
import { useEffect, useState, useRef } from "react";
import { AppState, RefreshControl, ScrollView, View } from "react-native";
import { FeatureScreen } from "@/components/layout/feature-screen";
import { ApiFeedback, LoadMore } from "@/components/ui/api-feedback";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { Text } from "@/components/ui/text";
import {
  useCredentialCategories,
  useRevealCredential,
  useVaultCredentials,
} from "@/lib/api/hooks/use-workspace-tools";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/store/use-auth-store";

export default function VaultScreen() {
  const unitId = Number(useAuthStore((s) => s.selectedWorkspace.id));
  const [search, setSearch] = useState("");
  const [categoryId, setCategoryId] = useState<number | undefined>();
  const [revealed, setRevealed] = useState<Record<number, string>>({});

  const categories = useCredentialCategories(unitId);
  const credentials = useVaultCredentials(unitId, {
    search,
    categoryId,
  });
  const revealMutation = useRevealCredential(unitId);
  const items =
    credentials.data?.pages.flatMap((page) => page.results) ?? [];

  const timers = useRef<Record<number, ReturnType<typeof setTimeout>>>({});
  const generation = useRef(0);
  useEffect(() => {
    const hide = () => {
      generation.current += 1;
      Object.values(timers.current).forEach(clearTimeout);
      timers.current = {};
      setRevealed({});
    };
    const subscription = AppState.addEventListener("change", state => {
      if (state !== "active") hide();
    });
    return () => {
      generation.current += 1;
      Object.values(timers.current).forEach(clearTimeout);
      timers.current = {};
      subscription.remove();
    };
  }, [unitId]);

  async function handleToggleReveal(id: number) {
    if (revealed[id] !== undefined) {
      clearTimeout(timers.current[id]);
      delete timers.current[id];
      setRevealed((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
      return;
    }
    const requestGeneration = generation.current;
    let detail;
    try { detail = await revealMutation.mutateAsync(id); } catch { return; }
    if (requestGeneration !== generation.current || AppState.currentState !== "active") return;
    clearTimeout(timers.current[id]);
    timers.current[id] = setTimeout(() => {
      setRevealed(previous => { const next = { ...previous }; delete next[id]; return next; });
      delete timers.current[id];
    }, 15_000);
    setRevealed((prev) => ({
      ...prev,
      [id]: detail.details ?? "No secret details saved.",
    }));
  }

  return (
    <FeatureScreen
      title="Credential Vault"
      subtitle="Secrets auto-hide 15s after reveal"
    >
      <ScrollView
        className="flex-1 bg-background"
        contentContainerClassName="gap-4 px-4 pb-8 pt-5"
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={credentials.isRefetching}
            onRefresh={() => void credentials.refetch()}
          />
        }
      >

      <View className="flex-row items-center rounded-2xl border border-border/80 bg-card px-3">
        <Icon as={Search} size={16} className="text-muted-foreground" />
        <Input
          accessibilityLabel="Search vault credentials"
          placeholder="Search service or project..."
          value={search}
          onChangeText={setSearch}
          className="h-12 flex-1 border-0 bg-transparent px-2 shadow-none"
        />
      </View>

      {categories.data && categories.data.length > 0 ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerClassName="gap-2"
        >
          <Button
            variant={categoryId === undefined ? "navy" : "outline"}
            size="sm"
            className="rounded-full"
            onPress={() => setCategoryId(undefined)}
          >
            <Text
              className={cn(
                "text-xs font-semibold",
                categoryId === undefined ? "text-white" : "text-foreground",
              )}
            >
              All
            </Text>
          </Button>
          {categories.data.map((cat) => (
            <Button
              key={cat.id}
              variant={categoryId === cat.id ? "navy" : "outline"}
              size="sm"
              className="rounded-full"
              onPress={() => setCategoryId(cat.id)}
            >
              <Text
                className={cn(
                  "text-xs font-semibold",
                  categoryId === cat.id ? "text-white" : "text-foreground",
                )}
              >
                {cat.name}
              </Text>
            </Button>
          ))}
        </ScrollView>
      ) : null}

      <ApiFeedback
        error={credentials.error ?? revealMutation.error}
        loading={credentials.isLoading}
        skeletonVariant="cards"
      />

      {!credentials.isLoading && items.length === 0 ? (
        <EmptyState
          icon={KeyRound}
          title="No credentials found"
          description="Credentials shared with you or your project team will appear here."
        />
      ) : null}

      <View className="gap-3">
        {items.map((item) => {
          const secret = revealed[item.id];
          const isRevealed = secret !== undefined;
          return (
            <Card key={item.id} className={cn("gap-3 rounded-2xl p-4 shadow-none", isRevealed && "border-planning/40 bg-pastel-planning/25")}>
              <View className="flex-row items-start justify-between gap-2">
                <View className="flex-row items-center gap-2.5 flex-1 min-w-0">
                  <View className="size-10 items-center justify-center rounded-xl bg-pastel-planning">
                    <Icon as={KeyRound} size={18} className="text-planning" />
                  </View>
                  <View className="min-w-0 flex-1 gap-0.5">
                    <Text
                      numberOfLines={1}
                      className="text-base font-semibold text-foreground"
                    >
                      {item.service_label}
                    </Text>
                    <Text
                      numberOfLines={1}
                      className="text-xs text-muted-foreground"
                    >
                      {item.project_name ?? "Business Unit"} ·{" "}
                      {item.added_by.full_name}
                    </Text>
                  </View>
                </View>

                <Badge
                  variant="outline"
                  className={cn(
                    item.visibility === "only_me"
                      ? "border-warning/30 bg-pastel-warning"
                      : "border-pastel-info-border bg-pastel-info",
                  )}
                >
                  <Icon
                    as={item.visibility === "only_me" ? Lock : Users}
                    size={11}
                    className={
                      item.visibility === "only_me"
                        ? "text-warning"
                        : "text-primary"
                    }
                  />
                  <Text
                    className={cn(
                      "text-xs font-semibold",
                      item.visibility === "only_me"
                        ? "text-warning"
                        : "text-primary",
                    )}
                  >
                    {item.visibility === "only_me" ? "Private" : "Team"}
                  </Text>
                </Badge>
              </View>

              {isRevealed ? (
                <View className="gap-1.5 rounded-xl border border-planning/25 bg-card p-3">
                  <View className="flex-row items-center gap-1.5">
                    <Icon as={ShieldCheck} size={13} className="text-success" />
                    <Text className="text-xs font-semibold text-success">
                      Secret details (auto-hides in 15s)
                    </Text>
                  </View>
                  <Text selectable className="text-xs leading-5 text-foreground">
                    {secret}
                  </Text>
                </View>
              ) : null}

              <View className="flex-row items-center justify-between gap-2">
                {item.category ? (
                  <Badge variant="secondary" className="border-0 bg-secondary">
                    <Text className="text-xs text-muted-foreground">
                      {item.category.name}
                    </Text>
                  </Badge>
                ) : (
                  <View />
                )}
                <Button
                  variant={isRevealed ? "outline" : "navy"}
                  size="sm"
                  className="rounded-full"
                  disabled={revealMutation.isPending}
                  onPress={() => void handleToggleReveal(item.id)}
                >
                  <Icon
                    as={isRevealed ? EyeOff : Eye}
                    size={14}
                    className={isRevealed ? "text-foreground" : "text-white"}
                  />
                  <Text
                    className={cn(
                      "text-xs font-semibold",
                      isRevealed ? "text-foreground" : "text-white",
                    )}
                  >
                    {isRevealed ? "Hide" : "Reveal"}
                  </Text>
                </Button>
              </View>
            </Card>
          );
        })}
      </View>

      <LoadMore {...credentials} />
      </ScrollView>
    </FeatureScreen>
  );
}
