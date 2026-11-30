import * as RadioGroupPrimitive from "@rn-primitives/radio-group";
import { cva } from "class-variance-authority";
import { Check } from "lucide-react-native";
import { View } from "react-native";

import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Text } from "@/components/ui/text";
import type { Workspace } from "@/features/workspace/data";
import { cn } from "@/lib/utils";

const optionVariants = cva(
  "h-auto min-h-[76px] w-full justify-start gap-3.5 rounded-2xl px-4 py-3.5 shadow-none",
  {
    variants: {
      selected: {
        true: "border-[1.5px] border-primary bg-selected-surface",
        false: "border-border bg-card",
      },
    },
  },
);

const TONE_STYLES = {
  blue: { bg: "bg-pastel-info", text: "text-primary" },
  green: { bg: "bg-pastel-success", text: "text-success" },
  warning: { bg: "bg-pastel-warning", text: "text-warning" },
} as const;

export function WorkspaceOption({
  workspace,
  selected,
}: {
  workspace: Workspace;
  selected: boolean;
}) {
  const tone =
    workspace.tone ??
    (workspace.id === "mediusware"
      ? "blue"
      : workspace.id === "test-sbu"
        ? "green"
        : "warning");
  const style = TONE_STYLES[tone];

  return (
    <RadioGroupPrimitive.Item value={workspace.id} asChild>
      <Button
        variant="outline"
        className={optionVariants({ selected })}
        accessibilityLabel={`${workspace.name}, Business unit`}
      >
        <Avatar alt={workspace.name} className="size-12 rounded-xl">
          <AvatarFallback className={cn("rounded-xl", style.bg)}>
            <Text className={cn("text-[20px] font-bold", style.text)}>
              {workspace.initials}
            </Text>
          </AvatarFallback>
        </Avatar>
        <View className="flex-1 gap-0.5">
          <Text className="text-foreground text-[16px] font-semibold">
            {workspace.name}
          </Text>
          <Text className="text-muted-foreground text-[13px]">
            Business unit
          </Text>
        </View>
        <View
          className={cn(
            "size-5 items-center justify-center rounded-full border",
            selected
              ? "border-primary bg-primary"
              : "border-border bg-background",
          )}
        >
          <RadioGroupPrimitive.Indicator>
            <Icon as={Check} size={13} className="text-primary-foreground" />
          </RadioGroupPrimitive.Indicator>
        </View>
      </Button>
    </RadioGroupPrimitive.Item>
  );
}
