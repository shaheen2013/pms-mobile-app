import type { LucideIcon } from "lucide-react-native";
import { View } from "react-native";
import { Card } from "./card";
import { Icon } from "./icon";
import { Text } from "./text";

export function EmptyState({
  icon,
  title,
  description,
}: {
  icon: LucideIcon;
  title: string;
  description: string;
}) {
  return (
    <Card className="items-center gap-2.5 rounded-2xl border-dashed p-6 shadow-none">
      <View className="size-11 items-center justify-center rounded-2xl bg-secondary">
        <Icon as={icon} size={20} className="text-muted-foreground" />
      </View>
      <Text className="text-center text-base font-semibold text-foreground">
        {title}
      </Text>
      <Text className="text-center text-xs leading-5 text-muted-foreground">
        {description}
      </Text>
    </Card>
  );
}
