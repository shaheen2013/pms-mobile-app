import { CalendarDays, Clock3, GitBranch } from "lucide-react-native";
import { View } from "react-native";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Icon } from "@/components/ui/icon";
import { PriorityPill } from "@/components/ui/semantic-pills";
import { Text } from "@/components/ui/text";
import type { BoardPerson, BoardPriority } from "@/lib/api/types";

function formatDuration(value?: string | number | null): string {
  const totalMinutes = Math.round(Number(value) || 0);
  if (totalMinutes >= 60) {
    const hours = Math.floor(totalMinutes / 60);
    const remainder = totalMinutes % 60;
    return remainder ? `${hours}h ${remainder}m` : `${hours}h`;
  }
  return `${totalMinutes}m`;
}

export function BoardAvatars({
  people,
  max = 4,
}: {
  people: (Partial<BoardPerson> & {
    id: number | string;
    name?: string | null;
    avatar_url?: string | null;
  })[];
  max?: number;
}) {
  return (
    <View className="flex-row items-center pl-1.5">
      {people.slice(0, max).map((person) => {
        const displayName = person.full_name || person.name || "?";
        const avatarSrc = person.image ?? person.avatar_url;
        return (
          <Avatar
            key={person.id}
            alt={displayName}
            className="-ml-1.5 size-7 border-2 border-card"
          >
            {avatarSrc ? <AvatarImage source={{ uri: avatarSrc }} /> : null}
            <AvatarFallback className="bg-primary/10">
              <Text className="text-micro font-bold text-primary">
                {displayName
                  .split(" ")
                  .filter(Boolean)
                  .map((part) => part[0])
                  .slice(0, 2)
                  .join("")}
              </Text>
            </AvatarFallback>
          </Avatar>
        );
      })}
      {people.length > max ? (
        <Text className="ml-1 text-micro font-semibold text-muted-foreground">
          +{people.length - max}
        </Text>
      ) : null}
    </View>
  );
}

export function BoardPriorityBadge({ priority }: { priority?: BoardPriority }) {
  return <PriorityPill priority={priority} mapNormalToLow />;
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
            className={`text-caption ${overdue ? "font-semibold text-destructive" : "text-muted-foreground"}`}
          >
            {due}
          </Text>
        </View>
      ) : null}
      {Number(minutes) > 0 ? (
        <View className="flex-row items-center gap-1">
          <Icon as={Clock3} size={12} className="text-muted-foreground" />
          <Text className="text-caption text-muted-foreground">
            {formatDuration(minutes)}
          </Text>
        </View>
      ) : null}
      {Number(subtasks) > 0 ? (
        <View className="flex-row items-center gap-1">
          <Icon as={GitBranch} size={12} className="text-muted-foreground" />
          <Text className="text-caption text-muted-foreground">{subtasks}</Text>
        </View>
      ) : null}
    </View>
  );
}
