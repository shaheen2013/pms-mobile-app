import * as RadioGroupPrimitive from "@rn-primitives/radio-group";
import { cva } from "class-variance-authority";
import { Check } from "lucide-react-native";
import { View } from "react-native";

import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Text } from "@/components/ui/text";
import type { Workspace } from "@/features/workspace/data";
import { cn } from "@/lib/utils";

const optionVariants = cva(
  "h-auto min-h-20 w-full justify-start gap-3 rounded-xl p-3.5 shadow-none",
  {
    variants: {
      selected: {
        true: "border-primary/60 bg-primary/4",
        false: "border-border bg-card",
      },
    },
  },
);

export function WorkspaceOption({
  workspace,
  selected,
}: {
  workspace: Workspace;
  selected: boolean;
}) {
  return (
    <RadioGroupPrimitive.Item value={workspace.id} asChild>
      <Button
        variant="outline"
        className={optionVariants({ selected })}
        accessibilityLabel={`${workspace.name}, Business Unit`}
      >
        <Avatar alt={workspace.name} className="size-11 rounded-xl">
          <AvatarFallback
            className={cn(
              "rounded-xl",
              workspace.id === "mediusware" ? "bg-primary/15" : "bg-success/15",
            )}
          >
            <Text
              className={cn(
                "text-xl font-semibold",
                workspace.id === "mediusware" ? "text-primary" : "text-success",
              )}
            >
              {workspace.initials}
            </Text>
          </AvatarFallback>
        </Avatar>
        <View className="flex-1 gap-1">
          <Text className="text-sm font-semibold">{workspace.name}</Text>
          <Text className="text-xs text-muted-foreground">Business Unit</Text>
        </View>
        {workspace.lastUsed && (
          <Badge className="border-0 bg-success/12 px-2 py-1">
            <Text className="text-[10px] font-semibold text-success">
              Last used
            </Text>
          </Badge>
        )}
        <View
          className={cn(
            "size-5 items-center justify-center rounded-full border",
            selected
              ? "border-primary bg-primary"
              : "border-muted-foreground/50",
          )}
        >
          <RadioGroupPrimitive.Indicator>
            <Icon as={Check} size={13} className="text-white" />
          </RadioGroupPrimitive.Indicator>
        </View>
      </Button>
    </RadioGroupPrimitive.Item>
  );
}
