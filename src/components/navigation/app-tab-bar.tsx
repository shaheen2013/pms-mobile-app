import type { BottomTabBarProps } from "expo-router/js-tabs";
import {
  CircleCheck,
  Home,
  Kanban,
  MessageSquare,
  UserRound,
} from "lucide-react-native";
import { useEffect, useRef } from "react";
import { type LayoutChangeEvent, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Animated, {
  FadeIn,
  FadeOut,
  LinearTransition,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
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

const SPRING_CONFIG = {
  damping: 20,
  stiffness: 240,
  mass: 0.75,
};

const ITEM_LAYOUT = LinearTransition.springify()
  .damping(22)
  .stiffness(240)
  .mass(0.75);

function TabIconAnimated({
  focused,
  icon,
  label,
  badgeCount = 0,
}: {
  focused: boolean;
  icon: typeof Home;
  label: string;
  badgeCount?: number;
}) {
  const scale = useSharedValue(focused ? 1.08 : 1);
  const translateY = useSharedValue(focused ? -0.5 : 0);

  useEffect(() => {
    scale.value = withSpring(focused ? 1.08 : 1, {
      damping: 16,
      stiffness: 300,
      mass: 0.55,
    });
    translateY.value = withSpring(focused ? -0.5 : 0, {
      damping: 18,
      stiffness: 280,
      mass: 0.55,
    });
  }, [focused, scale, translateY]);

  const iconStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }, { translateY: translateY.value }],
  }));

  const badgeLabel = badgeCount > 99 ? "99+" : String(badgeCount);

  return (
    <Animated.View
      layout={ITEM_LAYOUT}
      className={cn(
        "h-11 flex-row items-center justify-center gap-1.5",
        focused ? "px-3.5" : "w-11",
      )}
    >
      <View className="relative">
        <Animated.View style={iconStyle}>
          <Icon
            as={icon}
            size={20}
            strokeWidth={focused ? 2.25 : 1.8}
            className={focused ? "text-primary" : "text-muted-foreground"}
          />
        </Animated.View>
        {!focused && badgeCount > 0 ? (
          <View className="absolute -right-2.5 -top-1.5 min-w-4 items-center justify-center rounded-full bg-destructive px-1 py-0.5">
            <Text className="text-[9px] font-bold leading-none text-white">
              {badgeLabel}
            </Text>
          </View>
        ) : null}
      </View>
      {focused ? (
        <Animated.View
          entering={FadeIn.duration(180)}
          exiting={FadeOut.duration(90)}
          className="flex-row items-center gap-1"
        >
          <Text numberOfLines={1} className="text-xs font-bold text-primary">
            {label}
          </Text>
          {badgeCount > 0 ? (
            <View className="min-w-4 items-center justify-center rounded-full bg-primary px-1.5 py-0.5">
              <Text className="text-[9px] font-bold leading-none text-white">
                {badgeLabel}
              </Text>
            </View>
          ) : null}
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
  inboxUnreadCount = 0,
}: BottomTabBarProps & { inboxUnreadCount?: number }) {
  const visibleRoutes = state.routes.filter(
    (route) => route.name !== "milestones",
  );
  const activeKey = state.routes[state.index].key;

  const layoutsRef = useRef<Record<string, { x: number; width: number }>>({});
  const indicatorX = useSharedValue(0);
  const indicatorW = useSharedValue(0);
  const indicatorOpacity = useSharedValue(0);
  const hasMeasuredRef = useRef(false);

  const syncIndicator = (key: string, animate: boolean) => {
    const rect = layoutsRef.current[key];
    if (!rect || rect.width <= 0) return;
    if (animate && hasMeasuredRef.current) {
      indicatorX.value = withSpring(rect.x, SPRING_CONFIG);
      indicatorW.value = withSpring(rect.width, SPRING_CONFIG);
    } else {
      indicatorX.value = rect.x;
      indicatorW.value = rect.width;
      indicatorOpacity.value = withTiming(1, { duration: 140 });
      hasMeasuredRef.current = true;
    }
  };

  useEffect(() => {
    syncIndicator(activeKey, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeKey]);

  const indicatorStyle = useAnimatedStyle(() => ({
    opacity: indicatorOpacity.value,
    width: indicatorW.value,
    transform: [{ translateX: indicatorX.value }],
  }));

  function handleTabLayout(key: string, event: LayoutChangeEvent) {
    const { x, width } = event.nativeEvent.layout;
    layoutsRef.current[key] = { x, width };
    if (key === activeKey) {
      syncIndicator(key, hasMeasuredRef.current);
    }
  }

  return (
    <SafeAreaView
      edges={["bottom"]}
      className="rounded-t-3xl border-t border-border/60 bg-card shadow-lg shadow-black/5"
    >
      <Tabs
        className="gap-0 px-3 pb-1.5 pt-2"
        value={activeKey}
        onValueChange={(routeKey) => {
          const event = emitter.emit({
            type: "tabPress",
            target: routeKey,
            canPreventDefault: true,
          });
          if (!event.defaultPrevented) navigateToTab(routeKey);
        }}
      >
        <View className="relative w-full">
          {/* Fluid gliding pill indicator behind the active tab */}
          <Animated.View
            pointerEvents="none"
            style={[{ borderRadius: 999 }, indicatorStyle]}
            className="absolute bottom-0 top-0 h-11 overflow-hidden rounded-3xl bg-pastel-info"
          />

          <TabsList
            className="h-11 w-full flex-row items-center justify-around rounded-none border-0 bg-transparent p-0"
            accessibilityLabel="Main navigation"
          >
            {visibleRoutes.map((route) => {
              const focused = activeKey === route.key;
              const options = descriptors[route.key].options;
              const name = route.name as keyof typeof TAB_ICONS;
              const badgeCount = name === "inbox" ? inboxUnreadCount : 0;
              const baseLabel = options.title ?? route.name;
              return (
                <TabsTrigger
                  key={route.key}
                  testID={`nav-${route.name}`}
                  value={route.key}
                  aria-controls={`tab-panel-${route.name}`}
                  accessibilityLabel={
                    badgeCount > 0
                      ? `${baseLabel}, ${badgeCount} unread`
                      : baseLabel
                  }
                  onLayout={(e) => handleTabLayout(route.key, e)}
                  className="h-11 flex-row items-center justify-center rounded-3xl border-0 bg-transparent px-0 py-0 shadow-none active:bg-transparent dark:border-transparent dark:bg-transparent"
                  onLongPress={() =>
                    emitter.emit({ type: "tabLongPress", target: route.key })
                  }
                >
                  <TabIconAnimated
                    focused={focused}
                    icon={TAB_ICONS[name] ?? Home}
                    label={baseLabel}
                    badgeCount={badgeCount}
                  />
                </TabsTrigger>
              );
            })}
          </TabsList>
        </View>
      </Tabs>
    </SafeAreaView>
  );
}
