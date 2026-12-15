import { router } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect, useState } from "react";
import { View } from "react-native";
import Animated, {
  Easing,
  FadeIn,
  FadeInUp,
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
  ZoomIn,
} from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";

import { BrandMark, BrandWaves } from "@/components/brand/brand-mark";
import { Text } from "@/components/ui/text";
import { useAuthStore } from "@/store/use-auth-store";

function PulseDot({ delay }: { delay: number }) {
  const opacity = useSharedValue(0.3);
  const scale = useSharedValue(0.85);

  useEffect(() => {
    opacity.value = withDelay(
      delay,
      withRepeat(
        withSequence(
          withTiming(1, { duration: 480, easing: Easing.inOut(Easing.ease) }),
          withTiming(0.3, { duration: 480, easing: Easing.inOut(Easing.ease) }),
        ),
        -1,
        false,
      ),
    );
    scale.value = withDelay(
      delay,
      withRepeat(
        withSequence(
          withTiming(1.15, { duration: 480, easing: Easing.inOut(Easing.ease) }),
          withTiming(0.85, { duration: 480, easing: Easing.inOut(Easing.ease) }),
        ),
        -1,
        false,
      ),
    );
  }, [delay, opacity, scale]);

  const dotStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ scale: scale.value }],
  }));

  return (
    <Animated.View
      style={dotStyle}
      className="size-2 rounded-full bg-bright-blue"
    />
  );
}

export default function SplashScreen() {
  const hydrateSession = useAuthStore((s) => s.hydrateSession);
  const isHydrated = useAuthStore((s) => s.isHydrated);
  const signedIn = useAuthStore((s) => s.signedIn);
  const hasSelectedWorkspace = useAuthStore((s) => s.hasSelectedWorkspace);
  const hasSeenOnboarding = useAuthStore((s) => s.hasSeenOnboarding);
  const [minElapsed, setMinElapsed] = useState(false);

  const haloScale = useSharedValue(0.96);
  const haloOpacity = useSharedValue(0.35);
  const markFloat = useSharedValue(0);

  useEffect(() => {
    haloScale.value = withRepeat(
      withSequence(
        withTiming(1.14, { duration: 1400, easing: Easing.inOut(Easing.ease) }),
        withTiming(0.96, { duration: 1400, easing: Easing.inOut(Easing.ease) }),
      ),
      -1,
      false,
    );
    haloOpacity.value = withRepeat(
      withSequence(
        withTiming(0.7, { duration: 1400, easing: Easing.inOut(Easing.ease) }),
        withTiming(0.35, { duration: 1400, easing: Easing.inOut(Easing.ease) }),
      ),
      -1,
      false,
    );
    markFloat.value = withRepeat(
      withSequence(
        withTiming(-4, { duration: 1500, easing: Easing.inOut(Easing.ease) }),
        withTiming(0, { duration: 1500, easing: Easing.inOut(Easing.ease) }),
      ),
      -1,
      false,
    );
  }, [haloOpacity, haloScale, markFloat]);

  useEffect(() => {
    void hydrateSession();
    const timer = setTimeout(() => setMinElapsed(true), 800);
    return () => clearTimeout(timer);
  }, [hydrateSession]);

  useEffect(() => {
    if (!isHydrated || !minElapsed) return;
    if (signedIn) {
      router.replace(hasSelectedWorkspace ? "/home" : "/workspaces");
    } else if (!hasSeenOnboarding) {
      router.replace("/onboarding");
    } else {
      router.replace("/sign-in");
    }
  }, [
    isHydrated,
    minElapsed,
    signedIn,
    hasSelectedWorkspace,
    hasSeenOnboarding,
  ]);

  const haloStyle = useAnimatedStyle(() => ({
    transform: [{ scale: haloScale.value }],
    opacity: haloOpacity.value,
  }));

  const floatStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: markFloat.value }],
  }));

  return (
    <SafeAreaView className="relative flex-1 overflow-hidden bg-header-surface">
      <StatusBar style="light" />
      <View pointerEvents="none" className="absolute inset-0">
        <BrandWaves />
      </View>

      <View className="flex-1 items-center justify-between px-6 pb-12 pt-10">
        <View />

        <View className="items-center">
          <View className="items-center justify-center">
            <Animated.View
              style={haloStyle}
              className="absolute size-48 rounded-full border border-white/15 bg-bright-blue/15"
            />
            <Animated.View
              entering={ZoomIn.springify()
                .damping(15)
                .stiffness(150)
                .reduceMotion(ReduceMotion.System)}
            >
              <Animated.View
                style={floatStyle}
                className="rounded-3xl border border-white/25 bg-white/12 p-3 shadow-2xl shadow-black/30"
              >
                <BrandMark size={112} variant="inverse" />
              </Animated.View>
            </Animated.View>
          </View>

          <Animated.View
            entering={FadeInUp.delay(140)
              .duration(400)
              .reduceMotion(ReduceMotion.System)}
            className="mt-9 items-center"
          >
            <Text
              variant="display"
              className="text-center tracking-tight text-primary-foreground"
            >
              Mediusware PMS
            </Text>
          </Animated.View>
        </View>

        <Animated.View
          entering={FadeIn.delay(240)
            .duration(360)
            .reduceMotion(ReduceMotion.System)}
          accessibilityRole="progressbar"
          accessibilityLabel="Checking your session"
          className="flex-row items-center gap-2.5"
        >
          <PulseDot delay={0} />
          <PulseDot delay={160} />
          <PulseDot delay={320} />
        </Animated.View>
      </View>
    </SafeAreaView>
  );
}
