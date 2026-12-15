import { cva, type VariantProps } from "class-variance-authority";
import { Image } from "expo-image";
import { useId } from "react";
import { View } from "react-native";
import Svg, {
  Defs,
  LinearGradient,
  Path,
  RadialGradient,
  Rect,
  Stop,
} from "react-native-svg";

import { useAppColorScheme } from "@/hooks/use-color-scheme";
import { THEME } from "@/lib/theme";
import { cn } from "@/lib/utils";

const markVariants = cva("items-center justify-center overflow-hidden", {
  variants: {
    variant: {
      default: "bg-transparent",
      inverse:
        "border border-white/40 bg-white shadow-lg shadow-black/15 dark:border-white/15 dark:bg-card",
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
  const colorScheme = useAppColorScheme();
  const isDark = colorScheme === "dark";
  const { headerSurface, brightBlue } = THEME[colorScheme];
  const baseStart = isDark ? "#070B14" : "#061936";
  const baseEnd = isDark ? "#090F1C" : "#071E3F";
  const glowTopOpacity = isDark ? "0.14" : "0.34";
  const glowMidOpacity = isDark ? "0.05" : "0.1";
  const waveTopOpacity = isDark ? "0.12" : "0.28";
  const waveBottomOpacity = isDark ? "0.14" : "0.32";

  return (
    <Svg
      width="100%"
      height="100%"
      viewBox="0 0 390 844"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden
    >
      <Defs>
        <LinearGradient id="splash-base" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor={baseStart} />
          <Stop offset="0.5" stopColor={headerSurface} />
          <Stop offset="1" stopColor={baseEnd} />
        </LinearGradient>
        <RadialGradient id="splash-center-glow" cx="50%" cy="38%" r="48%">
          <Stop offset="0" stopColor={brightBlue} stopOpacity={glowTopOpacity} />
          <Stop offset="0.6" stopColor={brightBlue} stopOpacity={glowMidOpacity} />
          <Stop offset="1" stopColor={headerSurface} stopOpacity="0" />
        </RadialGradient>
        <LinearGradient id="splash-wave-top" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor={brightBlue} stopOpacity={waveTopOpacity} />
          <Stop offset="1" stopColor={headerSurface} stopOpacity="0" />
        </LinearGradient>
        <LinearGradient id="splash-wave-bottom" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor={brightBlue} stopOpacity={waveBottomOpacity} />
          <Stop offset="1" stopColor={baseEnd} stopOpacity="0.1" />
        </LinearGradient>
      </Defs>

      <Rect x="0" y="0" width="390" height="844" fill="url(#splash-base)" />
      <Rect
        x="0"
        y="0"
        width="390"
        height="844"
        fill="url(#splash-center-glow)"
      />
      {/* Top-left sweeping wave */}
      <Path
        d="M0 0 H390 V180 C280 250 160 120 0 260 Z"
        fill="url(#splash-wave-top)"
      />
      {/* Mid-diagonal silk wave */}
      <Path
        d="M0 470 C110 390 240 520 390 360 V844 H0 Z"
        fill="url(#splash-wave-bottom)"
      />
      {/* Bottom foreground wave */}
      <Path
        d="M0 640 C120 560 250 700 390 590 V844 H0 Z"
        fill={brightBlue}
        fillOpacity="0.16"
      />
    </Svg>
  );
}
