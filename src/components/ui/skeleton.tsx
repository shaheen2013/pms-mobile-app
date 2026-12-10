import { useEffect } from "react";
import type { ComponentProps } from "react";
import type { View } from "react-native";
import Animated, {
  Easing,
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from "react-native-reanimated";

import { cn } from "@/lib/utils";

/**
 * React Native Reusables Skeleton powered by a UI-thread Reanimated opacity
 * pulse and global.css surface tokens.
 */
function Skeleton({
  className,
  style,
  ...props
}: ComponentProps<typeof View>) {
  const opacity = useSharedValue(0.5);

  useEffect(() => {
    opacity.value = withRepeat(
      withSequence(
        withTiming(0.9, {
          duration: 750,
          easing: Easing.inOut(Easing.ease),
        }),
        withTiming(0.45, {
          duration: 750,
          easing: Easing.inOut(Easing.ease),
        }),
      ),
      -1,
      false,
      undefined,
      ReduceMotion.System,
    );
  }, [opacity]);

  const pulseStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
  }));

  return (
    <Animated.View
      aria-hidden
      style={[pulseStyle, style]}
      className={cn("rounded-lg bg-muted-foreground/15", className)}
      {...props}
    />
  );
}

export { Skeleton };
