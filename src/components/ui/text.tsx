import { cn } from "@/lib/utils";
import { Slot } from "@rn-primitives/slot";
import { cva, type VariantProps } from "class-variance-authority";
import * as React from "react";
import { Platform, Text as RNText, type Role } from "react-native";

const textVariants = cva(
  cn(
    "font-sans text-foreground text-base",
    Platform.select({
      web: "select-text",
    }),
  ),
  {
    variants: {
      variant: {
        default: "",
        h1: cn(
          "text-center text-4xl font-extrabold tracking-tight",
          Platform.select({ web: "scroll-m-20 text-balance" }),
        ),
        h2: cn(
          "border-border border-b pb-2 text-3xl font-semibold tracking-tight",
          Platform.select({ web: "scroll-m-20 first:mt-0" }),
        ),
        h3: cn(
          "text-2xl font-bold leading-snug tracking-tight",
          Platform.select({ web: "scroll-m-20" }),
        ),
        h4: cn(
          "text-xl font-bold tracking-tight",
          Platform.select({ web: "scroll-m-20" }),
        ),
        display: cn(
          "text-3xl font-bold tracking-tight",
          Platform.select({ web: "scroll-m-20" }),
        ),
        p: "mt-3 leading-7 sm:mt-6",
        blockquote: "mt-4 border-l-2 pl-3 italic sm:mt-6 sm:pl-6",
        code: cn(
          "bg-muted relative rounded px-[0.3rem] py-[0.2rem] font-mono text-sm font-semibold",
        ),
        lead: "text-muted-foreground text-xl",
        large: "text-lg font-semibold",
        small: "text-sm font-medium leading-none",
        muted: "text-muted-foreground text-sm leading-relaxed",
        caption: "text-muted-foreground text-caption leading-normal",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  },
);

type TextVariantProps = VariantProps<typeof textVariants>;

type TextVariant = NonNullable<TextVariantProps["variant"]>;

const ROLE: Partial<Record<TextVariant, Role>> = {
  h1: "heading",
  h2: "heading",
  h3: "heading",
  h4: "heading",
  blockquote: Platform.select({ web: "blockquote" as Role }),
  code: Platform.select({ web: "code" as Role }),
};

const ARIA_LEVEL: Partial<Record<TextVariant, string>> = {
  h1: "1",
  h2: "2",
  h3: "3",
  h4: "4",
};

const TextClassContext = React.createContext<string | undefined>(undefined);

const INTER_FONT_MAP = {
  bold: "Inter_700Bold",
  semibold: "Inter_600SemiBold",
  medium: "Inter_500Medium",
  regular: "Inter_400Regular",
} as const;

function resolveInterFont(classes: string) {
  if (classes.includes("font-mono")) return undefined;
  if (classes.includes("font-bold") || classes.includes("font-extrabold")) {
    return INTER_FONT_MAP.bold;
  }
  if (classes.includes("font-semibold")) return INTER_FONT_MAP.semibold;
  if (classes.includes("font-medium")) return INTER_FONT_MAP.medium;
  return INTER_FONT_MAP.regular;
}

function Text({
  className,
  asChild = false,
  variant = "default",
  style,
  maxFontSizeMultiplier = 1.25,
  ...props
}: React.ComponentProps<typeof RNText> &
  TextVariantProps & {
    asChild?: boolean;
  }) {
  const textClass = React.useContext(TextClassContext);
  const Component = asChild ? Slot : RNText;
  const mergedClassName = cn(textVariants({ variant }), textClass, className);
  const fontFamily = resolveInterFont(mergedClassName);
  const androidMetrics =
    Platform.OS === "android"
      ? ({ includeFontPadding: false } as const)
      : undefined;
  return (
    <Component
      className={mergedClassName}
      maxFontSizeMultiplier={maxFontSizeMultiplier}
      style={[
        fontFamily ? { fontFamily } : undefined,
        androidMetrics,
        style,
      ]}
      role={variant ? ROLE[variant] : undefined}
      aria-level={variant ? ARIA_LEVEL[variant] : undefined}
      {...props}
    />
  );
}

export { Text, TextClassContext };
