import type { LucideIcon } from "lucide-react-native";
import type { ComponentProps, ReactNode } from "react";
import { View } from "react-native";

import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

type IconInputProps = ComponentProps<typeof Input> & {
  icon: LucideIcon;
  rightElement?: ReactNode;
  error?: boolean;
};

export function IconInput({
  icon,
  rightElement,
  error = false,
  className,
  ...props
}: IconInputProps) {
  return (
    <View
      className={cn(
        "h-[52px] w-full flex-row items-center rounded-xl border border-[#E2E8F0] bg-white px-3.5",
        error && "border-destructive",
      )}
    >
      <Icon as={icon} size={20} className="mr-3 shrink-0 text-[#64748B]" />
      <Input
        placeholderTextColor="#94A3B8"
        aria-invalid={error}
        className={cn(
          "h-full min-w-0 flex-1 border-0 bg-transparent px-0 py-0 text-[15px] text-[#0F172A] shadow-none sm:h-full",
          className,
        )}
        {...props}
      />
      {rightElement ? (
        <View className="ml-2 shrink-0 justify-center">{rightElement}</View>
      ) : null}
    </View>
  );
}
