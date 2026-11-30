import "../../global.css";

import { PortalHost } from "@rn-primitives/portal";
import { Stack, ThemeProvider } from "expo-router";
import { StatusBar } from "expo-status-bar";

import { WorkspaceProvider, useSession } from "@/features/workspace/provider";
import { useColorScheme } from "@/hooks/use-color-scheme";
import { NAV_THEME } from "@/lib/theme";
import { applyDefaultAppearance } from "@/lib/appearance";

applyDefaultAppearance();

export default function RootLayout() {
  return (
    <WorkspaceProvider>
      <RootNavigator />
    </WorkspaceProvider>
  );
}

function RootNavigator() {
  const colorScheme = useColorScheme() ?? "light";
  const { session } = useSession();

  return (
    <ThemeProvider value={NAV_THEME[colorScheme]}>
      <StatusBar style="dark" />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: {
            backgroundColor: NAV_THEME[colorScheme].colors.background,
          },
        }}
      >
        <Stack.Screen name="index" />
        <Stack.Screen name="(auth)" />
        <Stack.Protected guard={session.signedIn}>
          <Stack.Screen name="(app)" />
        </Stack.Protected>
      </Stack>
      <PortalHost />
    </ThemeProvider>
  );
}
