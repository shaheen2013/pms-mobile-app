import type { BottomTabBarProps } from "expo-router/js-tabs";
import {
  CircleCheck,
  Home,
  Kanban,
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
      className="rounded-t-3xl border-t border-border/60 bg-card shadow-lg shadow-black/5"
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
          className="h-auto w-full flex-row items-center justify-around rounded-none border-0 bg-transparent p-0"
          accessibilityLabel="Main navigation"
        >
          {state.routes
            .filter((route) => route.name !== "milestones")
            .map((route) => {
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
                  className={cn(
                    "h-11 flex-row items-center justify-center rounded-full border-0 bg-transparent px-0 py-0 shadow-none active:bg-transparent dark:border-transparent dark:bg-transparent",
                    focused ? "px-1" : "w-12",
                  )}
                  onLongPress={() =>
                    emitter.emit({ type: "tabLongPress", target: route.key })
                  }
                >
                  <View
                    style={{ borderRadius: 999 }}
                    className={cn(
                      "h-11 flex-row items-center justify-center gap-2 overflow-hidden rounded-3xl",
                      focused ? "bg-pastel-info px-4" : "w-11 bg-transparent",
                    )}
                  >
                    <Icon
                      as={TAB_ICONS[name] ?? Home}
                      size={20}
                      strokeWidth={focused ? 2.2 : 1.8}
                      className={
                        focused ? "text-primary" : "text-muted-foreground"
                      }
                    />
                    {focused ? (
                      <Text
                        numberOfLines={1}
                        className="text-xs font-bold text-primary"
                      >
                        {options.title ?? route.name}
                      </Text>
                    ) : null}
                  </View>
                </TabsTrigger>
              );
            })}
        </TabsList>
      </Tabs>
    </SafeAreaView>
  );
}
