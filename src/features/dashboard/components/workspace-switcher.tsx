import { View } from "react-native";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Text } from "@/components/ui/text";
import { WORKSPACES } from "@/features/workspace/data";
import { useSession } from "@/features/workspace/provider";

export function WorkspaceSwitcher() {
  const { session, selectWorkspace } = useSession();
  return (
    <Select
      value={{ value: session.workspace.id, label: session.workspace.name }}
      onValueChange={(option) => {
        if (option) selectWorkspace(option.value);
      }}
    >
      <SelectTrigger
        className="h-14 w-full rounded-xl border-border/80 bg-card px-4 shadow-none sm:h-14"
        accessibilityLabel="Switch workspace"
      >
        <View className="gap-0.5">
          <Text className="text-[10px] text-muted-foreground">Workspace</Text>
          <SelectValue
            placeholder="Select workspace"
            className="text-sm font-semibold"
          />
        </View>
      </SelectTrigger>
      <SelectContent className="rounded-xl">
        <SelectItem value={WORKSPACES[0].id} label={WORKSPACES[0].name} />
        <SelectItem value={WORKSPACES[1].id} label={WORKSPACES[1].name} />
      </SelectContent>
    </Select>
  );
}
