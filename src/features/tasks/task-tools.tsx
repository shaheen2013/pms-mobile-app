import { useState } from "react";
import { View } from "react-native";
import { ApiFeedback } from "@/components/ui/api-feedback";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Text } from "@/components/ui/text";
import { useExtraTaskAction, useSprintTasks } from "@/lib/api/hooks/use-pms";
import type { TaskScope } from "@/lib/api/tasks";
import { pickFiles } from "@/lib/api/uploads";

export function TaskTools({
  scope,
  canChange,
}: {
  scope: TaskScope & { taskId: number };
  canChange: boolean;
}) {
  const tasks = useSprintTasks(scope);
  const action = useExtraTaskAction(scope);
  const [target, setTarget] = useState<number>();
  const [reason, setReason] = useState("");
  const [error, setError] = useState<unknown>();
  const choices = tasks.data?.filter((task) => task.id !== scope.taskId) ?? [];
  if (!canChange) return null;
  return (
    <Card className="gap-3 rounded-xl p-4 shadow-none">
      <Text className="font-semibold">Attachments & dependencies</Text>
      <ApiFeedback error={error ?? action.error} />
      <Button
        variant="outline"
        disabled={action.isPending}
        onPress={() => {
          void pickFiles()
            .then((files) => {
              if (files.length) action.mutate({ kind: "upload", files });
            })
            .catch(setError);
        }}
      >
        <Text>{action.isPending ? "Saving..." : "Upload attachments"}</Text>
      </Button>
      <View className="gap-2">
        <Select
          value={
            target
              ? {
                  value: String(target),
                  label: choices.find((t) => t.id === target)?.title ?? "Task",
                }
              : undefined
          }
          onValueChange={(option) => {
            if (option) setTarget(Number(option.value));
          }}
        >
          <SelectTrigger>
            <SelectValue placeholder="Blocked by task" />
          </SelectTrigger>
          <SelectContent>
            {choices.map((task) => (
              <SelectItem
                key={task.id}
                value={String(task.id)}
                label={task.title}
              />
            ))}
          </SelectContent>
        </Select>
        <ApiFeedback error={tasks.error} />
        <Input
          accessibilityLabel="Dependency reason"
          placeholder="Reason for dependency"
          value={reason}
          onChangeText={setReason}
        />
        <Button
          variant="outline"
          disabled={!target || action.isPending}
          onPress={() =>
            action.mutate(
              { kind: "dependency", taskId: target!, reason: reason.trim() },
              {
                onSuccess: () => {
                  setTarget(undefined);
                  setReason("");
                },
              },
            )
          }
        >
          <Text>Add dependency</Text>
        </Button>
      </View>
    </Card>
  );
}
