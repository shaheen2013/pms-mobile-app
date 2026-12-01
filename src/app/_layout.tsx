import "../../global.css";

import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
  useFonts,
} from "@expo-google-fonts/inter";
import { PortalHost } from "@rn-primitives/portal";
import { Stack, ThemeProvider } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";

import { useAppColorScheme } from "@/hooks/use-color-scheme";
import { applyDefaultAppearance } from "@/lib/appearance";
import { NAV_THEME } from "@/lib/theme";
import { useAuthStore } from "@/store/use-auth-store";
import { useThemeStore } from "@/store/use-theme-store";

applyDefaultAppearance();

export default function RootLayout() {
  const hydrateTheme = useThemeStore((s) => s.hydrateTheme);

  useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
  });

  useEffect(() => {
    void hydrateTheme();
  }, [hydrateTheme]);

  return <RootNavigator />;
}

const SESSION_EXPIRY_CHECK_MS = 60_000;

function RootNavigator() {
  const colorScheme = useAppColorScheme();
  const signedIn = useAuthStore((s) => s.signedIn);
  const checkSessionExpiry = useAuthStore((s) => s.checkSessionExpiry);

  useEffect(() => {
    if (!signedIn) return;
    void checkSessionExpiry();
    const timer = setInterval(() => {
      void checkSessionExpiry();
    }, SESSION_EXPIRY_CHECK_MS);
    return () => clearInterval(timer);
  }, [signedIn, checkSessionExpiry]);

  return (
    <ThemeProvider value={NAV_THEME[colorScheme]}>
      <StatusBar style={colorScheme === "dark" ? "light" : "dark"} />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: {
            backgroundColor: NAV_THEME[colorScheme].colors.background,
          },
        }}
      >
        <Stack.Screen name="index" />
        <Stack.Screen name="login/[token]" />
        <Stack.Screen name="(auth)" />
        <Stack.Protected guard={signedIn}>
          <Stack.Screen name="(app)" />
        </Stack.Protected>
      </Stack>
      <PortalHost />
    </ThemeProvider>
  );
}
