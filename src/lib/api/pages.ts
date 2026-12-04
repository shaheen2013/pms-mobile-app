import { ApiError, type ApiOperation, type RequestOptions } from "./client";
import { apiClient } from "./authenticated-client";
import type { ApiRequestClient } from "./pagination";

export type PageResult<T> = {
  results: T[];
  next: string | null;
  previous?: string | null;
  count?: number;
};

// Follow pagination parameters on the original endpoint. Never send credentials
// to a host supplied in an API response. Cursor strings must remain opaque.
export function pageQuery(
  next: string | null | undefined,
): Record<string, string> {
  if (!next) return {};
  try {
    return Object.fromEntries(
      new URL(next, "https://pagination.invalid").searchParams,
    );
  } catch {
    throw new ApiError("response");
  }
}

export async function requestPage<T>(
  operation: ApiOperation,
  options: RequestOptions = {},
  next: string | null = null,
  client: ApiRequestClient = apiClient,
): Promise<PageResult<T>> {
  const data = await client.request(operation, {
    ...options,
    query: { ...options.query, ...pageQuery(next) },
  });
  if (Array.isArray(data)) return { results: data as T[], next: null };
  if (
    !data ||
    typeof data !== "object" ||
    !Array.isArray((data as PageResult<T>).results)
  ) {
    throw new ApiError("response");
  }
  return data as PageResult<T>;
}

export async function requestAll<T>(
  operation: ApiOperation,
  options: RequestOptions = {},
  client: ApiRequestClient = apiClient,
): Promise<T[]> {
  const results: T[] = [];
  const seen = new Set<string>();
  let next: string | null = null;
  do {
    const page: PageResult<T> = await requestPage<T>(
      operation,
      options,
      next,
      client,
    );
    results.push(...page.results);
    next = page.next;
    if (next && (seen.has(next) || seen.size >= 99))
      throw new ApiError("response");
    if (next) seen.add(next);
  } while (next);
  return results;
}
