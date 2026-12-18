import { useEffect, useState } from "react";
import { Keyboard, Platform } from "react-native";

/**
 * Tracks the active soft-keyboard height in pixels on iOS and Android
 * (always 0 on web). Listens to both `will` (iOS pre-animation) and `did`
 * (Android + iOS floating/split keyboard fallback) events.
 */
export function useKeyboardHeight(): number {
  const [height, setHeight] = useState(() => {
    if (Platform.OS === "web") return 0;
    return Math.max(0, Math.round(Keyboard.metrics?.()?.height ?? 0));
  });

  useEffect(() => {
    if (Platform.OS === "web") return;

    const updateHeight = (raw?: number) => {
      const next = Math.max(0, Math.round(raw ?? 0));
      setHeight((prev) => (prev === next ? prev : next));
    };

    const subs = [
      Keyboard.addListener("keyboardDidShow", (event) => {
        updateHeight(event.endCoordinates?.height);
      }),
      Keyboard.addListener("keyboardDidHide", () => {
        updateHeight(0);
      }),
    ];

    if (Platform.OS === "ios") {
      subs.push(
        Keyboard.addListener("keyboardWillShow", (event) => {
          updateHeight(event.endCoordinates?.height);
        }),
        Keyboard.addListener("keyboardWillHide", () => {
          updateHeight(0);
        }),
      );
    }

    return () => {
      for (const sub of subs) {
        sub.remove();
      }
    };
  }, []);

  return height;
}
