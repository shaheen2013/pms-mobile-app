import { SlidersHorizontal } from "lucide-react-native";
import type { ReactNode } from "react";
import { ScrollView, View, useWindowDimensions } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Icon } from "@/components/ui/icon";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Text } from "@/components/ui/text";
import { cn } from "@/lib/utils";

export interface FilterOption {
  value: string;
  label: string;
}

/**
 * Mobile-first bottom sheet container for screen filters, built on the
 * Reusables Dialog primitive with a scrollable body and side-by-side actions.
 */
export function FilterSheet({
  open,
  onOpenChange,
  title,
  activeCount = 0,
  onReset,
  resetLabel = "Reset filters",
  applyLabel = "Done",
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  activeCount?: number;
  onReset: () => void;
  resetLabel?: string;
  applyLabel?: string;
  children: ReactNode;
}) {
  const { height } = useWindowDimensions();

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent variant="sheet" className="gap-3">
        <View className="mx-auto mb-1 h-1.5 w-10 rounded-full bg-muted-foreground/30" />
        <DialogHeader className="flex-row items-center gap-2 pr-8 text-left">
          <DialogTitle>{title}</DialogTitle>
          {activeCount > 0 ? (
            <Badge
              variant="secondary"
              className="rounded-full px-2.5 py-0.5"
            >
              <Text className="text-xs font-semibold text-primary">
                {activeCount} active
              </Text>
            </Badge>
          ) : null}
        </DialogHeader>
        <Separator />
        <ScrollView
          style={{ maxHeight: Math.max(240, height * 0.56) }}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerClassName="gap-4 py-1"
        >
          {children}
        </ScrollView>
        <SafeAreaView edges={["bottom"]}>
          <View className="flex-row gap-3 border-t border-border/60 pt-3">
            <Button
              variant="outline"
              className="flex-1 rounded-xl"
              onPress={onReset}
            >
              <Text>{resetLabel}</Text>
            </Button>
            <Button
              variant="navy"
              className="flex-1 rounded-xl"
              onPress={() => onOpenChange(false)}
            >
              <Text>{applyLabel}</Text>
            </Button>
          </View>
        </SafeAreaView>
      </DialogContent>
    </Dialog>
  );
}

/** Labeled section wrapper inside a FilterSheet. */
export function FilterSection({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <View className="gap-2">
      <Text className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        {label}
      </Text>
      {children}
    </View>
  );
}

/**
 * Single-tap chip or segmented picker for small fixed filter option sets.
 */
export function FilterChipGroup({
  label,
  value,
  options,
  onChange,
  allLabel = "All",
  segmented = false,
}: {
  label: string;
  value: string;
  options: readonly FilterOption[];
  onChange: (value: string) => void;
  allLabel?: string | null;
  segmented?: boolean;
}) {
  const items = allLabel
    ? [{ value: "all", label: allLabel }, ...options]
    : options;

  return (
    <FilterSection label={label}>
      <View className={segmented ? "flex-row gap-2" : "flex-row flex-wrap gap-2"}>
        {items.map((option) => {
          const selected = value === option.value;
          return (
            <Button
              key={option.value}
              variant={selected ? "navy" : "outline"}
              size="sm"
              className={
                segmented
                  ? "h-10 flex-1 rounded-xl px-2"
                  : "h-9 rounded-full px-3.5"
              }
              accessibilityLabel={`${label}: ${option.label}`}
              accessibilityState={{ selected }}
              onPress={() => onChange(option.value)}
            >
              <Text
                numberOfLines={1}
                className={cn("text-xs", selected && "font-semibold")}
              >
                {option.label}
              </Text>
            </Button>
          );
        })}
      </View>
    </FilterSection>
  );
}

/**
 * Full-width labeled Select control for dynamic or longer filter lists.
 */
export function FilterSelect({
  label,
  accessibilityLabel,
  value,
  options,
  onChange,
  allLabel = "All",
  placeholder,
}: {
  label: string;
  accessibilityLabel?: string;
  value: string;
  options: readonly FilterOption[];
  onChange: (value: string) => void;
  allLabel?: string;
  placeholder?: string;
}) {
  const selectedLabel =
    options.find((option) => option.value === value)?.label ?? allLabel;

  return (
    <FilterSection label={label}>
      <Select
        value={{ value, label: selectedLabel }}
        onValueChange={(option) => {
          if (option) onChange(option.value);
        }}
      >
        <SelectTrigger
          className="h-11 w-full rounded-xl px-3.5"
          accessibilityLabel={accessibilityLabel ?? label}
        >
          <SelectValue placeholder={placeholder ?? allLabel} />
        </SelectTrigger>
        <SelectContent className="rounded-xl">
          <SelectItem value="all" label={allLabel} />
          {options.map((option) => (
            <SelectItem key={option.value} {...option} />
          ))}
        </SelectContent>
      </Select>
    </FilterSection>
  );
}

/**
 * Filter icon button that displays an active count badge when filters are set.
 */
export function FilterTriggerButton({
  activeCount = 0,
  accessibilityLabel,
  onPress,
  className,
}: {
  activeCount?: number;
  accessibilityLabel: string;
  onPress: () => void;
  className?: string;
}) {
  const active = activeCount > 0;

  return (
    <Button
      variant="outline"
      size="icon"
      className={cn(
        "relative size-11 rounded-xl",
        active && "border-primary bg-primary/5",
        className,
      )}
      accessibilityLabel={
        active
          ? `${accessibilityLabel} (${activeCount} active)`
          : accessibilityLabel
      }
      onPress={onPress}
    >
      <Icon
        as={SlidersHorizontal}
        size={18}
        className={active ? "text-primary" : undefined}
      />
      {active ? (
        <View className="absolute -right-1 -top-1 min-w-5 items-center justify-center rounded-full bg-brand-navy px-1 py-0.5">
          <Text className="text-[10px] font-bold leading-none text-white">
            {activeCount}
          </Text>
        </View>
      ) : null}
    </Button>
  );
}
