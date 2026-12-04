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
        "border-input bg-background h-[52px] w-full flex-row items-center rounded-xl border px-3.5",
        error && "border-destructive",
      )}
    >
      <Icon
        as={icon}
        size={20}
        className={cn(
          "text-muted-foreground mr-3 shrink-0",
          error && "text-destructive",
        )}
      />
      <Input
        aria-invalid={error}
        className={cn(
          "text-foreground h-full min-w-0 flex-1 border-0 bg-transparent px-0 py-0 text-base shadow-none sm:h-full",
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
