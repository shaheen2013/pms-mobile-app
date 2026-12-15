import * as SecureStore from "expo-secure-store";
import * as SystemUI from "expo-system-ui";
import { Appearance, Platform } from "react-native";
import { colorScheme as cssColorScheme } from "react-native-css";
import { create } from "zustand";

import { DEFAULT_COLOR_SCHEME } from "@/lib/appearance";
import { THEME } from "@/lib/theme";

export type ColorScheme = "light" | "dark";

const THEME_STORAGE_KEY = "mediusware_pms_theme_v1";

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

async function readStoredTheme(): Promise<ColorScheme | null> {
  if (Platform.OS === "web") {
    try {
      const value =
        typeof window !== "undefined"
          ? window.localStorage?.getItem(THEME_STORAGE_KEY)
          : null;
      return value === "dark" || value === "light" ? value : null;
    } catch {
      return null;
    }
  }
  try {
    const value = await SecureStore.getItemAsync(THEME_STORAGE_KEY);
    return value === "dark" || value === "light" ? value : null;
  } catch {
    return null;
  }
}

async function writeStoredTheme(scheme: ColorScheme): Promise<void> {
  if (Platform.OS === "web") {
    try {
      if (typeof window !== "undefined") {
        window.localStorage?.setItem(THEME_STORAGE_KEY, scheme);
      }
    } catch {
      // Ignore storage failures on web.
    }
    return;
  }
  try {
    await SecureStore.setItemAsync(THEME_STORAGE_KEY, scheme);
  } catch {
    // Ignore storage failures on native.
  }
}

type ThemeState = {
  colorScheme: ColorScheme;
  isHydrated: boolean;
  setColorScheme: (scheme: ColorScheme) => void;
  toggleColorScheme: () => void;
  hydrateTheme: () => Promise<void>;
};

export const useThemeStore = create<ThemeState>((set, get) => ({
  colorScheme: DEFAULT_COLOR_SCHEME,
  isHydrated: false,

  setColorScheme: (scheme) => {
    applySchemeToPlatform(scheme);
    set({ colorScheme: scheme });
    void writeStoredTheme(scheme);
  },

  toggleColorScheme: () => {
    const next: ColorScheme = get().colorScheme === "dark" ? "light" : "dark";
    get().setColorScheme(next);
  },

  hydrateTheme: async () => {
    if (get().isHydrated) return;
    const saved = await readStoredTheme();
    const resolved = saved ?? DEFAULT_COLOR_SCHEME;
    applySchemeToPlatform(resolved);
    set({ colorScheme: resolved, isHydrated: true });
  },
}));

if (Platform.OS !== "web") {
  // Keep NativeWind's observable locked to the app theme if iOS emits a delayed
  // or system traitCollectionDidChange notification during boot or snapshots.
  Appearance.addChangeListener(({ colorScheme: nativeScheme }) => {
    const active = useThemeStore.getState().colorScheme;
    if (nativeScheme !== active) {
      cssColorScheme.set(active);
    }
  });
}
