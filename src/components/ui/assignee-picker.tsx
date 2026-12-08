import { Check, ChevronDown, Search, UserPlus, X } from "lucide-react-native";
import { useMemo, useState } from "react";
import { ScrollView, View, useWindowDimensions } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import { Text } from "@/components/ui/text";
import { useKeyboardHeight } from "@/hooks/use-keyboard-height";
import { resolveMediaUrl } from "@/lib/api/config";
import { cn } from "@/lib/utils";

export interface AssigneeOption {
  id: number;
  name: string;
  email?: string | null;
  image?: string | null;
  isMe?: boolean;
}

function personInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function PersonAvatar({
  person,
  size = "md",
  ring = false,
  className,
}: {
  person: AssigneeOption;
  size?: "sm" | "md";
  ring?: boolean;
  className?: string;
}) {
  const uri = resolveMediaUrl(person.image);
  const sizeClass = size === "sm" ? "size-8" : "size-9";

  return (
    <Avatar
      alt={person.name}
      className={cn(
        sizeClass,
        ring && "border-2 border-primary",
        className,
      )}
    >
      {uri ? <AvatarImage source={{ uri }} /> : null}
      <AvatarFallback className="bg-primary/12">
        <Text
          className={cn(
            "font-bold text-primary",
            size === "sm" ? "text-micro" : "text-xs",
          )}
        >
          {personInitials(person.name)}
        </Text>
      </AvatarFallback>
    </Avatar>
  );
}

/**
 * Searchable multi-select assignee picker with an overlapping avatar stack
 * trigger and a mobile bottom sheet grouping assigned vs available people.
 */
export function AssigneePicker({
  people,
  value,
  onChange,
  label = "Assignees",
  emptyText = "No members available to assign.",
  meEmail,
  disabled = false,
}: {
  people: readonly AssigneeOption[];
  value: number[];
  onChange: (next: number[]) => void;
  label?: string;
  emptyText?: string;
  meEmail?: string | null;
  disabled?: boolean;
}) {
  const { height } = useWindowDimensions();
  const keyboardHeight = useKeyboardHeight();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");

  const normalizedMe = meEmail?.trim().toLowerCase() || undefined;
  const isMe = (person: AssigneeOption) =>
    !!person.isMe ||
    (!!normalizedMe && person.email?.trim().toLowerCase() === normalizedMe);

  const sorted = useMemo(
    () =>
      [...people].sort((a, b) => {
        const aMe =
          !!a.isMe ||
          (!!normalizedMe && a.email?.trim().toLowerCase() === normalizedMe);
        const bMe =
          !!b.isMe ||
          (!!normalizedMe && b.email?.trim().toLowerCase() === normalizedMe);
        if (aMe !== bMe) return aMe ? -1 : 1;
        return a.name.localeCompare(b.name);
      }),
    [people, normalizedMe],
  );

  const selectedPeople = useMemo(
    () => sorted.filter((person) => value.includes(person.id)),
    [sorted, value],
  );

  const term = search.trim().toLowerCase();
  const matches = term
    ? sorted.filter(
        (person) =>
          person.name.toLowerCase().includes(term) ||
          (isMe(person) && "me".includes(term)),
      )
    : sorted;

  const assignedMatches = matches.filter((person) => value.includes(person.id));
  const unassignedMatches = matches.filter(
    (person) => !value.includes(person.id),
  );

  function toggle(personId: number) {
    onChange(
      value.includes(personId)
        ? value.filter((id) => id !== personId)
        : [...value, personId],
    );
  }

  function close() {
    setOpen(false);
    setSearch("");
  }

  const triggerSummary =
    selectedPeople.length === 0
      ? people.length === 0
        ? emptyText
        : "Assign people"
      : selectedPeople.length === 1
        ? selectedPeople[0].name
        : `${selectedPeople[0].name} +${selectedPeople.length - 1}`;

  return (
    <View className="gap-2">
      <View className="flex-row items-center justify-between">
        <Text className="text-xs font-semibold text-muted-foreground">
          {label}
        </Text>
        {selectedPeople.length > 0 ? (
          <Text className="text-xs font-semibold text-primary">
            {selectedPeople.length} selected
          </Text>
        ) : null}
      </View>

      <Button
        variant="outline"
        disabled={disabled}
        accessibilityLabel={`Select ${label.toLowerCase()}`}
        className="h-auto min-h-13 w-full justify-between gap-3 rounded-xl border-input bg-background px-3.5 py-2.5 shadow-none"
        onPress={() => setOpen(true)}
      >
        <View className="flex-1 flex-row items-center gap-3">
          {selectedPeople.length > 0 ? (
            <View className="flex-row items-center pl-1.5">
              {selectedPeople.slice(0, 4).map((person) => (
                <PersonAvatar
                  key={person.id}
                  person={person}
                  size="sm"
                  className="-ml-1.5 border-2 border-background"
                />
              ))}
              {selectedPeople.length > 4 ? (
                <View className="-ml-1.5 size-8 items-center justify-center rounded-full border-2 border-background bg-muted">
                  <Text className="text-caption font-bold text-foreground">
                    +{selectedPeople.length - 4}
                  </Text>
                </View>
              ) : null}
            </View>
          ) : (
            <View className="size-8 items-center justify-center rounded-full bg-muted">
              <Icon as={UserPlus} size={15} className="text-muted-foreground" />
            </View>
          )}
          <Text
            numberOfLines={1}
            className={cn(
              "flex-1 text-left text-sm",
              selectedPeople.length > 0
                ? "font-medium text-foreground"
                : "text-muted-foreground",
            )}
          >
            {triggerSummary}
          </Text>
        </View>
        <Icon as={ChevronDown} size={16} className="text-muted-foreground" />
      </Button>

      <Dialog
        open={open}
        onOpenChange={(next) => {
          if (!next) close();
          else setOpen(true);
        }}
      >
        <DialogContent
          variant="sheet"
          className={cn("gap-3", keyboardHeight > 0 && "pb-3")}
        >
          <View className="mx-auto mb-1 h-1.5 w-10 rounded-full bg-muted-foreground/30" />
          <DialogHeader className="flex-row items-center gap-2 pr-8 text-left">
            <DialogTitle>{label}</DialogTitle>
            {selectedPeople.length > 0 ? (
              <Badge
                variant="secondary"
                className="rounded-full px-2.5 py-0.5"
              >
                <Text className="text-xs font-semibold text-primary">
                  {selectedPeople.length} selected
                </Text>
              </Badge>
            ) : null}
          </DialogHeader>

          <View className="h-11 flex-row items-center gap-2 rounded-xl border border-input bg-muted/30 px-3">
            <Icon as={Search} size={16} className="text-muted-foreground" />
            <Input
              accessibilityLabel="Search people"
              placeholder="Search people..."
              value={search}
              onChangeText={setSearch}
              className="h-full flex-1 border-0 bg-transparent px-0 text-sm shadow-none sm:h-full"
            />
            {search.length > 0 ? (
              <Button
                variant="ghost"
                size="icon"
                className="size-7 rounded-full"
                accessibilityLabel="Clear search"
                onPress={() => setSearch("")}
              >
                <Icon as={X} size={15} className="text-muted-foreground" />
              </Button>
            ) : null}
          </View>

          <ScrollView
            style={{
              maxHeight:
                keyboardHeight > 0
                  ? Math.max(140, height - keyboardHeight - 280)
                  : Math.max(240, height * 0.5),
            }}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="always"
            contentContainerClassName="gap-1.5 py-1"
          >
            {assignedMatches.length > 0 ? (
              <View className="gap-1">
                <Text className="px-1 py-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Assignees
                </Text>
                {assignedMatches.map((person) => (
                  <AssigneeRow
                    key={person.id}
                    person={person}
                    selected
                    me={isMe(person)}
                    onPress={() => toggle(person.id)}
                  />
                ))}
              </View>
            ) : null}

            {assignedMatches.length > 0 && unassignedMatches.length > 0 ? (
              <Separator className="my-1.5" />
            ) : null}

            {unassignedMatches.length > 0 ? (
              <View className="gap-1">
                {assignedMatches.length > 0 ? (
                  <Text className="px-1 py-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    People
                  </Text>
                ) : null}
                {unassignedMatches.map((person) => (
                  <AssigneeRow
                    key={person.id}
                    person={person}
                    selected={false}
                    me={isMe(person)}
                    onPress={() => toggle(person.id)}
                  />
                ))}
              </View>
            ) : null}

            {matches.length === 0 ? (
              <Text className="py-8 text-center text-sm text-muted-foreground">
                {people.length > 0
                  ? `No one matches "${search.trim()}".`
                  : emptyText}
              </Text>
            ) : null}
          </ScrollView>

          <SafeAreaView edges={keyboardHeight > 0 ? [] : ["bottom"]}>
            <View className="flex-row gap-3 border-t border-border/60 pt-3">
              <Button
                variant="outline"
                className="flex-1 rounded-xl"
                disabled={value.length === 0}
                onPress={() => onChange([])}
              >
                <Text>Clear</Text>
              </Button>
              <Button
                variant="navy"
                className="flex-1 rounded-xl"
                onPress={close}
              >
                <Text>Done</Text>
              </Button>
            </View>
          </SafeAreaView>
        </DialogContent>
      </Dialog>
    </View>
  );
}

function AssigneeRow({
  person,
  selected,
  me,
  onPress,
}: {
  person: AssigneeOption;
  selected: boolean;
  me: boolean;
  onPress: () => void;
}) {
  return (
    <Button
      variant="ghost"
      accessibilityLabel={`Assign ${person.name}`}
      accessibilityState={{ selected }}
      className={cn(
        "h-auto min-h-13 w-full justify-between gap-3 rounded-xl px-2.5 py-2",
        selected && "bg-primary/6",
      )}
      onPress={onPress}
    >
      <View className="flex-1 flex-row items-center gap-3">
        <PersonAvatar person={person} ring={selected} />
        <View className="flex-1 flex-row items-center gap-2">
          <Text
            numberOfLines={1}
            className={cn(
              "shrink text-sm text-foreground",
              selected && "font-semibold",
            )}
          >
            {person.name}
          </Text>
          {me ? (
            <Badge variant="secondary" className="rounded-full px-2 py-0.5">
              <Text className="text-micro font-semibold text-primary">Me</Text>
            </Badge>
          ) : null}
        </View>
      </View>
      {selected ? (
        <View className="size-6 items-center justify-center rounded-full bg-primary">
          <Icon as={Check} size={13} className="text-primary-foreground" />
        </View>
      ) : (
        <View className="size-6 rounded-full border border-border" />
      )}
    </Button>
  );
}
