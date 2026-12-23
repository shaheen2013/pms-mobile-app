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
  fetchNotificationPreferenceModules,
  fetchNotificationPreferences,
  fetchNotificationsPage,
  fetchUnseenCount,
  markAllNotificationsRead,
  markNotificationRead,
  saveNotificationPreference,
  updateNotificationPreference,
  updateNotificationPreferenceChannels,
} from "../notifications";
import type { PageResult } from "../pages";
import { qk } from "../query-keys";
import type {
  Notification,
  SaveNotificationPreferenceInput,
} from "../types/notifications";

export function useNotifications(unreadOnly = false, enabled = true) {
  return useInfiniteQuery({
    queryKey: [...qk.notifications.list, unreadOnly],
    initialPageParam: null as string | null,
    queryFn: ({ pageParam, signal }) =>
      fetchNotificationsPage(pageParam, unreadOnly, signal),
    getNextPageParam: (page) => page.next ?? undefined,
    enabled,
    staleTime: 0,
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
    mutationKey: ["notifications", "read"],
    mutationFn: async (id: number | "all"): Promise<unknown> =>
      id === "all" ? markAllNotificationsRead() : markNotificationRead(id),
    onMutate: async (id) => {
      await qc.cancelQueries({ queryKey: qk.notifications.list });
      await qc.cancelQueries({ queryKey: qk.notifications.unseenCount });
      const prevLists = qc.getQueriesData<
        InfiniteData<PageResult<Notification>>
      >({ queryKey: qk.notifications.list });
      const prevUnseen = qc.getQueryData<number>(qk.notifications.unseenCount);
      const readAt = new Date().toISOString();

      let foundInLists = false;
      let wasUnread = false;

      if (id === "all") {
        qc.setQueryData<InfiniteData<PageResult<Notification>>>(
          [...qk.notifications.list, false],
          (data) =>
            data && {
              ...data,
              pages: data.pages.map((page) => ({
                ...page,
                results: page.results.map((row) =>
                  row.is_unread
                    ? { ...row, is_unread: false, read_at: readAt }
                    : row,
                ),
              })),
            },
        );
        qc.setQueryData<InfiniteData<PageResult<Notification>>>(
          [...qk.notifications.list, true],
          (data) =>
            data && data.pages.length > 0
              ? {
                  pages: [
                    { ...data.pages[0], count: 0, next: null, results: [] },
                  ],
                  pageParams: [data.pageParams[0]],
                }
              : data,
        );
        qc.setQueryData<number>(qk.notifications.unseenCount, 0);
      } else {
        qc.setQueryData<InfiniteData<PageResult<Notification>>>(
          [...qk.notifications.list, false],
          (data) =>
            data && {
              ...data,
              pages: data.pages.map((page) => ({
                ...page,
                results: page.results.map((row) => {
                  if (row.id !== id) return row;
                  foundInLists = true;
                  if (row.is_unread) wasUnread = true;
                  return { ...row, is_unread: false, read_at: readAt };
                }),
              })),
            },
        );
        qc.setQueryData<InfiniteData<PageResult<Notification>>>(
          [...qk.notifications.list, true],
          (data) =>
            data && {
              ...data,
              pages: data.pages.map((page) => ({
                ...page,
                results: page.results.filter((row) => {
                  if (row.id !== id) return true;
                  foundInLists = true;
                  if (row.is_unread) wasUnread = true;
                  return false;
                }),
              })),
            },
        );
        if (wasUnread) {
          qc.setQueryData<number>(qk.notifications.unseenCount, (old) =>
            typeof old === "number" ? Math.max(0, old - 1) : old,
          );
        }
      }

      return { prevLists, prevUnseen, foundInLists };
    },
    onError: (_err, _id, ctx) => {
      if (!ctx) return;
      for (const [key, data] of ctx.prevLists) {
        qc.setQueryData(key, data);
      }
      if (ctx.prevUnseen !== undefined) {
        qc.setQueryData(qk.notifications.unseenCount, ctx.prevUnseen);
      }
    },
    onSettled: (_data, _err, id, ctx) => {
      if (id === "all") {
        void qc.invalidateQueries({ queryKey: qk.notifications.list });
        void qc.invalidateQueries({ queryKey: qk.notifications.unseenCount });
      } else if (!ctx?.foundInLists) {
        void qc.invalidateQueries({ queryKey: qk.notifications.unseenCount });
      }
    },
  });
}

export function useNotificationPreferenceModules(enabled = true) {
  const type = useAuthStore((s) => s.userType);
  return useQuery({
    queryKey: [...qk.notifications.modules, type],
    queryFn: ({ signal }) => fetchNotificationPreferenceModules(type, signal),
    enabled,
  });
}

const PREF_SAVE_BATCH_SIZE = 6;

export function useSaveNotificationPreferences() {
  const type = useAuthStore((s) => s.userType);
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (inputs: SaveNotificationPreferenceInput[]) => {
      const results: unknown[] = [];
      for (let i = 0; i < inputs.length; i += PREF_SAVE_BATCH_SIZE) {
        const batch = inputs.slice(i, i + PREF_SAVE_BATCH_SIZE);
        const batchResults = await Promise.all(
          batch.map((input) => saveNotificationPreference(input, type)),
        );
        results.push(...batchResults);
      }
      return results;
    },
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: qk.notifications.modules });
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
