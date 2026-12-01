import type { ApiOperation, RequestOptions } from "./client";
import type { PaginatedResponse } from "./types";

export const HR_PAGE_SIZE = 20;
const DEFAULT_MAX_PAGES = 20;

export type ApiRequestClient = {
  request: (operation: ApiOperation, options?: RequestOptions) => Promise<unknown>;
};

/**
 * Extracts the next `offset` (or `page`) parameter from a DRF `next` URL so
 * `useInfiniteQuery` can fetch the next page without duplicating query logic.
 */
export function getNextPageParam<T>(
  lastPage: PaginatedResponse<T>,
): number | undefined {
  if (!lastPage.next) return undefined;
  try {
    const parsed = new URL(lastPage.next, "https://placeholder.invalid");
    const offset = parsed.searchParams.get("offset");
    if (offset !== null) {
      const num = Number(offset);
      return Number.isFinite(num) ? num : undefined;
    }
    const page = parsed.searchParams.get("page");
    if (page !== null) {
      const num = Number(page);
      return Number.isFinite(num) ? num : undefined;
    }
  } catch {
    return undefined;
  }
  return undefined;
}

/**
 * Walks every DRF page for small lookup endpoints (roles, statuses, unit
 * members). Caps at `maxPages` and throws rather than returning a partial list.
 */
export async function collectPages<T>(
  client: ApiRequestClient,
  operation: ApiOperation,
  options: RequestOptions = {},
  maxPages = DEFAULT_MAX_PAGES,
): Promise<T[]> {
  const items: T[] = [];
  let offset = typeof options.query?.offset === "number" ? options.query.offset : 0;
  const limit =
    typeof options.query?.limit === "number" ? options.query.limit : HR_PAGE_SIZE;

  for (let page = 0; page < maxPages; page++) {
    const res = await client.request(operation, {
      ...options,
      query: { ...options.query, limit, offset },
    });

    if (Array.isArray(res)) {
      items.push(...(res as T[]));
      return items;
    }

    const body = res as PaginatedResponse<T>;
    if (!body || !Array.isArray(body.results)) {
      return items;
    }

    items.push(...body.results);
    if (!body.next) {
      return items;
    }

    const nextOffset = getNextPageParam(body);
    if (nextOffset === undefined || nextOffset === offset) {
      offset += body.results.length;
    } else {
      offset = nextOffset;
    }
  }

  throw new Error(
    `${operation.path} still had pages after ${maxPages}; refusing to return a partial list.`,
  );
}
