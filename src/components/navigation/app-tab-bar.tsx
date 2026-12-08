import type { BottomTabBarProps } from "expo-router/js-tabs";
import {
  CircleCheck,
  Kanban,
  Home,
  MessageSquare,
  UserRound,
} from "lucide-react-native";
import { View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { Icon } from "@/components/ui/icon";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Text } from "@/components/ui/text";
import { cn } from "@/lib/utils";

const TAB_ICONS = {
  home: Home,
  boards: Kanban,
  inbox: MessageSquare,
  "my-work": CircleCheck,
  account: UserRound,
};

export function AppTabBar({
  state,
  descriptors,
  emitter,
  navigateToTab,
}: BottomTabBarProps) {
  return (
    <SafeAreaView
      edges={["bottom"]}
      className="border-t border-border/60 bg-card/95 shadow-lg shadow-black/5"
    >
      <Tabs
        className="gap-0 px-3 pb-1.5 pt-2"
        value={state.routes[state.index].key}
        onValueChange={(routeKey) => {
          const event = emitter.emit({
            type: "tabPress",
            target: routeKey,
            canPreventDefault: true,
          });
          if (!event.defaultPrevented) navigateToTab(routeKey);
        }}
      >
        <TabsList
          className="h-auto w-full rounded-none border-0 bg-transparent p-0"
          accessibilityLabel="Main navigation"
        >
          {state.routes.filter((route) => route.name !== "milestones").map((route) => {
            const focused = state.routes[state.index].key === route.key;
            const options = descriptors[route.key].options;
            const name = route.name as keyof typeof TAB_ICONS;
            return (
              <TabsTrigger
                key={route.key}
                testID={`nav-${route.name}`}
                value={route.key}
                aria-controls={`tab-panel-${route.name}`}
                accessibilityLabel={options.title ?? route.name}
                className="h-14 min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-2xl border-0 bg-transparent px-0 py-0 shadow-none dark:border-transparent dark:bg-transparent"
                onLongPress={() =>
                  emitter.emit({ type: "tabLongPress", target: route.key })
                }
              >
                <View className="relative h-8 w-14 items-center justify-center overflow-hidden rounded-2xl">
                  {focused ? (
                    <View
                      pointerEvents="none"
                      className="absolute inset-0 rounded-2xl bg-pastel-info"
                    />
                  ) : null}
                  <Icon
                    as={TAB_ICONS[name] ?? Home}
                    size={20}
                    strokeWidth={focused ? 2.3 : 1.8}
                    className={
                      focused ? "text-primary" : "text-muted-foreground"
                    }
                  />
                </View>
                <Text
                  numberOfLines={1}
                  className={cn(
                    "text-caption",
                    focused
                      ? "font-semibold text-primary"
                      : "font-medium text-muted-foreground",
                  )}
                >
                  {options.title ?? route.name}
                </Text>
              </TabsTrigger>
            );
          })}
        </TabsList>
      </Tabs>
    </SafeAreaView>
  );
}
