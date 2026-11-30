import { Moon, Sun } from "lucide-react-native";

import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Text } from "@/components/ui/text";
import { useAppColorScheme } from "@/hooks/use-color-scheme";
import { cn } from "@/lib/utils";
import { useThemeStore } from "@/store/use-theme-store";

export function ThemeToggle({
  showLabel = false,
  className,
}: {
  showLabel?: boolean;
  className?: string;
}) {
  const colorScheme = useAppColorScheme();
  const toggleColorScheme = useThemeStore((s) => s.toggleColorScheme);
  const isDark = colorScheme === "dark";

  return (
    <Button
      variant="outline"
      size={showLabel ? "sm" : "icon"}
      accessibilityLabel={
        isDark ? "Switch to light mode" : "Switch to dark mode"
      }
      accessibilityRole="switch"
      accessibilityState={{ checked: isDark }}
      onPress={toggleColorScheme}
      className={cn(
        "border-border/80 bg-card/85 rounded-full shadow-sm shadow-black/5",
        showLabel ? "h-9 gap-1.5 px-3" : "size-10",
        className,
      )}
    >
      <Icon
        as={isDark ? Sun : Moon}
        size={17}
        className="text-foreground"
      />
      {showLabel ? (
        <Text variant="small" className="text-foreground">
          {isDark ? "Light" : "Dark"}
        </Text>
      ) : null}
    </Button>
  );
}
