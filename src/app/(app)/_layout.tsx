import { Tabs } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { View } from "react-native";

import { AppTabBar } from "@/components/navigation/app-tab-bar";
import { AppHeader } from "@/features/dashboard/components/app-header";

export default function AppLayout() {
  return (
    <View className="flex-1 bg-muted dark:bg-background">
      <StatusBar style="light" />
      <View className="mx-auto w-full max-w-2xl flex-1 bg-header-surface">
        <AppHeader />
        <View className="flex-1 overflow-hidden rounded-t-3xl bg-background dark:border-t dark:border-border/50">
          <Tabs
            screenOptions={{ headerShown: false, tabBarHideOnKeyboard: true }}
            tabBar={(props) => <AppTabBar {...props} />}
          >
            <Tabs.Screen name="home" options={{ title: "Home" }} />
            <Tabs.Screen name="boards" options={{ title: "Board" }} />
            <Tabs.Screen name="my-work" options={{ title: "My Work" }} />
            <Tabs.Screen name="products" options={{ title: "Products" }} />
            <Tabs.Screen name="account" options={{ title: "Profile" }} />
            <Tabs.Screen
              name="inbox"
              options={{ title: "Inbox", href: null }}
            />
            <Tabs.Screen
              name="milestones"
              options={{ title: "Milestones", href: null }}
            />
          </Tabs>
        </View>
      </View>
    </View>
  );
}
