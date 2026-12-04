import { useQuery } from "@tanstack/react-query";
import { requestAll } from "@/lib/api/pages";
import { useState } from "react";
import { ScrollView, View } from "react-native";
import { ApiFeedback } from "@/components/ui/api-feedback";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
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
  useUpdateBoard,
  useUpdateBoardColumn,
} from "@/lib/api/hooks/use-boards-blockers";
import type {
  Board,
  BoardColumn,
  BoardColumnCategory,
  BoardVisibility,
} from "@/lib/api/types";

export function BoardSettings({
  unitId,
  board,
  columns,
}: {
  unitId: number;
  board: Board;
  columns: BoardColumn[];
}) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(board.name);
  const [description, setDescription] = useState(board.description);
  const [visibility, setVisibility] = useState<BoardVisibility>(
    board.visibility,
  );
  const update = useUpdateBoard(unitId, board.id);
  const columnUpdate = useUpdateBoardColumn(unitId, board.id);
  const [column, setColumn] = useState<BoardColumn>();
  const [columnName, setColumnName] = useState("");
  const [category, setCategory] = useState<BoardColumnCategory>(0);
  const [error, setError] = useState<unknown>();
  const people = useQuery({ queryKey: ["board-people", unitId], queryFn: ({ signal }) => requestAll<{ id: number; full_name: string }>({ method: "GET", path: "/pms/{unitId}/members/" }, { path: { unitId }, signal }), enabled: open });
  const [invites, setInvites] = useState((board.members ?? []).filter((m) => m.role !== "owner").map((m) => ({ user_id: m.user.id, role: m.role as "admin" | "editor" | "viewer" })));

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="ghost">
          <Text className="text-white">Settings</Text>
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[85%] rounded-2xl">
        <DialogHeader>
          <DialogTitle>Board settings</DialogTitle>
        </DialogHeader>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerClassName="gap-3"
        >
          <Input
            accessibilityLabel="Board name"
            value={name}
            onChangeText={setName}
          />
          <Input
            accessibilityLabel="Board description"
            value={description}
            onChangeText={setDescription}
            multiline
          />
          <Select
            value={{
              value: visibility,
              label: visibility === "private" ? "Private" : "Public within SBU",
            }}
            onValueChange={(option) => {
              if (option) setVisibility(option.value as BoardVisibility);
            }}
          >
            <SelectTrigger>
              <SelectValue placeholder="Select" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="private" label="Private" />
              <SelectItem value="sbu" label="Public within SBU" />
            </SelectContent>
          </Select>
          <Button
            disabled={update.isPending}
            onPress={() => {
              if (!name.trim()) {
                setError(new Error("Enter a board name."));
                return;
              }
              setError(undefined);
              update.mutate({ name: name.trim(), description, visibility });
            }}
          >
            <Text>Save board</Text>
          </Button>
          <Text className="font-semibold">Board members</Text>
          <ApiFeedback error={people.error} loading={people.isLoading} />
          {invites.map((invite) => <View key={invite.user_id} className="gap-2 rounded-xl border border-border p-2"><Text className="text-sm">{people.data?.find((p) => p.id === invite.user_id)?.full_name ?? board.members?.find((m) => m.user.id === invite.user_id)?.user.full_name ?? "Member"}</Text><Select value={{ value: invite.role, label: invite.role }} onValueChange={(option) => { if (option) setInvites((old) => old.map((m) => m.user_id === invite.user_id ? { ...m, role: option.value as "admin" | "editor" | "viewer" } : m)); }}><SelectTrigger><SelectValue placeholder="Role" /></SelectTrigger><SelectContent>{["admin", "editor", "viewer"].map((role) => <SelectItem key={role} value={role} label={role} />)}</SelectContent></Select><Button variant="outline" size="sm" onPress={() => setInvites((old) => old.filter((m) => m.user_id !== invite.user_id))}><Text>Remove member</Text></Button></View>)}
          <Select onValueChange={(option) => { if (option) setInvites((old) => [...old, { user_id: Number(option.value), role: "editor" }]); }}><SelectTrigger><SelectValue placeholder="Invite a unit member" /></SelectTrigger><SelectContent>{people.data?.filter((p) => p.id !== board.created_by?.id && !invites.some((m) => m.user_id === p.id)).map((person) => <SelectItem key={person.id} value={String(person.id)} label={person.full_name} />)}</SelectContent></Select>
          <Button variant="outline" disabled={update.isPending} onPress={() => update.mutate({ members: invites })}><Text>Save members</Text></Button>
          <Text className="font-semibold">Edit column</Text>
          <Select
            value={
              column
                ? { value: String(column.id), label: column.name }
                : undefined
            }
            onValueChange={(option) => {
              const picked = columns.find(
                (c) => String(c.id) === option?.value,
              );
              setColumn(picked);
              setColumnName(picked?.name ?? "");
              setCategory(picked?.category ?? 0);
            }}
          >
            <SelectTrigger>
              <SelectValue placeholder="Choose column" />
            </SelectTrigger>
            <SelectContent>
              {columns.map((c) => (
                <SelectItem key={c.id} value={String(c.id)} label={c.name} />
              ))}
            </SelectContent>
          </Select>
          {column ? (
            <>
              <Input
                value={columnName}
                onChangeText={setColumnName}
                accessibilityLabel="Column name"
              />
              <Select
                value={{
                  value: String(category),
                  label: ["Not started", "In progress", "Done", "Closed"][
                    category
                  ],
                }}
                onValueChange={(option) => {
                  if (option)
                    setCategory(Number(option.value) as BoardColumnCategory);
                }}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select" />
                </SelectTrigger>
                <SelectContent>
                  {["Not started", "In progress", "Done", "Closed"].map(
                    (label, i) => (
                      <SelectItem key={i} value={String(i)} label={label} />
                    ),
                  )}
                </SelectContent>
              </Select>
              <Button
                variant="outline"
                disabled={columnUpdate.isPending || !columnName.trim()}
                onPress={() =>
                  columnUpdate.mutate({
                    columnId: column.id,
                    input: { name: columnName.trim(), category },
                  })
                }
              >
                <Text>Save column</Text>
              </Button>
            </>
          ) : null}
          <ApiFeedback error={error ?? update.error ?? columnUpdate.error} />
        </ScrollView>
      </DialogContent>
    </Dialog>
  );
}
