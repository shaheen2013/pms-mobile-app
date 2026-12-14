import type { BottomTabBarProps } from "expo-router/js-tabs";
import {
  CircleCheck,
  Home,
  Kanban,
  MessageSquare,
  UserRound,
} from "lucide-react-native";
import { useEffect } from "react";
import { SafeAreaView } from "react-native-safe-area-context";
import Animated, {
  FadeIn,
  FadeOut,
  LinearTransition,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";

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

const PILL_LAYOUT = LinearTransition.springify()
  .damping(22)
  .stiffness(260)
  .mass(0.65);

function AnimatedTabPill({
  focused,
  icon,
  label,
}: {
  focused: boolean;
  icon: typeof Home;
  label: string;
}) {
  const scale = useSharedValue(focused ? 1.05 : 1);

  useEffect(() => {
    scale.value = withSpring(focused ? 1.05 : 1, {
      damping: 18,
      stiffness: 280,
      mass: 0.6,
    });
  }, [focused, scale]);

  const iconStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  return (
    <Animated.View
      layout={PILL_LAYOUT}
      style={{ borderRadius: 999 }}
      className={cn(
        "h-11 flex-row items-center justify-center gap-2 overflow-hidden rounded-3xl",
        focused ? "bg-pastel-info px-4" : "w-11 bg-transparent",
      )}
    >
      <Animated.View style={iconStyle}>
        <Icon
          as={icon}
          size={20}
          strokeWidth={focused ? 2.2 : 1.8}
          className={focused ? "text-primary" : "text-muted-foreground"}
        />
      </Animated.View>
      {focused ? (
        <Animated.View
          entering={FadeIn.duration(160)}
          exiting={FadeOut.duration(90)}
        >
          <Text numberOfLines={1} className="text-xs font-bold text-primary">
            {label}
          </Text>
        </Animated.View>
      ) : null}
    </Animated.View>
  );
}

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
                  <AnimatedTabPill
                    focused={focused}
                    icon={TAB_ICONS[name] ?? Home}
                    label={options.title ?? route.name}
                  />
                </TabsTrigger>
              );
            })}
        </TabsList>
      </Tabs>
    </SafeAreaView>
  );
}
