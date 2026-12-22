import * as SecureStore from "expo-secure-store";
import * as SystemUI from "expo-system-ui";
import { Appearance, Platform } from "react-native";
import { colorScheme as cssColorScheme } from "react-native-css";
import { create } from "zustand";

import { DEFAULT_COLOR_SCHEME } from "@/lib/appearance";
import { THEME } from "@/lib/theme";

export type ColorScheme = "light" | "dark";
export type ThemePreference = "light" | "dark" | "system";

const THEME_STORAGE_KEY = "mediusware_pms_theme_v1";

function resolveSystemScheme(): ColorScheme {
  if (Platform.OS === "web") {
    if (
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function"
    ) {
      return window.matchMedia("(prefers-color-scheme: dark)").matches
        ? "dark"
        : "light";
    }
    return DEFAULT_COLOR_SCHEME;
  }
  return Appearance.getColorScheme() === "dark" ? "dark" : "light";
}

function resolvePreference(preference: ThemePreference): ColorScheme {
  return preference === "system" ? resolveSystemScheme() : preference;
}

const WEB_DARK_VARS: Record<string, string> = {
  "--background": "222 47% 7%",
  "--foreground": "214 32% 96%",
  "--card": "222 40% 11%",
  "--card-foreground": "214 32% 96%",
  "--popover": "222 40% 11%",
  "--popover-foreground": "214 32% 96%",
  "--primary": "214 92% 62%",
  "--primary-foreground": "0 0% 100%",
  "--secondary": "222 32% 16%",
  "--secondary-foreground": "214 32% 96%",
  "--muted": "222 32% 15%",
  "--muted-foreground": "215 20% 66%",
  "--accent": "216 48% 18%",
  "--accent-foreground": "214 92% 72%",
  "--border": "222 28% 21%",
  "--input": "222 28% 23%",
  "--ring": "214 92% 62%",
  "--brand-navy": "214 85% 48%",
  "--header-surface": "222 44% 9%",
  "--bright-blue": "214 92% 62%",
  "--pastel-success": "143 42% 16%",
  "--pastel-info": "214 55% 18%",
  "--pastel-info-border": "214 55% 28%",
  "--pastel-planning": "263 42% 19%",
  "--pastel-warning": "38 48% 18%",
  "--selected-surface": "214 52% 16%",
  "--planning": "263 85% 74%",
  "--success": "142 65% 56%",
  "--warning": "38 98% 65%",
};

function applySchemeToPlatform(scheme: ColorScheme) {
  if (Platform.OS === "web") {
    if (typeof document !== "undefined") {
      const root = document.documentElement;
      root.style.colorScheme = scheme;
      for (const [key, value] of Object.entries(WEB_DARK_VARS)) {
        if (scheme === "dark") {
          root.style.setProperty(key, value);
        } else {
          root.style.removeProperty(key);
        }
      }
    }
    return;
  }
  // Sync React Native Appearance (native iOS/Android UI), NativeWind/react-native-css
  // (immediate CSS variable & dark: updates on iOS/Expo Go), and root SystemUI.
  Appearance.setColorScheme(scheme);
  cssColorScheme.set(scheme);
  void SystemUI.setBackgroundColorAsync(THEME[scheme].background).catch(
    () => {},
  );
}

async function readStoredTheme(): Promise<ThemePreference | null> {
  if (Platform.OS === "web") {
    try {
      const value =
        typeof window !== "undefined"
          ? window.localStorage?.getItem(THEME_STORAGE_KEY)
          : null;
      return value === "dark" || value === "light" || value === "system"
        ? value
        : null;
    } catch {
      return null;
    }
  }
  try {
    const value = await SecureStore.getItemAsync(THEME_STORAGE_KEY);
    return value === "dark" || value === "light" || value === "system"
      ? value
      : null;
  } catch {
    return null;
  }
}

async function writeStoredTheme(preference: ThemePreference): Promise<void> {
  if (Platform.OS === "web") {
    try {
      if (typeof window !== "undefined") {
        window.localStorage?.setItem(THEME_STORAGE_KEY, preference);
      }
    } catch {
      // Ignore storage failures on web.
    }
    return;
  }
  try {
    await SecureStore.setItemAsync(THEME_STORAGE_KEY, preference);
  } catch {
    // Ignore storage failures on native.
  }
}

type ThemeState = {
  colorScheme: ColorScheme;
  themePreference: ThemePreference;
  isHydrated: boolean;
  setColorScheme: (scheme: ColorScheme) => void;
  setThemePreference: (preference: ThemePreference) => void;
  toggleColorScheme: () => void;
  hydrateTheme: () => Promise<void>;
};

export const useThemeStore = create<ThemeState>((set, get) => ({
  colorScheme: DEFAULT_COLOR_SCHEME,
  themePreference: DEFAULT_COLOR_SCHEME,
  isHydrated: false,

  setColorScheme: (scheme) => {
    applySchemeToPlatform(scheme);
    set({ colorScheme: scheme, themePreference: scheme });
    void writeStoredTheme(scheme);
  },

  setThemePreference: (preference) => {
    const resolved = resolvePreference(preference);
    applySchemeToPlatform(resolved);
    set({ themePreference: preference, colorScheme: resolved });
    void writeStoredTheme(preference);
  },

  toggleColorScheme: () => {
    const next: ColorScheme = get().colorScheme === "dark" ? "light" : "dark";
    get().setColorScheme(next);
  },

  hydrateTheme: async () => {
    if (get().isHydrated) return;
    const saved = await readStoredTheme();
    const preference: ThemePreference = saved ?? DEFAULT_COLOR_SCHEME;
    const resolved = resolvePreference(preference);
    applySchemeToPlatform(resolved);
    set({ themePreference: preference, colorScheme: resolved, isHydrated: true });
  },
}));

if (Platform.OS !== "web") {
  // Keep NativeWind's observable locked to the app theme when explicit Light/Dark
  // is selected, and follow OS updates when preference is "system" (Auto).
  Appearance.addChangeListener(({ colorScheme: nativeScheme }) => {
    const state = useThemeStore.getState();
    if (state.themePreference === "system") {
      const next: ColorScheme = nativeScheme === "dark" ? "dark" : "light";
      if (next !== state.colorScheme) {
        cssColorScheme.set(next);
        void SystemUI.setBackgroundColorAsync(THEME[next].background).catch(
          () => {},
        );
        useThemeStore.setState({ colorScheme: next });
      }
      return;
    }
    const active = state.colorScheme;
    if (nativeScheme !== active) {
      cssColorScheme.set(active);
    }
  });
}
