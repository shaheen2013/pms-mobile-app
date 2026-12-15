import { Tabs } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { View } from "react-native";

import { AppTabBar } from "@/components/navigation/app-tab-bar";
import { AppHeader } from "@/features/dashboard/components/app-header";
import { useUnseenCount } from "@/lib/api/hooks/use-notifications";

export default function AppLayout() {
  const unseen = useUnseenCount();
  return (
    <View className="flex-1 bg-muted">
      <StatusBar style="light" />
      <View className="mx-auto w-full max-w-2xl flex-1 bg-brand-navy">
        <AppHeader />
        <View className="flex-1 overflow-hidden rounded-t-3xl bg-background">
          <Tabs
            screenOptions={{ headerShown: false, tabBarHideOnKeyboard: true }}
            tabBar={(props) => (
              <AppTabBar {...props} inboxUnreadCount={unseen.data ?? 0} />
            )}
          >
            <Tabs.Screen name="home" options={{ title: "Home" }} />
            <Tabs.Screen name="boards" options={{ title: "Boards" }} />
            <Tabs.Screen name="milestones" options={{ title: "Milestones", href: null }} />
            <Tabs.Screen name="inbox" options={{ title: "Inbox" }} />
            <Tabs.Screen name="my-work" options={{ title: "My Work" }} />
            <Tabs.Screen name="account" options={{ title: "Account" }} />
          </Tabs>
        </View>
      </View>
    </View>
  );
}
