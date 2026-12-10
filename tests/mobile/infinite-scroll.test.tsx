import { afterEach, describe, expect, jest, test } from "@jest/globals";
import {
  act,
  cleanup,
  fireEvent,
  render,
  renderHook,
} from "@testing-library/react-native";
import type { NativeScrollEvent, NativeSyntheticEvent } from "react-native";
import { ScrollView, View } from "react-native";
import { LoadMore } from "@/components/ui/api-feedback";
import {
  ScrollLoadMoreProvider,
  useAttachInfiniteScroll,
  useInfiniteScroll,
  useScrollLoadMoreContainer,
} from "@/hooks/use-infinite-scroll";

afterEach(async () => {
  await cleanup();
});

function scrollEvent(
  y: number,
  contentHeight = 1000,
  viewportHeight = 400,
): NativeSyntheticEvent<NativeScrollEvent> {
  return {
    nativeEvent: {
      contentOffset: { x: 0, y },
      contentSize: { width: 360, height: contentHeight },
      layoutMeasurement: { width: 360, height: viewportHeight },
      contentInset: { top: 0, left: 0, bottom: 0, right: 0 },
      zoomScale: 1,
    },
  } as unknown as NativeSyntheticEvent<NativeScrollEvent>;
}

describe("useInfiniteScroll and LoadMore", () => {
  test("triggers fetchNextPage when scrolling near bottom of a ScrollView and respects guards", async () => {
    const fetchNextPage = jest.fn();
    const { result, rerender } = await renderHook(
      (props: {
        hasNextPage: boolean;
        isFetchingNextPage: boolean;
        isError?: boolean;
        enabled?: boolean;
      }) =>
        useInfiniteScroll(
          { ...props, fetchNextPage },
          { enabled: props.enabled, thresholdPx: 120, cooldownMs: 0 },
        ),
      {
        initialProps: {
          hasNextPage: true,
          isFetchingNextPage: false,
          isError: false,
          enabled: true,
        },
      },
    );

    await act(() => {
      result.current.handleScroll(scrollEvent(200));
    });
    expect(fetchNextPage).not.toHaveBeenCalled();

    await act(() => {
      result.current.handleScroll(scrollEvent(500));
    });
    expect(fetchNextPage).toHaveBeenCalledTimes(1);

    await rerender({
      hasNextPage: true,
      isFetchingNextPage: true,
      isError: false,
      enabled: true,
    });
    await act(() => {
      result.current.handleScroll(scrollEvent(600));
    });
    expect(fetchNextPage).toHaveBeenCalledTimes(1);

    await rerender({
      hasNextPage: true,
      isFetchingNextPage: false,
      isError: true,
      enabled: true,
    });
    await act(() => {
      result.current.handleScroll(scrollEvent(600));
    });
    expect(fetchNextPage).toHaveBeenCalledTimes(1);

    await rerender({
      hasNextPage: true,
      isFetchingNextPage: false,
      isError: false,
      enabled: false,
    });
    await act(() => {
      result.current.handleScroll(scrollEvent(600));
    });
    expect(fetchNextPage).toHaveBeenCalledTimes(1);
  });

  test("top-direction scroll only fetches when scrolling upward toward top", async () => {
    const fetchNextPage = jest.fn();
    const { result } = await renderHook(() =>
      useInfiniteScroll(
        {
          hasNextPage: true,
          isFetchingNextPage: false,
          fetchNextPage,
        },
        { direction: "top", thresholdPx: 100, cooldownMs: 0 },
      ),
    );

    // Initial y=0 before scrollToEnd must not auto-fetch.
    await act(() => {
      result.current.handleScroll(scrollEvent(0));
    });
    expect(fetchNextPage).not.toHaveBeenCalled();

    // Scroll down to bottom, then scroll up into top threshold.
    await act(() => {
      result.current.handleScroll(scrollEvent(500));
      result.current.handleScroll(scrollEvent(80));
    });
    expect(fetchNextPage).toHaveBeenCalledTimes(1);
  });

  test("ScrollLoadMoreProvider notifies nested tab queries when parent ScrollView reaches bottom", async () => {
    const fetchNextPage = jest.fn();

    function ChildTab() {
      useAttachInfiniteScroll(
        { hasNextPage: true, isFetchingNextPage: false, fetchNextPage },
        { cooldownMs: 0 },
      );
      return <View testID="child-tab" />;
    }

    function ParentScreen() {
      const container = useScrollLoadMoreContainer(120);
      return (
        <ScrollLoadMoreProvider register={container.register}>
          <ScrollView testID="parent-scroll" {...container.scrollViewProps}>
            <ChildTab />
          </ScrollView>
        </ScrollLoadMoreProvider>
      );
    }

    const screen = await render(<ParentScreen />);
    await fireEvent.scroll(
      screen.getByTestId("parent-scroll"),
      scrollEvent(520),
    );
    expect(fetchNextPage).toHaveBeenCalledTimes(1);
  });

  test("LoadMore renders loading indicator while fetching and fallback button when idle", async () => {
    const fetchNextPage = jest.fn();
    const screen = await render(
      <LoadMore
        hasNextPage
        isFetchingNextPage={false}
        fetchNextPage={fetchNextPage}
      />,
    );
    await fireEvent.press(screen.getByText("Load more"));
    expect(fetchNextPage).toHaveBeenCalledTimes(1);

    await screen.rerender(
      <LoadMore
        hasNextPage
        isFetchingNextPage
        fetchNextPage={fetchNextPage}
      />,
    );
    expect(screen.getByLabelText("Loading more items")).toBeTruthy();

    await screen.rerender(
      <LoadMore
        hasNextPage={false}
        isFetchingNextPage={false}
        fetchNextPage={fetchNextPage}
      />,
    );
    expect(screen.queryByText("Load more")).toBeNull();
    expect(screen.queryByLabelText("Loading more items")).toBeNull();
  });
});
