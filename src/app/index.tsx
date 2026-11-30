import { router } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { LoaderCircle } from "lucide-react-native";
import { useEffect } from "react";
import { View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { BrandMark, BrandWaves } from "@/components/brand/brand-mark";
import { Icon } from "@/components/ui/icon";
import { Text } from "@/components/ui/text";
import { useSession } from "@/features/workspace/provider";

export default function WelcomeScreen() {
  const { session } = useSession();

  useEffect(() => {
    const timer = setTimeout(
      () => router.replace(session.signedIn ? "/home" : "/sign-in"),
      1200,
    );
    return () => clearTimeout(timer);
  }, [session.signedIn]);

  return (
    <SafeAreaView className="relative flex-1 overflow-hidden bg-brand-navy">
      <StatusBar style="light" />
      <View pointerEvents="none" className="absolute inset-x-0 bottom-0 h-64">
        <BrandWaves />
      </View>
      <View className="flex-1 items-center justify-center px-6 pb-24">
        <BrandMark size={88} variant="inverse" />
        <Text
          role="heading"
          aria-level={1}
          className="mt-6 text-[30px] font-bold tracking-tight text-white"
        >
          Mediusware PMS
        </Text>
        <Text className="mt-2 text-[15px] text-blue-100">
          Project Management System
        </Text>
      </View>
      <View
        accessibilityRole="progressbar"
        accessibilityLabel="Preparing your workspace"
        className="absolute inset-x-0 bottom-24 items-center gap-5"
      >
        {/* Reanimated CSS transforms target a native View, not the SVG icon. */}
        <View className="animate-spin motion-reduce:animate-none">
          <Icon as={LoaderCircle} size={32} className="text-sky-400" />
        </View>
        <Text className="text-xs text-blue-100">
          Preparing your workspace...
        </Text>
      </View>
    </SafeAreaView>
  );
}
