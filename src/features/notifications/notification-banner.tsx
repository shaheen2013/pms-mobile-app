import { router } from "expo-router";
import { X } from "lucide-react-native";
import { useEffect, useMemo, useRef, useState } from "react";
import { Animated, PanResponder, Pressable, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Icon } from "@/components/ui/icon";
import { Text } from "@/components/ui/text";
import { useReadNotifications } from "@/lib/api/hooks/use-notifications";
import { notificationDestination } from "@/lib/api/notifications";
import { cn } from "@/lib/utils";
import { useNotificationBannerStore } from "@/store/use-notification-banner-store";
import {
  notificationVisualMeta,
  plainNotificationMessage,
} from "./notification-format";

const BANNER_AUTO_HIDE_MS = 4_500;
const SWIPE_DISMISS_DISTANCE = 72;
const SWIPE_DISMISS_VELOCITY = 0.55;

export function NotificationBanner() {
  const active = useNotificationBannerStore((s) => s.active);
  const dismiss = useNotificationBannerStore((s) => s.dismiss);
  const read = useReadNotifications();

  const translateX = useState(() => new Animated.Value(0))[0];
  const translateY = useState(() => new Animated.Value(0))[0];
  const dismissingRef = useRef(false);

  useEffect(() => {
    translateX.setValue(0);
    translateY.setValue(0);
    dismissingRef.current = false;
  }, [active?.id, translateX, translateY]);

  useEffect(() => {
    if (!active) return;
    const timer = setTimeout(dismiss, BANNER_AUTO_HIDE_MS);
    return () => clearTimeout(timer);
  }, [active, dismiss]);

  const panResponder = useMemo(
    () =>
      // eslint-disable-next-line react-hooks/refs
      PanResponder.create({
        onMoveShouldSetPanResponder: (_evt, gesture) =>
          Math.abs(gesture.dx) > 6 || gesture.dy < -6,
        onPanResponderMove: (_evt, gesture) => {
          if (dismissingRef.current) return;
          if (Math.abs(gesture.dx) >= Math.abs(gesture.dy)) {
            translateX.setValue(gesture.dx);
            translateY.setValue(0);
          } else if (gesture.dy < 0) {
            translateY.setValue(gesture.dy);
          }
        },
        onPanResponderRelease: (_evt, gesture) => {
          if (dismissingRef.current) return;
          const swipeHorizontal =
            Math.abs(gesture.dx) > SWIPE_DISMISS_DISTANCE ||
            Math.abs(gesture.vx) > SWIPE_DISMISS_VELOCITY;
          const swipeUp = gesture.dy < -36 || gesture.vy < -0.55;

          if (swipeHorizontal) {
            dismissingRef.current = true;
            const targetX = gesture.dx >= 0 ? 420 : -420;
            Animated.timing(translateX, {
              toValue: targetX,
              duration: 150,
              useNativeDriver: true,
            }).start(() => dismiss());
          } else if (swipeUp) {
            dismissingRef.current = true;
            Animated.timing(translateY, {
              toValue: -160,
              duration: 140,
              useNativeDriver: true,
            }).start(() => dismiss());
          } else {
            Animated.parallel([
              Animated.spring(translateX, {
                toValue: 0,
                useNativeDriver: true,
                bounciness: 6,
              }),
              Animated.spring(translateY, {
                toValue: 0,
                useNativeDriver: true,
                bounciness: 6,
              }),
            ]).start();
          }
        },
        onPanResponderTerminate: () => {
          if (dismissingRef.current) return;
          Animated.parallel([
            Animated.spring(translateX, { toValue: 0, useNativeDriver: true }),
            Animated.spring(translateY, { toValue: 0, useNativeDriver: true }),
          ]).start();
        },
      }),
    [dismiss, translateX, translateY],
  );

  if (!active) return null;

  const visual = notificationVisualMeta(active);
  const preview = plainNotificationMessage(
    active.display_message || active.message || "",
  );

  const opacity = translateX.interpolate({
    inputRange: [-220, 0, 220],
    outputRange: [0.25, 1, 0.25],
    extrapolate: "clamp",
  });

  function handleOpen() {
    if (!active || dismissingRef.current) return;
    if (active.is_unread) read.mutate(active.id);
    const destination = notificationDestination(active);
    dismiss();
    if (destination) {
      router.push(destination);
    } else {
      router.push("/notifications");
    }
  }

  return (
    <SafeAreaView
      edges={["top"]}
      pointerEvents="box-none"
      className="absolute left-0 right-0 top-0 z-50 px-4 pt-2"
    >
      <Animated.View
        {...panResponder.panHandlers}
        style={{
          transform: [{ translateX }, { translateY }],
          opacity,
        }}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`New notification: ${active.title}`}
          onPress={handleOpen}
          className="mx-auto w-full max-w-xl flex-row items-center gap-3 rounded-2xl border border-border/80 bg-card px-3.5 py-3 shadow-lg shadow-black/15"
        >
          <View
            className={cn(
              "size-10 items-center justify-center rounded-xl",
              visual.badgeBg,
            )}
          >
            <Icon as={visual.icon} size={18} className={visual.iconColor} />
          </View>
          <View className="min-w-0 flex-1 gap-0.5">
            <Text
              numberOfLines={1}
              className="text-sm font-bold text-foreground"
            >
              {active.title}
            </Text>
            {preview ? (
              <Text
                numberOfLines={2}
                className="text-xs leading-4 text-muted-foreground"
              >
                {preview}
              </Text>
            ) : null}
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Dismiss notification banner"
            onPress={(e) => {
              e.stopPropagation();
              dismiss();
            }}
            className="size-7 items-center justify-center rounded-full bg-secondary"
          >
            <Icon as={X} size={14} className="text-muted-foreground" />
          </Pressable>
        </Pressable>
      </Animated.View>
    </SafeAreaView>
  );
}
