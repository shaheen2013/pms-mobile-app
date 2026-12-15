import { Pressable, View } from "react-native";
import { Text } from "@/components/ui/text";
import { cn } from "@/lib/utils";

export type PriorityLevel = "urgent" | "high" | "normal" | "low";

export interface PriorityStyleMeta {
  value: PriorityLevel;
  label: string;
  bar: string;
  dot: string;
  idleClass: string;
  idleText: string;
  activeClass: string;
}

export const PRIORITY_META: Record<PriorityLevel, PriorityStyleMeta> = {
  urgent: {
    value: "urgent",
    label: "Urgent",
    bar: "bg-destructive",
    dot: "bg-destructive",
    idleClass: "border-destructive/30 bg-destructive/8",
    idleText: "text-destructive",
    activeClass: "border-destructive bg-destructive",
  },
  high: {
    value: "high",
    label: "High",
    bar: "bg-warning",
    dot: "bg-warning",
    idleClass: "border-warning/35 bg-pastel-warning/75",
    idleText: "text-warning",
    activeClass: "border-warning bg-warning",
  },
  normal: {
    value: "normal",
    label: "Normal",
    bar: "bg-primary",
    dot: "bg-primary",
    idleClass: "border-pastel-info-border bg-pastel-info/75",
    idleText: "text-primary",
    activeClass: "border-primary bg-primary",
  },
  low: {
    value: "low",
    label: "Low",
    bar: "bg-success",
    dot: "bg-success",
    idleClass: "border-success/30 bg-pastel-success/75",
    idleText: "text-success",
    activeClass: "border-success bg-success",
  },
};

export function getPriorityMeta(
  priority?: string | null,
  mapNormalToLow = false,
): PriorityStyleMeta {
  const key = (priority ?? "normal").toLowerCase();
  if (key === "urgent") return PRIORITY_META.urgent;
  if (key === "high") return PRIORITY_META.high;
  if (key === "low" || (mapNormalToLow && key === "normal")) {
    return PRIORITY_META.low;
  }
  return PRIORITY_META.normal;
}

export function PriorityPill({
  priority,
  mapNormalToLow = false,
  className,
}: {
  priority?: string | null;
  mapNormalToLow?: boolean;
  className?: string;
}) {
  if (!priority) return null;
  const meta = getPriorityMeta(priority, mapNormalToLow);
  return (
    <View
      className={cn(
        "flex-row items-center gap-1 rounded-full border px-2 py-0.5",
        meta.idleClass,
        className,
      )}
    >
      <View className={cn("size-1.5 rounded-full", meta.dot)} />
      <Text
        numberOfLines={1}
        className={cn("text-micro font-bold", meta.idleText)}
      >
        {meta.label}
      </Text>
    </View>
  );
}

export function PriorityPicker<T extends PriorityLevel = PriorityLevel>({
  value,
  onChange,
  options = ["urgent", "high", "normal", "low"] as unknown as readonly T[],
  disabled = false,
}: {
  value: T;
  onChange: (next: T) => void;
  options?: readonly T[];
  disabled?: boolean;
}) {
  return (
    <View className="flex-row gap-1.5">
      {options.map((level) => {
        const active = value === level;
        const meta = PRIORITY_META[level];
        return (
          <Pressable
            key={`${level}-${active ? "on" : "off"}`}
            accessibilityRole="button"
            accessibilityLabel={`Priority ${meta.label}`}
            accessibilityState={{ selected: active, disabled }}
            disabled={disabled}
            onPress={() => onChange(level)}
            className={cn(
              "h-9 flex-1 flex-row items-center justify-center gap-1 rounded-xl border px-1.5",
              active ? meta.activeClass : meta.idleClass,
              disabled && "opacity-60",
            )}
          >
            <View
              className={cn(
                "size-2 rounded-full",
                active ? "bg-white" : meta.dot,
              )}
            />
            <Text
              numberOfLines={1}
              className={cn(
                "text-xs font-semibold",
                active ? "text-white" : meta.idleText,
              )}
            >
              {meta.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export interface StatusStyleMeta {
  dot: string;
  idleClass: string;
  idleText: string;
  activeClass: string;
}

export function getStatusMeta(raw?: string | null): StatusStyleMeta {
  const s = (raw ?? "").toLowerCase().trim();
  if (
    s.includes("done") ||
    s.includes("complete") ||
    s.includes("resolved") ||
    s.includes("approved") ||
    s.includes("paid")
  ) {
    return {
      dot: "bg-success",
      idleClass: "border-success/30 bg-pastel-success/75",
      idleText: "text-success",
      activeClass: "border-success bg-success",
    };
  }
  if (
    s.includes("block") ||
    s.includes("reject") ||
    s.includes("escalat") ||
    s.includes("overdue") ||
    s.includes("cancel")
  ) {
    return {
      dot: "bg-destructive",
      idleClass: "border-destructive/30 bg-destructive/8",
      idleText: "text-destructive",
      activeClass: "border-destructive bg-destructive",
    };
  }
  if (
    s.includes("progress") ||
    s.includes("review") ||
    s.includes("qa") ||
    s.includes("testing") ||
    s.includes("pending") ||
    s.includes("open")
  ) {
    return {
      dot: "bg-warning",
      idleClass: "border-warning/35 bg-pastel-warning/75",
      idleText: "text-warning",
      activeClass: "border-warning bg-warning",
    };
  }
  if (
    s.includes("plan") ||
    s.includes("design") ||
    s.includes("dev") ||
    s.includes("todo") ||
    s.includes("to do") ||
    s.includes("active")
  ) {
    return {
      dot: "bg-primary",
      idleClass: "border-pastel-info-border bg-pastel-info/75",
      idleText: "text-primary",
      activeClass: "border-primary bg-primary",
    };
  }
  return {
    dot: "bg-muted-foreground",
    idleClass: "border-border/80 bg-secondary/65",
    idleText: "text-muted-foreground",
    activeClass: "border-foreground bg-foreground",
  };
}

export function StatusPill({
  label,
  color,
  className,
}: {
  label?: string | null;
  color?: string | null;
  className?: string;
}) {
  if (!label) return null;
  const meta = getStatusMeta(label);
  return (
    <View
      className={cn(
        "flex-row items-center gap-1 rounded-full border px-2 py-0.5",
        meta.idleClass,
        className,
      )}
    >
      <View
        className={cn("size-1.5 rounded-full", !color && meta.dot)}
        style={color ? { backgroundColor: color } : undefined}
      />
      <Text
        numberOfLines={1}
        className={cn("text-micro font-semibold", meta.idleText)}
      >
        {label}
      </Text>
    </View>
  );
}
