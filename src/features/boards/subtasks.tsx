import { router } from "expo-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { View } from "react-native";
import { ApiFeedback } from "@/components/ui/api-feedback";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Text } from "@/components/ui/text";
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
  return (
    <Card className="gap-3 rounded-xl p-4 shadow-none">
      <Text className="font-semibold">Subtasks</Text>
      <ApiFeedback error={query.error ?? add.error} loading={query.isLoading} />
      {canEdit ? (
        <View className="flex-row gap-2">
          <Input
            accessibilityLabel="Board subtask title"
            value={title}
            onChangeText={setTitle}
            placeholder="Add a subtask"
            className="flex-1"
          />
          <Button
            disabled={add.isPending || !title.trim()}
            onPress={() => add.mutate()}
          >
            <Text>Add</Text>
          </Button>
        </View>
      ) : null}
      {query.data?.map((sub) => (
        <Button
          key={sub.id}
          variant="outline"
          className="h-auto justify-start py-3"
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
          <Text className="flex-1 text-sm">{sub.title}</Text>
        </Button>
      ))}
    </Card>
  );
}
