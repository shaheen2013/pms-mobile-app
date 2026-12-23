import { router } from "expo-router";
import { ArrowLeft } from "lucide-react-native";
import { useId, type PropsWithChildren, type ReactNode } from "react";
import Svg, { Defs, LinearGradient, Stop, Rect } from "react-native-svg";
import { View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { KeyboardSafeView } from "@/components/layout/keyboard-safe-view";

import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Text } from "@/components/ui/text";

export function FeatureScreen({
  title,
  subtitle,
  actions,
  children,
}: PropsWithChildren<{
  title: string;
  subtitle?: string;
  actions?: ReactNode;
}>) {
  const gradientId = useId();
  return (
    <View className="flex-1 bg-muted dark:bg-background">
      <View className="mx-auto w-full max-w-2xl flex-1 bg-header-surface">
        <View pointerEvents="none" className="absolute inset-x-0 top-0 h-48"><Svg width="100%" height="100%"><Defs><LinearGradient id={gradientId} x1="0" y1="0" x2="1" y2="0"><Stop offset="0" stopColor="#12315a" /><Stop offset="1" stopColor="#194b91" /></LinearGradient></Defs><Rect width="100%" height="100%" fill={`url(#${gradientId})`} /></Svg></View>
                <SafeAreaView
          edges={["top"]}
          className="flex-row items-center gap-3 px-4 py-3.5"
        >
          <Button
            variant="navyGhost"
            size="icon"
            className="size-10 rounded-full bg-white/15"
            accessibilityLabel="Go back"
            onPress={() => router.back()}
          >
            <Icon as={ArrowLeft} size={20} className="text-white" />
          </Button>
          <View className="min-w-0 flex-1 gap-0.5">
            <Text className="text-lg font-bold text-white" numberOfLines={1}>
              {title}
            </Text>
            {subtitle ? (
              <Text
                className="text-xs text-blue-200 dark:text-slate-400"
                numberOfLines={1}
              >
                {subtitle}
              </Text>
            ) : null}
          </View>
          {actions}
        </SafeAreaView>

        <KeyboardSafeView className="flex-1 overflow-hidden rounded-t-[28px] bg-background dark:border-t dark:border-border/50">
          {children}
        </KeyboardSafeView>
      </View>
    </View>
  );
}
