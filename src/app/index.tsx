import { router } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { ShieldCheck, Sparkles } from "lucide-react-native";
import { useEffect, useState } from "react";
import { View } from "react-native";
import Animated, {
  Easing,
  FadeInDown,
  FadeInUp,
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
  ZoomIn,
} from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";

import { BrandMark, BrandWaves } from "@/components/brand/brand-mark";
import { Badge } from "@/components/ui/badge";
import { Icon } from "@/components/ui/icon";
import { Progress } from "@/components/ui/progress";
import { Text } from "@/components/ui/text";
import { useAuthStore } from "@/store/use-auth-store";

export default function SplashScreen() {
  const hydrateSession = useAuthStore((s) => s.hydrateSession);
  const isHydrated = useAuthStore((s) => s.isHydrated);
  const signedIn = useAuthStore((s) => s.signedIn);
  const hasSelectedWorkspace = useAuthStore((s) => s.hasSelectedWorkspace);
  const hasSeenOnboarding = useAuthStore((s) => s.hasSeenOnboarding);
  const [minElapsed, setMinElapsed] = useState(false);
  const [progressValue, setProgressValue] = useState(20);

  const haloScale = useSharedValue(1);
  const haloOpacity = useSharedValue(0.42);
  const markFloat = useSharedValue(0);

  useEffect(() => {
    haloScale.value = withRepeat(
      withSequence(
        withTiming(1.16, { duration: 1200, easing: Easing.inOut(Easing.ease) }),
        withTiming(1, { duration: 1200, easing: Easing.inOut(Easing.ease) }),
      ),
      -1,
      false,
    );
    haloOpacity.value = withRepeat(
      withSequence(
        withTiming(0.85, { duration: 1200, easing: Easing.inOut(Easing.ease) }),
        withTiming(0.42, { duration: 1200, easing: Easing.inOut(Easing.ease) }),
      ),
      -1,
      false,
    );
    markFloat.value = withRepeat(
      withSequence(
        withTiming(-5, { duration: 1400, easing: Easing.inOut(Easing.ease) }),
        withTiming(0, { duration: 1400, easing: Easing.inOut(Easing.ease) }),
      ),
      -1,
      false,
    );
  }, [haloOpacity, haloScale, markFloat]);

  useEffect(() => {
    void hydrateSession();
    const midTimer = setTimeout(() => setProgressValue(68), 260);
    const doneTimer = setTimeout(() => {
      setProgressValue(100);
      setMinElapsed(true);
    }, 950);
    return () => {
      clearTimeout(midTimer);
      clearTimeout(doneTimer);
    };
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
    <SafeAreaView className="relative flex-1 overflow-hidden bg-brand-navy">
      <StatusBar style="light" />
      <View pointerEvents="none" className="absolute inset-0">
        <BrandWaves />
      </View>

      <View className="flex-1 justify-between px-6 pb-8 pt-6">
        <Animated.View
          entering={FadeInDown.delay(80)
            .duration(360)
            .reduceMotion(ReduceMotion.System)}
          className="items-center"
        >
          <Badge
            variant="secondary"
            className="gap-1.5 rounded-full border border-white/15 bg-white/10 px-3.5 py-1.5"
          >
            <Icon
              as={Sparkles}
              size={13}
              className="text-primary-foreground"
            />
            <Text className="text-caption font-semibold text-primary-foreground">
              Workspace Companion
            </Text>
          </Badge>
        </Animated.View>

        <View className="items-center">
          <View className="items-center justify-center">
            <Animated.View
              style={haloStyle}
              className="absolute size-36 rounded-full border border-white/20 bg-bright-blue/20"
            />
            <Animated.View
              entering={ZoomIn.springify()
                .damping(14)
                .stiffness(150)
                .reduceMotion(ReduceMotion.System)}
            >
              <Animated.View
                style={floatStyle}
                className="rounded-3xl border border-white/25 bg-white/12 p-2.5 shadow-2xl shadow-black/30"
              >
                <BrandMark size={88} variant="inverse" />
              </Animated.View>
            </Animated.View>
          </View>

          <Animated.View
            entering={FadeInUp.delay(140)
              .duration(420)
              .reduceMotion(ReduceMotion.System)}
            className="mt-8 items-center gap-2"
          >
            <Text
              variant="display"
              className="text-center tracking-tight text-primary-foreground"
            >
              Mediusware PMS
            </Text>
            <Text className="text-center text-sm font-medium text-primary-foreground/80">
              Plan · Collaborate · Deliver
            </Text>
          </Animated.View>
        </View>

        <Animated.View
          entering={FadeInUp.delay(240)
            .duration(420)
            .reduceMotion(ReduceMotion.System)}
          accessibilityRole="progressbar"
          accessibilityLabel="Checking your session"
          className="items-center gap-3.5"
        >
          <View className="w-full max-w-xs gap-2.5 rounded-2xl border border-white/15 bg-white/10 px-4 py-3.5">
            <View className="flex-row items-center justify-between gap-2">
              <View className="flex-row items-center gap-2">
                <Icon
                  as={ShieldCheck}
                  size={15}
                  className="text-primary-foreground/90"
                />
                <Text className="text-caption font-medium text-primary-foreground">
                  {signedIn
                    ? "Opening your workspace..."
                    : "Checking your session..."}
                </Text>
              </View>
              <Text className="text-micro font-semibold text-primary-foreground/80">
                {isHydrated ? `${progressValue}%` : "..."}
              </Text>
            </View>
            <Progress
              value={isHydrated ? Math.max(progressValue, 85) : progressValue}
              className="h-1.5 bg-white/15"
              indicatorClassName="bg-bright-blue"
            />
          </View>
          <Text className="text-micro font-medium text-primary-foreground/60">
            Mediusware Project Management
          </Text>
        </Animated.View>
      </View>
    </SafeAreaView>
  );
}
