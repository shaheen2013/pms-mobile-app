import { Appearance, Platform } from "react-native";
import { colorScheme as cssColorScheme } from "react-native-css";

export const DEFAULT_COLOR_SCHEME = "light" as const;

export function applyDefaultAppearance() {
  // Expo Go also needs the JS override; app.json applies to our native builds.
  if (Platform.OS !== "web") {
    Appearance.setColorScheme(DEFAULT_COLOR_SCHEME);
    cssColorScheme.set(DEFAULT_COLOR_SCHEME);
  }
}
