import type { PropsWithChildren } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";

/**
 * Cross-platform keyboard-avoiding container:
 * - iOS: uses native `KeyboardAvoidingView` padding behavior
 * - Android & Web: lets the OS window/ScrollView handle keyboard avoidance with zero extra gap
 */
export function KeyboardSafeView({
  children,
  className,
  style,
  iosOffset = 0,
}: PropsWithChildren<{
  className?: string;
  style?: StyleProp<ViewStyle>;
  iosOffset?: number;
}>) {
  if (Platform.OS === "ios") {
    return (
      <KeyboardAvoidingView
        behavior="padding"
        keyboardVerticalOffset={iosOffset}
        className={className}
        style={style}
      >
        {children}
      </KeyboardAvoidingView>
    );
  }

  return (
    <View className={className} style={style}>
      {children}
    </View>
  );
}
