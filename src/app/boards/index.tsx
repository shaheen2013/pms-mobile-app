import { router } from "expo-router";
import { StatusBar } from "expo-status-bar";
import {
  AlertCircle,
  ArrowLeft,
  ChevronRight,
  Kanban,
  Plus,
  Search,
  Trash2,
} from "lucide-react-native";
import { useState } from "react";
import { RefreshControl, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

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
import { getApiErrorMessage } from "@/lib/api/config";
import {
  useBoards,
  useBoardsOverviewStats,
  useCreateBoard,
  useDeleteBoard,
} from "@/lib/api/hooks/use-boards-blockers";
import type { BoardVisibility } from "@/lib/api/types";
import { useAuthStore } from "@/store/use-auth-store";

export default function BoardsListScreen() {
  const selectedWorkspace = useAuthStore((s) => s.selectedWorkspace);
  const parsedUnitId = Number(selectedWorkspace.id);
  const unitId =
    Number.isFinite(parsedUnitId) && parsedUnitId > 0 ? parsedUnitId : undefined;

  const boardsQuery = useBoards(unitId);
  const statsQuery = useBoardsOverviewStats(unitId);
  const createBoardMutation = useCreateBoard(unitId ?? 0);
  const deleteBoardMutation = useDeleteBoard(unitId ?? 0);

  const [search, setSearch] = useState("");
  const [visibility, setVisibility] = useState<"all" | BoardVisibility>("all");
  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  const boards = (boardsQuery.data ?? []).filter((b) => {
    if (visibility !== "all" && b.visibility !== visibility) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      b.name.toLowerCase().includes(q) ||
      (b.description ?? "").toLowerCase().includes(q)
    );
  });

  async function handleCreateBoard() {
    const trimmed = name.trim();
    if (!trimmed) {
      setFormError("Enter a board name.");
      return;
    }
    if (!unitId) return;
    setFormError(null);
    try {
      await createBoardMutation.mutateAsync({
        name: trimmed,
        description: description.trim(),
        visibility: "sbu",
      });
      setName("");
      setDescription("");
      setCreateOpen(false);
    } catch (err) {
      setFormError(getApiErrorMessage(err, "Unable to create board."));
    }
  }

  return (
    <View className="flex-1 bg-muted">
      <StatusBar style="light" />
      <View className="mx-auto w-full max-w-2xl flex-1 bg-brand-navy">
        <SafeAreaView
          edges={["top"]}
          className="flex-row items-center gap-3 px-4 py-3"
        >
          <Button
            variant="ghost"
            size="icon"
            className="size-10 rounded-full bg-white/10"
            accessibilityLabel="Go back"
            onPress={() => router.back()}
          >
            <Icon as={ArrowLeft} size={20} className="text-white" />
          </Button>
          <View className="flex-1">
            <Text className="text-base font-bold text-white">SBU Boards</Text>
            <Text className="text-xs text-blue-200">
              {selectedWorkspace.name}
            </Text>
          </View>
          <Button
            variant="ghost"
            size="icon"
            className="size-10 rounded-full bg-white/15"
            accessibilityLabel="Create board"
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
                refreshing={boardsQuery.isRefetching}
                onRefresh={() => void boardsQuery.refetch()}
              />
            }
          >
            <View className="border-input bg-card h-12 flex-row items-center rounded-xl border px-3.5">
              <Icon
                as={Search}
                size={18}
                className="text-muted-foreground mr-2.5"
              />
              <Input
                value={search}
                onChangeText={setSearch}
                placeholder="Search boards..."
                className="h-full flex-1 border-0 bg-transparent px-0 py-0 text-sm shadow-none sm:h-full"
              />
            </View>

            {statsQuery.data ? (
              <View className="flex-row gap-3">
                <Card className="flex-1 rounded-xl border-0 bg-primary/8 py-0 shadow-none">
                  <CardContent className="gap-0.5 p-3">
                    <Text className="text-lg font-bold">
                      {statsQuery.data.total_boards ?? boards.length}
                    </Text>
                    <Text className="text-[11px] text-muted-foreground">
                      Total Boards
                    </Text>
                  </CardContent>
                </Card>
                <Card className="flex-1 rounded-xl border-0 bg-success/8 py-0 shadow-none">
                  <CardContent className="gap-0.5 p-3">
                    <Text className="text-lg font-bold">
                      {statsQuery.data.total_tasks ?? 0}
                    </Text>
                    <Text className="text-[11px] text-muted-foreground">
                      Board Tasks
                    </Text>
                  </CardContent>
                </Card>
                <Card className="flex-1 rounded-xl border-0 bg-destructive/8 py-0 shadow-none">
                  <CardContent className="gap-0.5 p-3">
                    <Text className="text-lg font-bold text-destructive">
                      {statsQuery.data.overdue_tasks ?? 0}
                    </Text>
                    <Text className="text-[11px] text-muted-foreground">
                      Overdue
                    </Text>
                  </CardContent>
                </Card>
              </View>
            ) : null}

            <Tabs
              value={visibility}
              onValueChange={(next) =>
                setVisibility(
                  next === "sbu" || next === "private" ? next : "all",
                )
              }
            >
              {statsQuery.data ? (
              <View className="flex-row gap-3">
                <Card className="flex-1 rounded-xl border-0 bg-primary/8 py-0 shadow-none">
                  <CardContent className="gap-0.5 p-3">
                    <Text className="text-lg font-bold">
                      {statsQuery.data.total_boards ?? boards.length}
                    </Text>
                    <Text className="text-[11px] text-muted-foreground">
                      Total Boards
                    </Text>
                  </CardContent>
                </Card>
                <Card className="flex-1 rounded-xl border-0 bg-success/8 py-0 shadow-none">
                  <CardContent className="gap-0.5 p-3">
                    <Text className="text-lg font-bold">
                      {statsQuery.data.total_tasks ?? 0}
                    </Text>
                    <Text className="text-[11px] text-muted-foreground">
                      Board Tasks
                    </Text>
                  </CardContent>
                </Card>
                <Card className="flex-1 rounded-xl border-0 bg-destructive/8 py-0 shadow-none">
                  <CardContent className="gap-0.5 p-3">
                    <Text className="text-lg font-bold text-destructive">
                      {statsQuery.data.overdue_tasks ?? 0}
                    </Text>
                    <Text className="text-[11px] text-muted-foreground">
                      Overdue
                    </Text>
                  </CardContent>
                </Card>
              </View>
            ) : null}

            <TabsList className="w-full">
                {statsQuery.data ? (
              <View className="flex-row gap-3">
                <Card className="flex-1 rounded-xl border-0 bg-primary/8 py-0 shadow-none">
                  <CardContent className="gap-0.5 p-3">
                    <Text className="text-lg font-bold">
                      {statsQuery.data.total_boards ?? boards.length}
                    </Text>
                    <Text className="text-[11px] text-muted-foreground">
                      Total Boards
                    </Text>
                  </CardContent>
                </Card>
                <Card className="flex-1 rounded-xl border-0 bg-success/8 py-0 shadow-none">
                  <CardContent className="gap-0.5 p-3">
                    <Text className="text-lg font-bold">
                      {statsQuery.data.total_tasks ?? 0}
                    </Text>
                    <Text className="text-[11px] text-muted-foreground">
                      Board Tasks
                    </Text>
                  </CardContent>
                </Card>
                <Card className="flex-1 rounded-xl border-0 bg-destructive/8 py-0 shadow-none">
                  <CardContent className="gap-0.5 p-3">
                    <Text className="text-lg font-bold text-destructive">
                      {statsQuery.data.overdue_tasks ?? 0}
                    </Text>
                    <Text className="text-[11px] text-muted-foreground">
                      Overdue
                    </Text>
                  </CardContent>
                </Card>
              </View>
            ) : null}

            <TabsTrigger value="all" className="flex-1">
                  <Text>All</Text>
                </TabsTrigger>
                {statsQuery.data ? (
              <View className="flex-row gap-3">
                <Card className="flex-1 rounded-xl border-0 bg-primary/8 py-0 shadow-none">
                  <CardContent className="gap-0.5 p-3">
                    <Text className="text-lg font-bold">
                      {statsQuery.data.total_boards ?? boards.length}
                    </Text>
                    <Text className="text-[11px] text-muted-foreground">
                      Total Boards
                    </Text>
                  </CardContent>
                </Card>
                <Card className="flex-1 rounded-xl border-0 bg-success/8 py-0 shadow-none">
                  <CardContent className="gap-0.5 p-3">
                    <Text className="text-lg font-bold">
                      {statsQuery.data.total_tasks ?? 0}
                    </Text>
                    <Text className="text-[11px] text-muted-foreground">
                      Board Tasks
                    </Text>
                  </CardContent>
                </Card>
                <Card className="flex-1 rounded-xl border-0 bg-destructive/8 py-0 shadow-none">
                  <CardContent className="gap-0.5 p-3">
                    <Text className="text-lg font-bold text-destructive">
                      {statsQuery.data.overdue_tasks ?? 0}
                    </Text>
                    <Text className="text-[11px] text-muted-foreground">
                      Overdue
                    </Text>
                  </CardContent>
                </Card>
              </View>
            ) : null}

            <TabsTrigger value="sbu" className="flex-1">
                  <Text>SBU</Text>
                </TabsTrigger>
                {statsQuery.data ? (
              <View className="flex-row gap-3">
                <Card className="flex-1 rounded-xl border-0 bg-primary/8 py-0 shadow-none">
                  <CardContent className="gap-0.5 p-3">
                    <Text className="text-lg font-bold">
                      {statsQuery.data.total_boards ?? boards.length}
                    </Text>
                    <Text className="text-[11px] text-muted-foreground">
                      Total Boards
                    </Text>
                  </CardContent>
                </Card>
                <Card className="flex-1 rounded-xl border-0 bg-success/8 py-0 shadow-none">
                  <CardContent className="gap-0.5 p-3">
                    <Text className="text-lg font-bold">
                      {statsQuery.data.total_tasks ?? 0}
                    </Text>
                    <Text className="text-[11px] text-muted-foreground">
                      Board Tasks
                    </Text>
                  </CardContent>
                </Card>
                <Card className="flex-1 rounded-xl border-0 bg-destructive/8 py-0 shadow-none">
                  <CardContent className="gap-0.5 p-3">
                    <Text className="text-lg font-bold text-destructive">
                      {statsQuery.data.overdue_tasks ?? 0}
                    </Text>
                    <Text className="text-[11px] text-muted-foreground">
                      Overdue
                    </Text>
                  </CardContent>
                </Card>
              </View>
            ) : null}

            <TabsTrigger value="private" className="flex-1">
                  <Text>Private</Text>
                </TabsTrigger>
              </TabsList>
            </Tabs>

            {boardsQuery.isError ? (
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
                        boardsQuery.error,
                        "Unable to load boards.",
                      )}
                    </Text>
                  </View>
                </CardContent>
              </Card>
            ) : null}

            {boards.map((board) => (
              <Card
                key={board.id}
                className="rounded-2xl border-border/70 py-0 shadow-none"
              >
                <Button
                  variant="ghost"
                  className="h-auto justify-start gap-3 rounded-2xl p-4"
                  onPress={() => router.push(`/boards/${board.id}`)}
                >
                  <View className="size-10 items-center justify-center rounded-xl bg-primary/10">
                    <Icon as={Kanban} size={20} className="text-primary" />
                  </View>
                  <View className="flex-1 gap-1">
                    <Text className="text-sm font-semibold" numberOfLines={1}>
                      {board.name}
                    </Text>
                    <View className="flex-row items-center gap-2">
                      <Badge
                        variant="secondary"
                        className="border-0 bg-primary/10 px-2 py-0.5"
                      >
                        <Text className="text-[10px] font-semibold uppercase text-primary">
                          {board.visibility}
                        </Text>
                      </Badge>
                      <Text className="text-xs text-muted-foreground">
                        {board.columns?.length ?? 0} columns
                      </Text>
                    </View>
                  </View>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="size-8"
                    accessibilityLabel="Delete board"
                    onPress={() => deleteBoardMutation.mutate(board.id)}
                  >
                    <Icon as={Trash2} size={15} className="text-destructive" />
                  </Button>
                  <Icon
                    as={ChevronRight}
                    size={18}
                    className="text-muted-foreground"
                  />
                </Button>
              </Card>
            ))}

            {!boardsQuery.isLoading && !boardsQuery.isError && boards.length === 0 ? (
              <Card className="rounded-2xl py-0 shadow-none">
                <CardContent className="items-center p-6">
                  <Text className="text-sm text-muted-foreground">
                    No boards found in this workspace.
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
            <DialogTitle>New SBU Board</DialogTitle>
          </DialogHeader>
          <View className="gap-3 pt-2">
            <Input
              value={name}
              onChangeText={setName}
              placeholder="Board name"
            />
            <Input
              value={description}
              onChangeText={setDescription}
              placeholder="Description (optional)"
            />
            {formError ? (
              <Text className="text-xs text-destructive">{formError}</Text>
            ) : null}
            <Button
              variant="navy"
              disabled={createBoardMutation.isPending}
              onPress={() => void handleCreateBoard()}
            >
              <Text>
                {createBoardMutation.isPending ? "Creating..." : "Create Board"}
              </Text>
            </Button>
          </View>
        </DialogContent>
      </Dialog>
    </View>
  );
}
