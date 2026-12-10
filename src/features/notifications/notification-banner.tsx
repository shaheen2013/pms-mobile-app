import { router } from "expo-router";
import { X } from "lucide-react-native";
import { useEffect } from "react";
import { Pressable, View } from "react-native";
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

export function NotificationBanner() {
  const active = useNotificationBannerStore((s) => s.active);
  const dismiss = useNotificationBannerStore((s) => s.dismiss);
  const read = useReadNotifications();

  useEffect(() => {
    if (!active) return;
    const timer = setTimeout(dismiss, BANNER_AUTO_HIDE_MS);
    return () => clearTimeout(timer);
  }, [active, dismiss]);

  if (!active) return null;

  const visual = notificationVisualMeta(active);
  const preview = plainNotificationMessage(
    active.display_message || active.message || "",
  );

  function handleOpen() {
    if (!active) return;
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
    </SafeAreaView>
  );
}
