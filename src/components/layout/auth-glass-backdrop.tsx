import { GlassView } from "expo-glass-effect";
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

export function AuthGlassBackdrop() {
  const colorScheme = useAppColorScheme();
  const { pastelInfo, pastelPlanning, pastelSuccess, brightBlue, background } =
    THEME[colorScheme];

  return (
    <View
      pointerEvents="none"
      className="bg-background absolute inset-0 overflow-hidden"
    >
      <Svg
        width="100%"
        height="100%"
        viewBox="0 0 400 840"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden
      >
        <Defs>
          {/* Soft top-right corner atmosphere */}
          <RadialGradient id="mesh-top-right" cx="88%" cy="6%" r="48%">
            <Stop offset="0" stopColor={pastelInfo} stopOpacity="0.95" />
            <Stop offset="0.55" stopColor={pastelInfo} stopOpacity="0.4" />
            <Stop offset="1" stopColor={background} stopOpacity="0" />
          </RadialGradient>

          {/* Bottom-left cool sky aurora */}
          <RadialGradient id="mesh-bottom-left" cx="14%" cy="94%" r="58%">
            <Stop offset="0" stopColor={brightBlue} stopOpacity="0.14" />
            <Stop offset="0.35" stopColor={pastelInfo} stopOpacity="0.85" />
            <Stop offset="1" stopColor={background} stopOpacity="0" />
          </RadialGradient>

          {/* Bottom-right soft lavender/planning aurora */}
          <RadialGradient id="mesh-bottom-right" cx="88%" cy="92%" r="54%">
            <Stop offset="0" stopColor={pastelPlanning} stopOpacity="0.95" />
            <Stop offset="0.5" stopColor={pastelPlanning} stopOpacity="0.45" />
            <Stop offset="1" stopColor={background} stopOpacity="0" />
          </RadialGradient>

          {/* Center-bottom mint/success accent */}
          <RadialGradient id="mesh-bottom-center" cx="52%" cy="98%" r="42%">
            <Stop offset="0" stopColor={pastelSuccess} stopOpacity="0.7" />
            <Stop offset="0.6" stopColor={pastelInfo} stopOpacity="0.25" />
            <Stop offset="1" stopColor={background} stopOpacity="0" />
          </RadialGradient>

          {/* Subtle silk glass ribbon gradient */}
          <LinearGradient id="silk-wave" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={brightBlue} stopOpacity="0.07" />
            <Stop offset="0.5" stopColor={pastelPlanning} stopOpacity="0.22" />
            <Stop offset="1" stopColor={pastelInfo} stopOpacity="0.12" />
          </LinearGradient>
        </Defs>

        <Rect x="0" y="0" width="400" height="840" fill="url(#mesh-top-right)" />
        <Rect
          x="0"
          y="0"
          width="400"
          height="840"
          fill="url(#mesh-bottom-left)"
        />
        <Rect
          x="0"
          y="0"
          width="400"
          height="840"
          fill="url(#mesh-bottom-right)"
        />
        <Rect
          x="0"
          y="0"
          width="400"
          height="840"
          fill="url(#mesh-bottom-center)"
        />

        {/* Delicate Apple-style translucent silk wave at the bottom */}
        <Path
          d="M0 720 C95 680 185 755 280 712 C335 688 375 696 400 710 L400 840 L0 840 Z"
          fill="url(#silk-wave)"
        />
        <Path
          d="M0 720 C95 680 185 755 280 712 C335 688 375 696 400 710"
          fill="none"
          stroke={background}
          strokeOpacity="0.75"
          strokeWidth="1.5"
        />
      </Svg>

      {/* Native Apple Liquid Glass refraction layer */}
      <GlassView
        glassEffectStyle="clear"
        colorScheme={colorScheme}
        className="absolute inset-0"
      />
    </View>
  );
}
