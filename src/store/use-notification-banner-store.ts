import { create } from "zustand";
import type { Notification } from "@/lib/api/types/notifications";

interface NotificationBannerState {
  active: Notification | null;
  show: (notification: Notification) => void;
  dismiss: () => void;
}

export const useNotificationBannerStore = create<NotificationBannerState>(
  (set) => ({
    active: null,
    show: (notification) => set({ active: notification }),
    dismiss: () => set({ active: null }),
  }),
);
