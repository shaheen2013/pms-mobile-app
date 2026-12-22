import { router } from "expo-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ChevronDown,
  ChevronRight,
  CircleDashed,
  Plus,
} from "lucide-react-native";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { ApiFeedback } from "@/components/ui/api-feedback";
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
  doneColumnIds = [],
}: {
  unitId: number;
  boardId: number;
  task: BoardTask;
  canEdit: boolean;
  doneColumnIds?: number[];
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
  const [expanded, setExpanded] = useState(false);
  const [title, setTitle] = useState("");
  const add = useMutation({
    mutationFn: async () => {
      if (!title.trim()) throw new Error("Enter a subtask title.");
      await apiClient.request(
        { method: "POST", path },
        {
          body: {
            title: title.trim(),
            description: "",
            priority: task.priority ?? "low",
            due_date: task.due_date ?? null,
            assignee_ids: task.assignee_ids ?? [],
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
  const totalCount =
    query.data !== undefined ? rows.length : Number(task.subtask_count ?? 0);
  const doneCount = rows.filter((sub) =>
    doneColumnIds.includes(sub.column),
  ).length;

  return (
    <Card className="gap-3.5 rounded-2xl border-border/75 bg-card p-4 shadow-xs">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={expanded ? "Collapse subtasks" : "Expand subtasks"}
        accessibilityState={{ expanded }}
        onPress={() => setExpanded((prev) => !prev)}
        className="flex-row items-center justify-between gap-2"
      >
        <Text className="text-base font-bold text-foreground">Subtasks</Text>
        <View className="flex-row items-center gap-1">
          {/* <Text className="text-sm font-medium text-muted-foreground">
            {expanded ? "Open" : "Closed"}
          </Text> */}
          <Icon
            as={expanded ? ChevronDown : ChevronRight}
            size={16}
            className="text-muted-foreground"
          />
        </View>
      </Pressable>

      {!expanded ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Add subtask"
          onPress={() => setExpanded(true)}
          className="flex-row items-center justify-between gap-3 py-0.5 active:opacity-75"
        >
          <View className="flex-row items-center gap-2.5">
            <Icon
              as={CircleDashed}
              size={20}
              className="text-muted-foreground/70"
            />
            <Text className="text-sm font-medium text-foreground">
              Add subtask
            </Text>
          </View>
          <Text className="text-sm font-medium text-muted-foreground">
            {doneCount} of {totalCount}
          </Text>
        </Pressable>
      ) : (
        <View className="gap-3">
          <ApiFeedback
            error={query.error ?? add.error}
            loading={query.isLoading}
          />
          {canEdit ? (
            <View className="h-11 flex-row items-center gap-2 rounded-xl border border-border/80 bg-muted/30 pl-3.5 pr-1.5">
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
                className="h-8 gap-1 rounded-lg px-3 shadow-none"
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
        </View>
      )}
    </Card>
  );
}
