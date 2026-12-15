import * as SelectPrimitive from "@rn-primitives/select";
import { ArrowLeftRight } from "lucide-react-native";
import { View } from "react-native";

import { Icon } from "@/components/ui/icon";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectValue,
} from "@/components/ui/select";
import { Text } from "@/components/ui/text";
import { useAuthStore } from "@/store/use-auth-store";

interface WorkspaceSwitcherProps {
  memberCount?: number;
}

export function WorkspaceSwitcher({ memberCount }: WorkspaceSwitcherProps) {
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
      <SelectPrimitive.Trigger
        className="h-auto w-full flex-row items-center justify-between bg-muted/40 px-4 py-3"
        accessibilityLabel="Switch workspace"
      >
        <View className="min-w-0 flex-1 flex-row items-center pr-2">
          <SelectValue
            placeholder="Select workspace"
            className="text-sm font-bold text-foreground"
          />
          {typeof memberCount === "number" ? (
            <Text className="text-xs font-normal text-muted-foreground">
              {" "}
              · {memberCount} members
            </Text>
          ) : null}
        </View>

        <View className="flex-row items-center gap-1.5">
          <Icon as={ArrowLeftRight} size={14} className="text-primary" />
          <Text className="text-sm font-semibold text-primary">Switch</Text>
        </View>
      </SelectPrimitive.Trigger>
      <SelectContent className="rounded-xl">
        {workspaces.map((ws) => (
          <SelectItem key={ws.id} value={ws.id} label={ws.name} />
        ))}
      </SelectContent>
    </Select>
  );
}
