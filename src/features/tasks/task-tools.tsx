import { Link2, Paperclip, Plus, X } from "lucide-react-native";
import { useState } from "react";
import { View } from "react-native";
import { ApiFeedback } from "@/components/ui/api-feedback";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";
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
import { cn } from "@/lib/utils";

export function TaskTools({
  scope,
  canChange,
}: {
  scope: TaskScope & { taskId: number };
  canChange: boolean;
}) {
  const tasks = useSprintTasks(scope);
  const action = useExtraTaskAction(scope);
  const [depOpen, setDepOpen] = useState(false);
  const [target, setTarget] = useState<number>();
  const [reason, setReason] = useState("");
  const [error, setError] = useState<unknown>();
  const choices = tasks.data?.filter((task) => task.id !== scope.taskId) ?? [];

  if (!canChange) return null;

  return (
    <View className="gap-2.5">
      <View className="flex-row gap-2.5">
        <Button
          variant="outline"
          className="h-11 flex-1 justify-center gap-2 rounded-xl border-border/80 bg-card shadow-none"
          disabled={action.isPending}
          onPress={() => {
            void pickFiles()
              .then((files) => {
                if (files.length) action.mutate({ kind: "upload", files });
              })
              .catch(setError);
          }}
        >
          <Icon as={Paperclip} size={15} className="text-brand-primary" />
          <Text className="text-xs font-semibold text-foreground">
            {action.isPending ? "Uploading..." : "Upload files"}
          </Text>
        </Button>

        <Button
          variant="outline"
          className={cn(
            "h-11 flex-1 justify-center gap-2 rounded-xl shadow-none",
            depOpen
              ? "border-warning/40 bg-pastel-warning/50"
              : "border-border/80 bg-card",
          )}
          onPress={() => setDepOpen((open) => !open)}
        >
          <Icon
            as={depOpen ? X : Link2}
            size={15}
            className="text-warning"
          />
          <Text
            className={cn(
              "text-xs font-semibold",
              depOpen ? "text-warning" : "text-foreground",
            )}
          >
            {depOpen ? "Close" : "Add blocker"}
          </Text>
        </Button>
      </View>

      <ApiFeedback error={error ?? action.error} />

      {depOpen ? (
        <Card className="gap-3 rounded-2xl border-warning/30 bg-pastel-warning/20 p-3.5 shadow-none">
          <View className="flex-row items-center gap-2">
            <View className="size-7 items-center justify-center rounded-lg bg-pastel-warning">
              <Icon as={Link2} size={14} className="text-warning" />
            </View>
            <Text className="text-xs font-bold uppercase tracking-wider text-foreground">
              Link blocking task
            </Text>
          </View>

          <Select
            value={
              target
                ? {
                    value: String(target),
                    label:
                      choices.find((t) => t.id === target)?.title ?? "Task",
                  }
                : undefined
            }
            onValueChange={(option) => {
              if (option) setTarget(Number(option.value));
            }}
          >
            <SelectTrigger className="h-10 rounded-xl border-border/80 bg-background py-0">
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
            placeholder="Reason for dependency (optional)"
            value={reason}
            onChangeText={setReason}
            className="h-10 rounded-xl border-border/80 bg-background"
          />

          <Button
            variant="navy"
            className="h-10 rounded-xl"
            disabled={!target || action.isPending}
            onPress={() => {
              if (!target) return;
              action.mutate(
                { kind: "dependency", taskId: target, reason: reason.trim() },
                {
                  onSuccess: () => {
                    setTarget(undefined);
                    setReason("");
                    setDepOpen(false);
                  },
                },
              );
            }}
          >
            <Icon as={Plus} size={15} className="text-white" />
            <Text className="text-xs font-semibold text-white">
              Add dependency
            </Text>
          </Button>
        </Card>
      ) : null}
    </View>
  );
}
