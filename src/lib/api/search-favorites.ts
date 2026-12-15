import { apiClient } from "./authenticated-client";
import type { ApiOperation } from "./client";
import { requestPage } from "./pages";
import type { ApiRequestClient } from "./pagination";
import type {
  FavoriteItem,
  FavoriteToggleInput,
  FavoriteToggleResult,
  GlobalSearchPage,
  TaskSearchResult,
} from "./types";

export const SEARCH_FAVORITES_OPERATIONS = {
  globalSearch: { method: "GET", path: "/pms/global-search/" },
  taskSearch: { method: "GET", path: "/pms/task-search/" },
  favoritesList: { method: "GET", path: "/pms/favorites/" },
  favoritesToggle: { method: "POST", path: "/pms/favorites/toggle/" },
  favoritesUpdate: {
    method: "PATCH",
    path: "/pms/favorites/{id}/",
    parameters: [{ name: "id", in: "path", required: true }],
  },
  favoritesDelete: {
    method: "DELETE",
    path: "/pms/favorites/{id}/",
    parameters: [{ name: "id", in: "path", required: true }],
  },
} as const satisfies Record<string, ApiOperation>;

export async function fetchGlobalSearch(
  search: string,
  signal?: AbortSignal,
  client: ApiRequestClient = apiClient,
): Promise<GlobalSearchPage> {
  const res = await client.request(SEARCH_FAVORITES_OPERATIONS.globalSearch, {
    query: { search },
    signal,
  });
  if (Array.isArray(res)) {
    return { count: res.length, results: res as GlobalSearchPage["results"] };
  }
  return res as GlobalSearchPage;
}

export async function fetchTaskSearch(
  search: string,
  signal?: AbortSignal,
  client: ApiRequestClient = apiClient,
): Promise<TaskSearchResult[]> {
  const res = await client.request(SEARCH_FAVORITES_OPERATIONS.taskSearch, {
    query: { search, limit: 25 },
    signal,
  });
  if (Array.isArray(res)) return res as TaskSearchResult[];
  if (
    res &&
    typeof res === "object" &&
    Array.isArray((res as { results?: unknown }).results)
  ) {
    return (res as { results: TaskSearchResult[] }).results;
  }
  return [];
}

export function fetchFavoritesPage(
  next: string | null = null,
  search = "",
  signal?: AbortSignal,
  client: ApiRequestClient = apiClient,
) {
  return requestPage<FavoriteItem>(
    SEARCH_FAVORITES_OPERATIONS.favoritesList,
    {
      query: { page_size: 20, ...(search.trim() ? { search: search.trim() } : {}) },
      signal,
    },
    next,
    client,
  );
}

export async function toggleFavorite(
  input: FavoriteToggleInput,
  client: ApiRequestClient = apiClient,
): Promise<FavoriteToggleResult> {
  return (await client.request(SEARCH_FAVORITES_OPERATIONS.favoritesToggle, {
    body: input,
  })) as FavoriteToggleResult;
}

export async function renameFavorite(
  id: number,
  customName: string,
  client: ApiRequestClient = apiClient,
): Promise<FavoriteItem> {
  return (await client.request(SEARCH_FAVORITES_OPERATIONS.favoritesUpdate, {
    path: { id },
    body: { custom_name: customName.trim() },
  })) as FavoriteItem;
}

export async function deleteFavorite(
  id: number,
  client: ApiRequestClient = apiClient,
): Promise<void> {
  await client.request(SEARCH_FAVORITES_OPERATIONS.favoritesDelete, {
    path: { id },
  });
}
