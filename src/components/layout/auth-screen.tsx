import { router } from "expo-router";
import type { LucideIcon } from "lucide-react-native";
import { ChevronLeft } from "lucide-react-native";
import type { PropsWithChildren, ReactNode } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { AuthGlassBackdrop } from "@/components/layout/auth-glass-backdrop";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Text } from "@/components/ui/text";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import { cn } from "@/lib/utils";

export function AuthScreen({
  children,
  back = false,
  footer,
  className,
}: PropsWithChildren<{
  back?: boolean;
  footer?: ReactNode;
  className?: string;
}>) {
  return (
    <SafeAreaView className="bg-background relative flex-1">
      <AuthGlassBackdrop />
      <KeyboardAvoidingView
        className="flex-1"
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          className="flex-1"
          contentContainerClassName="grow"
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View
            className={cn(
              "mx-auto w-full max-w-md flex-1 px-6 pb-8 pt-6 sm:px-8",
              className,
            )}
          >
            <View className="mb-4 flex-row items-center justify-between">
              {back ? (
                <Button
                  variant="ghost"
                  size="icon"
                  className="-ml-3 size-11"
                  accessibilityLabel="Go back"
                  onPress={() =>
                    router.canGoBack()
                      ? router.back()
                      : router.replace("/sign-in")
                  }
                >
                  <Icon as={ChevronLeft} size={24} className="text-foreground" />
                </Button>
              ) : (
                <View />
              )}
              <ThemeToggle />
            </View>
            {children}
            {footer && <View className="mt-auto pt-10">{footer}</View>}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

export function AuthHeading({
  title,
  description,
  icon,
  tone = "blue",
}: {
  title: string;
  description: string;
  icon?: LucideIcon;
  tone?: "blue" | "green";
}) {
  return (
    <View className="gap-3">
      {icon && (
        <View
          className={cn(
            "mb-1 size-14 items-center justify-center rounded-2xl",
            tone === "green" ? "bg-success/10" : "bg-primary/10",
          )}
        >
          <Icon
            as={icon}
            size={28}
            className={tone === "green" ? "text-success" : "text-primary"}
          />
        </View>
      )}
      <Text
        role="heading"
        aria-level={1}
        className="text-[26px] font-bold leading-8 tracking-tight"
      >
        {title}
      </Text>
      <Text className="text-sm leading-[21px] text-muted-foreground">
        {description}
      </Text>
    </View>
  );
}

export function FieldError({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <Text
      role="alert"
      accessibilityLiveRegion="polite"
      className="mt-2 text-xs leading-5 text-destructive"
    >
      {message}
    </Text>
  );
}
