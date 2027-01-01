import { Icon } from "@/components/ui/icon";
import { NativeOnlyAnimatedView } from "@/components/ui/native-only-animated-view";
import { useKeyboardHeight } from "@/hooks/use-keyboard-height";
import { cn } from "@/lib/utils";
import * as DialogPrimitive from "@rn-primitives/dialog";
import { X } from "lucide-react-native";
import * as React from "react";
import {
  Platform,
  ScrollView as RNScrollView,
  StyleSheet,
  Text,
  TextInput,
  UIManager,
  useWindowDimensions,
  View,
  type GestureResponderEvent,
  type LayoutChangeEvent,
  type NativeSyntheticEvent,
  type ScrollViewProps,
  type TargetedEvent,
  type ViewProps,
} from "react-native";
import {
  Gesture,
  GestureDetector,
  GestureHandlerRootView,
  ScrollView as GestureScrollView,
} from "react-native-gesture-handler";
import Animated, {
  Easing,
  FadeIn,
  FadeOut,
  ReduceMotion,
  runOnJS,
  SlideInDown,
  SlideOutDown,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { SafeAreaInsetsContext } from "react-native-safe-area-context";
import { FullWindowOverlay as RNFullWindowOverlay } from "react-native-screens";

const Dialog = DialogPrimitive.Root;

const DialogTrigger = DialogPrimitive.Trigger;

const DialogPortal = DialogPrimitive.Portal;

const DialogClose = DialogPrimitive.Close;

const FullWindowOverlay =
  Platform.OS === "ios" ? RNFullWindowOverlay : React.Fragment;

const ActiveScrollView =
  Platform.OS === "web" ? RNScrollView : GestureScrollView;

interface SheetMetrics {
  sheetMaxHeight: number;
  availableHeight: number;
  keyboardHeight: number;
  isKeyboardVisible: boolean;
  sheetBottomPadding: number;
}

const SheetMetricsContext = React.createContext<SheetMetrics>({
  sheetMaxHeight: 600,
  availableHeight: 700,
  keyboardHeight: 0,
  isKeyboardVisible: false,
  sheetBottomPadding: 20,
});

function useDialogSheetMetrics(): SheetMetrics {
  return React.useContext(SheetMetricsContext);
}

interface SheetScrollContextValue {
  onInputFocus: (event?: NativeSyntheticEvent<TargetedEvent>) => void;
  scrollTargetIntoView: (target?: unknown) => void;
}

const SheetScrollContext = React.createContext<SheetScrollContextValue>({
  onInputFocus: () => {},
  scrollTargetIntoView: () => {},
});

function useSheetScroll(): SheetScrollContextValue {
  return React.useContext(SheetScrollContext);
}

const DialogSheetCloseVisibilityContext = React.createContext<{
  hideCloseButton: boolean;
  setHideCloseButton: (hide: boolean) => void;
}>({
  hideCloseButton: false,
  setHideCloseButton: () => {},
});

function useHideDialogCloseButton(hide: boolean) {
  const { setHideCloseButton } = React.useContext(
    DialogSheetCloseVisibilityContext,
  );
  React.useEffect(() => {
    setHideCloseButton(hide);
    return () => setHideCloseButton(false);
  }, [hide, setHideCloseButton]);
}

function SheetScrollView({
  children,
  className,
  style,
  onLayout,
  onScroll,
  keyboardShouldPersistTaps = "handled",
  keyboardDismissMode,
  showsVerticalScrollIndicator = false,
  nestedScrollEnabled = true,
  ...props
}: ScrollViewProps) {
  const { keyboardHeight } = useDialogSheetMetrics();
  const scrollRef = React.useRef<React.ComponentRef<typeof RNScrollView>>(null);
  const viewportHeightRef = React.useRef(0);
  const scrollYRef = React.useRef(0);
  const focusedTargetRef = React.useRef<unknown>(null);
  const scrollTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );

  const scrollTargetIntoView = React.useCallback((explicitTarget?: unknown) => {
    if (Platform.OS === "web") return;
    const scrollView = scrollRef.current;
    if (!scrollView) return;

    const target =
      explicitTarget ??
      focusedTargetRef.current ??
      TextInput.State?.currentlyFocusedInput?.();
    if (!target) return;

    const viewportH = viewportHeightRef.current;
    if (viewportH <= 0) return;

    const adjustScroll = (top: number, height: number) => {
      const currentY = scrollYRef.current;
      const bottomEdge = currentY + viewportH;
      const desiredBottom = top + height + 24;
      const desiredTop = Math.max(0, top - 16);

      if (desiredBottom > bottomEdge) {
        scrollRef.current?.scrollTo({
          y: Math.max(0, desiredBottom - viewportH),
          animated: true,
        });
      } else if (desiredTop < currentY) {
        scrollRef.current?.scrollTo({
          y: desiredTop,
          animated: true,
        });
      }
    };

    const innerRef = scrollView.getInnerViewRef?.();
    if (
      innerRef &&
      typeof (target as { measureLayout?: unknown }).measureLayout === "function"
    ) {
      try {
        (
          target as {
            measureLayout: (
              relativeToNativeNode: unknown,
              onSuccess: (x: number, y: number, w: number, h: number) => void,
              onFail?: () => void,
            ) => void;
          }
        ).measureLayout(
          innerRef,
          (_x, y, _w, h) => adjustScroll(y, h),
          () => {},
        );
        return;
      } catch {
        // Fall through to legacy numeric node handle fallback.
      }
    }

    const innerNode = scrollView.getInnerViewNode?.();
    if (typeof target === "number" && typeof innerNode === "number") {
      UIManager.measureLayout(
        target,
        innerNode,
        () => {},
        (_x, y, _w, h) => adjustScroll(y, h),
      );
    }
  }, []);

  const scheduleScrollIntoView = React.useCallback(
    (target?: unknown, delayMs = 70) => {
      if (scrollTimerRef.current) {
        clearTimeout(scrollTimerRef.current);
      }
      scrollTimerRef.current = setTimeout(() => {
        scrollTargetIntoView(target);
      }, delayMs);
    },
    [scrollTargetIntoView],
  );

  React.useEffect(() => {
    return () => {
      if (scrollTimerRef.current) {
        clearTimeout(scrollTimerRef.current);
      }
    };
  }, []);

  React.useEffect(() => {
    if (keyboardHeight > 0) {
      scheduleScrollIntoView(undefined, 90);
    }
  }, [keyboardHeight, scheduleScrollIntoView]);

  const onInputFocus = React.useCallback(
    (event?: NativeSyntheticEvent<TargetedEvent>) => {
      const target =
        event?.nativeEvent?.target ??
        event?.target ??
        TextInput.State?.currentlyFocusedInput?.();
      if (target) {
        focusedTargetRef.current = target;
      }
      scheduleScrollIntoView(target, 80);
    },
    [scheduleScrollIntoView],
  );

  const ctxValue = React.useMemo(
    () => ({ onInputFocus, scrollTargetIntoView }),
    [onInputFocus, scrollTargetIntoView],
  );

  const fillsSpace = /\bflex-1\b|\bgrow\b(?!-0)/.test(className ?? "");

  return (
    <SheetScrollContext.Provider value={ctxValue}>
      <ActiveScrollView
        ref={scrollRef as never}
        className={cn("shrink", className)}
        style={[
          fillsSpace ? { flex: 1 } : { flexShrink: 1, flexGrow: 0 },
          style,
        ]}
        nestedScrollEnabled={nestedScrollEnabled}
        scrollEnabled
        keyboardShouldPersistTaps={keyboardShouldPersistTaps}
        keyboardDismissMode={
          keyboardDismissMode ??
          Platform.select({ ios: "interactive", default: "on-drag" })
        }
        showsVerticalScrollIndicator={showsVerticalScrollIndicator}
        scrollEventThrottle={16}
        onLayout={(event) => {
          const nextH = Math.round(event.nativeEvent.layout.height);
          const changed = nextH > 0 && nextH !== viewportHeightRef.current;
          viewportHeightRef.current = nextH;
          if (changed && keyboardHeight > 0) {
            scheduleScrollIntoView(undefined, 40);
          }
          onLayout?.(event);
        }}
        onScroll={(event) => {
          scrollYRef.current = event.nativeEvent.contentOffset.y;
          onScroll?.(event);
        }}
        {...props}
      >
        {children}
      </ActiveScrollView>
    </SheetScrollContext.Provider>
  );
}

function DialogOverlay({
  className,
  contentContainerClassName,
  variant = "default",
  children,
  onPress,
  onLayout,
  ...props
}: Omit<React.ComponentProps<typeof DialogPrimitive.Overlay>, "asChild"> & {
  children?: React.ReactNode;
  contentContainerClassName?: string;
  variant?: "default" | "sheet";
}) {
  const { onOpenChange } = DialogPrimitive.useRootContext();
  const keyboardHeight = useKeyboardHeight();
  const { height: windowHeight } = useWindowDimensions();
  const insets = React.useContext(SafeAreaInsetsContext) ?? {
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  };
  const [overlayHeight, setOverlayHeight] = React.useState(0);
  const [restingOverlayHeight, setRestingOverlayHeight] = React.useState(0);

  function handleOverlayLayout(event: LayoutChangeEvent) {
    const next = Math.round(event.nativeEvent.layout.height);
    if (next > 0) {
      setOverlayHeight(next);
      setRestingOverlayHeight((prev) => {
        if (keyboardHeight === 0) return next;
        if (prev === 0) return Math.max(next, Math.round(windowHeight));
        return next > prev ? next : prev;
      });
    }
    onLayout?.(event);
  }

  function onOverlayPress(event: GestureResponderEvent) {
    onPress?.(event);
    if (event.target === event.currentTarget && !event.isDefaultPrevented()) {
      onOpenChange(false);
    }
  }

  const overlayShrunkBy =
    restingOverlayHeight > 0 && overlayHeight > 0
      ? Math.max(0, restingOverlayHeight - overlayHeight)
      : 0;

  const effectiveKeyboardOffset =
    Platform.OS === "ios"
      ? keyboardHeight
      : Platform.OS === "android"
        ? Math.max(0, keyboardHeight - overlayShrunkBy)
        : 0;

  const containerHeight = overlayHeight > 0 ? overlayHeight : windowHeight;
  const availableHeight = Math.max(
    240,
    containerHeight - effectiveKeyboardOffset,
  );
  const topClearance = Math.max(insets.top + 12, 24);
  const isKeyboardVisible = keyboardHeight > 0;
  const sheetMaxHeight = isKeyboardVisible
    ? Math.max(220, availableHeight - topClearance)
    : Math.max(
        300,
        Math.min(availableHeight - topClearance, availableHeight * 0.88),
      );
  const sheetBottomPadding = isKeyboardVisible
    ? 10
    : Math.max(20, insets.bottom + 12);

  const metrics = React.useMemo<SheetMetrics>(
    () => ({
      sheetMaxHeight,
      availableHeight,
      keyboardHeight,
      isKeyboardVisible,
      sheetBottomPadding,
    }),
    [
      availableHeight,
      isKeyboardVisible,
      keyboardHeight,
      sheetBottomPadding,
      sheetMaxHeight,
    ],
  );

  const contentEntering =
    variant === "sheet"
      ? SlideInDown.duration(280)
          .easing(Easing.out(Easing.cubic))
          .reduceMotion(ReduceMotion.System)
      : FadeIn.duration(180).reduceMotion(ReduceMotion.System);

  const contentExiting =
    variant === "sheet"
      ? SlideOutDown.duration(220)
          .easing(Easing.in(Easing.cubic))
          .reduceMotion(ReduceMotion.System)
      : FadeOut.duration(140).reduceMotion(ReduceMotion.System);

  const OverlayRoot =
    Platform.OS === "web" ? React.Fragment : GestureHandlerRootView;
  const overlayRootProps =
    Platform.OS === "web"
      ? {}
      : { style: StyleSheet.absoluteFill, testID: "dialog-overlay-root" };

  return (
    <FullWindowOverlay>
      <OverlayRoot {...overlayRootProps}>
        <SheetMetricsContext.Provider value={metrics}>
          <View
            onLayout={handleOverlayLayout}
            className={cn(
              "absolute bottom-0 left-0 right-0 top-0 flex items-center justify-center p-4",
              Platform.select({
                web: "fixed",
              }),
              className,
            )}
            style={
              variant === "sheet" && effectiveKeyboardOffset > 0
                ? { paddingBottom: effectiveKeyboardOffset }
                : undefined
            }
          >
            <DialogPrimitive.Overlay
              className={cn(
                "absolute inset-0 bg-black/45",
                Platform.select({
                  web: "animate-in fade-in-0 cursor-default",
                }),
              )}
              onPress={Platform.select({
                web: onOverlayPress,
                native: () => onOpenChange(false),
              })}
              {...props}
            />

            <NativeOnlyAnimatedView
              style={
                variant === "sheet"
                  ? { maxHeight: sheetMaxHeight, flexShrink: 1, width: "100%" }
                  : undefined
              }
              className={cn("w-full items-center", contentContainerClassName)}
              entering={contentEntering}
              exiting={contentExiting}
            >
              {children}
            </NativeOnlyAnimatedView>
          </View>
        </SheetMetricsContext.Provider>
      </OverlayRoot>
    </FullWindowOverlay>
  );
}

function DialogContent({
  className,
  overlayClassName,
  portalHost,
  variant = "default",
  showCloseButton = true,
  style,
  children,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Content> & {
  portalHost?: string;
  overlayClassName?: string;
  variant?: "default" | "sheet";
  showCloseButton?: boolean;
}) {
  return (
    <DialogPortal hostName={portalHost}>
      <DialogOverlay
        variant={variant}
        className={cn(
          variant === "sheet" && "justify-end p-0",
          overlayClassName,
        )}
      >
        <DialogSheetContentInner
          variant={variant}
          showCloseButton={showCloseButton}
          className={className}
          style={style}
          {...props}
        >
          {children}
        </DialogSheetContentInner>
      </DialogOverlay>
    </DialogPortal>
  );
}

function DialogSheetContentInner({
  variant,
  showCloseButton = true,
  className,
  style,
  children,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Content> & {
  variant: "default" | "sheet";
  showCloseButton?: boolean;
}) {
  const { open, onOpenChange } = DialogPrimitive.useRootContext();
  const { sheetMaxHeight, sheetBottomPadding } = useDialogSheetMetrics();
  const { height: windowHeight } = useWindowDimensions();
  const dragY = useSharedValue(0);
  const [hideCloseButton, setHideCloseButton] = React.useState(false);

  const closeVisCtx = React.useMemo(
    () => ({ hideCloseButton, setHideCloseButton }),
    [hideCloseButton],
  );

  const [dismissAttempt, setDismissAttempt] = React.useState(0);

  React.useEffect(() => {
    if (open) {
      dragY.set(0);
    }
  }, [open, dragY]);

  React.useEffect(() => {
    if (dismissAttempt === 0 || !open) return;
    const timer = setTimeout(() => {
      dragY.set(withSpring(0, { damping: 20, stiffness: 260 }));
    }, 80);
    return () => clearTimeout(timer);
  }, [dismissAttempt, open, dragY]);

  const attemptClose = React.useCallback(() => {
    onOpenChange(false);
    setDismissAttempt((count) => count + 1);
  }, [onOpenChange]);

  const animatedSheetStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: dragY.value }],
  }));

  const panGesture = React.useMemo(
    () =>
      Gesture.Pan()
        .enabled(variant === "sheet")
        .activeOffsetY(8)
        .failOffsetY(-8)
        .failOffsetX([-24, 24])
        .onUpdate((event) => {
          "worklet";
          dragY.value = event.translationY > 0 ? event.translationY : 0;
        })
        .onEnd((event) => {
          "worklet";
          if (event.translationY > 70 || event.velocityY > 500) {
            dragY.value = withTiming(
              windowHeight,
              { duration: 200, easing: Easing.out(Easing.cubic) },
              (finished) => {
                if (finished) {
                  runOnJS(attemptClose)();
                }
              },
            );
          } else {
            dragY.value = withSpring(0, { damping: 20, stiffness: 260 });
          }
        })
        .onFinalize((_event, success) => {
          "worklet";
          if (!success && dragY.value > 0 && dragY.value < windowHeight) {
            dragY.value = withSpring(0, { damping: 20, stiffness: 260 });
          }
        }),
    [attemptClose, dragY, variant, windowHeight],
  );

  const shouldRenderClose = showCloseButton && !hideCloseButton;

  return (
    <DialogSheetCloseVisibilityContext.Provider value={closeVisCtx}>
      <DialogPrimitive.Content
        className={cn(
          "mx-auto flex w-full flex-col",
          variant === "sheet" ? "max-w-2xl" : "max-w-lg",
          Platform.select({
            web:
              variant === "sheet"
                ? "animate-in fade-in-0 slide-in-from-bottom-4 duration-200"
                : "animate-in fade-in-0 zoom-in-95 duration-200",
          }),
        )}
        style={
          variant === "sheet"
            ? { maxHeight: sheetMaxHeight, flexShrink: 1, flexGrow: 0 }
            : undefined
        }
        {...props}
      >
        <GestureDetector gesture={panGesture}>
          <Animated.View
            collapsable={false}
            className={cn(
              "bg-background border-border z-50 flex w-full flex-col gap-4 border shadow-lg shadow-black/5",
              variant === "sheet"
                ? "rounded-b-none rounded-t-3xl border-b-0 px-5 pt-3"
                : "rounded-lg p-6",
              className,
            )}
            style={[
              variant === "sheet"
                ? {
                    maxHeight: sheetMaxHeight,
                    flexShrink: 1,
                    flexGrow: 0,
                    overflow: "hidden",
                    paddingBottom: sheetBottomPadding,
                  }
                : null,
              variant === "sheet" ? animatedSheetStyle : null,
              style,
            ]}
          >
            {variant === "sheet" ? (
              <View
                collapsable={false}
                pointerEvents="box-only"
                accessibilityLabel="Drag down to close sheet"
                style={{ backgroundColor: "transparent" }}
                className={cn(
                  "absolute left-0 top-0 z-20 h-14",
                  shouldRenderClose ? "right-14" : "right-0",
                )}
              />
            ) : null}

            <>{children}</>
            {shouldRenderClose ? (
              <DialogPrimitive.Close
                className={cn(
                  variant === "sheet"
                    ? "absolute right-4 top-5 z-30 size-8 items-center justify-center rounded-full bg-muted/80 active:bg-muted"
                    : "absolute right-4 top-4 rounded opacity-70 active:opacity-100",
                  Platform.select({
                    web: "ring-offset-background focus:ring-ring data-[state=open]:bg-accent transition-opacity hover:opacity-100 focus:outline-none focus:ring-2 focus:ring-offset-2",
                  }),
                )}
                hitSlop={12}
              >
                <Icon
                  as={X}
                  className={cn(
                    "text-muted-foreground web:pointer-events-none size-4 shrink-0",
                  )}
                />
                <Text className="sr-only">Close</Text>
              </DialogPrimitive.Close>
            ) : null}
          </Animated.View>
        </GestureDetector>
      </DialogPrimitive.Content>
    </DialogSheetCloseVisibilityContext.Provider>
  );
}

function DialogHeader({ className, ...props }: ViewProps) {
  return (
    <View
      className={cn("flex flex-col gap-2 text-center sm:text-left", className)}
      {...props}
    />
  );
}

function DialogFooter({ className, ...props }: ViewProps) {
  return (
    <View
      className={cn(
        "flex flex-col-reverse gap-2 sm:flex-row sm:justify-end",
        className,
      )}
      {...props}
    />
  );
}

function DialogTitle({
  className,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Title>) {
  return (
    <DialogPrimitive.Title
      className={cn(
        "text-foreground text-lg font-semibold leading-none",
        className,
      )}
      {...props}
    />
  );
}

function DialogDescription({
  className,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Description>) {
  return (
    <DialogPrimitive.Description
      className={cn("text-muted-foreground text-sm", className)}
      {...props}
    />
  );
}

export {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogOverlay,
  DialogPortal,
  DialogTitle,
  DialogTrigger,
  SheetScrollView,
  useDialogSheetMetrics,
  useHideDialogCloseButton,
  useSheetScroll,
};
