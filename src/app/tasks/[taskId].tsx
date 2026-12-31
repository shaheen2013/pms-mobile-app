import { useQuery } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { StatusBar } from "expo-status-bar";
import {
  ArrowLeft,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock3,
  CornerDownRight,
  FileText,
  Flame,
  History,
  Image as ImageIcon,
  Lock,
  MoreVertical,
  PencilLine,
  Plus,
  RotateCcw,
  Search,
  Share2,
  Sparkles,
  Star,
  Tag,
  Trash2,
  Users,
  X,
} from "lucide-react-native";
import { type ComponentRef, useEffect, useMemo, useRef, useState } from "react";
import {
  Keyboard,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  Share,
  View,
} from "react-native";
import {
  SafeAreaView,
  useSafeAreaInsets,
} from "react-native-safe-area-context";

import { KeyboardSafeView } from "@/components/layout/keyboard-safe-view";
import { ActivityGroupList } from "@/components/ui/activity-groups";
import { ApiFeedback, LoadMore } from "@/components/ui/api-feedback";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { buildCommentInput } from "@/components/ui/comment-ui";
import { ConfirmAlertDialog } from "@/components/ui/confirm-action";
import { DateTimePickerField } from "@/components/ui/date-time-picker";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  SheetScrollView,
} from "@/components/ui/dialog";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Text } from "@/components/ui/text";
import {
  canEditBoardTasks,
  canManageBoard,
  DONE_COLUMN_CATEGORY,
  doneAccessProblem,
  doneRuleProblem,
} from "@/features/boards/permissions";
import {
  useBoardFavorite,
  useBoardMentionableUsers,
  useBoardScopedTags,
} from "@/features/boards/queries";
import { BoardSubtasks } from "@/features/boards/subtasks";
import { BoardTaskComments } from "@/features/boards/task-comments";
import { BoardTaskProperties } from "@/features/boards/task-properties";
import { validTaskDates } from "@/features/tasks/task-fields";
import {
  ScrollLoadMoreProvider,
  useInfiniteScroll,
  useScrollLoadMoreContainer,
} from "@/hooks/use-infinite-scroll";
import { messageText } from "@/lib/api/communication";
import { resolveMediaUrl } from "@/lib/api/config";
import {
  useBoardColumns,
  useBoardDetail,
  useBoardTaskActivity,
  useBoardTaskComments,
  useBoardTaskDetail,
  useBoardTasks,
  useCreateBoardTaskComment,
  useDeleteBoardTask,
  useUpdateBoardTask,
} from "@/lib/api/hooks/use-boards-blockers";
import { useCurrentEmployee } from "@/lib/api/hooks/use-business-units";
import { useUnitPermissions } from "@/lib/api/hooks/use-permissions";
import { requestAll } from "@/lib/api/pages";
import { qk } from "@/lib/api/query-keys";
import type { BoardPerson, BoardPriority, BoardTask } from "@/lib/api/types";
import { pickFiles, pickImages, type UploadFile } from "@/lib/api/uploads";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/store/use-auth-store";

type TaskSheet = null | "tags" | "assignees" | "schedule" | "activity" | "more";
type DetailTab = "details" | "comments" | "time";
type ActivityFilter = "all" | "status" | "comments" | "edits";

interface TaskTagChoice {
  id?: number;
  name: string;
  color?: string | null;
}

const MONTHS_SHORT = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

const PRIORITY_SEGMENTS: {
  value: "low" | "high" | "urgent";
  label: string;
  dot: string;
  activeBg: string;
  activeText: string;
}[] = [
  {
    value: "low",
    label: "Low",
    dot: "bg-primary",
    activeBg: "border-primary bg-pastel-info",
    activeText: "text-primary",
  },
  {
    value: "high",
    label: "High",
    dot: "bg-warning",
    activeBg: "border-warning/40 bg-pastel-warning",
    activeText: "text-warning",
  },
  {
    value: "urgent",
    label: "Urgent",
    dot: "bg-destructive",
    activeBg: "border-destructive bg-destructive",
    activeText: "text-white",
  },
];

function safeTagKey(name?: string | null): string {
  return typeof name === "string" ? name.trim().toLowerCase() : "";
}

function normalizeTagList(raw: unknown): TaskTagChoice[] {
  const arr = Array.isArray(raw)
    ? raw
    : raw && typeof raw === "object"
      ? ((raw as { results?: unknown[]; tags?: unknown[]; data?: unknown[] })
          .results ??
        (raw as { tags?: unknown[] }).tags ??
        (raw as { data?: unknown[] }).data ??
        [])
      : [];

  const result: TaskTagChoice[] = [];
  const seen = new Set<string>();
  for (const item of arr) {
    if (!item) continue;
    if (typeof item === "string" || typeof item === "number") {
      const name = String(item).trim();
      if (!name || /^\d+$/.test(name)) continue;
      const key = safeTagKey(name);
      if (key && !seen.has(key)) {
        seen.add(key);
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
      const name = typeof rawName === "string" ? rawName.trim() : "";
      if (!name || /^\d+$/.test(name)) continue;
      const key = safeTagKey(name);
      if (key && !seen.has(key)) {
        seen.add(key);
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

function formatShortDate(iso?: string | null): string | null {
  if (!iso) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso.trim());
  if (!match) return iso;
  const monthIdx = Number(match[2]) - 1;
  const day = Number(match[3]);
  const month = MONTHS_SHORT[monthIdx];
  if (!month || !Number.isFinite(day)) return iso;
  return month + " " + day;
}

function formatLoggedMinutes(value?: number | null): string {
  const minutes = Math.round(Number(value) || 0);
  if (minutes >= 60) {
    const hours = Math.floor(minutes / 60);
    const remainder = minutes % 60;
    return remainder ? hours + "h " + remainder + "m" : hours + "h";
  }
  return minutes + "m";
}

function isoOffsetDays(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return year + "-" + month + "-" + day;
}

function getDueBadge(
  dueDate?: string | null,
  isDone?: boolean,
): { label: string; tone: "danger" | "warning" | "success" | "neutral" } | null {
  if (!dueDate) return null;
  if (isDone) return { label: "Completed", tone: "success" };
  const todayIso = isoOffsetDays(0);
  const duePart = dueDate.trim().slice(0, 10);
  if (duePart < todayIso) {
    return { label: "Overdue", tone: "danger" };
  }
  if (duePart === todayIso) {
    return { label: "Due today", tone: "warning" };
  }
  const diffMs =
    new Date(duePart + "T00:00:00").getTime() -
    new Date(todayIso + "T00:00:00").getTime();
  const diffDays = Math.round(diffMs / 86400000);
  if (diffDays === 1) return { label: "Tomorrow", tone: "warning" };
  if (diffDays <= 7) return { label: "In " + diffDays + "d", tone: "neutral" };
  return null;
}

function initialsOf(name?: string | null): string {
  return (
    (name ?? "?")
      .split(" ")
      .filter(Boolean)
      .map((part) => part[0])
      .slice(0, 2)
      .join("")
      .toUpperCase() || "?"
  );
}

function normalizedPriorityOf(priority?: BoardPriority): "urgent" | "high" | "low" {
  if (priority === "urgent") return "urgent";
  if (priority === "high") return "high";
  return "low";
}

function BoardTaskDetailScreen() {
  const params = useLocalSearchParams<{
    boardId?: string;
    taskId?: string;
    columnId?: string;
    unitId?: string;
  }>();
  const workspace = useAuthStore((state) => state.selectedWorkspace);
  const unitId = Number(params.unitId ?? workspace.id);
  return (
    <BoardTaskContent
      key={unitId + ":" + params.boardId + ":" + params.taskId}
      unitId={unitId}
      boardId={Number(params.boardId)}
      taskId={Number(params.taskId)}
      columnId={Number(params.columnId)}
    />
  );
}

function BoardTaskContent({
  unitId,
  boardId,
  columnId: initialColumnId,
  taskId,
}: {
  unitId: number;
  boardId: number;
  columnId: number;
  taskId: number;
}) {
  const insets = useSafeAreaInsets();
  const [keyboardVisible, setKeyboardVisible] = useState(false);

  useEffect(() => {
    const showEvent =
      Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow";
    const hideEvent =
      Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide";
    const showSub = Keyboard.addListener(showEvent, () =>
      setKeyboardVisible(true),
    );
    const hideSub = Keyboard.addListener(hideEvent, () =>
      setKeyboardVisible(false),
    );
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  const hasExplicitColumnId =
    Number.isFinite(initialColumnId) && initialColumnId > 0;
  const board = useBoardDetail(unitId, boardId);
  const unitPermissions = useUnitPermissions(unitId);
  const allBoardTasksQuery = useBoardTasks(unitId, boardId);
  const locatedTask = !hasExplicitColumnId
    ? allBoardTasksQuery.data?.find((item) => item.id === taskId)
    : undefined;
  const columnId = hasExplicitColumnId
    ? initialColumnId
    : (locatedTask?.column ?? 0);

  const query = useBoardTaskDetail(unitId, boardId, columnId, taskId);
  const columnsQuery = useBoardColumns(unitId, boardId);
  const commentsQuery = useBoardTaskComments(unitId, boardId, columnId, taskId);
  const activity = useBoardTaskActivity(unitId, boardId, columnId, taskId);
  const me = useCurrentEmployee();
  const update = useUpdateBoardTask(unitId, boardId);
  const remove = useDeleteBoardTask(unitId, boardId);
  const favorite = useBoardFavorite(unitId);

  const task = query.data;

  const addComment = useCreateBoardTaskComment(
    unitId,
    boardId,
    task?.column ?? columnId,
    taskId,
  );
  const mentionablePeople = useBoardMentionableUsers(
    unitId,
    boardId,
    task?.column ?? columnId,
    taskId,
  );

  const commentInputRef = useRef<
    ComponentRef<typeof Input> & { focus?: () => void }
  >(null);
  const [replyTarget, setReplyTarget] = useState<{
    parentId: number;
    authorName: string;
  } | null>(null);
  const [commentBody, setCommentBody] = useState("");
  const [commentFiles, setCommentFiles] = useState<UploadFile[]>([]);
  const [commentError, setCommentError] = useState<unknown>();

  const mentionOptions = useMemo(
    () =>
      mentionablePeople.data?.map((person) => ({
        id: person.id,
        label: person.full_name ?? person.name ?? "Member",
        image: person.image,
        email: person.email,
      })) ?? [],
    [mentionablePeople.data],
  );

  async function submitMainComment() {
    if (!task) return;
    if (!commentBody.trim() && commentFiles.length === 0) {
      setCommentError(
        new Error(
          replyTarget
            ? "Write a reply or attach a file."
            : "Write a comment or attach a file.",
        ),
      );
      return;
    }
    setCommentError(undefined);
    try {
      await addComment.mutateAsync(
        buildCommentInput(
          commentBody,
          commentFiles,
          replyTarget?.parentId,
          mentionOptions,
        ),
      );
      setCommentBody("");
      setCommentFiles([]);
      setReplyTarget(null);
    } catch (err) {
      setCommentError(err);
    }
  }

    const [tab, setTab] = useState<DetailTab>("details");
  const [activityFilter, setActivityFilter] = useState<ActivityFilter>("all");
  const [sheet, setSheet] = useState<TaskSheet>(null);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  const [editingHero, setEditingHero] = useState(false);
  const [draftTitle, setDraftTitle] = useState("");
  const [draftDescription, setDraftDescription] = useState("");
  const [heroError, setHeroError] = useState<unknown>();

  const [draftTags, setDraftTags] = useState<TaskTagChoice[]>([]);
  const [manualTagInput, setManualTagInput] = useState("");
  const [draftAssignees, setDraftAssignees] = useState<number[]>([]);
  const [assigneeQuery, setAssigneeQuery] = useState("");
  const [draftStart, setDraftStart] = useState("");
  const [draftDue, setDraftDue] = useState("");
  const [sheetError, setSheetError] = useState<unknown>();
  const [inlineActionError, setInlineActionError] = useState<unknown>();

  const scrollContainer = useScrollLoadMoreContainer();
  const activityInfinite = useInfiniteScroll(activity, {
    enabled: sheet === "activity",
  });

  const boardTagsQuery = useBoardScopedTags(unitId, boardId);

  const subtasksQuery = useQuery({
    queryKey: [
      ...qk.boards.tasks(unitId, boardId),
      "subtasks",
      task?.column ?? columnId,
      taskId,
    ],
    enabled:
      Boolean(task) &&
      task?.parent == null &&
      Number.isFinite(unitId) &&
      unitId > 0 &&
      Number.isFinite(boardId) &&
      boardId > 0,
    queryFn: ({ signal }) =>
      requestAll<BoardTask>(
        {
          method: "GET",
          path:
            "/business-unit/" +
            unitId +
            "/" +
            boardId +
            "/columns/" +
            task!.column +
            "/tasks/" +
            task!.id +
            "/subtasks/",
        },
        { signal },
      ),
  });

  const subtasksLoggedMinutes = useMemo(() => {
    if (!task || task.parent != null) return 0;
    return (subtasksQuery.data ?? []).reduce((sum, sub) => {
      const raw = sub as BoardTask & {
        tracked_time?: number | string | null;
        total_tracked_time?: number | string | null;
        logged_minutes?: number | string | null;
      };
      const mins = Math.max(
        0,
        Math.round(
          Number(
            raw.tracked_time ??
              raw.total_tracked_time ??
              raw.logged_minutes ??
              0,
          ) || 0,
        ),
      );
      return sum + mins;
    }, 0);
  }, [subtasksQuery.data, task]);

  const directLoggedMinutes = Math.max(
    0,
    Math.round(Number(task?.tracked_time ?? 0)),
  );
  const totalLoggedMinutes = directLoggedMinutes + subtasksLoggedMinutes;

  const taskTags = useMemo(() => {
    if (!task) return [];
    const raw = (task as typeof task & { tags?: unknown }).tags;
    return normalizeTagList(raw);
  }, [task]);

  const boardTags = useMemo<TaskTagChoice[]>(() => {
    const map = new Map<string, TaskTagChoice>();
    const addAll = (list: TaskTagChoice[]) => {
      for (const t of list) {
        const cleanName = typeof t?.name === "string" ? t.name.trim() : "";
        if (!cleanName || /^\d+$/.test(cleanName)) continue;
        const key = safeTagKey(cleanName);
        if (!key) continue;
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

    if (boardTagsQuery.data?.length) addAll(boardTagsQuery.data);
    addAll(taskTags);

    const rawBoard = board.data as
      | (typeof board.data & { tags?: unknown[]; available_tags?: unknown[] })
      | undefined;
    if (rawBoard?.tags) addAll(normalizeTagList(rawBoard.tags));
    if (rawBoard?.available_tags)
      addAll(normalizeTagList(rawBoard.available_tags));

    for (const item of allBoardTasksQuery.data ?? []) {
      const rawItem = item as typeof item & { tags?: unknown[] };
      if (rawItem.tags) addAll(normalizeTagList(rawItem.tags));
    }

    return [...map.values()];
  }, [boardTagsQuery.data, taskTags, board.data, allBoardTasksQuery.data]);

  const canEdit = canEditBoardTasks(board.data?.my_role);
  const canManage = canManageBoard(board.data?.my_role);
  const columns = useMemo(
    () =>
      [...(columnsQuery.data ?? board.data?.columns ?? [])].sort(
        (a, b) => a.position - b.position,
      ),
    [columnsQuery.data, board.data?.columns],
  );
  const members = board.data?.members ?? [];
  const activeColumn = columns.find((column) => column.id === task?.column);
  const doneColumn = columns.find(
    (column) => column.category === DONE_COLUMN_CATEGORY,
  );
  const firstOpenColumn = columns.find(
    (column) => column.category !== DONE_COLUMN_CATEGORY,
  );
  const doneColumnIds = columns
    .filter((col) => col.category === DONE_COLUMN_CATEGORY)
    .map((col) => col.id);

  const isDone = activeColumn?.category === DONE_COLUMN_CATEGORY;
  const dueBadge = getDueBadge(task?.due_date, isDone);

  const commentCount = useMemo(() => {
    const seen = new Set<number | string>();
    for (const page of commentsQuery.data?.pages ?? []) {
      for (const item of page.results) {
        const key =
          item?.id ?? (item?.created_at ?? "") + ":" + (item?.body ?? "");
        seen.add(key);
      }
    }
    return seen.size;
  }, [commentsQuery.data]);

  const assignedPeople: BoardPerson[] = (task?.assignee_ids ?? [])
    .map(
      (id) =>
        members.find((m) => m.id === id || m.user.id === id)?.user ?? null,
    )
    .filter((person): person is BoardPerson => person !== null);

  const rawActivityItems = useMemo(
    () => activity.data?.pages.flatMap((page) => page.results) ?? [],
    [activity.data],
  );

  const filteredActivityItems = useMemo(() => {
    if (activityFilter === "all") return rawActivityItems;
    return rawActivityItems.filter((item) => {
      const record = item as unknown as Record<string, unknown>;
      const textParts = [
        record.action,
        record.description,
        record.message,
        record.display_text,
        record.verb,
      ].filter((part): part is string => typeof part === "string");
      const blob = textParts.join(" ").toLowerCase();
      if (activityFilter === "status") {
        return (
          blob.includes("column") ||
          blob.includes("status") ||
          blob.includes("moved") ||
          blob.includes("stage")
        );
      }
      if (activityFilter === "comments") {
        return blob.includes("comment") || blob.includes("replied");
      }
      return (
        blob.includes("updated") ||
        blob.includes("changed") ||
        blob.includes("priority") ||
        blob.includes("date") ||
        blob.includes("assign") ||
        blob.includes("tag")
      );
    });
  }, [activityFilter, rawActivityItems]);

  function startInlineHeroEdit() {
    if (!task || !canEdit) return;
    setDraftTitle(task.title);
    setDraftDescription(messageText(task.description));
    setHeroError(undefined);
    setEditingHero(true);
  }

  async function saveInlineHero() {
    if (!task) return;
    const value = draftTitle.trim();
    if (!value) {
      setHeroError(new Error("Enter a card title."));
      return;
    }
    setHeroError(undefined);
    const originalPlain = messageText(task.description).trim();
    const nextDescription =
      draftDescription.trim() === originalPlain
        ? task.description
        : draftDescription.trim();
    try {
      await update.mutateAsync({
        columnId: task.column,
        taskId: task.id,
        input: { title: value, description: nextDescription },
      });
      setEditingHero(false);
    } catch (err) {
      setHeroError(err);
    }
  }

  function openTagsSheet() {
    if (!task || !canEdit) return;
    setDraftTags(taskTags);
    setManualTagInput("");
    setSheetError(undefined);
    setSheet("tags");
  }

  function toggleDraftTag(choice: TaskTagChoice) {
    const key = safeTagKey(choice.name);
    if (!key) return;
    setDraftTags((prev) =>
      prev.some((t) => safeTagKey(t.name) === key)
        ? prev.filter((t) => safeTagKey(t.name) !== key)
        : [...prev, choice],
    );
    setSheetError(undefined);
  }

  function handleAddManualTag() {
    const clean = manualTagInput.trim();
    const key = safeTagKey(clean);
    if (!key) return;
    if (/^\d+$/.test(clean)) {
      setSheetError(new Error("Tag name cannot be numbers only."));
      return;
    }
    const matched = boardTags.find((t) => safeTagKey(t.name) === key);
    setDraftTags((prev) =>
      prev.some((t) => safeTagKey(t.name) === key)
        ? prev
        : [...prev, matched ?? { name: clean }],
    );
    setManualTagInput("");
    setSheetError(undefined);
  }

  async function saveTags() {
    if (!task) return;
    const pendingManual = manualTagInput.trim();
    if (pendingManual && /^\d+$/.test(pendingManual)) {
      setSheetError(new Error("Tag name cannot be numbers only."));
      return;
    }
    const pendingKey = safeTagKey(pendingManual);
    const matchedPending = pendingKey
      ? boardTags.find((t) => safeTagKey(t.name) === pendingKey)
      : undefined;
    const finalTags =
      pendingKey && !draftTags.some((t) => safeTagKey(t.name) === pendingKey)
        ? [...draftTags, matchedPending ?? { name: pendingManual }]
        : draftTags;

    const allNames = finalTags
      .map((t) => t.name.trim())
      .filter((name) => name.length > 0 && !/^\d+$/.test(name));

    setSheetError(undefined);
    try {
      await update.mutateAsync({
        columnId: task.column,
        taskId: task.id,
        input: {
          tags: allNames,
        } as Parameters<typeof update.mutateAsync>[0]["input"],
      });
      setSheet(null);
    } catch (err) {
      setSheetError(err);
    }
  }

  function handleMoveColumnInline(target: number) {
    if (!task || !canEdit || update.isPending || target === task.column) return;
    const targetCol = columns.find((column) => column.id === target);
    const canUseDone =
      unitPermissions.isSuperuser ||
      unitPermissions.hasOwnership ||
      board.data?.my_role === "owner";
    const problem =
      doneAccessProblem(targetCol, canUseDone) ??
      doneRuleProblem(targetCol, task);
    if (problem) {
      setInlineActionError(new Error(problem));
      return;
    }
    setInlineActionError(undefined);
    update.mutate(
      {
        columnId: task.column,
        taskId: task.id,
        input: { column: target },
      },
      {
        onSuccess: () => {
          router.setParams({ columnId: String(target) });
        },
        onError: setInlineActionError,
      },
    );
  }

  function handlePriorityInline(next: "urgent" | "high" | "low") {
    if (!task || !canEdit || update.isPending) return;
    if (normalizedPriorityOf(task.priority) === next) return;
    setInlineActionError(undefined);
    update.mutate(
      {
        columnId: task.column,
        taskId: task.id,
        input: { priority: next },
      },
      {
        onError: setInlineActionError,
      },
    );
  }

  function handleSaveAssignees() {
    if (!task) return;
    const doneProblem = doneRuleProblem(
      activeColumn,
      { ...task, assignee_ids: draftAssignees },
      "keep",
    );
    if (doneProblem) {
      setSheetError(new Error(doneProblem));
      return;
    }
    setSheetError(undefined);
    update.mutate(
      {
        columnId: task.column,
        taskId: task.id,
        input: { assignees: draftAssignees },
      },
      {
        onSuccess: () => {
          setAssigneeQuery("");
          setSheet(null);
        },
        onError: setSheetError,
      },
    );
  }

  function handleSaveSchedule() {
    if (!task) return;
    const problem = validTaskDates(draftStart, draftDue);
    if (problem) {
      setSheetError(new Error(problem));
      return;
    }
    setSheetError(undefined);
    update.mutate(
      {
        columnId: task.column,
        taskId: task.id,
        input: {
          start_date: draftStart || null,
          due_date: draftDue || null,
        },
      },
      {
        onSuccess: () => {
          setAssigneeQuery("");
          setSheet(null);
        },
        onError: setSheetError,
      },
    );
  }

  async function handleShare() {
    if (!task) return;
    const boardName = board.data?.name ?? "Board";
    try {
      await Share.share({
        title: boardName + " / #" + task.id,
        message: boardName + " / #" + task.id + ": " + task.title,
      });
    } catch {
      // User dismissed share sheet
    }
  }

  const taskNotFoundError =
    !hasExplicitColumnId && allBoardTasksQuery.isSuccess && !locatedTask
      ? new Error(
          "This task could not be found. It may have been moved or deleted.",
        )
      : undefined;
  const isResolvingTask =
    query.isLoading || (!hasExplicitColumnId && allBoardTasksQuery.isLoading);

  function refresh() {
    void allBoardTasksQuery.refetch();
    void query.refetch();
    void subtasksQuery.refetch();
    void board.refetch();
    void columnsQuery.refetch();
    void boardTagsQuery.refetch();
    void commentsQuery.refetch();
    void activity.refetch();
  }

  const activePriority = normalizedPriorityOf(task?.priority);
  const descriptionBody = task ? messageText(task.description) : "";
  const showStickyBottomBar =
    Boolean(task) && tab === "details" && !keyboardVisible;

  return (
    <View className="flex-1 bg-muted dark:bg-background">
      <StatusBar style="light" />
      <View className="mx-auto w-full max-w-2xl flex-1 bg-header-surface">
        {/* Balanced Navy Header */}
        <SafeAreaView
          edges={["top"]}
          className="flex-row items-center gap-2.5 px-4 py-3.5"
        >
          <Button
            variant="navyGhost"
            size="icon"
            className="size-10 rounded-full bg-white/15"
            accessibilityLabel="Go back"
            onPress={() => router.back()}
          >
            <Icon as={ArrowLeft} size={20} className="text-white" />
          </Button>
          <View className="min-w-0 flex-1 gap-0.5">
            <Text numberOfLines={1} className="text-lg font-bold text-white">
              {board.data?.name ?? "Board"}
              <Text className="text-sm font-normal text-blue-200/75">
                {" / "}
              </Text>
              {task ? "#" + task.id : "..."}
            </Text>
          </View>
          {task ? (
            <View className="flex-row items-center gap-1.5">
              <Button
                variant="navyGhost"
                size="icon"
                className="size-10 rounded-full bg-white/15"
                accessibilityLabel={
                  task.is_favorite ? "Unstar task" : "Star task"
                }
                disabled={favorite.isPending}
                onPress={() =>
                  favorite.mutate({
                    content_type: "pms.boardtask",
                    target_id: task.id,
                    name: task.title,
                  })
                }
              >
                <Icon
                  as={Star}
                  size={18}
                  className={task.is_favorite ? "text-amber-300" : "text-white"}
                  fill={task.is_favorite ? "#fcd34d" : "none"}
                />
              </Button>
              <Button
                variant="navyGhost"
                size="icon"
                className="size-10 rounded-full bg-white/15"
                accessibilityLabel="Task activity"
                onPress={() => setSheet("activity")}
              >
                <Icon as={History} size={18} className="text-white" />
              </Button>
              <Button
                variant="navyGhost"
                size="icon"
                className="size-10 rounded-full bg-white/15"
                accessibilityLabel="More task actions"
                onPress={() => {
                  setSheetError(undefined);
                  setSheet("more");
                }}
              >
                <Icon as={MoreVertical} size={18} className="text-white" />
              </Button>
            </View>
          ) : null}
        </SafeAreaView>

        {/* Rounded White Sheet with 3 Primary Tabs */}
        <KeyboardSafeView
          style={{ flex: 1 }}
          className="flex-1 overflow-hidden rounded-t-[28px] bg-background"
        >
          <View style={{ flex: 1 }} className="flex-1">
            {task ? (
              <View style={{ flexShrink: 0 }}>
                <Tabs
                  value={tab}
                  onValueChange={(next) => setTab(next as DetailTab)}
                >
                  <TabsList className="h-12 w-full flex-row rounded-none border-b border-border bg-card px-2 py-0">
                    {(
                      [
                        { key: "details" as const, label: "Details" },
                        {
                          key: "comments" as const,
                          label: "Comments",
                          count: commentCount > 0 ? commentCount : undefined,
                        },
                        {
                          key: "time" as const,
                          label: "Time",
                          badgeText:
                            totalLoggedMinutes > 0
                              ? formatLoggedMinutes(totalLoggedMinutes)
                              : undefined,
                        },
                      ] as const
                    ).map((item) => {
                      const active = tab === item.key;
                      return (
                        <TabsTrigger
                          key={item.key}
                          value={item.key}
                          className="relative h-full flex-1 rounded-none border-0 bg-transparent px-1 shadow-none dark:border-transparent dark:bg-transparent"
                        >
                          <View className="flex-row items-center justify-center gap-1.5">
                            <Text
                              numberOfLines={1}
                              className={
                                active
                                  ? "text-sm font-bold text-foreground"
                                  : "text-sm font-medium text-muted-foreground"
                              }
                            >
                              {item.label}
                            </Text>
                            {"count" in item && item.count !== undefined ? (
                              <View
                                className={cn(
                                  "min-w-5 items-center justify-center overflow-hidden rounded-full px-1.5 py-0.5",
                                  active ? "bg-pastel-info" : "bg-muted",
                                )}
                              >
                                <Text
                                  className={cn(
                                    "text-xs font-bold leading-none",
                                    active
                                      ? "text-primary"
                                      : "text-muted-foreground",
                                  )}
                                >
                                  {item.count > 99 ? "99+" : item.count}
                                </Text>
                              </View>
                            ) : null}
                            {"badgeText" in item && item.badgeText ? (
                              <View
                                className={cn(
                                  "overflow-hidden rounded-full px-1.5 py-0.5",
                                  active ? "bg-pastel-info" : "bg-muted",
                                )}
                              >
                                <Text
                                  className={cn(
                                    "text-xs font-bold leading-none",
                                    active
                                      ? "text-primary"
                                      : "text-muted-foreground",
                                  )}
                                >
                                  {item.badgeText}
                                </Text>
                              </View>
                            ) : null}
                          </View>
                          {active ? (
                            <View
                              pointerEvents="none"
                              className="absolute inset-x-0 bottom-0 h-[2.5px] bg-primary"
                            />
                          ) : null}
                        </TabsTrigger>
                      );
                    })}
                  </TabsList>
                </Tabs>
              </View>
            ) : null}

            <View style={{ flex: 1, minHeight: 0 }}>
              <ScrollLoadMoreProvider register={scrollContainer.register}>
                <ScrollView
                  style={{ flex: 1 }}
                  keyboardShouldPersistTaps="handled"
                  contentContainerClassName="px-4 pt-4 pb-6"
                  scrollEventThrottle={32}
                  onScroll={(event) => {
                    scrollContainer.handleScroll(event);
                  }}
                  refreshControl={
                    <RefreshControl
                      refreshing={query.isRefetching}
                      onRefresh={refresh}
                    />
                  }
                >
                  <ApiFeedback
                    error={
                      taskNotFoundError ??
                      inlineActionError ??
                      allBoardTasksQuery.error ??
                      query.error ??
                      board.error ??
                      columnsQuery.error ??
                      update.error ??
                      favorite.error
                    }
                    loading={isResolvingTask}
                    skeletonVariant="detail"
                    onRetry={refresh}
                  />

                  {task && tab === "details" ? (
                    <View className="gap-5">
                      {/* 1. One-Tap Workflow Stage Stepper */}
                      <View className="gap-2">
                        <View className="flex-row items-center justify-between">
                          <Text className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                            Workflow Stage
                          </Text>
                          {isDone ? (
                            <View className="flex-row items-center gap-1 rounded-full bg-pastel-success px-2.5 py-0.5">
                              <Icon
                                as={CheckCircle2}
                                size={12}
                                className="text-success"
                              />
                              <Text className="text-xs font-semibold text-success">
                                Done
                              </Text>
                            </View>
                          ) : null}
                        </View>

                        <ScrollView
                          horizontal
                          showsHorizontalScrollIndicator={false}
                          contentContainerClassName="flex-row items-center gap-2"
                        >
                          {columns.map((column) => {
                            const selected = column.id === task.column;
                            const columnIsDone =
                              column.category === DONE_COLUMN_CATEGORY;
                            return (
                              <Pressable
                                key={column.id}
                                accessibilityRole="button"
                                accessibilityState={{ selected }}
                                disabled={!canEdit || update.isPending}
                                onPress={() =>
                                  handleMoveColumnInline(column.id)
                                }
                                className={cn(
                                  "h-9 flex-row items-center gap-2 rounded-full border px-3.5 active:opacity-80",
                                  selected
                                    ? columnIsDone
                                      ? "border-success bg-success"
                                      : "border-brand-navy bg-brand-navy"
                                    : "border-border/80 bg-card",
                                )}
                              >
                                {selected ? (
                                  <Icon
                                    as={Check}
                                    size={14}
                                    className="text-white"
                                  />
                                ) : (
                                  <View
                                    className="size-2.5 rounded-full"
                                    style={{
                                      backgroundColor: column.color ?? "#94a3b8",
                                    }}
                                  />
                                )}
                                <Text
                                  className={cn(
                                    "text-sm font-semibold",
                                    selected ? "text-white" : "text-foreground",
                                  )}
                                >
                                  {column.name}
                                </Text>
                              </Pressable>
                            );
                          })}
                        </ScrollView>
                      </View>

                      {/* 2. Inline-Editable Title & Description */}
                      <View className="gap-2.5 border-y border-border/60 py-4">
                        {editingHero ? (
                          <View className="gap-3">
                            <ApiFeedback error={heroError} />
                            <Input
                              accessibilityLabel="Card title"
                              value={draftTitle}
                              onChangeText={setDraftTitle}
                              placeholder="Card title..."
                              autoFocus
                              className="h-11 rounded-xl border-primary/50 bg-card px-3.5 text-base font-semibold"
                            />
                            <Input
                              accessibilityLabel="Card description"
                              value={draftDescription}
                              onChangeText={setDraftDescription}
                              placeholder="Add context, links, or acceptance criteria..."
                              multiline
                              textAlignVertical="top"
                              className="min-h-24 rounded-xl border-border/80 bg-card px-3.5 py-2.5 text-sm"
                            />
                            <View className="flex-row items-center justify-end gap-2">
                              <Button
                                variant="outline"
                                size="sm"
                                className="h-9 rounded-full px-4"
                                disabled={update.isPending}
                                onPress={() => setEditingHero(false)}
                              >
                                <Text className="text-sm font-medium text-muted-foreground">
                                  Cancel
                                </Text>
                              </Button>
                              <Button
                                variant="navy"
                                size="sm"
                                className="h-9 rounded-full px-5"
                                disabled={update.isPending || !draftTitle.trim()}
                                onPress={() => void saveInlineHero()}
                              >
                                <Text className="text-sm font-semibold text-white">
                                  {update.isPending ? "Saving..." : "Save"}
                                </Text>
                              </Button>
                            </View>
                          </View>
                        ) : (
                          <>
                            <View className="flex-row items-start justify-between gap-3">
                              <Pressable
                                accessibilityRole={
                                  canEdit ? "button" : undefined
                                }
                                disabled={!canEdit}
                                onPress={startInlineHeroEdit}
                                className="min-w-0 flex-1 active:opacity-75"
                              >
                                <Text
                                  role="heading"
                                  aria-level={1}
                                  className={cn(
                                    "text-lg font-bold leading-6 text-foreground",
                                    isDone &&
                                      "text-muted-foreground line-through",
                                  )}
                                >
                                  {task.title}
                                </Text>
                              </Pressable>
                              {canEdit ? (
                                <Pressable
                                  accessibilityRole="button"
                                  accessibilityLabel="Edit title and description inline"
                                  onPress={startInlineHeroEdit}
                                  className="size-8 shrink-0 items-center justify-center rounded-full bg-secondary active:opacity-75"
                                >
                                  <Icon
                                    as={PencilLine}
                                    size={15}
                                    className="text-foreground"
                                  />
                                </Pressable>
                              ) : null}
                            </View>

                            <Pressable
                              accessibilityRole={canEdit ? "button" : undefined}
                              disabled={!canEdit}
                              onPress={startInlineHeroEdit}
                              className="flex-row items-start gap-2.5 pt-0.5 active:opacity-75"
                            >
                              <Icon
                                as={FileText}
                                size={15}
                                className="mt-0.5 shrink-0 text-muted-foreground"
                              />
                              <Text
                                selectable
                                className={
                                  descriptionBody
                                    ? "flex-1 text-sm leading-5 text-foreground/90"
                                    : "flex-1 text-sm italic leading-5 text-muted-foreground"
                                }
                              >
                                {descriptionBody ||
                                  (canEdit
                                    ? "Tap to write a description or notes..."
                                    : "No description provided.")}
                              </Text>
                            </Pressable>
                          </>
                        )}
                      </View>

                      {/* 3. One-Tap Segmented Priority Control */}
                      <View className="gap-2">
                        <Text className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                          Priority
                        </Text>
                        <View className="flex-row gap-2">
                          {PRIORITY_SEGMENTS.map((seg) => {
                            const selected = activePriority === seg.value;
                            return (
                              <Pressable
                                key={seg.value}
                                accessibilityRole="button"
                                accessibilityState={{ selected }}
                                disabled={!canEdit || update.isPending}
                                onPress={() => handlePriorityInline(seg.value)}
                                className={cn(
                                  "h-10 flex-1 flex-row items-center justify-center gap-2 rounded-xl border active:opacity-80",
                                  selected
                                    ? seg.activeBg
                                    : "border-border/80 bg-card",
                                )}
                              >
                                {seg.value === "urgent" ? (
                                  <Icon
                                    as={Flame}
                                    size={14}
                                    className={
                                      selected
                                        ? "text-white"
                                        : "text-destructive"
                                    }
                                  />
                                ) : (
                                  <View
                                    className={cn(
                                      "size-2 rounded-full",
                                      seg.dot,
                                    )}
                                  />
                                )}
                                <Text
                                  className={cn(
                                    "text-sm font-semibold",
                                    selected
                                      ? seg.activeText
                                      : "text-foreground",
                                  )}
                                >
                                  {seg.label}
                                </Text>
                              </Pressable>
                            );
                          })}
                        </View>
                      </View>

                      {/* 4. Interactive Schedule & Time Strip */}
                      <View className="flex-row gap-2.5">
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel="Edit card schedule"
                          disabled={!canEdit || update.isPending}
                          onPress={() => {
                            setDraftStart(task.start_date ?? "");
                            setDraftDue(task.due_date ?? "");
                            setSheetError(undefined);
                            setSheet("schedule");
                          }}
                          className="min-w-0 flex-1 gap-1.5 rounded-2xl border border-border/80 bg-card p-3.5 active:bg-secondary/40"
                        >
                          <View className="flex-row items-center justify-between">
                            <View className="flex-row items-center gap-1.5">
                              <Icon
                                as={CalendarDays}
                                size={14}
                                className="text-primary"
                              />
                              <Text className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                                Schedule
                              </Text>
                            </View>
                            {dueBadge ? (
                              <View
                                className={cn(
                                  "rounded-full px-2 py-0.5",
                                  dueBadge.tone === "danger" &&
                                    "bg-destructive/15",
                                  dueBadge.tone === "warning" &&
                                    "bg-pastel-warning",
                                  dueBadge.tone === "success" &&
                                    "bg-pastel-success",
                                  dueBadge.tone === "neutral" && "bg-secondary",
                                )}
                              >
                                <Text
                                  className={cn(
                                    "text-xs font-semibold",
                                    dueBadge.tone === "danger" &&
                                      "text-destructive",
                                    dueBadge.tone === "warning" &&
                                      "text-warning",
                                    dueBadge.tone === "success" &&
                                      "text-success",
                                    dueBadge.tone === "neutral" &&
                                      "text-muted-foreground",
                                  )}
                                >
                                  {dueBadge.label}
                                </Text>
                              </View>
                            ) : null}
                          </View>
                          <Text
                            numberOfLines={1}
                            className="text-sm font-semibold text-foreground"
                          >
                            {task.due_date
                              ? (task.start_date
                                  ? formatShortDate(task.start_date) + " -> "
                                  : "Due ") + formatShortDate(task.due_date)
                              : task.start_date
                                ? "From " + formatShortDate(task.start_date)
                                : "Set dates"}
                          </Text>
                        </Pressable>

                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel="Open time tracking"
                          onPress={() => setTab("time")}
                          className="w-32 gap-1.5 rounded-2xl border border-border/80 bg-card p-3.5 active:bg-secondary/40"
                        >
                          <View className="flex-row items-center justify-between">
                            <View className="flex-row items-center gap-1.5">
                              <Icon
                                as={Clock3}
                                size={14}
                                className="text-primary"
                              />
                              <Text className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                                Time
                              </Text>
                            </View>
                            <Icon
                              as={ChevronRight}
                              size={14}
                              className="text-muted-foreground"
                            />
                          </View>
                          <Text
                            numberOfLines={1}
                            className="text-sm font-semibold text-foreground"
                          >
                            {formatLoggedMinutes(totalLoggedMinutes)}
                          </Text>
                        </Pressable>
                      </View>

                      {/* 5. Assignees Quick-Manage Rail */}
                      <View className="gap-2.5 border-t border-border/60 pt-4">
                        <View className="flex-row items-center justify-between">
                          <View className="flex-row items-center gap-2">
                            <Icon
                              as={Users}
                              size={15}
                              className="text-muted-foreground"
                            />
                            <Text className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                              Assignees ({assignedPeople.length})
                            </Text>
                          </View>
                          {canEdit ? (
                            <Pressable
                              accessibilityRole="button"
                              accessibilityLabel="Manage assignees"
                              onPress={() => {
                                setDraftAssignees(task.assignee_ids);
                                setSheetError(undefined);
                                setSheet("assignees");
                              }}
                              className="flex-row items-center gap-1 rounded-full bg-pastel-info px-3 py-1 active:opacity-80"
                            >
                              <Icon
                                as={Plus}
                                size={12}
                                className="text-primary"
                              />
                              <Text className="text-xs font-semibold text-primary">
                                {assignedPeople.length > 0 ? "Edit" : "Assign"}
                              </Text>
                            </Pressable>
                          ) : null}
                        </View>

                        {assignedPeople.length > 0 ? (
                          <View className="flex-row flex-wrap gap-2">
                            {assignedPeople.map((person) => {
                              const uri = resolveMediaUrl(person.image);
                              return (
                                <Pressable
                                  key={person.id}
                                  accessibilityRole={
                                    canEdit ? "button" : undefined
                                  }
                                  disabled={!canEdit}
                                  onPress={() => {
                                    setDraftAssignees(task.assignee_ids);
                                    setSheetError(undefined);
                                    setSheet("assignees");
                                  }}
                                  className="flex-row items-center gap-2 rounded-full border border-border/80 bg-card py-1 pl-1.5 pr-3 active:opacity-80"
                                >
                                  <Avatar
                                    alt={person.full_name}
                                    className="size-6"
                                  >
                                    {uri ? (
                                      <AvatarImage source={{ uri }} />
                                    ) : null}
                                    <AvatarFallback className="bg-pastel-info">
                                      <Text className="text-xs font-bold text-primary">
                                        {initialsOf(person.full_name)}
                                      </Text>
                                    </AvatarFallback>
                                  </Avatar>
                                  <Text className="text-sm font-medium text-foreground">
                                    {person.full_name}
                                  </Text>
                                </Pressable>
                              );
                            })}
                          </View>
                        ) : (
                          <Text className="text-sm text-muted-foreground">
                            Unassigned · Tap Assign to delegate this card.
                          </Text>
                        )}
                      </View>

                      {/* 6. Tags Quick-Manage Rail */}
                      {taskTags.length > 0 || canEdit ? (
                        <View className="gap-2.5 border-t border-border/60 pt-4">
                          <View className="flex-row items-center justify-between">
                            <View className="flex-row items-center gap-2">
                              <Icon
                                as={Tag}
                                size={15}
                                className="text-muted-foreground"
                              />
                              <Text className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                                Tags ({taskTags.length})
                              </Text>
                            </View>
                            {canEdit ? (
                              <Pressable
                                accessibilityRole="button"
                                accessibilityLabel="Manage card tags"
                                onPress={openTagsSheet}
                                className="flex-row items-center gap-1 rounded-full bg-pastel-info px-3 py-1 active:opacity-80"
                              >
                                <Icon
                                  as={Plus}
                                  size={12}
                                  className="text-primary"
                                />
                                <Text className="text-xs font-semibold text-primary">
                                  {taskTags.length > 0 ? "Edit" : "Add tag"}
                                </Text>
                              </Pressable>
                            ) : null}
                          </View>

                          {taskTags.length > 0 ? (
                            <View className="flex-row flex-wrap gap-2">
                              {taskTags.map((tag) => (
                                <Pressable
                                  key={tag.name}
                                  accessibilityRole={
                                    canEdit ? "button" : undefined
                                  }
                                  disabled={!canEdit}
                                  onPress={openTagsSheet}
                                  className="flex-row items-center gap-1.5 rounded-full border border-border/80 bg-card px-3 py-1 active:opacity-80"
                                >
                                  {tag.color ? (
                                    <View
                                      className="size-2 rounded-full"
                                      style={{ backgroundColor: tag.color }}
                                    />
                                  ) : null}
                                  <Text className="text-xs font-semibold text-foreground">
                                    {tag.name}
                                  </Text>
                                </Pressable>
                              ))}
                            </View>
                          ) : (
                            <Text className="text-sm text-muted-foreground">
                              No tags applied yet.
                            </Text>
                          )}
                        </View>
                      ) : null}

                      {/* 7. Subtasks Section */}
                      <View className="border-t border-border/60 pt-3">
                        <BoardSubtasks
                          key={task.id + ":" + task.column}
                          unitId={unitId}
                          boardId={boardId}
                          task={task}
                          canEdit={canEdit}
                          doneColumnIds={doneColumnIds}
                        />
                      </View>
                    </View>
                  ) : null}

                  {task && tab === "comments" ? (
                    <BoardTaskComments
                      key={task.id + ":" + task.column}
                      unitId={unitId}
                      boardId={boardId}
                      columnId={task.column}
                      taskId={task.id}
                      canEdit={canEdit}
                      canManage={canManage}
                      activeReplyParentId={replyTarget?.parentId ?? null}
                      onReplyToComment={(target) => {
                        setReplyTarget((prev) =>
                          prev?.parentId === target.parentId ? null : target,
                        );
                        setTimeout(() => {
                          commentInputRef.current?.focus?.();
                        }, 60);
                      }}
                    />
                  ) : null}

                  {task && tab === "time" ? (
                    <BoardTaskProperties
                      key={
                        task.id +
                        ":" +
                        task.column +
                        ":" +
                        (task.updated_at ?? "")
                      }
                      unitId={unitId}
                      boardId={boardId}
                      task={task}
                      subtasks={subtasksQuery.data ?? []}
                      members={members}
                      canEdit={canEdit}
                      canManage={canManage}
                      doneColumn={
                        activeColumn?.category === DONE_COLUMN_CATEGORY
                      }
                      section="time"
                    />
                  ) : null}
                </ScrollView>
              </ScrollLoadMoreProvider>
            </View>

            {/* Sticky One-Thumb Bottom Action Bar on Details Tab */}
            {showStickyBottomBar ? (
              <View
                style={{
                  flexShrink: 0,
                  paddingBottom: Math.max(insets.bottom, 12),
                }}
                className="flex-row items-center gap-2.5 border-t border-border/70 bg-card px-4 pt-2.5"
              >
                <Button
                  variant="outline"
                  className="h-11 flex-1 flex-row items-center justify-center gap-1.5 rounded-xl border-border/80"
                  onPress={() => setTab("time")}
                >
                  <Icon as={Clock3} size={16} className="text-primary" />
                  <Text className="text-sm font-semibold text-foreground">
                    Log time
                  </Text>
                </Button>

                {canEdit && (doneColumn || firstOpenColumn) ? (
                  <Button
                    variant={isDone ? "outline" : "navy"}
                    className="h-11 flex-1 flex-row items-center justify-center gap-1.5 rounded-xl"
                    disabled={update.isPending}
                    onPress={() => {
                      if (isDone && firstOpenColumn) {
                        handleMoveColumnInline(firstOpenColumn.id);
                      } else if (!isDone && doneColumn) {
                        handleMoveColumnInline(doneColumn.id);
                      }
                    }}
                  >
                    <Icon
                      as={isDone ? RotateCcw : CheckCircle2}
                      size={16}
                      className={isDone ? "text-foreground" : "text-white"}
                    />
                    <Text
                      className={cn(
                        "text-sm font-semibold",
                        isDone ? "text-foreground" : "text-white",
                      )}
                    >
                      {isDone ? "Reopen card" : "Mark complete"}
                    </Text>
                  </Button>
                ) : null}
              </View>
            ) : null}

            {/* Fixed Sticky Bottom Comment & Reply Input Bar on Comments Tab */}
            {task && tab === "comments" ? (
              <View
                style={{
                  flexShrink: 0,
                  paddingBottom: keyboardVisible
                    ? 0
                    : Math.max(insets.bottom, 8),
                }}
                className="w-full border-t border-border bg-card px-3 pt-2"
              >
                {canEdit || board.isLoading ? (
                  <>
                    <ApiFeedback
                      error={commentError ?? mentionablePeople.error}
                    />

                    {replyTarget ? (
                      <View className="mb-1.5 flex-row items-center justify-between gap-2 rounded-xl bg-pastel-info px-3 py-1.5">
                        <View className="min-w-0 flex-1 flex-row items-center gap-1.5">
                          <Icon
                            as={CornerDownRight}
                            size={12}
                            className="shrink-0 text-primary"
                          />
                          <Text
                            numberOfLines={1}
                            className="min-w-0 flex-1 text-xs font-semibold text-primary"
                          >
                            Replying to {replyTarget.authorName}
                          </Text>
                        </View>
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel="Cancel reply"
                          hitSlop={8}
                          onPress={() => setReplyTarget(null)}
                          className="size-5 items-center justify-center rounded-full bg-primary/15"
                        >
                          <Icon as={X} size={11} className="text-primary" />
                        </Pressable>
                      </View>
                    ) : null}

                    {commentFiles.length > 0 ? (
                      <ScrollView
                        horizontal
                        showsHorizontalScrollIndicator={false}
                        contentContainerClassName="mb-2 flex-row items-center gap-2"
                      >
                        {commentFiles.map((file, idx) => (
                          <View
                            key={file.uri + "-" + idx}
                            className="flex-row items-center gap-1.5 rounded-full border border-border bg-secondary px-2.5 py-1"
                          >
                            <Text
                              numberOfLines={1}
                              className="max-w-32 text-xs font-medium text-foreground"
                            >
                              {file.name}
                            </Text>
                            <Pressable
                              hitSlop={6}
                              onPress={() =>
                                setCommentFiles((old) =>
                                  old.filter((_, i) => i !== idx),
                                )
                              }
                            >
                              <Icon
                                as={X}
                                size={12}
                                className="text-muted-foreground"
                              />
                            </Pressable>
                          </View>
                        ))}
                      </ScrollView>
                    ) : null}

                    <View className="w-full flex-row items-center gap-1.5 pb-1.5">
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Attach image"
                        disabled={addComment.isPending}
                        onPress={() => {
                          void pickImages()
                            .then((picked) =>
                              setCommentFiles((old) => [...old, ...picked]),
                            )
                            .catch(setCommentError);
                        }}
                        className="size-9 shrink-0 items-center justify-center rounded-full border border-border/80 bg-secondary/60 active:opacity-80"
                      >
                        <Icon
                          as={ImageIcon}
                          size={16}
                          className="text-foreground"
                        />
                      </Pressable>

                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Attach file"
                        disabled={addComment.isPending}
                        onPress={() => {
                          void pickFiles()
                            .then((picked) =>
                              setCommentFiles((old) => [...old, ...picked]),
                            )
                            .catch(setCommentError);
                        }}
                        className="size-9 shrink-0 items-center justify-center rounded-full border border-border/80 bg-secondary/60 active:opacity-80"
                      >
                        <Icon
                          as={Plus}
                          size={16}
                          className="text-foreground"
                        />
                      </Pressable>

                      <Input
                        ref={commentInputRef}
                        accessibilityLabel={
                          replyTarget ? "Write a reply" : "Write a comment"
                        }
                        placeholder={
                          replyTarget
                            ? "Reply to " + replyTarget.authorName + "..."
                            : "Write a comment..."
                        }
                        value={commentBody}
                        onChangeText={setCommentBody}
                        returnKeyType="send"
                        onSubmitEditing={() => void submitMainComment()}
                        className="h-10 min-w-0 flex-1 rounded-full border-border/80 bg-background px-4 text-sm"
                      />

                      <Button
                        variant="navy"
                        size="sm"
                        className="h-10 shrink-0 rounded-full px-4"
                        disabled={
                          addComment.isPending ||
                          (!commentBody.trim() && commentFiles.length === 0)
                        }
                        onPress={() => void submitMainComment()}
                      >
                        <Text className="text-xs font-bold text-white">
                          {addComment.isPending
                            ? "..."
                            : replyTarget
                              ? "Reply"
                              : "Send"}
                        </Text>
                      </Button>
                    </View>
                  </>
                ) : (
                  <View className="flex-row items-center justify-center gap-2 py-1.5">
                    <Icon
                      as={Lock}
                      size={13}
                      className="text-muted-foreground"
                    />
                    <Text className="text-xs font-medium text-muted-foreground">
                      Read-only access · Commenting is disabled
                    </Text>
                  </View>
                )}
              </View>
            ) : null}
          </View>
        </KeyboardSafeView>
      </View>

            {/* Bottom Sheet 1: Card Tags */}
      {task ? (
        <Dialog
          open={sheet === "tags"}
          onOpenChange={(open) => {
            if (!open) setSheet(null);
          }}
        >
          <DialogContent variant="sheet" className="gap-3.5 px-5 pt-3">
            <View className="mx-auto h-1 w-10 rounded-full bg-border" />
            <DialogHeader className="border-b border-border/70 pb-3 pr-10 text-left">
              <DialogTitle className="text-base font-bold text-foreground">
                Card tags
              </DialogTitle>
              <Text className="text-xs text-muted-foreground">
                Pick from board tags or add a new tag
              </Text>
            </DialogHeader>

            <SheetScrollView
              keyboardShouldPersistTaps="handled"
              contentContainerClassName="gap-3.5 px-0.5 pb-2"
            >
              <ApiFeedback error={sheetError} />

              <View className="flex-row items-center gap-2">
                <View className="h-10 flex-1 flex-row items-center gap-2 rounded-xl border border-border/80 bg-background px-3">
                  <Icon as={Tag} size={15} className="text-muted-foreground" />
                  <Input
                    accessibilityLabel="Manual tag name"
                    placeholder="Enter new tag name..."
                    value={manualTagInput}
                    onChangeText={setManualTagInput}
                    returnKeyType="done"
                    onSubmitEditing={handleAddManualTag}
                    className="h-full flex-1 border-0 bg-transparent px-0 py-0 text-sm shadow-none sm:h-full"
                  />
                </View>
                <Button
                  variant="outline"
                  size="sm"
                  className="h-10 rounded-xl border-pastel-info-border bg-pastel-info px-3.5"
                  disabled={!manualTagInput.trim()}
                  onPress={handleAddManualTag}
                >
                  <Text className="text-sm font-semibold text-primary">
                    Add
                  </Text>
                </Button>
              </View>

              {draftTags.length > 0 ? (
                <View className="gap-1.5">
                  <Text className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Selected ({draftTags.length})
                  </Text>
                  <View className="flex-row flex-wrap gap-1.5">
                    {draftTags.map((tag) => (
                      <Pressable
                        key={tag.name}
                        accessibilityRole="button"
                        onPress={() => toggleDraftTag(tag)}
                        className="flex-row items-center gap-1.5 rounded-full border border-brand-navy bg-brand-navy px-3 py-1.5"
                      >
                        <Text className="text-xs font-semibold text-white">
                          {tag.name}
                        </Text>
                        <Icon as={X} size={12} className="text-white" />
                      </Pressable>
                    ))}
                  </View>
                </View>
              ) : null}

              {boardTags.length > 0 ? (
                <View className="gap-1.5">
                  <Text className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Board tags
                  </Text>
                  <View className="flex-row flex-wrap gap-1.5">
                    {boardTags
                      .filter(
                        (bt) =>
                          !draftTags.some(
                            (sel) =>
                              safeTagKey(sel.name) === safeTagKey(bt.name),
                          ),
                      )
                      .map((tag) => (
                        <Pressable
                          key={tag.id ?? tag.name}
                          accessibilityRole="button"
                          onPress={() => toggleDraftTag(tag)}
                          className="flex-row items-center gap-1.5 rounded-full border border-border/80 bg-card px-3 py-1.5 active:bg-secondary/60"
                        >
                          {tag.color ? (
                            <View
                              className="size-2 rounded-full"
                              style={{ backgroundColor: tag.color }}
                            />
                          ) : (
                            <Icon
                              as={Plus}
                              size={12}
                              className="text-primary"
                            />
                          )}
                          <Text className="text-xs font-semibold text-foreground">
                            {tag.name}
                          </Text>
                        </Pressable>
                      ))}
                  </View>
                </View>
              ) : null}
            </SheetScrollView>

            <View className="flex-row gap-2.5 border-t border-border/70 pt-3">
              <Button
                variant="outline"
                className="h-11 rounded-xl border-border/80 px-4"
                disabled={update.isPending}
                onPress={() => setSheet(null)}
              >
                <Text className="text-sm font-medium text-muted-foreground">
                  Cancel
                </Text>
              </Button>
              <Button
                variant="navy"
                className="h-11 flex-1 rounded-xl"
                disabled={update.isPending}
                onPress={() => void saveTags()}
              >
                <Text className="text-sm font-semibold text-white">
                  {update.isPending ? "Saving..." : "Save tags"}
                </Text>
              </Button>
            </View>
          </DialogContent>
        </Dialog>
      ) : null}

      {/* Bottom Sheet 2: Assignees */}
      {task ? (
        <Dialog
          open={sheet === "assignees"}
          onOpenChange={(open) => {
            if (!open) {
              setSheet(null);
              setAssigneeQuery("");
            }
          }}
        >
          <DialogContent variant="sheet" className="gap-3.5 px-5 pt-3">
            <View className="mx-auto h-1 w-10 rounded-full bg-border" />
            <DialogHeader className="border-b border-border/70 pb-3 pr-10 text-left">
              <DialogTitle className="text-base font-bold text-foreground">
                Assignees ({draftAssignees.length})
              </DialogTitle>
              <Text className="text-xs text-muted-foreground">
                Search and select board members for this card
              </Text>
            </DialogHeader>

            <ApiFeedback error={sheetError} />

            <View className="h-10 flex-row items-center gap-2 rounded-xl border border-border/80 bg-background px-3">
              <Icon as={Search} size={15} className="text-muted-foreground" />
              <Input
                accessibilityLabel="Search board members"
                placeholder="Search by name or email..."
                value={assigneeQuery}
                onChangeText={setAssigneeQuery}
                className="h-full flex-1 border-0 bg-transparent px-0 py-0 text-sm shadow-none sm:h-full"
              />
              {assigneeQuery.length > 0 ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Clear search"
                  hitSlop={8}
                  onPress={() => setAssigneeQuery("")}
                >
                  <Icon as={X} size={14} className="text-muted-foreground" />
                </Pressable>
              ) : null}
            </View>

            <SheetScrollView
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
              contentContainerClassName="gap-4 pb-2"
            >
              {(() => {
                const q = assigneeQuery.trim().toLowerCase();
                const filteredMembers = q
                  ? members.filter(
                      (m) =>
                        m.user.full_name.toLowerCase().includes(q) ||
                        (m.user.email ?? "").toLowerCase().includes(q),
                    )
                  : members;

                const selectedMembers = filteredMembers.filter((m) =>
                  draftAssignees.includes(m.id),
                );
                const availableMembers = filteredMembers.filter(
                  (m) => !draftAssignees.includes(m.id),
                );

                const renderMemberRow = (
                  member: (typeof members)[number],
                  selected: boolean,
                ) => {
                  const uri = resolveMediaUrl(member.user.image);
                  const isMe =
                    Boolean(me.data?.email) &&
                    member.user.email?.trim().toLowerCase() ===
                      me.data?.email?.trim().toLowerCase();

                  return (
                    <Pressable
                      key={member.id}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: selected }}
                      onPress={() => {
                        setSheetError(undefined);
                        setDraftAssignees((prev) =>
                          prev.includes(member.id)
                            ? prev.filter((id) => id !== member.id)
                            : [...prev, member.id],
                        );
                      }}
                      className={cn(
                        "flex-row items-center gap-3 rounded-2xl border px-3.5 py-2.5 active:opacity-80",
                        selected
                          ? "border-primary/40 bg-pastel-info/50"
                          : "border-border/80 bg-card",
                      )}
                    >
                      <Avatar alt={member.user.full_name} className="size-9">
                        {uri ? <AvatarImage source={{ uri }} /> : null}
                        <AvatarFallback className="bg-pastel-info">
                          <Text className="text-xs font-bold text-primary">
                            {initialsOf(member.user.full_name)}
                          </Text>
                        </AvatarFallback>
                      </Avatar>

                      <View className="min-w-0 flex-1">
                        <View className="flex-row items-center gap-1.5">
                          <Text
                            numberOfLines={1}
                            className="shrink text-sm font-semibold text-foreground"
                          >
                            {member.user.full_name}
                          </Text>
                          {isMe ? (
                            <View className="rounded-full bg-secondary px-2 py-0.5">
                              <Text className="text-micro font-medium text-muted-foreground">
                                You
                              </Text>
                            </View>
                          ) : null}
                        </View>
                        {member.user.email ? (
                          <Text
                            numberOfLines={1}
                            className="text-xs text-muted-foreground"
                          >
                            {member.user.email}
                          </Text>
                        ) : null}
                      </View>

                      <View
                        className={cn(
                          "size-6 items-center justify-center rounded-full border",
                          selected
                            ? "border-primary bg-primary"
                            : "border-border bg-background",
                        )}
                      >
                        {selected ? (
                          <Icon as={Check} size={14} className="text-white" />
                        ) : (
                          <Icon
                            as={Plus}
                            size={13}
                            className="text-muted-foreground"
                          />
                        )}
                      </View>
                    </Pressable>
                  );
                };

                if (members.length === 0) {
                  return (
                    <Text className="py-6 text-center text-sm text-muted-foreground">
                      Invite board members to assign tasks.
                    </Text>
                  );
                }

                if (filteredMembers.length === 0) {
                  return (
                    <Text className="py-6 text-center text-sm text-muted-foreground">
                      No members match &ldquo;{assigneeQuery}&rdquo;.
                    </Text>
                  );
                }

                return (
                  <>
                    {selectedMembers.length > 0 ? (
                      <View className="gap-2">
                        <Text className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                          Assigned ({selectedMembers.length})
                        </Text>
                        <View className="gap-2">
                          {selectedMembers.map((member) =>
                            renderMemberRow(member, true),
                          )}
                        </View>
                      </View>
                    ) : null}

                    {availableMembers.length > 0 ? (
                      <View className="gap-2">
                        <Text className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                          Add members ({availableMembers.length})
                        </Text>
                        <View className="gap-2">
                          {availableMembers.map((member) =>
                            renderMemberRow(member, false),
                          )}
                        </View>
                      </View>
                    ) : null}
                  </>
                );
              })()}
            </SheetScrollView>

            <View className="flex-row gap-2.5 border-t border-border/70 pt-3">
              <Button
                variant="outline"
                className="h-11 rounded-xl border-border/80 px-4"
                disabled={update.isPending}
                onPress={() => {
                  setSheet(null);
                  setAssigneeQuery("");
                }}
              >
                <Text className="text-sm font-medium text-muted-foreground">
                  Cancel
                </Text>
              </Button>
              <Button
                variant="navy"
                className="h-11 flex-1 rounded-xl"
                disabled={update.isPending}
                onPress={handleSaveAssignees}
              >
                <Text className="text-sm font-semibold text-white">
                  {update.isPending ? "Saving..." : "Save assignees"}
                </Text>
              </Button>
            </View>
          </DialogContent>
        </Dialog>
      ) : null}

            {/* Bottom Sheet 3: Schedule */}
      {task ? (
        <Dialog
          open={sheet === "schedule"}
          onOpenChange={(open) => {
            if (!open) setSheet(null);
          }}
        >
          <DialogContent variant="sheet" className="gap-3.5 px-5 pt-3">
            <View className="mx-auto h-1 w-10 rounded-full bg-border" />
            <DialogHeader className="border-b border-border/70 pb-3 pr-10 text-left">
              <DialogTitle className="text-base font-bold text-foreground">
                Schedule
              </DialogTitle>
              <Text className="text-xs text-muted-foreground">
                Pick a quick due date or choose custom start and due dates
              </Text>
            </DialogHeader>
            <ApiFeedback error={sheetError} />

            <View className="flex-row flex-wrap items-center gap-1.5">
              {(
                [
                  { label: "Due today", days: 0 },
                  { label: "Tomorrow", days: 1 },
                  { label: "Next week", days: 7 },
                ] as const
              ).map((preset) => {
                const targetIso = isoOffsetDays(preset.days);
                const active = draftDue === targetIso;
                return (
                  <Pressable
                    key={preset.label}
                    accessibilityRole="button"
                    onPress={() => {
                      setDraftDue(targetIso);
                      if (!draftStart) setDraftStart(isoOffsetDays(0));
                    }}
                    className={cn(
                      "flex-row items-center gap-1 rounded-full border px-3 py-1.5",
                      active
                        ? "border-brand-navy bg-brand-navy"
                        : "border-border/80 bg-secondary/40",
                    )}
                  >
                    <Icon
                      as={Sparkles}
                      size={12}
                      className={active ? "text-white" : "text-primary"}
                    />
                    <Text
                      className={cn(
                        "text-xs font-semibold",
                        active ? "text-white" : "text-foreground",
                      )}
                    >
                      {preset.label}
                    </Text>
                  </Pressable>
                );
              })}
              {draftStart || draftDue ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    setDraftStart("");
                    setDraftDue("");
                  }}
                  className="px-2 py-1"
                >
                  <Text className="text-xs font-semibold text-destructive">
                    Clear
                  </Text>
                </Pressable>
              ) : null}
            </View>

            <View className="flex-row gap-2.5">
              <View className="min-w-0 flex-1 gap-1.5">
                <Text className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Start date
                </Text>
                <DateTimePickerField
                  compact
                  label="Start date"
                  placeholder="Start date"
                  accessibilityLabel="Start date"
                  value={draftStart}
                  onChange={setDraftStart}
                  maxDate={draftDue || undefined}
                  rangeStart={draftStart}
                  rangeEnd={draftDue}
                />
              </View>
              <View className="min-w-0 flex-1 gap-1.5">
                <Text className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Due date
                </Text>
                <DateTimePickerField
                  compact
                  label="Due date"
                  placeholder="Due date"
                  accessibilityLabel="Due date"
                  value={draftDue}
                  onChange={setDraftDue}
                  minDate={draftStart || undefined}
                  rangeStart={draftStart}
                  rangeEnd={draftDue}
                  isDue
                />
              </View>
            </View>

            <View className="flex-row gap-2.5 border-t border-border/70 pt-3">
              <Button
                variant="outline"
                className="h-11 rounded-xl border-border/80 px-4"
                disabled={update.isPending}
                onPress={() => setSheet(null)}
              >
                <Text className="text-sm font-medium text-muted-foreground">
                  Cancel
                </Text>
              </Button>
              <Button
                variant="navy"
                className="h-11 flex-1 rounded-xl"
                disabled={update.isPending}
                onPress={handleSaveSchedule}
              >
                <Text className="text-sm font-semibold text-white">
                  {update.isPending ? "Saving..." : "Save dates"}
                </Text>
              </Button>
            </View>
          </DialogContent>
        </Dialog>
      ) : null}

      {/* Bottom Sheet 4: Card Activity */}
      {task ? (
        <Dialog
          open={sheet === "activity"}
          onOpenChange={(open) => {
            if (!open) setSheet(null);
          }}
        >
          <DialogContent variant="sheet" className="gap-3 px-5 pb-5 pt-3">
            <View className="mx-auto h-1 w-10 rounded-full bg-border" />
            <DialogHeader className="border-b border-border/70 pb-3 pr-10 text-left">
              <DialogTitle className="text-base font-bold text-foreground">
                Card activity
              </DialogTitle>
              <Text
                numberOfLines={1}
                className="text-xs text-muted-foreground"
              >
                {board.data?.name ?? "Board"} / #{task.id}
              </Text>
            </DialogHeader>

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerClassName="flex-row items-center gap-1.5"
            >
              {(
                [
                  { key: "all", label: "All" },
                  { key: "status", label: "Moves" },
                  { key: "comments", label: "Comments" },
                  { key: "edits", label: "Edits" },
                ] as const
              ).map((entry) => {
                const active = activityFilter === entry.key;
                return (
                  <Pressable
                    key={entry.key}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    onPress={() => setActivityFilter(entry.key)}
                    className={cn(
                      "rounded-full border px-3 py-1",
                      active
                        ? "border-brand-navy bg-brand-navy"
                        : "border-border/80 bg-secondary/40",
                    )}
                  >
                    <Text
                      className={cn(
                        "text-xs font-semibold",
                        active ? "text-white" : "text-foreground",
                      )}
                    >
                      {entry.label}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            <SheetScrollView
              nestedScrollEnabled
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
              contentContainerClassName="gap-3 py-1"
              {...activityInfinite.scrollViewProps}
            >
              <View onStartShouldSetResponder={() => true} className="gap-3">
                <ApiFeedback
                  loading={activity.isLoading}
                  skeletonVariant="compact"
                  error={activity.error}
                />
                <ActivityGroupList
                  items={filteredActivityItems}
                  showEmpty={!activity.isLoading && !activity.isError}
                />
                <LoadMore {...activity} />
              </View>
            </SheetScrollView>
          </DialogContent>
        </Dialog>
      ) : null}

      {/* Bottom Sheet 5: Header More Actions */}
      {task ? (
        <Dialog
          open={sheet === "more"}
          onOpenChange={(open) => {
            if (!open) setSheet(null);
          }}
        >
          <DialogContent variant="sheet" className="gap-3 px-5 pt-3">
            <View className="mx-auto h-1 w-10 rounded-full bg-border" />
            <DialogHeader className="border-b border-border/70 pb-3 pr-10 text-left">
              <DialogTitle className="text-base font-bold text-foreground">
                Card actions
              </DialogTitle>
              <Text
                numberOfLines={1}
                className="text-xs text-muted-foreground"
              >
                {board.data?.name ?? "Board"} / #{task.id}
              </Text>
            </DialogHeader>
            <View className="divide-y divide-border/50 overflow-hidden rounded-2xl border border-border/80 bg-card">
              {canEdit ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    setSheet(null);
                    setTab("details");
                    startInlineHeroEdit();
                  }}
                  className="flex-row items-center gap-3 px-4 py-3.5 active:bg-secondary/50"
                >
                  <Icon as={PencilLine} size={18} className="text-primary" />
                  <Text className="text-sm font-medium text-foreground">
                    Edit title & description
                  </Text>
                </Pressable>
              ) : null}

              {canEdit ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    setSheet(null);
                    openTagsSheet();
                  }}
                  className="flex-row items-center gap-3 px-4 py-3.5 active:bg-secondary/50"
                >
                  <Icon as={Tag} size={18} className="text-primary" />
                  <Text className="text-sm font-medium text-foreground">
                    Manage tags
                  </Text>
                </Pressable>
              ) : null}

              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  setSheet(null);
                  void handleShare();
                }}
                className="flex-row items-center gap-3 px-4 py-3.5 active:bg-secondary/50"
              >
                <Icon as={Share2} size={18} className="text-foreground" />
                <Text className="text-sm font-medium text-foreground">
                  Share card
                </Text>
              </Pressable>

              {canEdit ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    setSheet(null);
                    setConfirmDeleteOpen(true);
                  }}
                  className="flex-row items-center gap-3 px-4 py-3.5 active:bg-destructive/10"
                >
                  <Icon as={Trash2} size={18} className="text-destructive" />
                  <Text className="text-sm font-medium text-destructive">
                    Delete card
                  </Text>
                </Pressable>
              ) : null}
            </View>
          </DialogContent>
        </Dialog>
      ) : null}

      {/* Confirm Delete Card */}
      {task ? (
        <ConfirmAlertDialog
          open={confirmDeleteOpen}
          onOpenChange={setConfirmDeleteOpen}
          title="Delete card?"
          description="This card and all of its subtasks will be permanently removed."
          confirmLabel="Delete"
          tone="destructive"
          pending={remove.isPending}
          error={remove.error}
          onConfirm={() => {
            void remove
              .mutateAsync({
                columnId: task.column,
                taskId: task.id,
              })
              .then(() => {
                setConfirmDeleteOpen(false);
                router.back();
              })
              .catch(() => {});
          }}
        />
      ) : null}
    </View>
  );
}

export {
  BoardTaskDetailScreen,
  BoardTaskDetailScreen as BoardTaskScreen,
  BoardTaskDetailScreen as TaskDetailScreen,
};
export default BoardTaskDetailScreen;
