import { router } from "expo-router";
import { ArrowLeft } from "lucide-react-native";
import type { PropsWithChildren, ReactNode } from "react";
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
  return (
    <View className="flex-1 bg-muted dark:bg-background">
      <View className="mx-auto w-full max-w-2xl flex-1 bg-header-surface">
        <SafeAreaView
          edges={["top"]}
          className="flex-row items-center gap-3 px-4 py-3"
        >
          <Button
            variant="navyGhost"
            size="icon"
            className="size-10"
            accessibilityLabel="Go back"
            onPress={() => router.back()}
          >
            <Icon as={ArrowLeft} size={20} className="text-white" />
          </Button>
          <View className="flex-1 gap-0.5">
            <Text className="text-base font-bold text-white" numberOfLines={1}>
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
        <KeyboardSafeView className="flex-1 overflow-hidden rounded-t-2xl bg-background dark:border-t dark:border-border/50">
          {children}
        </KeyboardSafeView>
      </View>
    </View>
  );
}
