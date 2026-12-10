import {
  createContext,
  createElement,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  type ReactNode,
} from "react";
import type { NativeScrollEvent, NativeSyntheticEvent } from "react-native";

export interface InfiniteScrollQuery {
  hasNextPage: boolean;
  isFetchingNextPage: boolean;
  isLoading?: boolean;
  isRefetching?: boolean;
  isError?: boolean;
  fetchNextPage: () => unknown;
}

export interface UseInfiniteScrollOptions {
  /** Whether scroll-triggered pagination is active (default `true`). */
  enabled?: boolean;
  /** `"bottom"` for standard lists, `"top"` for chronological chat timelines. */
  direction?: "bottom" | "top";
  /** Distance from the scroll edge in px that triggers loading (default `160`). */
  thresholdPx?: number;
  /** FlatList `onEndReachedThreshold` ratio (default `0.3`). */
  onEndReachedThreshold?: number;
  /** Cooldown in ms between consecutive auto-fetches (default `350`). */
  cooldownMs?: number;
}

/**
 * Reusable infinite-scroll controller for TanStack `useInfiniteQuery` results.
 * Works with `FlatList` (`flatListProps`), `ScrollView` (`scrollViewProps`),
 * and nested child tabs inside a `ScrollLoadMoreProvider`.
 */
export function useInfiniteScroll(
  query: InfiniteScrollQuery,
  options: UseInfiniteScrollOptions = {},
) {
  const {
    enabled = true,
    direction = "bottom",
    thresholdPx = 160,
    onEndReachedThreshold = 0.3,
    cooldownMs = 350,
  } = options;

  const {
    hasNextPage,
    isFetchingNextPage,
    isLoading = false,
    isRefetching = false,
    isError = false,
    fetchNextPage,
  } = query;

  const lastTriggeredAtRef = useRef(0);
  const lastOffsetYRef = useRef<number | null>(null);

  const canLoadMore =
    enabled &&
    hasNextPage &&
    !isFetchingNextPage &&
    !isLoading &&
    !isRefetching &&
    !isError;

  const loadMore = useCallback(() => {
    if (!canLoadMore) return;
    const now = Date.now();
    if (now - lastTriggeredAtRef.current < cooldownMs) return;
    lastTriggeredAtRef.current = now;
    void fetchNextPage();
  }, [canLoadMore, cooldownMs, fetchNextPage]);

  const handleScroll = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      const { layoutMeasurement, contentOffset, contentSize } =
        event.nativeEvent;
      const offsetY = contentOffset.y;
      const previousY = lastOffsetYRef.current;
      lastOffsetYRef.current = offsetY;

      if (layoutMeasurement.height <= 0 || contentSize.height <= 0) return;

      if (direction === "top") {
        const scrollingUp = previousY !== null && offsetY < previousY;
        if (
          scrollingUp &&
          contentSize.height > layoutMeasurement.height &&
          offsetY <= thresholdPx
        ) {
          loadMore();
        }
        return;
      }

      const distanceFromBottom =
        contentSize.height - (offsetY + layoutMeasurement.height);
      if (distanceFromBottom <= thresholdPx) {
        loadMore();
      }
    },
    [direction, loadMore, thresholdPx],
  );

  const flatListProps = useMemo(
    () =>
      direction === "top"
        ? {
            onScroll: handleScroll,
            scrollEventThrottle: 32 as const,
          }
        : {
            onEndReached: loadMore,
            onEndReachedThreshold,
          },
    [direction, handleScroll, loadMore, onEndReachedThreshold],
  );

  const scrollViewProps = useMemo(
    () => ({
      onScroll: handleScroll,
      scrollEventThrottle: 32 as const,
    }),
    [handleScroll],
  );

  return {
    canLoadMore,
    loadMore,
    handleScroll,
    flatListProps,
    scrollViewProps,
  };
}

type RegisterListener = (listener: () => void) => () => void;

const ScrollLoadMoreContext = createContext<RegisterListener | null>(null);

/**
 * Provides scroll-to-bottom notifications to nested tab components (e.g.
 * comments or activity tabs) rendered inside a parent `ScrollView`.
 */
export function useScrollLoadMoreContainer(thresholdPx = 160) {
  const listenersRef = useRef(new Set<() => void>());

  const register = useCallback((listener: () => void) => {
    listenersRef.current.add(listener);
    return () => {
      listenersRef.current.delete(listener);
    };
  }, []);

  const handleScroll = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      const { layoutMeasurement, contentOffset, contentSize } =
        event.nativeEvent;
      if (layoutMeasurement.height <= 0 || contentSize.height <= 0) return;
      const distanceFromBottom =
        contentSize.height - (contentOffset.y + layoutMeasurement.height);
      if (distanceFromBottom <= thresholdPx) {
        listenersRef.current.forEach((listener) => listener());
      }
    },
    [thresholdPx],
  );

  const scrollViewProps = useMemo(
    () => ({
      onScroll: handleScroll,
      scrollEventThrottle: 32 as const,
    }),
    [handleScroll],
  );

  return { register, scrollViewProps, handleScroll };
}

export function ScrollLoadMoreProvider({
  register,
  children,
}: {
  register: RegisterListener;
  children: ReactNode;
}) {
  return createElement(
    ScrollLoadMoreContext.Provider,
    { value: register },
    children,
  );
}

/**
 * Subscribes an infinite query to the nearest `ScrollLoadMoreProvider` so
 * scrolling the parent `ScrollView` automatically fetches the next page.
 */
export function useAttachInfiniteScroll(
  query: InfiniteScrollQuery,
  options: UseInfiniteScrollOptions = {},
) {
  const register = useContext(ScrollLoadMoreContext);
  const { loadMore } = useInfiniteScroll(query, options);

  useEffect(() => {
    if (!register) return;
    return register(loadMore);
  }, [register, loadMore]);
}
