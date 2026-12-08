import { useState } from "react";
import {
  Pressable,
  ScrollView,
  View,
  useWindowDimensions,
} from "react-native";
import {
  ArrowDown,
  ArrowUp,
  Check,
  Crown,
  Globe,
  Kanban,
  Lock,
  Palette,
  Plus,
  Search,
  UserPlus,
  Users,
  X,
} from "lucide-react-native";
import { ApiFeedback } from "@/components/ui/api-feedback";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
import {
  useCreateBoard,
  useUpdateBoard,
} from "@/lib/api/hooks/use-boards-blockers";
import type {
  Board,
  BoardColumnCategory,
  BoardInput,
  BoardVisibility,
} from "@/lib/api/types";
import { cn } from "@/lib/utils";
import {
  BOARD_CATEGORIES,
  BOARD_COLORS,
  DEFAULT_BOARD_COLUMNS,
} from "./permissions";
import { useBoardPeople } from "./queries";
import {
  BOARD_DESCRIPTION_INLINE_EDIT_LIMIT,
  boardDescriptionPreview,
} from "./board-description";
import { BoardAvatars } from "./board-ui";

type ColumnDraft = NonNullable<BoardInput["columns"]>[number];

export function BoardForm({
  unitId,
  board,
  onClose,
  onCreated,
}: {
  unitId: number;
  board?: Board;
  onClose: () => void;
  onCreated?: (board: Board) => void;
}) {
  const { height } = useWindowDimensions();
  const create = useCreateBoard(unitId);
  const update = useUpdateBoard(unitId, board?.id ?? 0);
  const people = useBoardPeople(unitId);
  const [name, setName] = useState(board?.name ?? "");
  const [description, setDescription] = useState(board?.description ?? "");
  const [descriptionEdited, setDescriptionEdited] = useState(false);
  const keepLongDescription =
    !descriptionEdited &&
    description.length > BOARD_DESCRIPTION_INLINE_EDIT_LIMIT;
  const [visibility, setVisibility] = useState<BoardVisibility>(
    board?.visibility ?? "private",
  );
  const [columns, setColumns] = useState<ColumnDraft[]>(() =>
    board
      ? [...board.columns]
          .sort((a, b) => a.position - b.position)
          .map(({ id, name, color, category }) => ({
            id,
            name,
            color,
            category,
          }))
      : DEFAULT_BOARD_COLUMNS.map((column) => ({ ...column })),
  );
  const [expandedColumnIndex, setExpandedColumnIndex] = useState<number | null>(
    null,
  );
  const [members, setMembers] = useState<NonNullable<BoardInput["members"]>>(
    () =>
      (board?.members ?? []).flatMap((member) =>
        member.role === "owner"
          ? []
          : [{ user_id: member.user.id, role: member.role }],
      ),
  );
  const [peopleSearch, setPeopleSearch] = useState("");
  const [peopleFocused, setPeopleFocused] = useState(false);
  const [error, setError] = useState<unknown>();
  const pending = create.isPending || update.isPending;

  const trimmedPeopleSearch = peopleSearch.trim().toLowerCase();
  const availablePeople = (people.data ?? []).filter(
    (person) =>
      person.id !== board?.created_by?.id &&
      !members.some((m) => m.user_id === person.id) &&
      (!trimmedPeopleSearch ||
        `${person.full_name} ${person.email}`
          .toLowerCase()
          .includes(trimmedPeopleSearch)),
  );
  const showSuggestions =
    peopleFocused || trimmedPeopleSearch.length > 0;

  function invitePerson(personId: number) {
    setMembers((old) =>
      old.some((m) => m.user_id === personId)
        ? old
        : [...old, { user_id: personId, role: "editor" }],
    );
    setPeopleSearch("");
  }

  function changeColumn(index: number, changes: Partial<ColumnDraft>) {
    setColumns((old) =>
      old.map((column, i) =>
        i === index ? { ...column, ...changes } : column,
      ),
    );
  }
  function reorder(index: number, direction: number) {
    const nextIndex = index + direction;
    setColumns((old) => {
      const next = [...old];
      [next[index], next[nextIndex]] = [next[nextIndex], next[index]];
      return next;
    });
    setExpandedColumnIndex((current) => {
      if (current === index) return nextIndex;
      if (current === nextIndex) return index;
      return current;
    });
  }
  async function save() {
    if (!name.trim()) {
      setError(new Error("Enter a board name."));
      return;
    }
    if (!columns.length || columns.some((column) => !column.name.trim())) {
      setError(
        new Error("Give every column a name and keep at least one column."),
      );
      return;
    }
    setError(undefined);
    const input: BoardInput = {
      name: name.trim(),
      description:
        board && !descriptionEdited ? board.description : description.trim(),
      visibility,
      members,
      columns: columns.map((column) => ({
        ...column,
        name: column.name.trim(),
      })),
    };
    try {
      const saved = board
        ? await update.mutateAsync(input)
        : await create.mutateAsync(input);
      onClose();
      if (!board) onCreated?.(saved);
    } catch (err) {
      setError(err);
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !pending) onClose();
      }}
    >
      <DialogContent
        variant="sheet"
        className="gap-0 px-5 pb-5 pt-2.5"
      >
        <View className="mx-auto mb-3 h-1 w-10 rounded-full bg-border" />
        <DialogHeader className="border-b border-border/70 pb-3.5 pr-10 text-left">
          <View className="flex-row items-center gap-3">
            <View className="size-10 items-center justify-center rounded-2xl bg-brand-navy">
              <Icon as={Kanban} size={18} className="text-white" />
            </View>
            <View className="flex-1 gap-0.5">
              <DialogTitle className="text-lg font-bold tracking-tight text-foreground">
                {board ? "Board settings" : "Create board"}
              </DialogTitle>
              <Text className="text-xs text-muted-foreground">
                {board
                  ? "Update details, workflow stages, and team access"
                  : "Set up a clean workspace for your team tasks"}
              </Text>
            </View>
          </View>
        </DialogHeader>

        <ScrollView
          style={{
            flexShrink: 1,
            maxHeight: Math.max(240, height * 0.56),
          }}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="always"
          contentContainerClassName="gap-3 py-3"
        >
          {/* Details card */}
          <View className="gap-3 rounded-2xl border border-border/70 bg-card p-3.5">
            <Text className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              Board details
            </Text>
            <Input
              accessibilityLabel="Board name"
              placeholder="Board name (e.g. Product launch)"
              value={name}
              onChangeText={setName}
              maxLength={255}
              className="h-11 rounded-xl border-border/80 bg-background font-medium"
            />
            {keepLongDescription ? (
              <View className="gap-2 rounded-xl border border-border/70 bg-secondary/45 p-3">
                <Text
                  numberOfLines={2}
                  className="text-sm text-muted-foreground"
                >
                  {boardDescriptionPreview(description)}
                </Text>
                <Text className="text-xs leading-5 text-muted-foreground">
                  This description is too large to edit on mobile. Saving other
                  settings will keep the original description.
                </Text>
                <Button
                  variant="outline"
                  size="sm"
                  className="self-start rounded-lg"
                  onPress={() => {
                    setDescription("");
                    setDescriptionEdited(true);
                  }}
                >
                  <Text className="text-xs font-semibold">
                    Replace description
                  </Text>
                </Button>
              </View>
            ) : (
              <Input
                accessibilityLabel="Board description"
                placeholder="Short description (optional)"
                value={description}
                onChangeText={(value) => {
                  setDescription(value);
                  setDescriptionEdited(true);
                }}
                multiline
                maxLength={BOARD_DESCRIPTION_INLINE_EDIT_LIMIT}
                className="min-h-16 rounded-xl border-border/80 bg-background py-2.5"
              />
            )}
          </View>

          {/* Visibility card */}
          <View className="gap-2.5 rounded-2xl border border-border/70 bg-card p-3.5">
            <Text className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              Visibility
            </Text>
            <View className="flex-row gap-2">
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ selected: visibility === "private" }}
                onPress={() => setVisibility("private")}
                className={cn(
                  "flex-1 flex-row items-center justify-center gap-2 rounded-xl border px-3 py-2.5",
                  visibility === "private"
                    ? "border-planning/40 bg-pastel-planning"
                    : "border-border/80 bg-secondary/40",
                )}
              >
                <Icon
                  as={Lock}
                  size={15}
                  className={
                    visibility === "private"
                      ? "text-planning"
                      : "text-muted-foreground"
                  }
                />
                <Text
                  className={cn(
                    "text-xs font-semibold",
                    visibility === "private"
                      ? "text-planning"
                      : "text-foreground",
                  )}
                >
                  Private
                </Text>
              </Pressable>

              <Pressable
                accessibilityRole="button"
                accessibilityState={{ selected: visibility === "sbu" }}
                onPress={() => setVisibility("sbu")}
                className={cn(
                  "flex-1 flex-row items-center justify-center gap-2 rounded-xl border px-3 py-2.5",
                  visibility === "sbu"
                    ? "border-pastel-info-border bg-pastel-info"
                    : "border-border/80 bg-secondary/40",
                )}
              >
                <Icon
                  as={Globe}
                  size={15}
                  className={
                    visibility === "sbu"
                      ? "text-brand-primary"
                      : "text-muted-foreground"
                  }
                />
                <Text
                  numberOfLines={1}
                  className={cn(
                    "text-xs font-semibold",
                    visibility === "sbu"
                      ? "text-brand-primary"
                      : "text-foreground",
                  )}
                >
                  Public within SBU
                </Text>
              </Pressable>
            </View>
            <Text className="text-xs text-muted-foreground">
              {visibility === "private"
                ? "Only the owner and invited members can access this board."
                : "SBU members can view. Editing requires a board role."}
            </Text>
          </View>

          {/* Workflow columns card */}
          <View className="overflow-hidden rounded-2xl border border-border/70 bg-card">
            <View className="flex-row items-center justify-between border-b border-border/60 bg-secondary/45 px-3.5 py-2.5">
              <View className="flex-row items-center gap-2">
                <Text className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  Workflow columns
                </Text>
                <View className="rounded-full bg-background px-2 py-0.5">
                  <Text className="text-xs font-semibold text-muted-foreground">
                    {columns.length}
                  </Text>
                </View>
              </View>
              <Button
                variant="ghost"
                size="sm"
                className="h-7 rounded-lg bg-pastel-info px-2.5"
                onPress={() => {
                  const nextIndex = columns.length;
                  setColumns((old) => [
                    ...old,
                    { name: "", category: 4, color: "#8b5cf6" },
                  ]);
                  setExpandedColumnIndex(nextIndex);
                }}
              >
                <Icon as={Plus} size={13} className="text-brand-primary" />
                <Text className="text-xs font-semibold text-brand-primary">
                  Add column
                </Text>
              </Button>
            </View>

            {columns.map((column, index) => {
              const isExpanded = expandedColumnIndex === index;
              return (
                <View
                  key={column.id ?? `new-${index}`}
                  className={cn(
                    "px-3 py-2.5",
                    index > 0 && "border-t border-border/60",
                    isExpanded && "bg-secondary/25",
                  )}
                >
                  <View className="flex-row items-center gap-2">
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Customize ${column.name || `column ${index + 1}`}`}
                      onPress={() =>
                        setExpandedColumnIndex(isExpanded ? null : index)
                      }
                      className={cn(
                        "size-7 items-center justify-center rounded-full border",
                        isExpanded
                          ? "border-brand-navy bg-background"
                          : "border-border/70 bg-secondary/40",
                      )}
                    >
                      <View
                        style={{ backgroundColor: column.color }}
                        className="size-4 rounded-full"
                      />
                    </Pressable>

                    <Input
                      accessibilityLabel={`Column ${index + 1} name`}
                      placeholder="Column name"
                      value={column.name}
                      onChangeText={(value) =>
                        changeColumn(index, { name: value })
                      }
                      className="h-9 flex-1 rounded-xl border-border/70 bg-background px-2.5 text-sm font-medium"
                    />

                    <Pressable
                      accessibilityRole="button"
                      onPress={() =>
                        setExpandedColumnIndex(isExpanded ? null : index)
                      }
                      className={cn(
                        "flex-row items-center gap-1 rounded-lg border px-2 py-1.5",
                        isExpanded
                          ? "border-brand-navy bg-brand-navy"
                          : "border-border/70 bg-secondary/50",
                      )}
                    >
                      <Icon
                        as={Palette}
                        size={12}
                        className={
                          isExpanded ? "text-white" : "text-muted-foreground"
                        }
                      />
                    </Pressable>

                    <View className="flex-row items-center">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-7 rounded-lg"
                        accessibilityLabel={`Move ${column.name} left`}
                        disabled={index === 0}
                        onPress={() => reorder(index, -1)}
                      >
                        <Icon
                          as={ArrowUp}
                          size={14}
                          className="text-muted-foreground"
                        />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-7 rounded-lg"
                        accessibilityLabel={`Move ${column.name} right`}
                        disabled={index === columns.length - 1}
                        onPress={() => reorder(index, 1)}
                      >
                        <Icon
                          as={ArrowDown}
                          size={14}
                          className="text-muted-foreground"
                        />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-7 rounded-lg"
                        accessibilityLabel={`Remove ${column.name}`}
                        disabled={columns.length === 1}
                        onPress={() => {
                          setColumns((old) =>
                            old.filter((_, i) => i !== index),
                          );
                          setExpandedColumnIndex((current) =>
                            current === index
                              ? null
                              : current !== null && current > index
                                ? current - 1
                                : current,
                          );
                        }}
                      >
                        <Icon as={X} size={14} className="text-destructive" />
                      </Button>
                    </View>
                  </View>

                  {isExpanded ? (
                    <View className="mt-2.5 gap-2.5 rounded-xl border border-border/70 bg-background p-2.5">
                      <View className="flex-row items-center justify-between gap-2">
                        <Text className="text-xs font-semibold text-muted-foreground">
                          Stage type
                        </Text>
                        <Select
                          value={{
                            value: String(column.category),
                            label: BOARD_CATEGORIES[column.category],
                          }}
                          onValueChange={(option) => {
                            if (option)
                              changeColumn(index, {
                                category: Number(
                                  option.value,
                                ) as BoardColumnCategory,
                              });
                          }}
                        >
                          <SelectTrigger
                            accessibilityLabel={`Column ${index + 1} category`}
                            className="h-9 min-w-36 rounded-lg border-border/80 bg-secondary/35 py-0 shadow-none"
                          >
                            <SelectValue placeholder="Category" />
                          </SelectTrigger>
                          <SelectContent>
                            {BOARD_CATEGORIES.map((label, i) => (
                              <SelectItem
                                key={label}
                                value={String(i)}
                                label={label}
                              />
                            ))}
                          </SelectContent>
                        </Select>
                      </View>

                      <View className="flex-row items-center justify-between">
                        {BOARD_COLORS.map((color) => {
                          const selected = column.color === color;
                          return (
                            <Pressable
                              key={color}
                              accessibilityRole="button"
                              accessibilityLabel={`${column.name} color ${color}`}
                              accessibilityState={{ selected }}
                              onPress={() => changeColumn(index, { color })}
                              style={{ backgroundColor: color }}
                              className="size-7 items-center justify-center rounded-full"
                            >
                              {selected ? (
                                <Icon
                                  as={Check}
                                  size={14}
                                  className="text-white"
                                />
                              ) : null}
                            </Pressable>
                          );
                        })}
                      </View>
                    </View>
                  ) : null}
                </View>
              );
            })}

            {board ? (
              <View className="border-t border-border/60 bg-secondary/30 px-3.5 py-2">
                <Text className="text-xs text-muted-foreground">
                  Removing a column moves its tasks. Changes apply when saved.
                </Text>
              </View>
            ) : null}
          </View>

          {/* Members & access card */}
          <View className="gap-3 rounded-2xl border border-border/70 bg-card p-3.5">
            <View className="flex-row items-center justify-between">
              <View className="flex-row items-center gap-1.5">
                <Icon as={Users} size={14} className="text-brand-primary" />
                <Text className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  Members & access
                </Text>
              </View>
              {members.length > 0 ? (
                <View className="rounded-full bg-pastel-info px-2 py-0.5">
                  <Text className="text-xs font-semibold text-brand-primary">
                    {members.length} invited
                  </Text>
                </View>
              ) : null}
            </View>

            {/* Live-suggest invite search */}
            <View className="gap-2">
              <View
                className={cn(
                  "flex-row items-center rounded-xl border bg-background px-3",
                  peopleFocused
                    ? "border-brand-primary"
                    : "border-border/80",
                )}
              >
                <Icon
                  as={Search}
                  size={15}
                  className={
                    peopleFocused
                      ? "text-brand-primary"
                      : "text-muted-foreground"
                  }
                />
                <Input
                  accessibilityLabel="Search people to invite"
                  placeholder="Type a name or email to invite..."
                  value={peopleSearch}
                  onFocus={() => setPeopleFocused(true)}
                  onChangeText={(value) => {
                    setPeopleSearch(value);
                    if (!peopleFocused) setPeopleFocused(true);
                  }}
                  className="h-11 flex-1 border-0 bg-transparent px-2 shadow-none"
                />
                {peopleSearch.length > 0 ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Clear member search"
                    onPress={() => setPeopleSearch("")}
                    className="size-6 items-center justify-center rounded-full bg-secondary"
                  >
                    <Icon as={X} size={12} className="text-muted-foreground" />
                  </Pressable>
                ) : null}
              </View>

              {showSuggestions ? (
                <View className="overflow-hidden rounded-2xl border border-border/80 bg-background">
                  <View className="flex-row items-center justify-between border-b border-border/60 bg-secondary/45 px-3 py-2">
                    <Text className="text-xs font-semibold text-muted-foreground">
                      {trimmedPeopleSearch
                        ? `Matches (${availablePeople.length})`
                        : `Suggested people (${availablePeople.length})`}
                    </Text>
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => {
                        setPeopleFocused(false);
                        setPeopleSearch("");
                      }}
                    >
                      <Text className="text-xs font-semibold text-brand-primary">
                        Done
                      </Text>
                    </Pressable>
                  </View>

                  {people.isLoading ? (
                    <View className="px-3.5 py-3">
                      <Text className="text-xs text-muted-foreground">
                        Loading team directory...
                      </Text>
                    </View>
                  ) : availablePeople.length === 0 ? (
                    <View className="px-3.5 py-3">
                      <Text className="text-xs text-muted-foreground">
                        {trimmedPeopleSearch
                          ? `No people found for "${peopleSearch.trim()}"`
                          : "Everyone available is already added."}
                      </Text>
                    </View>
                  ) : (
                    <>
                      {availablePeople.slice(0, 6).map((person, index) => (
                        <Pressable
                          key={person.id}
                          accessibilityRole="button"
                          accessibilityLabel={`Invite ${person.full_name}`}
                          onPress={() => invitePerson(person.id)}
                          className={cn(
                            "flex-row items-center gap-2.5 px-3 py-2.5 active:bg-secondary/60",
                            index > 0 && "border-t border-border/60",
                          )}
                        >
                          <BoardAvatars people={[person]} />
                          <View className="min-w-0 flex-1 gap-0.5">
                            <Text
                              numberOfLines={1}
                              className="text-sm font-semibold text-foreground"
                            >
                              {person.full_name}
                            </Text>
                            {person.email ? (
                              <Text
                                numberOfLines={1}
                                className="text-xs text-muted-foreground"
                              >
                                {person.email}
                              </Text>
                            ) : null}
                          </View>
                          <View className="flex-row items-center gap-1 rounded-full border border-pastel-info-border bg-pastel-info px-2.5 py-1">
                            <Icon
                              as={UserPlus}
                              size={12}
                              className="text-brand-primary"
                            />
                            <Text className="text-xs font-semibold text-brand-primary">
                              Add
                            </Text>
                          </View>
                        </Pressable>
                      ))}
                      {availablePeople.length > 6 ? (
                        <View className="border-t border-border/60 bg-secondary/30 px-3 py-2">
                          <Text className="text-center text-xs text-muted-foreground">
                            +{availablePeople.length - 6} more — keep typing to
                            filter
                          </Text>
                        </View>
                      ) : null}
                    </>
                  )}
                </View>
              ) : null}
            </View>

            {board?.members.some((m) => m.role === "owner") ||
            members.length > 0 ? (
              <View className="overflow-hidden rounded-xl border border-border/60 bg-background">
                {board?.members
                  .filter((m) => m.role === "owner")
                  .map((m, idx) => (
                    <View
                      key={m.id}
                      className={cn(
                        "flex-row items-center gap-2.5 bg-pastel-warning/25 px-3 py-2",
                        idx > 0 && "border-t border-border/50",
                      )}
                    >
                      <BoardAvatars people={[m.user]} />
                      <View className="min-w-0 flex-1">
                        <Text
                          numberOfLines={1}
                          className="text-sm font-semibold text-foreground"
                        >
                          {m.user.full_name}
                        </Text>
                        {m.user.email ? (
                          <Text
                            numberOfLines={1}
                            className="text-xs text-muted-foreground"
                          >
                            {m.user.email}
                          </Text>
                        ) : null}
                      </View>
                      <View className="flex-row items-center gap-1 rounded-full bg-pastel-warning px-2.5 py-1">
                        <Icon as={Crown} size={11} className="text-warning" />
                        <Text className="text-xs font-semibold text-warning">
                          Owner
                        </Text>
                      </View>
                    </View>
                  ))}

                {members.map((member, index) => {
                  const person =
                    people.data?.find((p) => p.id === member.user_id) ??
                    board?.members.find((m) => m.user.id === member.user_id)
                      ?.user;
                  const roleTone =
                    member.role === "admin"
                      ? "border-pastel-info-border bg-pastel-info"
                      : member.role === "editor"
                        ? "border-success/30 bg-pastel-success"
                        : "border-border/80 bg-secondary/60";
                  const roleTextTone =
                    member.role === "admin"
                      ? "text-brand-primary"
                      : member.role === "editor"
                        ? "text-success"
                        : "text-muted-foreground";
                  const showTopBorder =
                    index > 0 ||
                    Boolean(board?.members.some((m) => m.role === "owner"));
                  return (
                    <View
                      key={member.user_id}
                      className={cn(
                        "flex-row items-center gap-2.5 px-3 py-2",
                        showTopBorder && "border-t border-border/50",
                      )}
                    >
                      {person ? <BoardAvatars people={[person]} /> : null}
                      <View className="min-w-0 flex-1">
                        <Text
                          numberOfLines={1}
                          className="text-sm font-semibold text-foreground"
                        >
                          {person?.full_name ?? "Member"}
                        </Text>
                        {person?.email ? (
                          <Text
                            numberOfLines={1}
                            className="text-xs text-muted-foreground"
                          >
                            {person.email}
                          </Text>
                        ) : null}
                      </View>
                      <Select
                        value={{
                          value: member.role,
                          label:
                            member.role.charAt(0).toUpperCase() +
                            member.role.slice(1),
                        }}
                        onValueChange={(option) => {
                          if (option)
                            setMembers((old) =>
                              old.map((m) =>
                                m.user_id === member.user_id
                                  ? {
                                      ...m,
                                      role: option.value as typeof member.role,
                                    }
                                  : m,
                              ),
                            );
                        }}
                      >
                        <SelectTrigger
                          className={cn(
                            "h-8 w-24 rounded-full px-2.5 py-0 shadow-none",
                            roleTone,
                          )}
                        >
                          <SelectValue
                            placeholder="Role"
                            className={cn(
                              "text-xs font-semibold",
                              roleTextTone,
                            )}
                          />
                        </SelectTrigger>
                        <SelectContent>
                          {(["admin", "editor", "viewer"] as const).map(
                            (role) => (
                              <SelectItem
                                key={role}
                                value={role}
                                label={
                                  role.charAt(0).toUpperCase() + role.slice(1)
                                }
                              />
                            ),
                          )}
                        </SelectContent>
                      </Select>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Remove member ${member.user_id}`}
                        onPress={() =>
                          setMembers((old) =>
                            old.filter((m) => m.user_id !== member.user_id),
                          )
                        }
                        className="size-7 items-center justify-center rounded-full active:bg-secondary"
                      >
                        <Icon
                          as={X}
                          size={14}
                          className="text-muted-foreground"
                        />
                      </Pressable>
                    </View>
                  );
                })}
              </View>
            ) : null}

            <ApiFeedback error={people.error} loading={false} />
          </View>

          <ApiFeedback error={error} />
        </ScrollView>

        <View className="flex-row gap-2.5 border-t border-border/70 pt-3">
          <Button
            variant="outline"
            disabled={pending}
            className="h-11 rounded-xl border-border/80 px-4"
            onPress={onClose}
          >
            <Text className="text-sm font-semibold text-muted-foreground">
              Cancel
            </Text>
          </Button>
          <Button
            variant="navy"
            disabled={pending}
            className="h-11 flex-1 rounded-xl"
            onPress={() => void save()}
          >
            <Icon as={board ? Check : Plus} size={16} className="text-white" />
            <Text className="text-sm font-semibold text-white">
              {pending ? "Saving..." : board ? "Save board" : "Create board"}
            </Text>
          </Button>
        </View>
      </DialogContent>
    </Dialog>
  );
}
