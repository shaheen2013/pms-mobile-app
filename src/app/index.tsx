import { router } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { LoaderCircle } from "lucide-react-native";
import { useEffect, useState } from "react";
import { View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { BrandMark, BrandWaves } from "@/components/brand/brand-mark";
import { Icon } from "@/components/ui/icon";
import { Text } from "@/components/ui/text";
import { useAuthStore } from "@/store/use-auth-store";

export default function SplashScreen() {
  const hydrateSession = useAuthStore((s) => s.hydrateSession);
  const isHydrated = useAuthStore((s) => s.isHydrated);
  const signedIn = useAuthStore((s) => s.signedIn);
  const hasSelectedWorkspace = useAuthStore((s) => s.hasSelectedWorkspace);
  const hasSeenOnboarding = useAuthStore((s) => s.hasSeenOnboarding);
  const [minElapsed, setMinElapsed] = useState(false);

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

  return (
    <SafeAreaView className="bg-brand-navy relative flex-1 overflow-hidden">
      <StatusBar style="light" />
      <View pointerEvents="none" className="absolute inset-0">
        <BrandWaves />
      </View>
      <View className="flex-1 items-center justify-center px-6 pb-16">
        <View className="rounded-3xl bg-white/10 p-2">
          <BrandMark size={88} variant="inverse" />
        </View>
        <Text
          variant="display"
          className="text-primary-foreground mt-7"
        >
          Mediusware PMS
        </Text>
        <Text variant="small" className="mt-1.5 font-normal text-blue-200">
          Project Management System
        </Text>
        <View
          accessibilityRole="progressbar"
          accessibilityLabel="Checking your session"
          className="mt-16 items-center gap-4"
        >
          <View className="animate-spin motion-reduce:animate-none">
            <Icon
              as={LoaderCircle}
              size={38}
              className="text-primary-foreground"
            />
          </View>
          <Text variant="small" className="text-blue-100">
            Checking your session...
          </Text>
        </View>
      </View>
    </SafeAreaView>
  );
}
