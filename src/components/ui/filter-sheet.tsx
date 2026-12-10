import { Check, RotateCcw, SlidersHorizontal } from "lucide-react-native";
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

export type FilterTone =
  | "default"
  | "info"
  | "success"
  | "warning"
  | "destructive"
  | "planning";

export interface FilterOption {
  value: string;
  label: string;
  tone?: FilterTone;
}

const OPTION_TONE_STYLES: Record<
  FilterTone,
  {
    dot: string;
    activeSurface: string;
    activeText: string;
    idleBorder: string;
  }
> = {
  default: {
    dot: "bg-muted-foreground/60",
    activeSurface: "border-brand-navy bg-brand-navy",
    activeText: "text-white",
    idleBorder: "border-border/80 bg-card",
  },
  info: {
    dot: "bg-primary",
    activeSurface: "border-primary/45 bg-pastel-info",
    activeText: "text-primary",
    idleBorder: "border-pastel-info-border/75 bg-card",
  },
  success: {
    dot: "bg-success",
    activeSurface: "border-success/45 bg-pastel-success",
    activeText: "text-success",
    idleBorder: "border-success/25 bg-card",
  },
  warning: {
    dot: "bg-warning",
    activeSurface: "border-warning/50 bg-pastel-warning",
    activeText: "text-warning",
    idleBorder: "border-warning/25 bg-card",
  },
  destructive: {
    dot: "bg-destructive",
    activeSurface: "border-destructive/45 bg-destructive/12",
    activeText: "text-destructive",
    idleBorder: "border-destructive/25 bg-card",
  },
  planning: {
    dot: "bg-planning",
    activeSurface: "border-planning/40 bg-pastel-planning",
    activeText: "text-planning",
    idleBorder: "border-planning/25 bg-card",
  },
};

function inferOptionTone(option: FilterOption): FilterTone {
  if (option.tone) return option.tone;
  const key = `${option.value} ${option.label}`.toLowerCase();
  if (option.value === "all") return "default";
  if (
    key.includes("urgent") ||
    key.includes("overdue") ||
    key.includes("blocked")
  ) {
    return "destructive";
  }
  if (
    key.includes("high") ||
    key.includes("review") ||
    key.includes("today") ||
    key.includes("pending")
  ) {
    return "warning";
  }
  if (
    key.includes("done") ||
    key.includes("completed") ||
    key.includes("resolved")
  ) {
    return "success";
  }
  if (
    key.includes("other") ||
    key.includes("private") ||
    key.includes("planning")
  ) {
    return "planning";
  }
  if (
    key.includes("progress") ||
    key.includes("low") ||
    key.includes("week") ||
    key.includes("next_7") ||
    key.includes("sbu")
  ) {
    return "info";
  }
  return "default";
}

function sectionToneClasses(label: string) {
  const lower = label.toLowerCase();
  if (lower.includes("priority")) {
    return {
      card: "border-warning/25 bg-pastel-warning/25",
      dot: "bg-warning",
    };
  }
  if (lower.includes("due") || lower.includes("date")) {
    return {
      card: "border-destructive/15 bg-destructive/[0.04]",
      dot: "bg-destructive",
    };
  }
  if (
    lower.includes("assignee") ||
    lower.includes("access") ||
    lower.includes("visibility")
  ) {
    return {
      card: "border-planning/20 bg-pastel-planning/35",
      dot: "bg-planning",
    };
  }
  return {
    card: "border-pastel-info-border/65 bg-pastel-info/25",
    dot: "bg-primary",
  };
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
          <View className="size-9 items-center justify-center rounded-xl bg-brand-navy shadow-xs">
            <Icon as={SlidersHorizontal} size={16} className="text-white" />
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
                "h-11 flex-1 gap-1.5 rounded-xl border-border/80 bg-card",
                activeCount === 0 && "opacity-60",
              )}
              onPress={onReset}
            >
              <Icon
                as={RotateCcw}
                size={14}
                className="text-muted-foreground"
              />
              <Text className="font-semibold text-foreground">
                {resetLabel}
              </Text>
            </Button>
            <Button
              variant="navy"
              className="h-11 flex-[1.2] gap-1.5 rounded-xl shadow-xs"
              onPress={() => onOpenChange(false)}
            >
              <Icon as={Check} size={15} className="text-white" />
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
  activeValue,
  children,
}: {
  label: string;
  activeValue?: string;
  children: ReactNode;
}) {
  const tone = sectionToneClasses(label);
  return (
    <View className={cn("gap-2.5 rounded-2xl border p-3.5", tone.card)}>
      <View className="flex-row items-center justify-between gap-2">
        <View className="flex-row items-center gap-2">
          <View className={cn("size-2 rounded-full", tone.dot)} />
          <Text className="text-micro font-bold uppercase tracking-wider text-muted-foreground">
            {label}
          </Text>
        </View>
        {activeValue ? (
          <View className="rounded-lg bg-card/90 px-2 py-0.5">
            <Text
              numberOfLines={1}
              className="text-micro font-semibold text-foreground"
            >
              {activeValue}
            </Text>
          </View>
        ) : null}
      </View>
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
    ? [{ value: "all", label: allLabel, tone: "default" as const }, ...options]
    : options;
  const activeOption =
    value !== "all" ? items.find((item) => item.value === value) : undefined;

  return (
    <FilterSection label={label} activeValue={activeOption?.label}>
      <View
        className={
          segmented
            ? "flex-row gap-1 rounded-xl border border-border/70 bg-card/80 p-1"
            : "flex-row flex-wrap gap-2"
        }
      >
        {items.map((option) => {
          const selected = value === option.value;
          const tone = inferOptionTone(option);
          const style = OPTION_TONE_STYLES[tone];

          if (segmented) {
            return (
              <Button
                key={`${option.value}-${selected ? "on" : "off"}`}
                variant={selected ? "navy" : "ghost"}
                size="sm"
                className={cn(
                  "h-9 flex-1 rounded-lg px-2 shadow-none",
                  !selected && "bg-transparent",
                )}
                accessibilityLabel={`${label}: ${option.label}`}
                accessibilityState={{ selected }}
                onPress={() => onChange(option.value)}
              >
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
          }

          return (
            <Button
              key={`${option.value}-${selected ? "on" : "off"}`}
              variant="ghost"
              size="sm"
              className={cn(
                "h-9 gap-1.5 rounded-xl border px-3 shadow-none",
                selected ? style.activeSurface : style.idleBorder,
              )}
              accessibilityLabel={`${label}: ${option.label}`}
              accessibilityState={{ selected }}
              onPress={() => onChange(option.value)}
            >
              {selected ? (
                <Icon as={Check} size={13} className={style.activeText} />
              ) : option.value !== "all" ? (
                <View className={cn("size-2 rounded-full", style.dot)} />
              ) : null}
              <Text
                numberOfLines={1}
                className={cn(
                  "text-xs",
                  selected
                    ? cn("font-semibold", style.activeText)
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
    <FilterSection
      label={label}
      activeValue={value !== "all" ? selectedLabel : undefined}
    >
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
