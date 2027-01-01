import "../../global.css";

import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
  useFonts,
} from "@expo-google-fonts/inter";
import { PortalHost } from "@rn-primitives/portal";
import * as Network from "expo-network";
import {
  focusManager,
  onlineManager,
  QueryClientProvider,
} from "@tanstack/react-query";
import { Stack, ThemeProvider } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import { AppState, Platform } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";

import { RuntimeErrorBoundary } from "@/components/layout/app-error-boundary";
import { NotificationBanner } from "@/features/notifications/notification-banner";
import { useAppColorScheme } from "@/hooks/use-color-scheme";
import { queryClient } from "@/lib/api/query-client";
import { applyDefaultAppearance } from "@/lib/appearance";
import {
  clearCrashUser,
  initCrashReporting,
  setCrashUser,
} from "@/lib/monitoring/crash-reporter";
import { NAV_THEME } from "@/lib/theme";
import { useAuthStore } from "@/store/use-auth-store";
import { useLiveConnections } from "@/lib/ws/live-connections";
import { useThemeStore } from "@/store/use-theme-store";

export { AppErrorBoundary as ErrorBoundary } from "@/components/layout/app-error-boundary";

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
    return initCrashReporting();
  }, []);

  useEffect(() => {
    void hydrateTheme();
  }, [hydrateTheme]);

  useEffect(() => {
    if (Platform.OS === "web") return;
    const subscription = AppState.addEventListener("change", (status) => {
      focusManager.setFocused(status === "active");
    });
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    onlineManager.setEventListener((setOnline) => {
      let active = true;
      const update = (state: Network.NetworkState) => {
        if (active)
          setOnline(
            state.isConnected !== false && state.isInternetReachable !== false,
          );
      };
      void Network.getNetworkStateAsync()
        .then(update)
        .catch(() => {});
      const subscription = Network.addNetworkStateListener(update);
      return () => {
        active = false;
        subscription.remove();
      };
    });
    return () => onlineManager.setEventListener(() => () => {});
  }, []);

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <RuntimeErrorBoundary>
        <QueryClientProvider client={queryClient}>
          <RootNavigator />
        </QueryClientProvider>
      </RuntimeErrorBoundary>
    </GestureHandlerRootView>
  );
}

const SESSION_EXPIRY_CHECK_MS = 60_000;

function RootNavigator() {
  useLiveConnections();
  const colorScheme = useAppColorScheme();
  const signedIn = useAuthStore((s) => s.signedIn);
  const userId = useAuthStore((s) => {
    const id = s.user?.id;
    return typeof id === "number" || typeof id === "string"
      ? String(id)
      : undefined;
  });
  const workspaceId = useAuthStore((s) => s.selectedWorkspace.id || undefined);
  const access = useAuthStore((s) => s.access);
  const checkSessionExpiry = useAuthStore((s) => s.checkSessionExpiry);

  useEffect(() => {
    if (!signedIn) {
      clearCrashUser();
      return;
    }
    setCrashUser({ id: userId, workspaceId, access });
  }, [signedIn, userId, workspaceId, access]);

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
        <Stack.Screen name="index" options={{ animation: "fade" }} />
        <Stack.Screen name="login/[token]" />
        <Stack.Screen name="(auth)" />
        <Stack.Protected guard={signedIn}>
          <Stack.Screen name="(app)" />
          <Stack.Screen name="notifications" />
          <Stack.Screen name="notification-preferences" />
          <Stack.Screen name="channels/[channelId]" />
          <Stack.Screen name="slack/index" />
          <Stack.Screen name="slack/[conversationId]" />
          <Stack.Screen name="projects/index" />
          <Stack.Screen name="projects/[projectId]" />
          <Stack.Screen name="milestones/[milestoneId]" />
          <Stack.Screen name="sprints/index" />
          <Stack.Screen name="tasks/index" />
          <Stack.Screen name="tasks/[taskId]" />
          <Stack.Screen name="boards/[boardId]" />
          <Stack.Screen name="boards/[boardId]/tasks/[taskId]" />
          <Stack.Screen name="blockers/index" />
          <Stack.Screen name="blockers/[blockerId]" />
          <Stack.Screen name="favorites/index" />
          <Stack.Screen name="attention/index" />
          <Stack.Screen name="hours/index" />
          <Stack.Screen name="team/index" />
          <Stack.Screen name="vault/index" />
          <Stack.Screen name="playbooks/index" />
          <Stack.Screen name="trash/index" />
          <Stack.Screen name="activity/index" />
          <Stack.Screen name="meetings/index" />
          <Stack.Screen name="meetings/[meetingId]" />
          <Stack.Screen name="export-center/index" />
          <Stack.Screen name="settings/index" />
        </Stack.Protected>
      </Stack>
      <NotificationBanner />
      <PortalHost name="create-task-dialog" />
      <PortalHost />
    </ThemeProvider>
  );
}
