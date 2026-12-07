import { useState } from "react";
import { ScrollView, View } from "react-native";
import { ArrowDown, ArrowUp, Plus, X } from "lucide-react-native";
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
  const [members, setMembers] = useState<NonNullable<BoardInput["members"]>>(
    () =>
      (board?.members ?? []).flatMap((member) =>
        member.role === "owner"
          ? []
          : [{ user_id: member.user.id, role: member.role }],
      ),
  );
  const [peopleSearch, setPeopleSearch] = useState("");
  const [error, setError] = useState<unknown>();
  const pending = create.isPending || update.isPending;

  function changeColumn(index: number, changes: Partial<ColumnDraft>) {
    setColumns((old) =>
      old.map((column, i) =>
        i === index ? { ...column, ...changes } : column,
      ),
    );
  }
  function reorder(index: number, direction: number) {
    setColumns((old) => {
      const next = [...old];
      [next[index], next[index + direction]] = [
        next[index + direction],
        next[index],
      ];
      return next;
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
      <DialogContent className="max-h-[88%] rounded-3xl p-5">
        <DialogHeader>
          <DialogTitle>{board ? "Board settings" : "Create board"}</DialogTitle>
        </DialogHeader>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerClassName="gap-4 pb-4"
        >
          <View className="gap-2">
            <Text className="text-sm font-semibold">Board name</Text>
            <Input
              accessibilityLabel="Board name"
              placeholder="e.g. Product launch"
              value={name}
              onChangeText={setName}
              maxLength={255}
            />
            {keepLongDescription ? (
              <View className="gap-2 rounded-xl bg-muted/40 p-3">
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
                  onPress={() => {
                    setDescription("");
                    setDescriptionEdited(true);
                  }}
                >
                  <Text>Replace description</Text>
                </Button>
              </View>
            ) : (
              <Input
                accessibilityLabel="Board description"
                placeholder="What is this board for?"
                value={description}
                onChangeText={(value) => {
                  setDescription(value);
                  setDescriptionEdited(true);
                }}
                multiline
                maxLength={BOARD_DESCRIPTION_INLINE_EDIT_LIMIT}
                className="min-h-20"
              />
            )}
          </View>
          <View className="gap-2">
            <Text className="text-sm font-semibold">Visibility</Text>
            <View className="flex-row gap-2">
              {(["private", "sbu"] as const).map((value) => (
                <Button
                  key={value}
                  className="flex-1"
                  variant={visibility === value ? "secondary" : "outline"}
                  onPress={() => setVisibility(value)}
                >
                  <Text className="text-xs">
                    {value === "private" ? "Private" : "Public within SBU"}
                  </Text>
                </Button>
              ))}
            </View>
            <Text className="text-xs text-muted-foreground">
              {visibility === "private"
                ? "Only the owner and invited members can access this board."
                : "SBU members can view. Editing requires a board role."}
            </Text>
          </View>
          <View className="gap-3">
            <Text className="text-sm font-semibold">Workflow columns</Text>
            {columns.map((column, index) => (
              <View
                key={column.id ?? `new-${index}`}
                className="gap-2 rounded-2xl border border-border bg-muted/30 p-3"
              >
                <View className="flex-row items-center gap-1">
                  <Input
                    accessibilityLabel={`Column ${index + 1} name`}
                    value={column.name}
                    onChangeText={(name) => changeColumn(index, { name })}
                    className="flex-1"
                  />
                  <Button
                    variant="ghost"
                    size="icon"
                    accessibilityLabel={`Move ${column.name} left`}
                    disabled={index === 0}
                    onPress={() => reorder(index, -1)}
                  >
                    <Icon as={ArrowUp} size={16} />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    accessibilityLabel={`Move ${column.name} right`}
                    disabled={index === columns.length - 1}
                    onPress={() => reorder(index, 1)}
                  >
                    <Icon as={ArrowDown} size={16} />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    accessibilityLabel={`Remove ${column.name}`}
                    disabled={columns.length === 1}
                    onPress={() =>
                      setColumns((old) => old.filter((_, i) => i !== index))
                    }
                  >
                    <Icon as={X} size={16} className="text-destructive" />
                  </Button>
                </View>
                <Select
                  value={{
                    value: String(column.category),
                    label: BOARD_CATEGORIES[column.category],
                  }}
                  onValueChange={(option) => {
                    if (option)
                      changeColumn(index, {
                        category: Number(option.value) as BoardColumnCategory,
                      });
                  }}
                >
                  <SelectTrigger
                    accessibilityLabel={`Column ${index + 1} category`}
                  >
                    <SelectValue placeholder="Category" />
                  </SelectTrigger>
                  <SelectContent>
                    {BOARD_CATEGORIES.map((label, i) => (
                      <SelectItem key={label} value={String(i)} label={label} />
                    ))}
                  </SelectContent>
                </Select>
                <View className="flex-row flex-wrap gap-1">
                  {BOARD_COLORS.map((color) => (
                    <Button
                      key={color}
                      variant="ghost"
                      size="icon"
                      className="size-9"
                      accessibilityLabel={`${column.name} color ${color}`}
                      accessibilityState={{ selected: column.color === color }}
                      onPress={() => changeColumn(index, { color })}
                    >
                      <View
                        style={{
                          backgroundColor: color,
                          borderWidth: column.color === color ? 3 : 0,
                          borderColor: "#0f172a",
                        }}
                        className="size-6 rounded-full"
                      />
                    </Button>
                  ))}
                </View>
              </View>
            ))}
            <Button
              variant="outline"
              onPress={() =>
                setColumns((old) => [
                  ...old,
                  { name: "", category: 4, color: "#8b5cf6" },
                ])
              }
            >
              <Icon as={Plus} size={16} />
              <Text>Add column</Text>
            </Button>
            {board ? (
              <Text className="text-xs text-muted-foreground">
                Removing a column also changes where its tasks live. Changes
                apply when you save.
              </Text>
            ) : null}
          </View>
          <View className="gap-3">
            <Text className="text-sm font-semibold">Members & access</Text>
            {board?.members
              .filter((m) => m.role === "owner")
              .map((m) => (
                <Text key={m.id} className="text-xs text-muted-foreground">
                  {m.user.full_name} · Owner
                </Text>
              ))}
            {members.map((member) => (
              <View
                key={member.user_id}
                className="gap-2 rounded-xl border border-border p-3"
              >
                <Text className="text-sm font-medium">
                  {people.data?.find((p) => p.id === member.user_id)
                    ?.full_name ??
                    board?.members.find((m) => m.user.id === member.user_id)
                      ?.user.full_name ??
                    "Member"}
                </Text>
                <View className="flex-row items-center gap-2">
                  <Select
                    value={{ value: member.role, label: member.role }}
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
                    <SelectTrigger className="flex-1">
                      <SelectValue placeholder="Role" />
                    </SelectTrigger>
                    <SelectContent>
                      {["admin", "editor", "viewer"].map((role) => (
                        <SelectItem key={role} value={role} label={role} />
                      ))}
                    </SelectContent>
                  </Select>
                  <Button
                    variant="ghost"
                    size="icon"
                    accessibilityLabel={`Remove member ${member.user_id}`}
                    onPress={() =>
                      setMembers((old) =>
                        old.filter((m) => m.user_id !== member.user_id),
                      )
                    }
                  >
                    <Icon as={X} size={16} />
                  </Button>
                </View>
              </View>
            ))}
            <Input
              accessibilityLabel="Search people to invite"
              placeholder="Search people by name or email"
              value={peopleSearch}
              onChangeText={setPeopleSearch}
            />
            <Select
              value={undefined}
              onValueChange={(option) => {
                if (option)
                  setMembers((old) =>
                    old.some((m) => m.user_id === Number(option.value))
                      ? old
                      : [
                          ...old,
                          { user_id: Number(option.value), role: "editor" },
                        ],
                  );
              }}
            >
              <SelectTrigger accessibilityLabel="Invite board member">
                <SelectValue placeholder="Invite a member" />
              </SelectTrigger>
              <SelectContent>
                {people.data
                  ?.filter(
                    (person) =>
                      person.id !== board?.created_by?.id &&
                      !members.some((m) => m.user_id === person.id) &&
                      `${person.full_name} ${person.email}`
                        .toLowerCase()
                        .includes(peopleSearch.trim().toLowerCase()),
                  )
                  .map((person) => (
                    <SelectItem
                      key={person.id}
                      value={String(person.id)}
                      label={person.full_name}
                    />
                  ))}
              </SelectContent>
            </Select>
            <ApiFeedback error={people.error} loading={people.isLoading} />
          </View>
          <ApiFeedback error={error} />
          <Button variant="navy" disabled={pending} onPress={() => void save()}>
            <Text>
              {pending ? "Saving..." : board ? "Save board" : "Create board"}
            </Text>
          </Button>
        </ScrollView>
      </DialogContent>
    </Dialog>
  );
}
