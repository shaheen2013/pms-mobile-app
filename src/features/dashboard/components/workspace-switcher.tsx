import { View } from "react-native";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Text } from "@/components/ui/text";
import { useAuthStore } from "@/store/use-auth-store";

export function WorkspaceSwitcher() {
  const workspaces = useAuthStore((s) => s.workspaces);
  const selectedWorkspace = useAuthStore((s) => s.selectedWorkspace);
  const selectWorkspace = useAuthStore((s) => s.selectWorkspace);

  return (
    <Select
      value={{ value: selectedWorkspace.id, label: selectedWorkspace.name }}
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
        {workspaces.map((ws) => (
          <SelectItem key={ws.id} value={ws.id} label={ws.name} />
        ))}
      </SelectContent>
    </Select>
  );
}
