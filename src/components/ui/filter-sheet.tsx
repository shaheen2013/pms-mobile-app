import { Check, SlidersHorizontal } from "lucide-react-native";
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
      <DialogContent variant="sheet" className="gap-3.5 px-5 pb-5 pt-2.5">
        <View className="mx-auto h-1 w-10 rounded-full bg-border" />
        <DialogHeader className="flex-row items-center gap-3 pr-10 text-left">
          <View className="size-9 items-center justify-center rounded-xl border border-pastel-info-border bg-pastel-info/75">
            <Icon as={SlidersHorizontal} size={16} className="text-primary" />
          </View>
          <View className="flex-1 gap-0.5">
            <View className="flex-row items-center gap-2">
              <DialogTitle className="text-lg font-bold tracking-tight">
                {title}
              </DialogTitle>
              {activeCount > 0 ? (
                <Badge
                  variant="secondary"
                  className="rounded-xl bg-pastel-info px-2 py-0.5"
                >
                  <Text className="text-micro font-bold text-primary">
                    {activeCount} active
                  </Text>
                </Badge>
              ) : null}
            </View>
            <Text className="text-micro text-muted-foreground">
              {activeCount > 0
                ? `${activeCount} filter${activeCount === 1 ? "" : "s"} currently applied`
                : "Refine items by choosing filters below"}
            </Text>
          </View>
        </DialogHeader>
        <Separator className="bg-border/60" />
        <ScrollView
          style={{ maxHeight: Math.max(240, height * 0.58) }}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerClassName="gap-3 py-1"
        >
          {children}
        </ScrollView>
        <SafeAreaView edges={["bottom"]}>
          <View className="flex-row gap-2.5 border-t border-border/60 pt-3">
            <Button
              variant="outline"
              className={cn(
                "h-11 flex-1 rounded-xl border-border/80 bg-card",
                activeCount === 0 && "opacity-60",
              )}
              onPress={onReset}
            >
              <Text className="font-semibold text-foreground">{resetLabel}</Text>
            </Button>
            <Button
              variant="navy"
              className="h-11 flex-1 rounded-xl shadow-xs"
              onPress={() => onOpenChange(false)}
            >
              <Text className="font-semibold text-white">{applyLabel}</Text>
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
    <View className="gap-2.5 rounded-2xl border border-border/70 bg-secondary/40 p-3.5">
      <Text className="text-micro font-bold uppercase tracking-wider text-muted-foreground">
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
      <View
        className={
          segmented
            ? "flex-row gap-1 rounded-xl border border-border/70 bg-muted/70 p-1"
            : "flex-row flex-wrap gap-2"
        }
      >
        {items.map((option) => {
          const selected = value === option.value;
          return (
            <Button
              key={`${option.value}-${selected ? "on" : "off"}`}
              variant={selected ? "navy" : segmented ? "ghost" : "outline"}
              size="sm"
              className={
                segmented
                  ? cn(
                      "h-9 flex-1 rounded-lg px-2 shadow-none",
                      !selected && "bg-transparent",
                    )
                  : cn(
                      "h-9 gap-1.5 rounded-xl px-3 shadow-none",
                      !selected && "border-border/80 bg-card",
                    )
              }
              accessibilityLabel={`${label}: ${option.label}`}
              accessibilityState={{ selected }}
              onPress={() => onChange(option.value)}
            >
              {!segmented && selected ? (
                <Icon as={Check} size={13} className="text-white" />
              ) : null}
              <Text
                numberOfLines={1}
                className={cn(
                  "text-xs",
                  selected
                    ? "font-semibold text-white"
                    : "font-medium text-foreground",
                )}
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
          className="h-11 w-full rounded-xl border-border/80 bg-card px-3.5 shadow-none"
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
          <Text className="text-micro font-bold leading-none text-white">
            {activeCount}
          </Text>
        </View>
      ) : null}
    </Button>
  );
}
