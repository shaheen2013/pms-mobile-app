import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
  type InfiniteData,
} from "@tanstack/react-query";
import type { PageResult } from "../pages";
import { qk } from "../query-keys";
import {
  deleteFavorite,
  fetchFavoritesPage,
  fetchGlobalSearch,
  fetchTaskSearch,
  renameFavorite,
  toggleFavorite,
} from "../search-favorites";
import type { FavoriteItem, FavoriteToggleInput } from "../types";

export function useGlobalSearch(query: string, enabled: boolean) {
  const trimmed = query.trim();
  return useQuery({
    queryKey: qk.search("global", trimmed),
    queryFn: ({ signal }) => fetchGlobalSearch(trimmed, signal),
    enabled: enabled && trimmed.length >= 2,
    staleTime: 15_000,
  });
}

export function useTaskSearch(query: string, enabled: boolean) {
  const trimmed = query.trim();
  return useQuery({
    queryKey: qk.search("tasks", trimmed),
    queryFn: ({ signal }) => fetchTaskSearch(trimmed, signal),
    enabled: enabled && trimmed.length >= 2,
    staleTime: 15_000,
  });
}

export function useFavorites(search = "", enabled = true) {
  return useInfiniteQuery({
    queryKey: [...qk.favorites, search.trim()],
    initialPageParam: null as string | null,
    queryFn: ({ pageParam, signal }) =>
      fetchFavoritesPage(pageParam, search, signal),
    getNextPageParam: (lastPage) => lastPage.next,
    enabled,
  });
}

export function useToggleFavorite() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: FavoriteToggleInput) => toggleFavorite(input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: qk.favorites });
    },
  });
}

export function useRenameFavorite() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, customName }: { id: number; customName: string }) =>
      renameFavorite(id, customName),
    onSuccess: (updated) => {
      queryClient.setQueriesData<InfiniteData<PageResult<FavoriteItem>>>(
        { queryKey: qk.favorites },
        (data) =>
          data && {
            ...data,
            pages: data.pages.map((page) => ({
              ...page,
              results: page.results.map((item) =>
                item.id === updated.id ? updated : item,
              ),
            })),
          },
      );
      void queryClient.invalidateQueries({ queryKey: qk.favorites });
    },
  });
}

export function useDeleteFavorite() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => deleteFavorite(id),
    onMutate: async (id) => {
      await queryClient.cancelQueries({ queryKey: qk.favorites });
      const prev = queryClient.getQueriesData<
        InfiniteData<PageResult<FavoriteItem>>
      >({ queryKey: qk.favorites });
      queryClient.setQueriesData<InfiniteData<PageResult<FavoriteItem>>>(
        { queryKey: qk.favorites },
        (data) =>
          data && {
            ...data,
            pages: data.pages.map((page) => ({
              ...page,
              results: page.results.filter((item) => item.id !== id),
            })),
          },
      );
      return { prev };
    },
    onError: (_err, _id, ctx) => {
      if (!ctx) return;
      for (const [key, data] of ctx.prev) {
        queryClient.setQueryData(key, data);
      }
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: qk.favorites });
      void queryClient.invalidateQueries({ queryKey: ["boards"] });
    },
  });
}
