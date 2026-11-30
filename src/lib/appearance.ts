import { Appearance, Platform } from 'react-native';

export const DEFAULT_COLOR_SCHEME = 'light' as const;

export function applyDefaultAppearance() {
  // Expo Go also needs the JS override; app.json applies to our native builds.
  if (Platform.OS !== 'web') Appearance.setColorScheme(DEFAULT_COLOR_SCHEME);
}
