import { TextClassContext } from "@/components/ui/text";
import { cn } from "@/lib/utils";
import * as TabsPrimitive from "@rn-primitives/tabs";
import { Platform } from "react-native";

function Tabs({
  className,
  ...props
}: React.ComponentProps<typeof TabsPrimitive.Root>) {
  return (
    <TabsPrimitive.Root
      className={cn("flex flex-col gap-2", className)}
      {...props}
    />
  );
}

function TabsList({
  className,
  ...props
}: React.ComponentProps<typeof TabsPrimitive.List>) {
  return (
    <TabsPrimitive.List
      className={cn(
        "flex h-11 flex-row items-center justify-center gap-1 rounded-2xl border border-border/70 bg-secondary p-1",
        Platform.select({ web: "inline-flex w-fit", native: "mr-auto" }),
        className,
      )}
      {...props}
    />
  );
}

function TabsTrigger({
  className,
  android_ripple,
  ...props
}: React.ComponentProps<typeof TabsPrimitive.Trigger>) {
  const { value } = TabsPrimitive.useRootContext();
  const active = props.value === value;
  const isUnderline =
    typeof className === "string" && className.includes("bg-transparent");

  return (
    <TextClassContext.Provider
      value={cn(
        "text-xs font-medium text-muted-foreground",
        active && (isUnderline ? "font-bold text-foreground" : "font-semibold text-white"),
      )}
    >
      <TabsPrimitive.Trigger
        android_ripple={android_ripple ?? { color: "transparent" }}
        className={cn(
          "flex h-full flex-row items-center justify-center gap-1.5 rounded-xl border border-transparent px-3 py-0 shadow-none",
          Platform.select({
            web: "focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:outline-ring inline-flex cursor-default whitespace-nowrap transition-[color,background-color,box-shadow] focus-visible:outline-1 focus-visible:ring-[3px] disabled:pointer-events-none [&_svg]:pointer-events-none [&_svg]:shrink-0",
          }),
          props.disabled && "opacity-50",
          isUnderline
            ? "bg-transparent active:bg-transparent active:opacity-75"
            : active
              ? "border-brand-navy/20 bg-brand-navy shadow-xs shadow-black/10 active:bg-brand-navy/90"
              : "bg-transparent active:bg-muted/70",
          className,
        )}
        {...props}
      />
    </TextClassContext.Provider>
  );
}

function TabsContent({
  className,
  ...props
}: React.ComponentProps<typeof TabsPrimitive.Content>) {
  return (
    <TabsPrimitive.Content
      className={cn(Platform.select({ web: "flex-1 outline-none" }), className)}
      {...props}
    />
  );
}

export { Tabs, TabsContent, TabsList, TabsTrigger };
