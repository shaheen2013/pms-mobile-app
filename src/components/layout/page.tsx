import type { PropsWithChildren } from "react";
import { ScrollView, View } from "react-native";

import { Text } from "@/components/ui/text";
import { cn } from "@/lib/utils";

export function Page({
  children,
  className,
  nativeID,
}: PropsWithChildren<{ className?: string; nativeID?: string }>) {
  return (
    <ScrollView
      nativeID={nativeID}
      className="flex-1 bg-background"
      contentContainerClassName={cn("gap-5 px-5 pb-8 pt-5", className)}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
    >
      {children}
    </ScrollView>
  );
}

export function PageHeading({
  title,
  description,
  className,
}: {
  title: string;
  description: string;
  className?: string;
}) {
  return (
    <View className={cn("gap-1.5", className)}>
      <Text
        role="heading"
        aria-level={1}
        className="text-2xl font-bold tracking-tight"
      >
        {title}
      </Text>
      <Text className="text-sm leading-5 text-muted-foreground">
        {description}
      </Text>
    </View>
  );
}
