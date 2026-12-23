import { useQuery } from "@tanstack/react-query";
import {
  AlertCircle,
  ArrowUpRight,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock,
  FolderKanban,
  Gavel,
  History,
  Link2,
  Search,
  Unlink,
  UserCheck,
  Users,
  X,
} from "lucide-react-native";
import { useState } from "react";
import {
  FlatList,
  LayoutAnimation,
  Pressable,
  View,
} from "react-native";

import { ApiFeedback, LoadMore } from "@/components/ui/api-feedback";
import { Button } from "@/components/ui/button";
import { DateTimePickerField } from "@/components/ui/date-time-picker";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { Text } from "@/components/ui/text";
import { BoardAvatars } from "@/features/boards/board-ui";
import { useInfiniteScroll } from "@/hooks/use-infinite-scroll";
import { resolveBlockerName } from "@/lib/api/blockers";
import { useRunBlockerAction } from "@/lib/api/hooks/use-boards-blockers";
import { useMyTasks } from "@/lib/api/hooks/use-pms";
import { requestAll } from "@/lib/api/pages";
import type { BlockerDecisionOutcome, BlockerDetail } from "@/lib/api/types";
import { cn } from "@/lib/utils";

type ActionMode = "owner" | "escalate" | "decision" | "link" | null;

function formatEventTime(raw?: string | null): string {
  if (!raw) return "";
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return raw;
  return parsed.toLocaleDateString([], {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function decisionBadgeStyle(outcome?: string | null) {
  const val = (outcome ?? "").toLowerCase();
  if (val.includes("reject")) {
    return { bg: "bg-destructive/12", text: "text-destructive" };
  }
  if (val.includes("condition") || val.includes("awaiting") || !val) {
    return { bg: "bg-pastel-warning", text: "text-warning" };
  }
  return { bg: "bg-pastel-success", text: "text-success" };
}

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
      requestAll<{
        id: number;
        full_name: string;
        image?: string | null;
        avatar_url?: string | null;
      }>(
        { method: "GET", path: "/business-unit/{unitId}/employees/" },
        { path: { unitId }, signal },
      ),
  });
  const tasks = useMyTasks();
  const action = useRunBlockerAction(unitId, blocker.id);

  const [mode, setMode] = useState<ActionMode>(null);
  const tasksInfinite = useInfiniteScroll(tasks, { enabled: mode === "link" });

  const [owner, setOwner] = useState<number>();
  const [decisionOwner, setDecisionOwner] = useState<number>();
  const [note, setNote] = useState("");
  const [due, setDue] = useState("");
  const [outcome, setOutcome] = useState<BlockerDecisionOutcome>("approved");
  const [taskId, setTaskId] = useState<number>();
  const [error, setError] = useState<unknown>();

  // Searchable Picker Sheet States
  const [peopleSheetOpen, setPeopleSheetOpen] = useState(false);
  const [peopleSearch, setPeopleSearch] = useState("");
  const [taskSheetOpen, setTaskSheetOpen] = useState(false);
  const [taskSearch, setTaskSearch] = useState("");

  function toggleMode(next: Exclude<ActionMode, null>) {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setMode((prev) => (prev === next ? null : next));
    setNote("");
    setError(undefined);
  }

  const activeOwnerId = mode === "escalate" ? decisionOwner : owner;
  const selectedPerson = people.data?.find((p) => p.id === activeOwnerId);

  const allUnitTasks = (tasks.data?.pages.flatMap((p) => p.results) ?? []).filter(
    (t) => t.unit_id === unitId,
  );
  const selectedTask = allUnitTasks.find((t) => t.id === taskId);

  const canSave =
    mode === "owner"
      ? true
      : mode === "escalate"
        ? Boolean(decisionOwner && note.trim() && !Number.isNaN(Date.parse(due)))
        : mode === "decision"
          ? note.trim().length > 0
          : mode === "link"
            ? Boolean(taskId)
            : false;

  const saveLabel =
    mode === "owner"
      ? "Save owner"
      : mode === "escalate"
        ? "Escalate blocker"
        : mode === "decision"
          ? "Record decision"
          : "Link task";

  function submit() {
    setError(undefined);
    const onSuccess = () => {
      LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
      setMode(null);
      setNote("");
    };
    if (mode === "owner") {
      action.mutate(
        { kind: "assign-owner", body: { owner: owner ?? null } },
        { onSuccess },
      );
    }
    if (mode === "escalate") {
      if (!decisionOwner || !note.trim() || Number.isNaN(Date.parse(due))) {
        setError(
          new Error(
            "Select a decision owner, describe the decision needed, and pick a due date.",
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
    if (mode === "decision") {
      if (!note.trim()) {
        setError(new Error("Enter a short decision note before saving."));
        return;
      }
      action.mutate(
        { kind: "decision", body: { outcome, note: note.trim() } },
        { onSuccess },
      );
    }
    if (mode === "link" && taskId) {
      action.mutate(
        { kind: "link-task", body: { task: taskId } },
        { onSuccess },
      );
    }
  }

  const filteredPeople = (people.data ?? []).filter((p) => {
    const q = peopleSearch.trim().toLowerCase();
    return !q ? true : p.full_name.toLowerCase().includes(q);
  });

  const filteredTasks = allUnitTasks.filter((t) => {
    const q = taskSearch.trim().toLowerCase();
    return !q ? true : t.title.toLowerCase().includes(q);
  });

  const linkedTasks = Array.isArray(blocker.linked_tasks)
    ? blocker.linked_tasks
    : [];
  const decisions = blocker.decisions ?? [];
  const events = blocker.events ?? [];

  return (
    <View className="gap-3.5">
      {/* 1. Follow-up & Decisions Action Card */}
      <View className="overflow-hidden rounded-2xl border border-border/80 bg-card shadow-xs shadow-black/5">
        <View className="gap-3 p-4">
          <View className="gap-0.5">
            <Text className="text-subhead font-bold text-foreground">
              Follow-up & decisions
            </Text>
            <Text className="text-xs text-muted-foreground">
              Assign responsibility, escalate a decision, or link related work
            </Text>
          </View>

          <ApiFeedback error={error ?? action.error} />

          {/* 2x2 Action Grid with Clear Navy Active State */}
          <View className="gap-2">
            <View className="flex-row gap-2">
              {(
                [
                  {
                    key: "owner" as const,
                    label: "Assign owner",
                    icon: UserCheck,
                  },
                  {
                    key: "escalate" as const,
                    label: "Escalate",
                    icon: ArrowUpRight,
                  },
                ] as const
              ).map((item) => {
                const active = mode === item.key;
                return (
                  <Pressable
                    key={item.key}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    onPress={() => toggleMode(item.key)}
                    className={cn(
                      "flex-1 flex-row items-center justify-center gap-2 rounded-xl border px-3 py-2.5",
                      active
                        ? "border-brand-navy bg-brand-navy"
                        : "border-border/80 bg-secondary/40 active:bg-secondary/70",
                    )}
                  >
                    <Icon
                      as={item.icon}
                      size={15}
                      className={active ? "text-white" : "text-foreground"}
                    />
                    <Text
                      numberOfLines={1}
                      className={cn(
                        "text-xs font-semibold",
                        active ? "text-white" : "text-foreground",
                      )}
                    >
                      {item.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <View className="flex-row gap-2">
              {(
                [
                  {
                    key: "decision" as const,
                    label: "Record decision",
                    icon: Gavel,
                  },
                  {
                    key: "link" as const,
                    label: "Link task",
                    icon: Link2,
                  },
                ] as const
              ).map((item) => {
                const active = mode === item.key;
                return (
                  <Pressable
                    key={item.key}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    onPress={() => toggleMode(item.key)}
                    className={cn(
                      "flex-1 flex-row items-center justify-center gap-2 rounded-xl border px-3 py-2.5",
                      active
                        ? "border-brand-navy bg-brand-navy"
                        : "border-border/80 bg-secondary/40 active:bg-secondary/70",
                    )}
                  >
                    <Icon
                      as={item.icon}
                      size={15}
                      className={active ? "text-white" : "text-foreground"}
                    />
                    <Text
                      numberOfLines={1}
                      className={cn(
                        "text-xs font-semibold",
                        active ? "text-white" : "text-foreground",
                      )}
                    >
                      {item.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          {/* Expanded Action Form Panel */}
          {mode ? (
            <View className="mt-1 gap-3 rounded-2xl border border-border/70 bg-muted/30 p-3.5">
              {/* Owner / Decision Owner Selector Trigger */}
              {mode === "owner" || mode === "escalate" ? (
                <View className="gap-1.5">
                  <Text className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    {mode === "escalate" ? "Decision owner" : "Blocker owner"}
                  </Text>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => {
                      setPeopleSearch("");
                      setPeopleSheetOpen(true);
                    }}
                    className="h-11 flex-row items-center justify-between gap-2 rounded-xl border border-border/80 bg-background px-3.5 active:bg-secondary/40"
                  >
                    <View className="min-w-0 flex-1 flex-row items-center gap-2.5">
                      {selectedPerson ? (
                        <BoardAvatars people={[selectedPerson]} max={1} />
                      ) : (
                        <Icon
                          as={Users}
                          size={15}
                          className="text-muted-foreground"
                        />
                      )}
                      <Text
                        numberOfLines={1}
                        className={cn(
                          "flex-1 text-sm",
                          selectedPerson
                            ? "font-semibold text-foreground"
                            : "text-muted-foreground",
                        )}
                      >
                        {selectedPerson
                          ? selectedPerson.full_name
                          : mode === "owner"
                            ? "Unassigned (tap to choose)"
                            : "Select decision owner..."}
                      </Text>
                    </View>
                    <Icon
                      as={ChevronRight}
                      size={16}
                      className="text-muted-foreground"
                    />
                  </Pressable>
                  <ApiFeedback error={people.error} />
                </View>
              ) : null}

              {/* Decision Outcome Pills */}
              {mode === "decision" ? (
                <View className="gap-1.5">
                  <Text className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    Outcome
                  </Text>
                  <View className="flex-row flex-wrap gap-1.5">
                    {(
                      [
                        {
                          value: "approved" as const,
                          label: "Approved",
                          activeBg: "border-success/40 bg-pastel-success",
                          activeText: "text-success",
                        },
                        {
                          value: "approved_with_conditions" as const,
                          label: "With conditions",
                          activeBg: "border-warning/40 bg-pastel-warning",
                          activeText: "text-warning",
                        },
                        {
                          value: "rejected" as const,
                          label: "Rejected",
                          activeBg: "border-destructive/40 bg-destructive/12",
                          activeText: "text-destructive",
                        },
                      ] as const
                    ).map((item) => {
                      const active = outcome === item.value;
                      return (
                        <Pressable
                          key={item.value}
                          accessibilityRole="button"
                          accessibilityState={{ selected: active }}
                          onPress={() => setOutcome(item.value)}
                          className={cn(
                            "rounded-full border px-3 py-1.5",
                            active
                              ? item.activeBg
                              : "border-border/80 bg-background",
                          )}
                        >
                          <Text
                            className={cn(
                              "text-xs font-semibold",
                              active
                                ? item.activeText
                                : "text-muted-foreground",
                            )}
                          >
                            {item.label}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
              ) : null}

              {/* Note / Decision Needed Input */}
              {mode === "escalate" || mode === "decision" ? (
                <View className="gap-1.5">
                  <Text className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    {mode === "escalate"
                      ? "Decision needed"
                      : "Decision summary"}
                  </Text>
                  <Input
                    value={note}
                    onChangeText={setNote}
                    multiline
                    numberOfLines={3}
                    textAlignVertical="top"
                    placeholder={
                      mode === "escalate"
                        ? "What decision is required to unblock this?"
                        : "Summarize the decision and any conditions..."
                    }
                    className="min-h-[76px] rounded-xl border-border/80 bg-background px-3.5 py-2.5"
                  />
                </View>
              ) : null}

              {/* Due Date & Time (Escalate) */}
              {mode === "escalate" ? (
                <DateTimePickerField
                  mode="datetime"
                  label="Decision due date & time"
                  placeholder="Choose due date & time"
                  accessibilityLabel="Decision due date and time"
                  value={due}
                  onChange={setDue}
                  isDue
                />
              ) : null}

              {/* Task Linker Trigger */}
              {mode === "link" ? (
                <View className="gap-1.5">
                  <Text className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    Assigned task
                  </Text>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => {
                      setTaskSearch("");
                      setTaskSheetOpen(true);
                    }}
                    className="h-11 flex-row items-center justify-between gap-2 rounded-xl border border-border/80 bg-background px-3.5 active:bg-secondary/40"
                  >
                    <View className="min-w-0 flex-1 flex-row items-center gap-2">
                      <Icon
                        as={FolderKanban}
                        size={15}
                        className={
                          selectedTask
                            ? "text-primary"
                            : "text-muted-foreground"
                        }
                      />
                      <Text
                        numberOfLines={1}
                        className={cn(
                          "flex-1 text-sm",
                          selectedTask
                            ? "font-semibold text-foreground"
                            : "text-muted-foreground",
                        )}
                      >
                        {selectedTask
                          ? selectedTask.title
                          : "Choose an assigned task..."}
                      </Text>
                    </View>
                    <Icon
                      as={ChevronRight}
                      size={16}
                      className="text-muted-foreground"
                    />
                  </Pressable>
                  <ApiFeedback error={tasks.error} />
                </View>
              ) : null}

              {/* Consistent Navy Save CTA */}
              <View className="flex-row gap-2 pt-0.5">
                <Button
                  variant="outline"
                  disabled={action.isPending}
                  className="h-10 rounded-xl border-border/80 bg-background px-3.5"
                  onPress={() => {
                    LayoutAnimation.configureNext(
                      LayoutAnimation.Presets.easeInEaseOut,
                    );
                    setMode(null);
                    setError(undefined);
                  }}
                >
                  <Text className="text-xs font-semibold text-muted-foreground">
                    Cancel
                  </Text>
                </Button>
                <Button
                  variant="navy"
                  className={cn(
                    "h-10 flex-1 rounded-xl",
                    !canSave && "opacity-50",
                  )}
                  disabled={action.isPending || !canSave}
                  onPress={submit}
                >
                  <Icon as={CheckCircle2} size={15} className="text-white" />
                  <Text className="text-xs font-semibold text-white">
                    {action.isPending ? "Saving..." : saveLabel}
                  </Text>
                </Button>
              </View>
            </View>
          ) : null}
        </View>
      </View>

      {/* 2. Linked Tasks Card (Shown when tasks are linked) */}
      {linkedTasks.length > 0 ? (
        <View className="overflow-hidden rounded-2xl border border-border/80 bg-card shadow-xs shadow-black/5">
          <View className="flex-row items-center justify-between border-b border-border/60 bg-muted/35 px-4 py-2.5">
            <View className="flex-row items-center gap-2">
              <Icon as={Link2} size={14} className="text-primary" />
              <Text className="text-xs font-bold uppercase tracking-wider text-foreground">
                Linked tasks
              </Text>
            </View>
            <View className="min-w-5 items-center justify-center overflow-hidden rounded-[999px] bg-pastel-info px-2 py-0.5">
              <Text className="text-micro font-bold leading-none text-primary">
                {linkedTasks.length}
              </Text>
            </View>
          </View>

          <View className="divide-y divide-border/50">
            {linkedTasks.map((task) => (
              <View
                key={task.id}
                className="flex-row items-center justify-between gap-3 px-4 py-3"
              >
                <Text
                  numberOfLines={2}
                  className="flex-1 text-sm font-semibold text-foreground"
                >
                  {task.title ?? task.name ?? `Task #${task.id}`}
                </Text>
                <Pressable
                  accessibilityRole="button"
                  disabled={action.isPending}
                  onPress={() =>
                    action.mutate({
                      kind: "unlink-task",
                      body: { task: task.id },
                    })
                  }
                  className="flex-row items-center gap-1 rounded-full border border-border/80 bg-secondary/50 px-2.5 py-1 active:bg-secondary"
                >
                  <Icon
                    as={Unlink}
                    size={11}
                    className="text-muted-foreground"
                  />
                  <Text className="text-micro font-semibold text-foreground">
                    Unlink
                  </Text>
                </Pressable>
              </View>
            ))}
          </View>
        </View>
      ) : null}

      {/* 3. Decisions Log Card (Shown when decisions exist) */}
      {decisions.length > 0 ? (
        <View className="overflow-hidden rounded-2xl border border-border/80 bg-card shadow-xs shadow-black/5">
          <View className="flex-row items-center justify-between border-b border-border/60 bg-muted/35 px-4 py-2.5">
            <View className="flex-row items-center gap-2">
              <Icon as={Gavel} size={14} className="text-warning" />
              <Text className="text-xs font-bold uppercase tracking-wider text-foreground">
                Decisions
              </Text>
            </View>
            <View className="min-w-5 items-center justify-center overflow-hidden rounded-[999px] bg-muted px-2 py-0.5">
              <Text className="text-micro font-bold leading-none text-muted-foreground">
                {decisions.length}
              </Text>
            </View>
          </View>

          <View className="divide-y divide-border/50">
            {decisions.map((decision) => {
              const badge = decisionBadgeStyle(decision.outcome_label);
              return (
                <View key={decision.id} className="gap-1.5 px-4 py-3">
                  <View className="flex-row items-start justify-between gap-2">
                    <Text className="flex-1 text-sm font-bold text-foreground">
                      {decision.decision_needed}
                    </Text>
                    <View
                      className={cn(
                        "overflow-hidden rounded-[999px] px-2.5 py-0.5",
                        badge.bg,
                      )}
                    >
                      <Text
                        className={cn(
                          "bg-transparent text-micro font-semibold",
                          badge.text,
                        )}
                      >
                        {decision.outcome_label ?? "Awaiting decision"}
                      </Text>
                    </View>
                  </View>

                  <Text className="text-xs text-muted-foreground">
                    Owner: {resolveBlockerName(decision.decision_owner) || "—"}
                  </Text>

                  {decision.decision_note ? (
                    <View className="mt-0.5 rounded-xl bg-muted/45 px-3 py-2">
                      <Text className="text-xs leading-4 text-foreground/85">
                        {decision.decision_note}
                      </Text>
                    </View>
                  ) : null}
                </View>
              );
            })}
          </View>
        </View>
      ) : null}

      {/* 4. Activity Timeline Card */}
      {events.length > 0 ? (
        <View className="overflow-hidden rounded-2xl border border-border/80 bg-card shadow-xs shadow-black/5">
          <View className="flex-row items-center gap-2 border-b border-border/60 bg-muted/35 px-4 py-2.5">
            <Icon as={History} size={14} className="text-muted-foreground" />
            <Text className="text-xs font-bold uppercase tracking-wider text-foreground">
              Activity timeline
            </Text>
          </View>

          <View className="gap-3 px-4 py-3.5">
            {events.map((event, idx) => {
              const isLast = idx === events.length - 1;
              return (
                <View key={event.id} className="flex-row gap-3">
                  {/* Timeline Dot & Vertical Connector */}
                  <View className="items-center">
                    <View className="mt-1 size-2.5 rounded-full bg-primary" />
                    {!isLast ? (
                      <View className="my-1 w-0.5 flex-1 bg-border/80" />
                    ) : null}
                  </View>

                  <View className="min-w-0 flex-1 pb-1">
                    <Text className="text-xs font-bold text-foreground">
                      {event.event_label}
                    </Text>
                    <View className="mt-0.5 flex-row flex-wrap items-center gap-1.5">
                      <Text className="text-micro font-medium text-muted-foreground">
                        {resolveBlockerName(event.actor) || "System"}
                      </Text>
                      <Text className="text-micro text-muted-foreground">·</Text>
                      <View className="flex-row items-center gap-1">
                        <Icon
                          as={Clock}
                          size={10}
                          className="text-muted-foreground"
                        />
                        <Text className="text-micro text-muted-foreground">
                          {formatEventTime(event.created_at)}
                        </Text>
                      </View>
                    </View>
                  </View>
                </View>
              );
            })}
          </View>
        </View>
      ) : null}

      {/* Searchable Owner Picker Bottom Sheet */}
      <Dialog open={peopleSheetOpen} onOpenChange={setPeopleSheetOpen}>
        <DialogContent variant="sheet" className="gap-3 px-5 pt-3">
          <View className="mx-auto h-1 w-10 rounded-full bg-border" />
          <DialogHeader className="border-b border-border/70 pb-3 pr-10 text-left">
            <DialogTitle className="text-base font-bold tracking-tight text-foreground">
              {mode === "escalate"
                ? "Select decision owner"
                : "Select blocker owner"}
            </DialogTitle>
            <Text className="text-xs text-muted-foreground">
              Choose a team member in this workspace
            </Text>
          </DialogHeader>

          <View className="h-10 flex-row items-center gap-2 rounded-xl border border-border/80 bg-card px-3">
            <Icon as={Search} size={14} className="text-muted-foreground" />
            <Input
              placeholder="Search team members..."
              value={peopleSearch}
              onChangeText={setPeopleSearch}
              className="h-full flex-1 border-0 bg-transparent px-0 py-0 text-xs shadow-none sm:h-full"
            />
            {peopleSearch.length > 0 ? (
              <Pressable
                onPress={() => setPeopleSearch("")}
                className="size-5 items-center justify-center rounded-full bg-secondary"
              >
                <Icon as={X} size={11} className="text-muted-foreground" />
              </Pressable>
            ) : null}
          </View>

          <FlatList
            data={filteredPeople}
            keyExtractor={(p) => String(p.id)}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            contentContainerClassName="gap-1.5 pb-2"
            ListHeaderComponent={
              mode === "owner" ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    setOwner(undefined);
                    setPeopleSheetOpen(false);
                  }}
                  className={cn(
                    "mb-1.5 flex-row items-center justify-between rounded-2xl border px-3.5 py-2.5",
                    !owner
                      ? "border-primary/40 bg-pastel-info/50"
                      : "border-border/70 bg-card",
                  )}
                >
                  <Text className="text-sm font-semibold text-muted-foreground">
                    Unassigned
                  </Text>
                  {!owner ? (
                    <Icon as={Check} size={15} className="text-primary" />
                  ) : null}
                </Pressable>
              ) : undefined
            }
            ListEmptyComponent={
              <Text className="py-6 text-center text-xs text-muted-foreground">
                No matching members found.
              </Text>
            }
            renderItem={({ item: p }) => {
              const isSelected = p.id === activeOwnerId;
              return (
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ selected: isSelected }}
                  onPress={() => {
                    if (mode === "escalate") setDecisionOwner(p.id);
                    else setOwner(p.id);
                    setPeopleSheetOpen(false);
                  }}
                  className={cn(
                    "flex-row items-center gap-3 rounded-2xl border px-3.5 py-2.5 active:bg-secondary/40",
                    isSelected
                      ? "border-primary/45 bg-pastel-info/45"
                      : "border-border/70 bg-card",
                  )}
                >
                  <BoardAvatars people={[p]} max={1} />
                  <Text
                    numberOfLines={1}
                    className={cn(
                      "flex-1 text-sm",
                      isSelected
                        ? "font-bold text-primary"
                        : "font-semibold text-foreground",
                    )}
                  >
                    {p.full_name}
                  </Text>
                  {isSelected ? (
                    <View className="size-6 items-center justify-center rounded-full bg-pastel-info">
                      <Icon as={Check} size={13} className="text-primary" />
                    </View>
                  ) : null}
                </Pressable>
              );
            }}
          />
        </DialogContent>
      </Dialog>

      {/* Searchable Task Picker Bottom Sheet */}
      <Dialog open={taskSheetOpen} onOpenChange={setTaskSheetOpen}>
        <DialogContent variant="sheet" className="gap-3 px-5 pt-3">
          <View className="mx-auto h-1 w-10 rounded-full bg-border" />
          <DialogHeader className="border-b border-border/70 pb-3 pr-10 text-left">
            <DialogTitle className="text-base font-bold tracking-tight text-foreground">
              Link assigned task
            </DialogTitle>
            <Text className="text-xs text-muted-foreground">
              Select a task blocked by this issue
            </Text>
          </DialogHeader>

          <View className="h-10 flex-row items-center gap-2 rounded-xl border border-border/80 bg-card px-3">
            <Icon as={Search} size={14} className="text-muted-foreground" />
            <Input
              placeholder="Search tasks..."
              value={taskSearch}
              onChangeText={setTaskSearch}
              className="h-full flex-1 border-0 bg-transparent px-0 py-0 text-xs shadow-none sm:h-full"
            />
            {taskSearch.length > 0 ? (
              <Pressable
                onPress={() => setTaskSearch("")}
                className="size-5 items-center justify-center rounded-full bg-secondary"
              >
                <Icon as={X} size={11} className="text-muted-foreground" />
              </Pressable>
            ) : null}
          </View>

          <FlatList
            data={filteredTasks}
            keyExtractor={(t) => String(t.id)}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            onEndReached={tasksInfinite.loadMore}
            onEndReachedThreshold={0.4}
            contentContainerClassName="gap-1.5 pb-2"
            ListFooterComponent={<LoadMore {...tasks} label="More tasks" />}
            ListEmptyComponent={
              <Text className="py-6 text-center text-xs text-muted-foreground">
                No matching tasks found.
              </Text>
            }
            renderItem={({ item: t }) => {
              const isSelected = t.id === taskId;
              return (
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ selected: isSelected }}
                  onPress={() => {
                    setTaskId(t.id);
                    setTaskSheetOpen(false);
                  }}
                  className={cn(
                    "flex-row items-center gap-3 rounded-2xl border px-3.5 py-2.5 active:bg-secondary/40",
                    isSelected
                      ? "border-primary/45 bg-pastel-info/45"
                      : "border-border/70 bg-card",
                  )}
                >
                  <View
                    className={cn(
                      "size-9 items-center justify-center rounded-xl",
                      isSelected ? "bg-pastel-info" : "bg-muted/70",
                    )}
                  >
                    <Icon
                      as={FolderKanban}
                      size={16}
                      className={
                        isSelected ? "text-primary" : "text-muted-foreground"
                      }
                    />
                  </View>
                  <Text
                    numberOfLines={2}
                    className={cn(
                      "flex-1 text-sm",
                      isSelected
                        ? "font-bold text-primary"
                        : "font-semibold text-foreground",
                    )}
                  >
                    {t.title}
                  </Text>
                  {isSelected ? (
                    <View className="size-6 items-center justify-center rounded-full bg-pastel-info">
                      <Icon as={Check} size={13} className="text-primary" />
                    </View>
                  ) : null}
                </Pressable>
              );
            }}
          />
        </DialogContent>
      </Dialog>
    </View>
  );
}
