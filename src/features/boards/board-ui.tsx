import { View } from "react-native";
import { CalendarDays, Clock3, GitBranch } from "lucide-react-native";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Icon } from "@/components/ui/icon";
import { Text } from "@/components/ui/text";
import type { BoardPerson, BoardPriority } from "@/lib/api/types";

export function BoardAvatars({ people }: { people: BoardPerson[] }) {
  return (
    <View className="flex-row items-center pl-1.5">
      {people.slice(0, 4).map((person) => (
        <Avatar
          key={person.id}
          alt={person.full_name}
          className="-ml-1.5 size-7 border-2 border-card"
        >
          {person.image ? <AvatarImage source={{ uri: person.image }} /> : null}
          <AvatarFallback className="bg-primary/10">
            <Text className="text-[10px] font-bold text-primary">
              {person.full_name
                .split(" ")
                .filter(Boolean)
                .map((part) => part[0])
                .slice(0, 2)
                .join("")}
            </Text>
          </AvatarFallback>
        </Avatar>
      ))}
      {people.length > 4 ? (
        <Text className="ml-1 text-[10px] text-muted-foreground">
          +{people.length - 4}
        </Text>
      ) : null}
    </View>
  );
}

export function BoardPriorityBadge({ priority }: { priority?: BoardPriority }) {
  if (!priority) return null;
  const tone =
    priority === "urgent"
      ? "bg-destructive/10 text-destructive"
      : priority === "high"
        ? "bg-warning/15 text-warning"
        : "bg-primary/8 text-primary";
  return (
    <Badge variant="secondary" className={`border-0 px-2 py-0.5 ${tone}`}>
      <Text className={`text-[10px] font-semibold ${tone}`}>
        {priority === "normal"
          ? "Low"
          : priority[0].toUpperCase() + priority.slice(1)}
      </Text>
    </Badge>
  );
}

export function BoardTaskMeta({
  due,
  overdue,
  minutes,
  subtasks,
}: {
  due?: string | null;
  overdue?: boolean;
  minutes?: string | number | null;
  subtasks?: string | number;
}) {
  return (
    <View className="flex-row flex-wrap items-center gap-3">
      {due ? (
        <View className="flex-row items-center gap-1">
          <Icon
            as={CalendarDays}
            size={12}
            className={overdue ? "text-destructive" : "text-muted-foreground"}
          />
          <Text
            className={`text-[11px] ${overdue ? "font-semibold text-destructive" : "text-muted-foreground"}`}
          >
            {due}
          </Text>
        </View>
      ) : null}
      {Number(minutes) > 0 ? (
        <View className="flex-row items-center gap-1">
          <Icon as={Clock3} size={12} className="text-muted-foreground" />
          <Text className="text-[11px] text-muted-foreground">
            {Number(minutes)}m
          </Text>
        </View>
      ) : null}
      {Number(subtasks) > 0 ? (
        <View className="flex-row items-center gap-1">
          <Icon as={GitBranch} size={12} className="text-muted-foreground" />
          <Text className="text-[11px] text-muted-foreground">{subtasks}</Text>
        </View>
      ) : null}
    </View>
  );
}
