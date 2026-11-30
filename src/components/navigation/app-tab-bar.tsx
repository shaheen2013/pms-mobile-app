import type { BottomTabBarProps } from "expo-router/js-tabs";
import {
  CircleCheck,
  Flag,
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
  milestones: Flag,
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
      className="border-t border-border/70 bg-card"
    >
      <Tabs
        className="gap-0 px-2 pb-1 pt-2"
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
          className="h-auto w-full rounded-none bg-transparent p-0"
          accessibilityLabel="Main navigation"
        >
          {state.routes.map((route, index) => {
            const focused = state.index === index;
            const options = descriptors[route.key].options;
            const name = route.name as keyof typeof TAB_ICONS;
            return (
              <TabsTrigger
                key={route.key}
                testID={`nav-${route.name}`}
                value={route.key}
                aria-controls={`tab-panel-${route.name}`}
                accessibilityLabel={options.title ?? route.name}
                className="h-14 min-w-0 flex-1 flex-col gap-1 rounded-xl border-0 bg-transparent px-0 py-0 shadow-none dark:bg-transparent"
                onLongPress={() =>
                  emitter.emit({ type: "tabLongPress", target: route.key })
                }
              >
                <View
                  className={cn(
                    "h-7 w-12 items-center justify-center rounded-lg",
                    focused && "bg-primary/12",
                  )}
                >
                  <Icon
                    as={TAB_ICONS[name] ?? Home}
                    size={20}
                    className={
                      focused ? "text-primary" : "text-muted-foreground"
                    }
                    fill={focused && name === "home" ? "currentColor" : "none"}
                  />
                </View>
                <Text
                  className={cn(
                    "text-[10px] font-medium",
                    focused ? "text-primary" : "text-muted-foreground",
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
