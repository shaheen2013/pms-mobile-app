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
    <SafeAreaView className="relative flex-1 overflow-hidden bg-[#0B2E5B]">
      <StatusBar style="light" />
      <View pointerEvents="none" className="absolute inset-x-0 bottom-0 h-72">
        <BrandWaves />
      </View>
      <View className="flex-1 items-center justify-center px-6 pb-20">
        <BrandMark size={80} variant="inverse" />
        <Text
          role="heading"
          aria-level={1}
          className="mt-6 text-[24px] font-bold tracking-tight text-white"
        >
          Mediusware PMS
        </Text>
        <Text className="mt-1.5 text-[13px] text-[#B8D0EB]">
          Project Management System
        </Text>
        <View
          accessibilityRole="progressbar"
          accessibilityLabel="Checking your session"
          className="mt-16 items-center gap-3.5"
        >
          <View className="animate-spin motion-reduce:animate-none">
            <Icon as={LoaderCircle} size={32} className="text-white/90" />
          </View>
          <Text className="text-[13px] font-medium text-[#E2E8F0]">
            Checking your session...
          </Text>
        </View>
      </View>
    </SafeAreaView>
  );
}
