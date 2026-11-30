import { cva, type VariantProps } from "class-variance-authority";
import { Image } from "expo-image";
import { useId } from "react";
import { View } from "react-native";
import Svg, { Defs, LinearGradient, Path, Stop } from "react-native-svg";

import { cn } from "@/lib/utils";

const markVariants = cva("items-center justify-center overflow-hidden", {
  variants: {
    variant: {
      default: "bg-transparent",
      inverse: "border border-white/40 bg-white shadow-lg shadow-black/15",
    },
  },
  defaultVariants: { variant: "default" },
});

export function BrandMark({
  size = 40,
  variant = "default",
  className,
}: VariantProps<typeof markVariants> & { size?: number; className?: string }) {
  const inverse = variant === "inverse";
  const gradientId = `brand-wave-${useId().replace(/:/g, "")}`;

  if (!inverse) {
    return (
      <View
        accessibilityLabel="Mediusware"
        className={cn(markVariants({ variant }), className)}
        style={{ width: size, height: size, borderRadius: size * 0.23 }}
      >
        <Image
          source={require("../../../assets/auth/brand-badge.png")}
          contentFit="contain"
          style={{ width: size, height: size }}
          accessibilityLabel="Mediusware logo"
        />
      </View>
    );
  }

  return (
    <View
      accessibilityLabel="Mediusware"
      className={cn(markVariants({ variant }), className)}
      style={{ width: size, height: size, borderRadius: size * 0.23 }}
    >
      <Svg
        width={size * 0.76}
        height={size * 0.76}
        viewBox="0 0 48 48"
        aria-hidden
      >
        <Defs>
          <LinearGradient id={gradientId} x1="0" y1="1" x2="1" y2="0">
            <Stop offset="0" stopColor={inverse ? "#25c6fa" : "#ffffff"} />
            <Stop offset="1" stopColor={inverse ? "#0060ce" : "#d7f4ff"} />
          </LinearGradient>
        </Defs>
        <Path
          d="M7 30 17 18c1.1-1.4 2.7-.8 2.4 1l-2 10c-.4 1.8 1.2 2.3 2.5.9L32 17c1.2-1.3 2.7-.6 2.1 1.2l-3.3 10.5c-.6 1.9.9 2.7 2.2 1.2L42 19"
          fill="none"
          stroke={`url(#${gradientId})`}
          strokeWidth="4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </Svg>
    </View>
  );
}

export function BrandWaves() {
  return (
    <Svg
      width="100%"
      height="100%"
      viewBox="0 0 390 230"
      preserveAspectRatio="none"
      aria-hidden
    >
      <Defs>
        <LinearGradient id="splash-wave" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor="#0b5583" stopOpacity="0.7" />
          <Stop offset="1" stopColor="#064275" stopOpacity="0.35" />
        </LinearGradient>
      </Defs>
      <Path
        d="M0 155C77 107 127 223 208 152S317 44 390 31V230H0Z"
        fill="url(#splash-wave)"
      />
      <Path
        d="M0 198C86 156 148 233 239 193S338 126 390 122V230H0Z"
        fill="#0c4874"
        opacity="0.62"
      />
    </Svg>
  );
}
