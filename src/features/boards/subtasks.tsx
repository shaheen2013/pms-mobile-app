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
    <Card className="gap-3.5 rounded-2xl border-border/80 p-4 shadow-sm shadow-black/5">
      <View className="flex-row items-center justify-between gap-2">
        <View className="flex-row items-center gap-2.5">
          <View className="size-8 items-center justify-center rounded-xl bg-primary/12">
            <Icon as={GitBranch} size={15} className="text-primary" />
          </View>
          <Text className="text-sm font-semibold text-foreground">Subtasks</Text>
        </View>
        {rows.length > 0 ? (
          <Badge variant="secondary" className="rounded-full px-2.5 py-0.5">
            <Text className="text-xs font-semibold text-primary">
              {rows.length}
            </Text>
          </Badge>
        ) : null}
      </View>
      <ApiFeedback error={query.error ?? add.error} loading={query.isLoading} />
      {canEdit ? (
        <View className="flex-row gap-2">
          <Input
            accessibilityLabel="Board subtask title"
            value={title}
            onChangeText={setTitle}
            placeholder="Add a subtask..."
            className="h-11 flex-1 rounded-xl"
          />
          <Button
            variant="navy"
            className="h-11 gap-1.5 rounded-xl px-4"
            disabled={add.isPending || !title.trim()}
            onPress={() => add.mutate()}
          >
            <Icon as={Plus} size={15} className="text-white" />
            <Text>Add</Text>
          </Button>
        </View>
      ) : null}
      {rows.length === 0 && !query.isLoading && !query.isError ? (
        <Text className="py-1 text-xs text-muted-foreground">
          No subtasks yet.
        </Text>
      ) : null}
      {rows.map((sub) => (
        <Button
          key={sub.id}
          variant="outline"
          className="h-auto justify-between gap-3 rounded-xl border-border/70 bg-muted/30 px-3.5 py-3 shadow-none"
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
    </Card>
  );
}
