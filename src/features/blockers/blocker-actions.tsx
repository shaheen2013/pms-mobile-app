import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { View } from "react-native";
import { ApiFeedback, LoadMore } from "@/components/ui/api-feedback";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DateTimePickerField } from "@/components/ui/date-time-picker";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Text } from "@/components/ui/text";
import { useInfiniteScroll } from "@/hooks/use-infinite-scroll";
import { useRunBlockerAction } from "@/lib/api/hooks/use-boards-blockers";
import { useMyTasks } from "@/lib/api/hooks/use-pms";
import { requestAll } from "@/lib/api/pages";
import { resolveBlockerName } from "@/lib/api/blockers";
import type { BlockerDecisionOutcome, BlockerDetail } from "@/lib/api/types";

export function BlockerActions({
  unitId,
  blocker,
}: {
  unitId: number;
  blocker: BlockerDetail;
}) {
  const people = useQuery({
    queryKey: ["unit-employees", unitId],
    queryFn: ({ signal }) =>
      requestAll<{ id: number; full_name: string }>(
        { method: "GET", path: "/business-unit/{unitId}/employees/" },
        { path: { unitId }, signal },
      ),
  });
  const tasks = useMyTasks();
  const action = useRunBlockerAction(unitId, blocker.id);
  const [mode, setMode] = useState<
    "owner" | "escalate" | "decision" | "link" | null
  >(null);
  const tasksInfinite = useInfiniteScroll(tasks, { enabled: mode === "link" });
  const [owner, setOwner] = useState<number>();
  const [decisionOwner, setDecisionOwner] = useState<number>();
  const [note, setNote] = useState("");
  const [due, setDue] = useState("");
  const [outcome, setOutcome] = useState<BlockerDecisionOutcome>("approved");
  const [taskId, setTaskId] = useState<number>();
  const [error, setError] = useState<unknown>();
  function submit() {
    setError(undefined);
    const onSuccess = () => {
      setMode(null);
      setNote("");
    };
    if (mode === "owner")
      action.mutate(
        { kind: "assign-owner", body: { owner: owner ?? null } },
        { onSuccess },
      );
    if (mode === "escalate") {
      if (!decisionOwner || !note.trim() || Number.isNaN(Date.parse(due))) {
        setError(
          new Error(
            "Choose a decision owner, describe the decision and enter a valid due date/time.",
          ),
        );
        return;
      }
      action.mutate(
        {
          kind: "escalate",
          body: {
            decision_needed: note.trim(),
            decision_owner: decisionOwner,
            due_at: new Date(due).toISOString(),
          },
        },
        { onSuccess },
      );
    }
    if (mode === "decision")
      action.mutate(
        { kind: "decision", body: { outcome, note: note.trim() } },
        { onSuccess },
      );
    if (mode === "link" && taskId)
      action.mutate(
        { kind: "link-task", body: { task: taskId } },
        { onSuccess },
      );
  }
  return (
    <Card className="gap-3 rounded-xl p-4 shadow-none">
      <Text className="font-semibold">Follow-up & decisions</Text>
      <ApiFeedback error={error ?? action.error} />
      <View className="flex-row flex-wrap gap-2">
        {(["owner", "escalate", "decision", "link"] as const).map((m) => (
          <Button
            key={m}
            variant={mode === m ? "secondary" : "outline"}
            size="sm"
            onPress={() => {
              setMode(mode === m ? null : m);
              setNote("");
              setError(undefined);
            }}
          >
            <Text>
              {m === "owner"
                ? "Assign owner"
                : m === "escalate"
                  ? "Escalate"
                  : m === "decision"
                    ? "Record decision"
                    : "Link task"}
            </Text>
          </Button>
        ))}
      </View>
      {mode === "owner" || mode === "escalate" ? (
        <>
          <Select
            value={
              (mode === "escalate" ? decisionOwner : owner)
                ? {
                    value: String(mode === "escalate" ? decisionOwner : owner),
                    label:
                      people.data?.find(
                        (p) =>
                          p.id === (mode === "escalate" ? decisionOwner : owner),
                      )?.full_name ?? "Owner",
                  }
                : undefined
            }
            onValueChange={(option) => {
              const next =
                option?.value === "none" ? undefined : Number(option?.value);
              if (mode === "escalate") setDecisionOwner(next);
              else setOwner(next);
            }}
          >
            <SelectTrigger>
              <SelectValue placeholder="Choose owner" />
            </SelectTrigger>
            <SelectContent>
              {mode === "owner" ? (
                <SelectItem value="none" label="Unassigned" />
              ) : null}
              {people.data?.map((p) => (
                <SelectItem
                  key={p.id}
                  value={String(p.id)}
                  label={p.full_name}
                />
              ))}
            </SelectContent>
          </Select>
          <ApiFeedback error={people.error} />
        </>
      ) : null}
      {mode === "escalate" || mode === "decision" ? (
        <Input
          value={note}
          onChangeText={setNote}
          placeholder={
            mode === "escalate" ? "Decision needed" : "Decision note"
          }
          multiline
        />
      ) : null}
      {mode === "escalate" ? (
        <DateTimePickerField
          mode="datetime"
          label="Decision due date & time"
          placeholder="Due date & time"
          accessibilityLabel="Decision due date and time"
          value={due}
          onChange={setDue}
          isDue
        />
      ) : null}
      {mode === "decision" ? (
        <Select
          value={{
            value: outcome,
            label:
              outcome === "approved_with_conditions"
                ? "Approved with conditions"
                : outcome.charAt(0).toUpperCase() + outcome.slice(1),
          }}
          onValueChange={(option) => {
            if (option) setOutcome(option.value as BlockerDecisionOutcome);
          }}
        >
          <SelectTrigger>
            <SelectValue placeholder="Decision outcome" />
          </SelectTrigger>
          <SelectContent>
            {(
              [
                ["approved", "Approved"],
                ["approved_with_conditions", "Approved with conditions"],
                ["rejected", "Rejected"],
              ] as const
            ).map(([value, label]) => (
              <SelectItem key={value} value={value} label={label} />
            ))}
          </SelectContent>
        </Select>
      ) : null}
      {mode === "link" ? (
        <>
          <Select
            value={
              taskId
                ? {
                    value: String(taskId),
                    label:
                      tasks.data?.pages
                        .flatMap((p) => p.results)
                        .find((t) => t.id === taskId)?.title ?? "Task",
                  }
                : undefined
            }
            onValueChange={(option) => {
              if (option) setTaskId(Number(option.value));
            }}
          >
            <SelectTrigger>
              <SelectValue placeholder="Choose an assigned task" />
            </SelectTrigger>
            <SelectContent onEndReached={tasksInfinite.loadMore}>
              {tasks.data?.pages
                .flatMap((p) => p.results)
                .filter((t) => t.unit_id === unitId)
                .map((t) => (
                  <SelectItem key={t.id} value={String(t.id)} label={t.title} />
                ))}
            </SelectContent>
          </Select>
          <LoadMore {...tasks} label="More tasks" />
          <ApiFeedback error={tasks.error} />
        </>
      ) : null}
      {mode ? (
        <Button
          disabled={action.isPending || (mode === "link" && !taskId)}
          onPress={submit}
        >
          <Text>{action.isPending ? "Saving..." : "Save"}</Text>
        </Button>
      ) : null}
      {Array.isArray(blocker.linked_tasks)
        ? blocker.linked_tasks.map((task) => (
            <View key={task.id} className="flex-row items-center gap-2">
              <Text className="flex-1 text-sm">
                {task.title ?? task.name ?? `Task #${task.id}`}
              </Text>
              <Button
                variant="outline"
                size="sm"
                disabled={action.isPending}
                onPress={() =>
                  action.mutate({
                    kind: "unlink-task",
                    body: { task: task.id },
                  })
                }
              >
                <Text>Unlink</Text>
              </Button>
            </View>
          ))
        : null}
      {blocker.decisions?.map((decision) => (
        <View
          key={decision.id}
          className="gap-1 rounded-lg border border-border p-3"
        >
          <Text className="text-sm">{decision.decision_needed}</Text>
          <Text className="text-xs text-muted-foreground">
            {resolveBlockerName(decision.decision_owner)} ·{" "}
            {decision.outcome_label ?? "Awaiting decision"}
          </Text>
          {decision.decision_note ? (
            <Text className="text-xs">{decision.decision_note}</Text>
          ) : null}
        </View>
      ))}
      {blocker.events?.map((event) => (
        <Text key={event.id} className="text-xs text-muted-foreground">
          {event.event_label} · {resolveBlockerName(event.actor)} ·{" "}
          {new Date(event.created_at).toLocaleString()}
        </Text>
      ))}
    </Card>
  );
}
