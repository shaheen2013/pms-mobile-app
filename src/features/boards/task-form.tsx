import { useQuery } from "@tanstack/react-query";
import { ListPlus, Plus, Tag, X } from "lucide-react-native";
import { useMemo, useState } from "react";
import { Pressable, ScrollView, View } from "react-native";

import { ApiFeedback } from "@/components/ui/api-feedback";
import { AssigneePicker } from "@/components/ui/assignee-picker";
import { Button } from "@/components/ui/button";
import { DateTimePickerField } from "@/components/ui/date-time-picker";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  SheetScrollView,
  useDialogSheetMetrics,
  useSheetScroll,
} from "@/components/ui/dialog";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { PriorityPicker } from "@/components/ui/semantic-pills";
import { Text } from "@/components/ui/text";
import { validTaskDates } from "@/features/tasks/task-fields";
import { apiClient } from "@/lib/api/authenticated-client";
import {
  useBoardDetail,
  useBoardTasks,
  useCreateBoardTask,
} from "@/lib/api/hooks/use-boards-blockers";
import { useCurrentEmployee } from "@/lib/api/hooks/use-business-units";
import { qk } from "@/lib/api/query-keys";
import type { BoardColumn, BoardMember, BoardPriority } from "@/lib/api/types";
import { cn } from "@/lib/utils";
import { DONE_COLUMN_CATEGORY } from "./permissions";

const BOARD_PRIORITY_OPTIONS = ["low", "high", "urgent"] as const;

interface BoardTagChoice {
  id?: number;
  name: string;
  color?: string | null;
}

function isNumericOnly(value: string): boolean {
  return /^\d+$/.test(value.trim());
}

function safeTrim(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function normalizeDateYmd(raw?: string | null): string | null {
  const trimmed = safeTrim(raw);
  if (!trimmed) return null;
  const ymd = trimmed.slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(ymd) ? ymd : trimmed;
}

function normalizeTagList(raw: unknown): BoardTagChoice[] {
  const arr = Array.isArray(raw)
    ? raw
    : raw && typeof raw === "object"
      ? ((raw as { results?: unknown[]; tags?: unknown[]; data?: unknown[] })
          .results ??
        (raw as { tags?: unknown[] }).tags ??
        (raw as { data?: unknown[] }).data ??
        [])
      : [];

  const result: BoardTagChoice[] = [];
  const seen = new Set<string>();
  for (const item of arr) {
    if (!item) continue;
    if (typeof item === "string") {
      const name = item.trim();
      if (!name || isNumericOnly(name)) continue;
      if (!seen.has(name.toLowerCase())) {
        seen.add(name.toLowerCase());
        result.push({ name });
      }
      continue;
    }
    if (typeof item === "object") {
      const obj = item as {
        id?: number | string;
        tag?: string;
        name?: string;
        title?: string;
        label?: string;
        color?: string | null;
      };
      const id = Number(obj.id);
      const rawName = obj.tag ?? obj.name ?? obj.title ?? obj.label;
      const name = safeTrim(rawName);
      if (!name || isNumericOnly(name)) continue;
      if (!seen.has(name.toLowerCase())) {
        seen.add(name.toLowerCase());
        result.push({
          id: Number.isFinite(id) && id > 0 ? id : undefined,
          name,
          color: typeof obj.color === "string" ? obj.color : null,
        });
      }
    }
  }
  return result;
}

export function BoardTaskForm({
  unitId,
  boardId,
  columns = [],
  members = [],
  tags: explicitTags,
  initialColumn,
  onClose,
}: {
  unitId: number;
  boardId: number;
  columns: BoardColumn[];
  members: BoardMember[];
  tags?: BoardTagChoice[];
  initialColumn?: number;
  onClose: () => void;
}) {
  const create = useCreateBoardTask(unitId, boardId);
  const boardDetail = useBoardDetail(unitId, boardId);
  const boardTasks = useBoardTasks(unitId, boardId);
  const me = useCurrentEmployee();

  const tagsQuery = useQuery({
    queryKey: [...qk.boards.detail(unitId, boardId), "board-scoped-tags"],
    enabled:
      (!explicitTags || explicitTags.length === 0) &&
      Number.isFinite(unitId) &&
      unitId > 0 &&
      Number.isFinite(boardId) &&
      boardId > 0,
    queryFn: async ({ signal }) => {
      const boardScopedPaths = [
        `/business-unit/${unitId}/sbu-boards/${boardId}/tags/`,
        `/business-unit/${unitId}/${boardId}/tags/`,
        `/pms/${unitId}/boards/${boardId}/tags/`,
      ];
      for (const path of boardScopedPaths) {
        try {
          const res = await apiClient.request(
            { method: "GET", path },
            { signal },
          );
          const parsed = normalizeTagList(res);
          if (parsed.length > 0) return parsed;
        } catch {
          // Try next board-scoped path
        }
      }

      try {
        const overviewRes = await apiClient.request(
          {
            method: "GET",
            path: `/business-unit/${unitId}/sbu-boards/overview/tasks/?board=${boardId}&include_done=true`,
          },
          { signal },
        );
        const taskList = Array.isArray(overviewRes)
          ? overviewRes
          : ((overviewRes as { results?: unknown[] })?.results ?? []);
        const extracted: BoardTagChoice[] = [];
        const seen = new Set<string>();
        for (const t of taskList) {
          if (!t || typeof t !== "object") continue;
          const taskObj = t as {
            board?: number | { id?: number };
            board_id?: number;
            tags?: unknown;
          };
          const taskBoardId =
            typeof taskObj.board === "object"
              ? Number(taskObj.board?.id)
              : Number(taskObj.board ?? taskObj.board_id);
          if (Number.isFinite(taskBoardId) && taskBoardId !== boardId) {
            continue;
          }
          const tags = normalizeTagList(taskObj.tags);
          for (const tag of tags) {
            const key = tag.name.toLowerCase();
            if (!seen.has(key)) {
              seen.add(key);
              extracted.push(tag);
            }
          }
        }
        return extracted;
      } catch {
        return [];
      }
    },
  });

  const boardTags = useMemo<BoardTagChoice[]>(() => {
    const map = new Map<string, BoardTagChoice>();
    const addAll = (list: BoardTagChoice[]) => {
      for (const t of list) {
        const cleanName = safeTrim(t?.name);
        if (!cleanName || isNumericOnly(cleanName)) continue;
        const key = cleanName.toLowerCase();
        const existing = map.get(key);
        if (!existing) {
          map.set(key, { ...t, name: cleanName });
        } else if (!existing.id && t.id) {
          map.set(key, {
            ...existing,
            id: t.id,
            color: t.color ?? existing.color,
          });
        }
      }
    };

    if (explicitTags?.length) addAll(normalizeTagList(explicitTags));
    if (tagsQuery.data?.length) addAll(normalizeTagList(tagsQuery.data));

    const rawBoard = boardDetail.data as
      | (typeof boardDetail.data & {
          tags?: unknown[];
          available_tags?: unknown[];
        })
      | undefined;
    if (rawBoard?.tags) addAll(normalizeTagList(rawBoard.tags));
    if (rawBoard?.available_tags)
      addAll(normalizeTagList(rawBoard.available_tags));

    for (const task of boardTasks.data ?? []) {
      const rawTask = task as typeof task & { tags?: unknown[] };
      if (rawTask.tags) addAll(normalizeTagList(rawTask.tags));
    }

    return [...map.values()];
  }, [explicitTags, tagsQuery.data, boardDetail.data, boardTasks.data]);

  const [columnId, setColumnId] = useState(
    initialColumn ??
      columns.find((column) => column.category !== DONE_COLUMN_CATEGORY)?.id,
  );
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [priority, setPriority] = useState<BoardPriority>("low");
  const [selectedTags, setSelectedTags] = useState<BoardTagChoice[]>([]);
  const [manualTagInput, setManualTagInput] = useState("");
  const [start, setStart] = useState("");
  const [due, setDue] = useState("");
  const [assignees, setAssignees] = useState<number[]>([]);
  const [error, setError] = useState<unknown>();

  const column = columns.find((col) => col.id === columnId);

  function toggleBoardTag(tag: BoardTagChoice) {
    const cleanName = safeTrim(tag?.name);
    if (!cleanName) return;
    setSelectedTags((prev) => {
      const exists = prev.some(
        (t) => safeTrim(t.name).toLowerCase() === cleanName.toLowerCase(),
      );
      if (exists) {
        return prev.filter(
          (t) => safeTrim(t.name).toLowerCase() !== cleanName.toLowerCase(),
        );
      }
      return [...prev, { ...tag, name: cleanName }];
    });
    setError(undefined);
  }

  function handleAddManualTag() {
    const clean = safeTrim(manualTagInput);
    if (!clean) return;
    if (isNumericOnly(clean)) {
      setError(new Error("Tag name cannot be numbers only."));
      return;
    }
    const matchedBoardTag = boardTags.find(
      (t) => safeTrim(t.name).toLowerCase() === clean.toLowerCase(),
    );
    const nextChoice: BoardTagChoice = matchedBoardTag ?? { name: clean };
    setSelectedTags((prev) =>
      prev.some((t) => safeTrim(t.name).toLowerCase() === clean.toLowerCase())
        ? prev
        : [...prev, nextChoice],
    );
    setManualTagInput("");
    setError(undefined);
  }

  async function save() {
    const normalizedStart = normalizeDateYmd(start);
    const normalizedDue = normalizeDateYmd(due);
    const datesProblem = validTaskDates(
      normalizedStart ?? "",
      normalizedDue ?? "",
    );

    const cleanTitle = safeTrim(title);
    if (!cleanTitle) {
      setError(new Error("Enter a task title."));
      return;
    }
    if (!column) {
      setError(new Error("Choose a column."));
      return;
    }
    if (column.category === DONE_COLUMN_CATEGORY) {
      setError(
        new Error(
          "Create this task in another column, then assign someone and log time before moving it to Done.",
        ),
      );
      return;
    }
    if (datesProblem) {
      setError(new Error(datesProblem));
      return;
    }

    const pendingManual = safeTrim(manualTagInput);
    if (pendingManual && isNumericOnly(pendingManual)) {
      setError(new Error("Tag name cannot be numbers only."));
      return;
    }

    setError(undefined);

    const matchedPending = pendingManual
      ? boardTags.find(
          (t) => safeTrim(t.name).toLowerCase() === pendingManual.toLowerCase(),
        )
      : undefined;
    const finalTags =
      pendingManual &&
      !selectedTags.some(
        (t) => safeTrim(t.name).toLowerCase() === pendingManual.toLowerCase(),
      )
        ? [...selectedTags, matchedPending ?? { name: pendingManual }]
        : selectedTags;

    const tagNames = finalTags
      .map((t) => safeTrim(t?.name))
      .filter((name) => name.length > 0 && !isNumericOnly(name));

    try {
      await create.mutateAsync({
        columnId: column.id,
        input: {
          title: cleanTitle,
          description: safeTrim(description),
          priority,
          assignee_ids: assignees,
          start_date: normalizedStart,
          due_date: normalizedDue,
          ...(tagNames.length > 0 ? { tags: tagNames } : {}),
        } as Parameters<typeof create.mutateAsync>[0]["input"],
      });
      onClose();
    } catch (err) {
      setError(err);
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !create.isPending) onClose();
      }}
    >
      <DialogContent variant="sheet" className="gap-3 px-5 pt-3">
        <BoardTaskFormBody
          title={title}
          setTitle={setTitle}
          description={description}
          setDescription={setDescription}
          columns={columns}
          columnId={columnId}
          setColumnId={setColumnId}
          priority={priority}
          setPriority={setPriority}
          boardTags={boardTags}
          tagsLoading={tagsQuery.isLoading || boardTasks.isLoading}
          selectedTags={selectedTags}
          toggleBoardTag={toggleBoardTag}
          manualTagInput={manualTagInput}
          setManualTagInput={setManualTagInput}
          onAddManualTag={handleAddManualTag}
          start={start}
          setStart={setStart}
          due={due}
          setDue={setDue}
          members={members}
          assignees={assignees}
          setAssignees={setAssignees}
          meEmail={me.data?.email}
          error={error}
          pending={create.isPending}
          onClose={onClose}
          onSave={() => void save()}
        />
      </DialogContent>
    </Dialog>
  );
}

function BoardTaskFormBody({
  title,
  setTitle,
  description,
  setDescription,
  columns,
  columnId,
  setColumnId,
  priority,
  setPriority,
  boardTags,
  tagsLoading,
  selectedTags,
  toggleBoardTag,
  manualTagInput,
  setManualTagInput,
  onAddManualTag,
  start,
  setStart,
  due,
  setDue,
  members,
  assignees,
  setAssignees,
  meEmail,
  error,
  pending,
  onClose,
  onSave,
}: {
  title: string;
  setTitle: (v: string) => void;
  description: string;
  setDescription: (v: string) => void;
  columns: BoardColumn[];
  columnId?: number;
  setColumnId: (id: number) => void;
  priority: BoardPriority;
  setPriority: (p: BoardPriority) => void;
  boardTags: BoardTagChoice[];
  tagsLoading: boolean;
  selectedTags: BoardTagChoice[];
  toggleBoardTag: (tag: BoardTagChoice) => void;
  manualTagInput: string;
  setManualTagInput: (v: string) => void;
  onAddManualTag: () => void;
  start: string;
  setStart: (v: string) => void;
  due: string;
  setDue: (v: string) => void;
  members: BoardMember[];
  assignees: number[];
  setAssignees: (ids: number[]) => void;
  meEmail?: string;
  error: unknown;
  pending: boolean;
  onClose: () => void;
  onSave: () => void;
}) {
  const { isKeyboardVisible } = useDialogSheetMetrics();
  const { onInputFocus } = useSheetScroll();
  const hasManualInput = safeTrim(manualTagInput).length > 0;

  return (
    <>
      <View className="mx-auto h-1 w-10 rounded-full bg-border" />
      <DialogHeader className="border-b border-border/70 pb-3 pr-10 text-left">
        <View className="flex-row items-center gap-2.5">
          <View className="size-8 items-center justify-center rounded-xl bg-pastel-info">
            <Icon as={ListPlus} size={16} className="text-primary" />
          </View>
          <View className="min-w-0 flex-1">
            <DialogTitle className="text-lg font-bold tracking-tight text-foreground">
              Create task
            </DialogTitle>
            {!isKeyboardVisible ? (
              <Text className="text-xs text-muted-foreground">
                Add a new card to this board
              </Text>
            ) : null}
          </View>
        </View>
      </DialogHeader>

      <SheetScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerClassName="gap-3.5 px-0.5 pb-2"
      >
        {/* Title & Description */}
        <View className="gap-2">
          <Text className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
            Title
          </Text>
          <Input
            accessibilityLabel="Task title"
            placeholder="What needs to be done?"
            value={title}
            onChangeText={setTitle}
            onFocus={onInputFocus}
            autoFocus
            className="h-11 rounded-xl border-border/80 bg-background px-3.5 text-sm font-semibold shadow-none"
          />
          <Input
            accessibilityLabel="Task description"
            placeholder="Add details (optional)"
            value={description}
            onChangeText={setDescription}
            onFocus={onInputFocus}
            multiline
            textAlignVertical="top"
            className="min-h-16 rounded-xl border-border/80 bg-background px-3.5 py-2.5 text-sm leading-5 shadow-none"
          />
        </View>

        {/* Status / Column Pills */}
        <View className="gap-1.5">
          <Text className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
            Column
          </Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerClassName="gap-1.5"
          >
            {columns.map((col) => {
              const active = col.id === columnId;
              return (
                <Pressable
                  key={col.id}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: active }}
                  onPress={() => setColumnId(col.id)}
                  className={cn(
                    "flex-row items-center gap-1.5 rounded-full border px-3.5 py-1.5",
                    active
                      ? "border-brand-navy bg-brand-navy"
                      : "border-border/80 bg-card",
                  )}
                >
                  {col.color ? (
                    <View
                      className="size-2 rounded-full"
                      style={{
                        backgroundColor: active ? "#ffffff" : col.color,
                      }}
                    />
                  ) : null}
                  <Text
                    className={cn(
                      "text-xs font-semibold",
                      active ? "text-white" : "text-foreground",
                    )}
                  >
                    {col.name}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>

        {/* Board-Scoped Tags + Manual Tag Input */}
        <View className="gap-2">
          <View className="flex-row items-center justify-between">
            <Text className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              Tags
            </Text>
            <Text className="text-micro font-medium text-muted-foreground">
              {selectedTags.length > 0
                ? `${selectedTags.length} selected`
                : "Optional"}
            </Text>
          </View>

          <View className="flex-row items-center gap-2">
            <View className="h-10 flex-1 flex-row items-center gap-2 rounded-xl border border-border/80 bg-background px-3">
              <Icon as={Tag} size={14} className="text-muted-foreground" />
              <Input
                accessibilityLabel="Manual tag name"
                placeholder="Enter tag name..."
                value={manualTagInput}
                onChangeText={(text) => setManualTagInput(text ?? "")}
                onFocus={onInputFocus}
                returnKeyType="done"
                onSubmitEditing={() => onAddManualTag()}
                className="h-full flex-1 border-0 bg-transparent px-0 py-0 text-sm shadow-none sm:h-full"
              />
            </View>
            <Button
              variant="outline"
              size="sm"
              className="h-10 rounded-xl border-pastel-info-border bg-pastel-info px-3.5"
              disabled={!hasManualInput}
              onPress={() => onAddManualTag()}
            >
              <Text className="text-xs font-bold text-primary">Add</Text>
            </Button>
          </View>

          {selectedTags.length > 0 ? (
            <View className="flex-row flex-wrap gap-1.5">
              {selectedTags.map((tag) => (
                <Pressable
                  key={tag.name}
                  accessibilityRole="button"
                  accessibilityLabel={`Remove tag ${tag.name}`}
                  onPress={() => toggleBoardTag(tag)}
                  className="flex-row items-center gap-1.5 rounded-full border border-brand-navy bg-brand-navy px-3 py-1"
                >
                  <Text className="text-xs font-semibold text-white">
                    {tag.name}
                  </Text>
                  <Icon as={X} size={11} className="text-white" />
                </Pressable>
              ))}
            </View>
          ) : null}

          {tagsLoading && boardTags.length === 0 ? (
            <Text className="text-xs text-muted-foreground">
              Loading board tags...
            </Text>
          ) : boardTags.length > 0 ? (
            <View className="flex-row flex-wrap gap-1.5">
              {boardTags
                .filter(
                  (bt) =>
                    !selectedTags.some(
                      (sel) =>
                        safeTrim(sel.name).toLowerCase() ===
                        safeTrim(bt.name).toLowerCase(),
                    ),
                )
                .map((tag) => (
                  <Pressable
                    key={tag.id ?? tag.name}
                    accessibilityRole="button"
                    onPress={() => toggleBoardTag(tag)}
                    className="flex-row items-center gap-1.5 rounded-full border border-border/80 bg-card px-3 py-1.5 active:bg-secondary/60"
                  >
                    {tag.color ? (
                      <View
                        className="size-2 rounded-full"
                        style={{ backgroundColor: tag.color }}
                      />
                    ) : (
                      <Icon as={Plus} size={11} className="text-primary" />
                    )}
                    <Text className="text-xs font-semibold text-foreground">
                      {tag.name}
                    </Text>
                  </Pressable>
                ))}
            </View>
          ) : null}
        </View>

        {/* Priority Pills */}
        <View className="gap-1.5">
          <Text className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
            Priority
          </Text>
          <PriorityPicker
            value={priority === "normal" ? "low" : priority}
            onChange={(next) => setPriority(next)}
            options={BOARD_PRIORITY_OPTIONS}
          />
        </View>

        {/* Side-by-Side Start & Due Dates */}
        <View className="gap-1.5">
          <Text className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
            Schedule
          </Text>
          <View className="flex-row gap-2.5">
            <View className="min-w-0 flex-1">
              <DateTimePickerField
                compact
                label="Start date"
                placeholder="Start date"
                accessibilityLabel="Task start date"
                value={start}
                onChange={setStart}
                maxDate={due || undefined}
                rangeStart={start}
                rangeEnd={due}
              />
            </View>
            <View className="min-w-0 flex-1">
              <DateTimePickerField
                compact
                label="Due date"
                placeholder="Due date"
                accessibilityLabel="Task due date"
                value={due}
                onChange={setDue}
                minDate={start || undefined}
                rangeStart={start}
                rangeEnd={due}
                isDue
              />
            </View>
          </View>
        </View>

        {/* Assignees */}
        <AssigneePicker
          people={members.map((member) => ({
            id: member.id,
            name: member.user.full_name,
            email: member.user.email,
            image: member.user.image,
          }))}
          value={assignees}
          onChange={setAssignees}
          meEmail={meEmail}
          emptyText="Invite board members to assign tasks."
        />

        <ApiFeedback error={error} />
      </SheetScrollView>

      <View className="flex-row gap-2.5 border-t border-border/70 pt-3">
        <Button
          variant="outline"
          className="h-11 rounded-xl border-border/80 px-4"
          disabled={pending}
          onPress={onClose}
        >
          <Text className="text-sm font-semibold text-muted-foreground">
            Cancel
          </Text>
        </Button>
        <Button
          variant="navy"
          className="h-11 flex-1 gap-1.5 rounded-xl"
          disabled={pending}
          onPress={onSave}
        >
          <Icon as={Plus} size={16} className="text-white" />
          <Text className="text-sm font-semibold text-white">
            {pending ? "Creating..." : "Create task"}
          </Text>
        </Button>
      </View>
    </>
  );
}

export default BoardTaskForm;
