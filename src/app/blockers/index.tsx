import { useBusinessUnitProjects } from "@/lib/api/hooks/use-business-units";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { router } from "expo-router";
import { StatusBar } from "expo-status-bar";
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  ChevronRight,
  Plus,
} from "lucide-react-native";
import { useState } from "react";
import { RefreshControl, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { CardListSkeleton } from "@/components/ui/app-skeletons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Text } from "@/components/ui/text";
import { resolveBlockerName } from "@/lib/api/blockers";
import { getApiErrorMessage } from "@/lib/api/config";
import {
  useBlockerCounts,
  useBlockers,
  useCreateBlocker,
} from "@/lib/api/hooks/use-boards-blockers";
import type { BlockerView } from "@/lib/api/types";
import { useAuthStore } from "@/store/use-auth-store";

export default function BlockersListScreen() {
  const selectedWorkspace = useAuthStore((s) => s.selectedWorkspace);
  const parsedUnitId = Number(selectedWorkspace.id);
  const unitId =
    Number.isFinite(parsedUnitId) && parsedUnitId > 0
      ? parsedUnitId
      : undefined;

  const [view, setView] = useState<BlockerView>("open");
  const [search, setSearch] = useState("");
  const [scopeFilter, setScopeFilter] = useState<"all" | "sbu" | "product">(
    "all",
  );
  const filters = {
    search: search || undefined,
    scope: scopeFilter === "all" ? undefined : scopeFilter,
  };
  const blockersQuery = useBlockers(unitId, view, filters);
  const countsQuery = useBlockerCounts(unitId, filters);
  const createBlockerMutation = useCreateBlocker(unitId ?? 0);

  const [createOpen, setCreateOpen] = useState(false);
  const [reportScope, setReportScope] = useState<"sbu" | "product">("sbu");
  const [projectId, setProjectId] = useState<number>();
  const projects = useBusinessUnitProjects(unitId);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [needed, setNeeded] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  const blockers = blockersQuery.data ?? [];
  const counts = countsQuery.data;

  async function handleCreate() {
    if (!title.trim() || !needed.trim()) {
      setFormError("Enter blocker title and what is needed to unblock.");
      return;
    }
    if (!unitId) return;
    if (reportScope === "product" && !projectId) { setFormError("Choose a project for a product blocker."); return; }
    setFormError(null);
    try {
      await createBlockerMutation.mutateAsync({
        title: title.trim(),
        description: description.trim(),
        needed: needed.trim(),
        scope: reportScope,
        project: reportScope === "product" ? projectId : null,
      });
      setTitle("");
      setDescription("");
      setNeeded("");
      setCreateOpen(false);
    } catch (err) {
      setFormError(getApiErrorMessage(err, "Unable to report blocker."));
    }
  }

  return (
    <View className="flex-1 bg-muted dark:bg-background">
      <StatusBar style="light" />
      <View className="mx-auto w-full max-w-2xl flex-1 bg-header-surface">
        <SafeAreaView
          edges={["top"]}
          className="flex-row items-center gap-3 px-4 py-3"
        >
          <Button
            variant="navyGhost"
            size="icon"
            className="size-10"
            accessibilityLabel="Go back"
            onPress={() => router.back()}
          >
            <Icon as={ArrowLeft} size={20} className="text-white" />
          </Button>
          <View className="flex-1">
            <Text className="text-base font-bold text-white">Blockers</Text>
            <Text className="text-xs text-blue-200">
              {counts?.open ?? 0} open · {counts?.resolved ?? 0} resolved
            </Text>
          </View>
          <Button
            variant="navyGhost"
            size="icon"
            className="size-10"
            accessibilityLabel="Report blocker"
            onPress={() => setCreateOpen(true)}
          >
            <Icon as={Plus} size={20} className="text-white" />
          </Button>
        </SafeAreaView>

        <View className="flex-1 overflow-hidden rounded-t-2xl bg-background">
          <ScrollView
            className="flex-1"
            contentContainerClassName="gap-4 px-5 pb-10 pt-5"
            refreshControl={
              <RefreshControl
                refreshing={blockersQuery.isRefetching}
                onRefresh={() => {
                  void blockersQuery.refetch();
                  void countsQuery.refetch();
                }}
              />
            }
          >
            <Input
              accessibilityLabel="Search blockers"
              placeholder="Search blockers"
              value={search}
              onChangeText={setSearch}
            />
            <View className="flex-row gap-2">
              {(["all", "sbu", "product"] as const).map((scope) => (
                <Button
                  key={scope}
                  size="sm"
                  variant={scopeFilter === scope ? "secondary" : "outline"}
                  onPress={() => setScopeFilter(scope)}
                >
                  <Text>
                    {scope === "all"
                      ? "All scopes"
                      : scope === "sbu"
                        ? "SBU"
                        : "Product"}
                  </Text>
                </Button>
              ))}
            </View>
            <Tabs
              value={view}
              onValueChange={(next) => setView(next as BlockerView)}
            >
              <TabsList className="w-full">
                <TabsTrigger value="open" className="flex-1">
                  <Text>Open</Text>
                </TabsTrigger>
                <TabsTrigger value="resolved" className="flex-1">
                  <Text>Resolved</Text>
                </TabsTrigger>
                <TabsTrigger value="mine" className="flex-1">
                  <Text>Mine</Text>
                </TabsTrigger>
                <TabsTrigger value="all" className="flex-1">
                  <Text>All</Text>
                </TabsTrigger>
              </TabsList>
            </Tabs>

            {blockersQuery.isError ? (
              <Card className="rounded-2xl border-destructive/30 bg-destructive/5 py-0 shadow-none">
                <CardContent className="gap-2 p-4">
                  <View className="flex-row items-center gap-2">
                    <Icon
                      as={AlertCircle}
                      size={18}
                      className="text-destructive"
                    />
                    <Text className="flex-1 text-sm text-destructive">
                      {getApiErrorMessage(
                        blockersQuery.error,
                        "Unable to load blockers.",
                      )}
                    </Text>
                  </View>
                </CardContent>
              </Card>
            ) : null}

            {blockersQuery.isLoading && blockers.length === 0 ? (
              <CardListSkeleton count={3} />
            ) : null}

            {blockers.map((item) => {
              const ownerName = resolveBlockerName(item.owner);
              const isOpen = item.status === "open";
              return (
                <Card
                  key={item.id}
                  className="rounded-2xl border-border/70 py-0 shadow-none"
                >
                  <Button
                    variant="ghost"
                    className="h-auto justify-start gap-3 rounded-2xl p-4"
                    onPress={() => router.push(`/blockers/${item.id}`)}
                  >
                    <View
                      className={`size-10 items-center justify-center rounded-xl ${
                        isOpen ? "bg-destructive/12" : "bg-success/12"
                      }`}
                    >
                      <Icon
                        as={AlertTriangle}
                        size={19}
                        className={isOpen ? "text-destructive" : "text-success"}
                      />
                    </View>
                    <View className="flex-1 gap-1">
                      <Text className="text-sm font-semibold" numberOfLines={2}>
                        {item.title}
                      </Text>
                      <View className="flex-row items-center gap-2">
                        <Badge
                          variant="secondary"
                          className={`border-0 px-2 py-0.5 ${
                            isOpen ? "bg-destructive/12" : "bg-success/12"
                          }`}
                        >
                          <Text
                            className={`text-micro font-semibold uppercase ${
                              isOpen ? "text-destructive" : "text-success"
                            }`}
                          >
                            {item.status_label || item.status}
                          </Text>
                        </Badge>
                        {ownerName ? (
                          <Text
                            className="flex-1 text-xs text-muted-foreground"
                            numberOfLines={1}
                          >
                            Owner: {ownerName}
                          </Text>
                        ) : null}
                      </View>
                    </View>
                    <Icon
                      as={ChevronRight}
                      size={17}
                      className="text-muted-foreground"
                    />
                  </Button>
                </Card>
              );
            })}

            {!blockersQuery.isLoading &&
            !blockersQuery.isError &&
            blockers.length === 0 ? (
              <Card className="rounded-2xl py-0 shadow-none">
                <CardContent className="items-center p-6">
                  <Text className="text-sm text-muted-foreground">
                    No blockers in this view.
                  </Text>
                </CardContent>
              </Card>
            ) : null}
          </ScrollView>
        </View>
      </View>

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="rounded-2xl">
          <DialogHeader>
            <DialogTitle>Report Blocker</DialogTitle>
          </DialogHeader>
          <View className="gap-3 pt-2">
            <Input
              value={title}
              onChangeText={setTitle}
              placeholder="Blocker title"
            />
            <Input
              value={needed}
              onChangeText={setNeeded}
              placeholder="What is needed to unblock?"
            />
            <Input
              value={description}
              onChangeText={setDescription}
              placeholder="Details (optional)"
            />
            <View className="flex-row gap-2">{(["sbu", "product"] as const).map((value) => <Button key={value} variant={reportScope === value ? "secondary" : "outline"} onPress={() => setReportScope(value)}><Text>{value === "sbu" ? "SBU" : "Product"}</Text></Button>)}</View>
            {reportScope === "product" ? <Select value={projectId ? { value: String(projectId), label: projects.data?.find((p) => p.id === projectId)?.title ?? "Project" } : undefined} onValueChange={(option) => { if (option) setProjectId(Number(option.value)); }}><SelectTrigger><SelectValue placeholder="Select project" /></SelectTrigger><SelectContent>{projects.data?.map((p) => <SelectItem key={p.id} value={String(p.id)} label={p.title} />)}</SelectContent></Select> : null}
            {formError ? (
              <Text className="text-xs text-destructive">{formError}</Text>
            ) : null}
            <Button
              variant="navy"
              disabled={createBlockerMutation.isPending}
              onPress={() => void handleCreate()}
            >
              <Text>
                {createBlockerMutation.isPending
                  ? "Submitting..."
                  : "Submit Blocker"}
              </Text>
            </Button>
          </View>
        </DialogContent>
      </Dialog>
    </View>
  );
}
