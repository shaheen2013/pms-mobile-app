import { router } from "expo-router";
import { Settings } from "lucide-react-native";

import { FeatureScreen } from "@/components/layout/feature-screen";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { NotificationList } from "@/features/notifications/notification-list";

export default function NotificationsScreen() {
  return (
    <FeatureScreen
      title="Notifications"
      subtitle="Your workspace updates"
      actions={
        <Button
          variant="navyGhost"
          size="icon"
          className="size-10 rounded-full bg-white/15"
          accessibilityLabel="Notification preferences"
          onPress={() => router.push("/notification-preferences")}
        >
          <Icon as={Settings} size={18} className="text-white" />
        </Button>
      }
    >
      <NotificationList />
    </FeatureScreen>
  );
}
