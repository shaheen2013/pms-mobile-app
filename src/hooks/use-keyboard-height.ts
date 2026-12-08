import { useEffect, useState } from "react";
import { Keyboard, Platform } from "react-native";

/**
 * Tracks the active soft-keyboard height in pixels on iOS and Android
 * (always 0 on web). Useful inside Portal/Overlay bottom sheets where
 * edge-to-edge Android windows do not resize the overlay automatically.
 */
export function useKeyboardHeight(): number {
  const [height, setHeight] = useState(() => {
    if (Platform.OS === "web") return 0;
    return Math.max(0, Math.round(Keyboard.metrics?.()?.height ?? 0));
  });

  useEffect(() => {
    if (Platform.OS === "web") return;

    const showEvent =
      Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow";
    const hideEvent =
      Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide";

    const showSub = Keyboard.addListener(showEvent, (event) => {
      const next = Math.max(0, Math.round(event.endCoordinates?.height ?? 0));
      setHeight(next);
    });
    const hideSub = Keyboard.addListener(hideEvent, () => {
      setHeight(0);
    });

    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  return height;
}
