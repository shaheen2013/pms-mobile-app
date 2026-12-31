import { router } from "expo-router";
import type { BottomTabBarProps } from "expo-router/js-tabs";
import {
  CircleCheck,
  FolderKanban,
  Home,
  Kanban,
  MessageSquare,
  UserRound,
} from "lucide-react-native";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Animated, Easing, View, useWindowDimensions } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { Icon } from "@/components/ui/icon";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Text } from "@/components/ui/text";

const TAB_ICONS = {
  home: Home,
  boards: Kanban,
  "my-work": CircleCheck,
  products: FolderKanban,
  projects: FolderKanban,
  inbox: MessageSquare,
  account: UserRound,
};

const HIDDEN_TAB_ROUTES = new Set(["milestones", "inbox"]);
const PRODUCTS_VIRTUAL_KEY = "__products__";

const BAR_HEIGHT = 44;
const INACTIVE_ICON_BOX = 46;
const ICON_SIZE = 20;
const ICON_LABEL_GAP = 7;

interface LiquidTabItemProps {
  routeKey: string;
  routeName: string;
  title: string;
  focused: boolean;
  labelWidth: number;
  pillWidth: number;
  touchLeft: number;
  touchWidth: number;
  onMeasureLabel: (routeName: string, width: number) => void;
  onLongPress: () => void;
}

function LiquidTabItem({
  routeKey,
  routeName,
  title,
  focused,
  labelWidth,
  pillWidth,
  touchLeft,
  touchWidth,
  onMeasureLabel,
  onLongPress,
}: LiquidTabItemProps) {
  const [progress] = useState(() => new Animated.Value(focused ? 1 : 0));
  const [pressOpacity] = useState(() => new Animated.Value(0));

  useEffect(() => {
    Animated.timing(progress, {
      toValue: focused ? 1 : 0,
      duration: 280,
      easing: Easing.bezier(0.22, 1, 0.36, 1),
      useNativeDriver: true,
    }).start();
  }, [focused, progress]);

  const handlePressIn = () => {
    if (focused) return;
    Animated.timing(pressOpacity, {
      toValue: 1,
      duration: 90,
      useNativeDriver: true,
    }).start();
  };

  const handlePressOut = () => {
    Animated.timing(pressOpacity, {
      toValue: 0,
      duration: 150,
      useNativeDriver: true,
    }).start();
  };

  const name = routeName as keyof typeof TAB_ICONS;

  const activeContentWidth = ICON_SIZE + ICON_LABEL_GAP + labelWidth;
  const activeIconOffset = -(activeContentWidth - ICON_SIZE) / 2;

  const iconTranslateX = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [0, activeIconOffset],
  });

  const labelOpacity = progress.interpolate({
    inputRange: [0, 0.35, 1],
    outputRange: [0, 0, 1],
  });

  const labelTranslateX = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [activeIconOffset - 6, activeIconOffset],
  });

  const inactivePressOpacity = Animated.multiply(
    pressOpacity,
    progress.interpolate({
      inputRange: [0, 0.2, 1],
      outputRange: [1, 0, 0],
    }),
  );

  return (
    <View
      style={{
        position: "absolute",
        left: touchLeft,
        width: touchWidth,
        height: BAR_HEIGHT,
      }}
    >
      <TabsTrigger
        testID={`nav-${routeName}`}
        value={routeKey}
        aria-controls={`tab-panel-${routeName}`}
        accessibilityLabel={title}
        hitSlop={{ top: 6, bottom: 6, left: 0, right: 0 }}
        android_ripple={{ color: "transparent" }}
        style={{ width: "100%", height: BAR_HEIGHT }}
        className="h-11 w-full items-center justify-center rounded-full border-0 bg-transparent px-0 py-0 shadow-none active:bg-transparent dark:border-transparent dark:bg-transparent dark:active:bg-transparent"
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        onLongPress={onLongPress}
      >
        <Animated.View
          pointerEvents="none"
          style={{ opacity: inactivePressOpacity }}
          className="absolute inset-x-0.5 inset-y-0.5 rounded-full bg-muted/65"
        />

        <View
          style={{ width: pillWidth, height: BAR_HEIGHT }}
          className="flex-row items-center justify-center"
        >
          <Animated.View
            style={{
              position: "absolute",
              transform: [{ translateX: iconTranslateX }],
            }}
            className="items-center justify-center"
          >
            <Icon
              as={TAB_ICONS[name] ?? Home}
              size={ICON_SIZE}
              strokeWidth={focused ? 2.3 : 1.8}
              className={focused ? "text-primary" : "text-muted-foreground"}
            />
          </Animated.View>

          <Animated.View
            pointerEvents="none"
            style={{
              position: "absolute",
              left: pillWidth / 2 + ICON_SIZE / 2 + ICON_LABEL_GAP,
              opacity: labelOpacity,
              transform: [{ translateX: labelTranslateX }],
            }}
          >
            <Text
              numberOfLines={1}
              onLayout={(e) => {
                const measured = Math.ceil(e.nativeEvent.layout.width);
                if (measured > 0) onMeasureLabel(routeName, measured);
              }}
              className="text-caption font-semibold text-primary"
            >
              {title}
            </Text>
          </Animated.View>
        </View>
      </TabsTrigger>
    </View>
  );
}

export function AppTabBar({
  state,
  descriptors,
  emitter,
  navigateToTab,
}: BottomTabBarProps) {
  const { width: windowWidth } = useWindowDimensions();
  const [listWidth, setListWidth] = useState(
    Math.max(0, Math.min(windowWidth, 672) - 20),
  );
  const [labelWidths, setLabelWidths] = useState<Record<string, number>>({});

  // Build exact 5 items: Home, Board, My Work, Products, Profile
  const navItems = useMemo(() => {
    const filtered = state.routes.filter(
      (route) => !HIDDEN_TAB_ROUTES.has(route.name),
    );
    const items = filtered.map((route) => ({
      key: route.key,
      name: route.name,
      title:
        route.name === "boards"
          ? "Board"
          : (descriptors[route.key]?.options.title ?? route.name),
      isVirtualProducts: false,
    }));

    const hasProductsRoute = items.some(
      (item) => item.name === "projects" || item.name === "products",
    );

    const hasInboxRoute = items.some((item) => item.name === "inbox");

    if (!hasProductsRoute && !hasInboxRoute) {
      const accountIdx = items.findIndex((item) => item.name === "account");
      const productsEntry = {
        key: PRODUCTS_VIRTUAL_KEY,
        name: "products",
        title: "Products",
        isVirtualProducts: true,
      };
      if (accountIdx >= 0) {
        items.splice(accountIdx, 0, productsEntry);
      } else {
        items.push(productsEntry);
      }
    }

    return items;
  }, [descriptors, state.routes]);

  const activeRoute = state.routes[state.index];
  const activeRouteKey = activeRoute?.key ?? "";
  const isHiddenRouteFocused = Boolean(
    activeRoute && HIDDEN_TAB_ROUTES.has(activeRoute.name),
  );

  const activeVisibleIndex = useMemo(() => {
    if (isHiddenRouteFocused) return -1;
    const idx = navItems.findIndex((r) => r.key === activeRouteKey);
    return idx >= 0 ? idx : -1;
  }, [activeRouteKey, isHiddenRouteFocused, navItems]);

  const prevIndexRef = useRef(activeVisibleIndex);
  const hasInitialized = useRef(false);

  const [pillLeft] = useState(() => new Animated.Value(0));
  const [pillRight] = useState(() => new Animated.Value(INACTIVE_ICON_BOX));
  const [pillOpacity] = useState(
    () => new Animated.Value(activeVisibleIndex >= 0 ? 1 : 0),
  );

  const capRadius = BAR_HEIGHT / 2;
  const [barWidth] = useState(() =>
    Animated.subtract(Animated.subtract(pillRight, pillLeft), BAR_HEIGHT),
  );
  const [barCenter] = useState(() =>
    Animated.multiply(Animated.add(pillLeft, pillRight), 0.5),
  );
  const [barTranslateX] = useState(() => Animated.subtract(barCenter, 0.5));
  const [rightCapTranslateX] = useState(() =>
    Animated.subtract(pillRight, capRadius),
  );

  const handleMeasureLabel = useCallback((routeName: string, width: number) => {
    setLabelWidths((prev) =>
      prev[routeName] === width ? prev : { ...prev, [routeName]: width },
    );
  }, []);

  const uniformPillWidth = useMemo(() => {
    const count = navItems.length;
    if (listWidth <= 0 || count === 0) return 114;

    const minSpacingBetweenItems = 4;
    const maxAllowed =
      listWidth - (count - 1) * (INACTIVE_ICON_BOX + minSpacingBetweenItems);

    const longestLabel = Math.max(
      54,
      ...navItems.map((r) => labelWidths[r.name] ?? 0),
    );
    const idealMaxWidth = ICON_SIZE + ICON_LABEL_GAP + longestLabel + 28;

    return Math.max(100, Math.min(maxAllowed, idealMaxWidth));
  }, [labelWidths, listWidth, navItems]);

  const tabMetrics = useMemo(() => {
    const count = navItems.length;
    if (listWidth <= 0 || count === 0) {
      return navItems.map(() => ({
        left: 0,
        width: INACTIVE_ICON_BOX,
        touchLeft: 0,
        touchWidth: INACTIVE_ICON_BOX,
      }));
    }

    const hasActive = activeVisibleIndex >= 0;
    const totalOccupied = hasActive
      ? (count - 1) * INACTIVE_ICON_BOX + uniformPillWidth
      : count * INACTIVE_ICON_BOX;
    const freeSpace = Math.max(0, listWidth - totalOccupied);
    const gap = count > 1 ? freeSpace / (count - 1) : 0;

    const base = navItems.map((_, idx) => {
      const width =
        hasActive && idx === activeVisibleIndex
          ? uniformPillWidth
          : INACTIVE_ICON_BOX;
      const left =
        !hasActive || idx <= activeVisibleIndex
          ? idx * (INACTIVE_ICON_BOX + gap)
          : uniformPillWidth + (idx - 1) * INACTIVE_ICON_BOX + idx * gap;
      return { left, width, center: left + width / 2 };
    });

    return base.map((item, idx) => {
      const touchLeft =
        idx === 0 ? 0 : (base[idx - 1].center + item.center) / 2;
      const touchRight =
        idx === count - 1
          ? listWidth
          : (item.center + base[idx + 1].center) / 2;

      return {
        left: item.left,
        width: item.width,
        touchLeft,
        touchWidth: Math.max(INACTIVE_ICON_BOX, touchRight - touchLeft),
      };
    });
  }, [activeVisibleIndex, listWidth, uniformPillWidth, navItems]);

  useEffect(() => {
    if (listWidth <= 0) return;

    if (activeVisibleIndex < 0) {
      prevIndexRef.current = -1;
      Animated.timing(pillOpacity, {
        toValue: 0,
        duration: 180,
        useNativeDriver: true,
      }).start();
      return;
    }

    const activeMetric = tabMetrics[activeVisibleIndex];
    if (!activeMetric) return;

    const targetLeft = activeMetric.left;
    const targetRight = activeMetric.left + activeMetric.width;

    if (!hasInitialized.current || prevIndexRef.current < 0) {
      pillLeft.setValue(targetLeft);
      pillRight.setValue(targetRight);
      prevIndexRef.current = activeVisibleIndex;
      hasInitialized.current = true;
      Animated.timing(pillOpacity, {
        toValue: 1,
        duration: 200,
        useNativeDriver: true,
      }).start();
      return;
    }

    const movingRight = activeVisibleIndex >= prevIndexRef.current;
    prevIndexRef.current = activeVisibleIndex;

    const fastEase = Easing.bezier(0.16, 1, 0.3, 1);
    const trailEase = Easing.bezier(0.32, 1, 0.36, 1);

    Animated.parallel([
      Animated.timing(pillOpacity, {
        toValue: 1,
        duration: 180,
        useNativeDriver: true,
      }),
      Animated.timing(pillLeft, {
        toValue: targetLeft,
        duration: movingRight ? 320 : 240,
        easing: movingRight ? trailEase : fastEase,
        useNativeDriver: true,
      }),
      Animated.timing(pillRight, {
        toValue: targetRight,
        duration: movingRight ? 240 : 320,
        easing: movingRight ? fastEase : trailEase,
        useNativeDriver: true,
      }),
    ]).start();
  }, [
    activeVisibleIndex,
    listWidth,
    pillLeft,
    pillOpacity,
    pillRight,
    tabMetrics,
  ]);

  return (
    <SafeAreaView
      edges={["bottom"]}
      style={{
        shadowColor: "#0F172A",
        shadowOffset: { width: 0, height: -4 },
        shadowOpacity: 0.06,
        shadowRadius: 12,
        elevation: 10,
      }}
      className="rounded-t-3xl border border-b-0 border-border/80 bg-card"
    >
      <Tabs
        className="gap-0 px-2.5 pb-2 pt-2.5"
        value={isHiddenRouteFocused ? "" : activeRouteKey}
        onValueChange={(routeKey) => {
          if (routeKey === PRODUCTS_VIRTUAL_KEY) {
            router.push("/projects");
            return;
          }
          const event = emitter.emit({
            type: "tabPress",
            target: routeKey,
            canPreventDefault: true,
          });
          if (!event.defaultPrevented) {
            navigateToTab(routeKey);
          }
        }}
      >
        <TabsList
          onLayout={(e) => {
            const w = e.nativeEvent.layout.width;
            if (w > 0 && w !== listWidth) setListWidth(w);
          }}
          style={{ height: BAR_HEIGHT }}
          className="relative h-11 w-full flex-row items-center rounded-none border-0 bg-transparent p-0"
          accessibilityLabel="Main navigation"
        >
          {listWidth > 0 ? (
            <Animated.View
              pointerEvents="none"
              style={{ position: "absolute", inset: 0, opacity: pillOpacity }}
            >
              <Animated.View
                style={{
                  position: "absolute",
                  left: 0,
                  top: 0,
                  width: capRadius,
                  height: BAR_HEIGHT,
                  borderTopLeftRadius: capRadius,
                  borderBottomLeftRadius: capRadius,
                  transform: [{ translateX: pillLeft }],
                }}
                className="bg-pastel-info"
              />
              <Animated.View
                style={{
                  position: "absolute",
                  left: 0,
                  top: 0,
                  width: 1,
                  height: BAR_HEIGHT,
                  transform: [
                    { translateX: barTranslateX },
                    { scaleX: barWidth },
                  ],
                }}
                className="bg-pastel-info"
              />
              <Animated.View
                style={{
                  position: "absolute",
                  left: 0,
                  top: 0,
                  width: capRadius,
                  height: BAR_HEIGHT,
                  borderTopRightRadius: capRadius,
                  borderBottomRightRadius: capRadius,
                  transform: [{ translateX: rightCapTranslateX }],
                }}
                className="bg-pastel-info"
              />
            </Animated.View>
          ) : null}

          {listWidth > 0
            ? navItems.map((item, index) => {
                const focused =
                  !isHiddenRouteFocused && activeRouteKey === item.key;
                const metric = tabMetrics[index];

                return (
                  <LiquidTabItem
                    key={item.key}
                    routeKey={item.key}
                    routeName={item.name}
                    title={item.title}
                    focused={focused}
                    labelWidth={labelWidths[item.name] ?? 48}
                    pillWidth={uniformPillWidth}
                    touchLeft={metric.touchLeft}
                    touchWidth={metric.touchWidth}
                    onMeasureLabel={handleMeasureLabel}
                    onLongPress={() => {
                      if (!item.isVirtualProducts) {
                        emitter.emit({ type: "tabLongPress", target: item.key });
                      }
                    }}
                  />
                );
              })
            : null}
        </TabsList>
      </Tabs>
    </SafeAreaView>
  );
}
