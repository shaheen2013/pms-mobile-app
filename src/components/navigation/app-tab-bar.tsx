import type { BottomTabBarProps } from "expo-router/js-tabs";
import {
  CircleCheck,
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
  inbox: MessageSquare,
  "my-work": CircleCheck,
  account: UserRound,
};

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

  // Center icon when inactive; center [Icon + gap + Label] inside active pill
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
        {/* Full-width touch highlight directly aligned with the visible icon */}
        <Animated.View
          pointerEvents="none"
          style={{ opacity: inactivePressOpacity }}
          className="absolute inset-x-0.5 inset-y-0.5 rounded-full bg-muted/65"
        />

        <View
          style={{ width: pillWidth, height: BAR_HEIGHT }}
          className="flex-row items-center justify-center"
        >
          {/* Icon centered inside its exact touch box */}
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

          {/* Label paired beside icon */}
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
  const [listWidth, setListWidth] = useState(Math.max(0, Math.min(windowWidth, 672) - 20));
  const [labelWidths, setLabelWidths] = useState<Record<string, number>>({});

  const visibleRoutes = useMemo(
    () => state.routes.filter((route) => route.name !== "milestones"),
    [state.routes],
  );

  const activeRouteKey = state.routes[state.index].key;
  const activeVisibleIndex = Math.max(
    0,
    visibleRoutes.findIndex((r) => r.key === activeRouteKey),
  );

  const prevIndexRef = useRef(activeVisibleIndex);
  const hasInitialized = useRef(false);

  const [pillLeft] = useState(() => new Animated.Value(0));
  const [pillRight] = useState(() => new Animated.Value(INACTIVE_ICON_BOX));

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

  // Uniform maximum pill width across all 5 tabs
  const uniformPillWidth = useMemo(() => {
    const count = visibleRoutes.length;
    if (listWidth <= 0 || count === 0) return 114;

    const minSpacingBetweenItems = 4;
    const maxAllowed =
      listWidth - (count - 1) * (INACTIVE_ICON_BOX + minSpacingBetweenItems);

    const longestLabel = Math.max(
      54,
      ...visibleRoutes.map((r) => labelWidths[r.name] ?? 0),
    );
    const idealMaxWidth = ICON_SIZE + ICON_LABEL_GAP + longestLabel + 28;

    return Math.max(100, Math.min(maxAllowed, idealMaxWidth));
  }, [labelWidths, listWidth, visibleRoutes]);

  // Exact visual positions AND edge-to-edge touch zones centered on each icon
  const tabMetrics = useMemo(() => {
    const count = visibleRoutes.length;
    if (listWidth <= 0 || count === 0) {
      return visibleRoutes.map(() => ({
        left: 0,
        width: INACTIVE_ICON_BOX,
        touchLeft: 0,
        touchWidth: INACTIVE_ICON_BOX,
      }));
    }

    const totalOccupied =
      (count - 1) * INACTIVE_ICON_BOX + uniformPillWidth;
    const freeSpace = Math.max(0, listWidth - totalOccupied);
    const gap = count > 1 ? freeSpace / (count - 1) : 0;

    const base = visibleRoutes.map((_, idx) => {
      const width =
        idx === activeVisibleIndex ? uniformPillWidth : INACTIVE_ICON_BOX;
      const left =
        idx <= activeVisibleIndex
          ? idx * (INACTIVE_ICON_BOX + gap)
          : uniformPillWidth + (idx - 1) * INACTIVE_ICON_BOX + idx * gap;
      return { left, width, center: left + width / 2 };
    });

    // Divide empty gap 50/50 between adjacent tabs so touch zones meet seamlessly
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
  }, [activeVisibleIndex, listWidth, uniformPillWidth, visibleRoutes]);

  useEffect(() => {
    if (listWidth <= 0) return;

    const activeMetric = tabMetrics[activeVisibleIndex];
    if (!activeMetric) return;

    const targetLeft = activeMetric.left;
    const targetRight = activeMetric.left + activeMetric.width;

    if (!hasInitialized.current) {
      pillLeft.setValue(targetLeft);
      pillRight.setValue(targetRight);
      prevIndexRef.current = activeVisibleIndex;
      hasInitialized.current = true;
      return;
    }

    const movingRight = activeVisibleIndex >= prevIndexRef.current;
    prevIndexRef.current = activeVisibleIndex;

    const fastEase = Easing.bezier(0.16, 1, 0.3, 1);
    const trailEase = Easing.bezier(0.32, 1, 0.36, 1);

    Animated.parallel([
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
  }, [activeVisibleIndex, listWidth, pillLeft, pillRight, tabMetrics]);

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
        value={activeRouteKey}
        onValueChange={(routeKey) => {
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
          {/* Uniform-Width GPU-Composited Liquid Pill */}
          {listWidth > 0 ? (
            <View
              pointerEvents="none"
              style={{ position: "absolute", inset: 0 }}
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
            </View>
          ) : null}

          {listWidth > 0
            ? visibleRoutes.map((route, index) => {
                const focused = activeRouteKey === route.key;
                const options = descriptors[route.key].options;
                const metric = tabMetrics[index];

                return (
                  <LiquidTabItem
                    key={route.key}
                    routeKey={route.key}
                    routeName={route.name}
                    title={options.title ?? route.name}
                    focused={focused}
                    labelWidth={labelWidths[route.name] ?? 48}
                    pillWidth={uniformPillWidth}
                    touchLeft={metric.touchLeft}
                    touchWidth={metric.touchWidth}
                    onMeasureLabel={handleMeasureLabel}
                    onLongPress={() =>
                      emitter.emit({ type: "tabLongPress", target: route.key })
                    }
                  />
                );
              })
            : null}
        </TabsList>
      </Tabs>
    </SafeAreaView>
  );
}
