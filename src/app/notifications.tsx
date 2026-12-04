import { FeatureScreen } from "@/components/layout/feature-screen";
import { NotificationList } from "@/features/notifications/notification-list";

export default function NotificationsScreen() {
  return (
    <FeatureScreen title="Notifications" subtitle="Your workspace updates">
      <NotificationList />
    </FeatureScreen>
  );
}
