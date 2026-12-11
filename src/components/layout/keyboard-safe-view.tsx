import type { PropsWithChildren } from "react";
import { useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  View,
  type LayoutChangeEvent,
  type StyleProp,
  type ViewStyle,
} from "react-native";

import { useKeyboardHeight } from "@/hooks/use-keyboard-height";

/**
 * Cross-platform keyboard-avoiding container that works reliably on:
 * - Android 15/16+ edge-to-edge (where `adjustResize` no longer shrinks the window)
 * - Older Android (where `adjustResize` shrinks the window — avoids double padding)
 * - iOS (uses native `KeyboardAvoidingView` padding behavior)
 * - Web (plain View)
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
  const keyboardHeight = useKeyboardHeight();
  const [restingHeight, setRestingHeight] = useState(0);
  const [currentHeight, setCurrentHeight] = useState(0);

  if (Platform.OS === "web") {
    return (
      <View className={className} style={style}>
        {children}
      </View>
    );
  }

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

  function handleLayout(event: LayoutChangeEvent) {
    const next = Math.round(event.nativeEvent.layout.height);
    if (next <= 0) return;
    setCurrentHeight(next);
    if (keyboardHeight === 0) {
      setRestingHeight(next);
    }
  }

  // On Android <15 with adjustResize, the OS shrinks the window (currentHeight < restingHeight).
  // On Android 15/16 edge-to-edge, the OS keeps currentHeight === restingHeight, so we pad by
  // the exact remaining overlap so inputs and chat composers always stay above the keyboard.
  const windowShrunkBy =
    restingHeight > 0 && currentHeight > 0
      ? Math.max(0, restingHeight - currentHeight)
      : 0;
  const androidPaddingBottom =
    keyboardHeight > 0 ? Math.max(0, keyboardHeight - windowShrunkBy) : 0;

  return (
    <View
      onLayout={handleLayout}
      className={className}
      style={[
        style,
        androidPaddingBottom > 0 ? { paddingBottom: androidPaddingBottom } : null,
      ]}
    >
      {children}
    </View>
  );
}
