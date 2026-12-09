import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { qk } from "../query-keys";
import {
  deleteFavorite,
  fetchFavoritesPage,
  fetchGlobalSearch,
  fetchTaskSearch,
  toggleFavorite,
} from "../search-favorites";
import type { FavoriteToggleInput } from "../types";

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

export function useDeleteFavorite() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => deleteFavorite(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: qk.favorites });
    },
  });
}
