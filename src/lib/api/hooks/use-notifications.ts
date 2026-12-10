import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
  type InfiniteData,
} from "@tanstack/react-query";
import { useAuthStore } from "@/store/use-auth-store";
import {
  bulkUpdateNotificationPreferenceChannels,
  bulkUpdateNotificationPreferences,
  fetchNotificationPreferences,
  fetchNotificationsPage,
  fetchUnseenCount,
  markAllNotificationsRead,
  markNotificationRead,
  updateNotificationPreference,
  updateNotificationPreferenceChannels,
} from "../notifications";
import type { PageResult } from "../pages";
import { qk } from "../query-keys";
import type { Notification } from "../types/notifications";

export function useNotifications(unreadOnly = false, enabled = true) {
  return useInfiniteQuery({
    queryKey: [...qk.notifications.all, "list", unreadOnly],
    initialPageParam: null as string | null,
    queryFn: ({ pageParam, signal }) =>
      fetchNotificationsPage(pageParam, unreadOnly, signal),
    getNextPageParam: (page) => page.next ?? undefined,
    enabled,
  });
}

export function useUnseenCount() {
  const signedIn = useAuthStore((s) => s.signedIn);
  return useQuery({
    queryKey: qk.notifications.unseenCount,
    queryFn: ({ signal }) => fetchUnseenCount(signal),
    enabled: signedIn,
  });
}

export function useReadNotifications() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: number | "all"): Promise<unknown> =>
      id === "all" ? markAllNotificationsRead() : markNotificationRead(id),
    onSuccess: (_data, id) => {
      qc.setQueriesData<InfiniteData<PageResult<Notification>>>(
        { queryKey: [...qk.notifications.all, "list"] },
        (data) =>
          data && {
            ...data,
            pages: data.pages.map((page) => ({
              ...page,
              results: page.results.map((row) =>
                id === "all" || row.id === id
                  ? {
                      ...row,
                      is_unread: false,
                      read_at: new Date().toISOString(),
                    }
                  : row,
              ),
            })),
          },
      );
      if (id === "all") {
        qc.setQueryData(qk.notifications.unseenCount, 0);
      } else {
        qc.setQueryData<number>(qk.notifications.unseenCount, (old) =>
          typeof old === "number" ? Math.max(0, old - 1) : old,
        );
      }
      void qc.invalidateQueries({ queryKey: qk.notifications.all });
    },
  });
}

export function useNotificationPreferences() {
  const type = useAuthStore((s) => s.userType);
  return useQuery({
    queryKey: [...qk.notifications.preferences, type],
    queryFn: ({ signal }) => fetchNotificationPreferences(type, signal),
  });
}

export function useUpdateNotificationPreferences() {
  const type = useAuthStore((s) => s.userType);
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      ids,
      enabled,
    }: {
      ids: number[];
      enabled: boolean;
    }): Promise<unknown> =>
      ids.length === 1
        ? updateNotificationPreference(ids[0], enabled, type)
        : bulkUpdateNotificationPreferences(ids, enabled, type),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk.notifications.preferences });
    },
  });
}

export function useUpdateNotificationPreferenceChannels() {
  const type = useAuthStore((s) => s.userType);
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      ids,
      channels,
    }: {
      ids: number[];
      channels: string[];
    }): Promise<unknown> =>
      ids.length === 1
        ? updateNotificationPreferenceChannels(ids[0], channels, type)
        : bulkUpdateNotificationPreferenceChannels(ids, channels, type),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk.notifications.preferences });
    },
  });
}
