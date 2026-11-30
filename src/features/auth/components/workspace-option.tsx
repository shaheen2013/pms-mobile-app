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
        true: "border-[1.5px] border-[#1976F3] bg-[#F4F8FF]",
        false: "border-[#E2E8F0] bg-white",
      },
    },
  },
);

const TONE_STYLES = {
  blue: { bg: "bg-[#E8F3FF]", text: "text-[#1976F3]" },
  green: { bg: "bg-[#E6F9ED]", text: "text-[#16A34A]" },
  warning: { bg: "bg-[#FFF5E0]", text: "text-[#D97706]" },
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
          <Text className="text-[16px] font-semibold text-[#0F172A]">
            {workspace.name}
          </Text>
          <Text className="text-[13px] text-[#64748B]">Business unit</Text>
        </View>
        <View
          className={cn(
            "size-5 items-center justify-center rounded-full border",
            selected
              ? "border-[#1976F3] bg-[#1976F3]"
              : "border-[#CBD5E1] bg-white",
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
