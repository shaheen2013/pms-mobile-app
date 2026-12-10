import { router } from "expo-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronRight, GitBranch, Plus } from "lucide-react-native";
import { useState } from "react";
import { View } from "react-native";
import { ApiFeedback } from "@/components/ui/api-feedback";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { Text } from "@/components/ui/text";
import { BoardPriorityBadge } from "@/features/boards/board-ui";
import { apiClient } from "@/lib/api/authenticated-client";
import { requestAll } from "@/lib/api/pages";
import { qk } from "@/lib/api/query-keys";
import type { BoardTask } from "@/lib/api/types";

export function BoardSubtasks({
  unitId,
  boardId,
  task,
  canEdit,
}: {
  unitId: number;
  boardId: number;
  task: BoardTask;
  canEdit: boolean;
}) {
  const qc = useQueryClient();
  const path = `/business-unit/${unitId}/${boardId}/columns/${task.column}/tasks/${task.id}/subtasks/`;
  const query = useQuery({
    queryKey: [
      ...qk.boards.tasks(unitId, boardId),
      "subtasks",
      task.column,
      task.id,
    ],
    queryFn: ({ signal }) =>
      requestAll<BoardTask>({ method: "GET", path }, { signal }),
    enabled: task.parent == null,
  });
  const [title, setTitle] = useState("");
  const add = useMutation({
    mutationFn: async () => {
      if (!title.trim()) throw new Error("Enter a subtask title.");
      await apiClient.request(
        { method: "POST", path },
        {
          body: {
            title: title.trim(),
            priority: task.priority ?? "low",
            assignees: [],
          },
        },
      );
    },
    onSuccess: () => {
      setTitle("");
      void qc.invalidateQueries({ queryKey: qk.boards.all(unitId) });
    },
  });
  if (task.parent != null) return null;
  const rows = query.data ?? [];
  return (
    <Card className="gap-3.5 rounded-2xl border-border/80 bg-card p-4 shadow-xs">
      <View className="flex-row items-center justify-between gap-2">
        <View className="flex-row items-center gap-2.5">
          <View className="size-9 items-center justify-center rounded-xl border border-planning/25 bg-pastel-planning">
            <Icon as={GitBranch} size={16} className="text-planning" />
          </View>
          <View className="gap-0.5">
            <Text className="text-sm font-semibold text-foreground">
              Subtasks
            </Text>
            <Text className="text-micro text-muted-foreground">
              Break work into smaller steps
            </Text>
          </View>
        </View>
        {rows.length > 0 ? (
          <Badge
            variant="secondary"
            className="rounded-xl bg-pastel-planning px-2.5 py-1"
          >
            <Text className="text-xs font-bold text-planning">
              {rows.length}
            </Text>
          </Badge>
        ) : null}
      </View>
      <ApiFeedback error={query.error ?? add.error} loading={query.isLoading} />
      {canEdit ? (
        <View className="h-12 flex-row items-center gap-2 rounded-xl border border-border/80 bg-muted/30 pl-3.5 pr-1.5">
          <Input
            accessibilityLabel="Board subtask title"
            value={title}
            onChangeText={setTitle}
            placeholder="Add a subtask..."
            className="h-full flex-1 border-0 bg-transparent px-0 text-sm shadow-none sm:h-full"
          />
          <Button
            variant="navy"
            size="sm"
            className="h-9 gap-1 rounded-lg px-3.5 shadow-none"
            disabled={add.isPending || !title.trim()}
            onPress={() => add.mutate()}
          >
            <Icon as={Plus} size={14} className="text-white" />
            <Text className="text-xs font-semibold text-white">Add</Text>
          </Button>
        </View>
      ) : null}
      {rows.length === 0 && !query.isLoading && !query.isError ? (
        <View className="items-center rounded-xl border border-dashed border-border/80 bg-muted/20 py-3.5">
          <Text className="text-xs text-muted-foreground">
            No subtasks yet.
          </Text>
        </View>
      ) : null}
      {rows.length > 0 ? (
        <View className="gap-2">
          {rows.map((sub) => (
            <Button
              key={sub.id}
              variant="outline"
              className="h-auto justify-between gap-3 rounded-xl border-border/75 bg-secondary/35 px-3.5 py-3 shadow-none"
              onPress={() =>
                router.push({
                  pathname: "/boards/[boardId]/tasks/[taskId]",
                  params: {
                    boardId: String(boardId),
                    unitId: String(unitId),
                    taskId: String(sub.id),
                    columnId: String(sub.column),
                  },
                })
              }
            >
              <Text className="flex-1 text-left text-sm font-medium text-foreground">
                {sub.title}
              </Text>
              <BoardPriorityBadge priority={sub.priority} />
              <Icon
                as={ChevronRight}
                size={15}
                className="text-muted-foreground"
              />
            </Button>
          ))}
        </View>
      ) : null}
    </Card>
  );
}
