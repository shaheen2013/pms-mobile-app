import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentRef,
  type PropsWithChildren,
} from "react";
import {
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  TextInput,
  UIManager,
  View,
  type LayoutChangeEvent,
  type NativeSyntheticEvent,
  type ScrollView,
  type StyleProp,
  type TargetedEvent,
  type ViewStyle,
} from "react-native";

import { useKeyboardHeight } from "@/hooks/use-keyboard-height";

type ScrollViewRef = ComponentRef<typeof ScrollView>;

interface KeyboardScrollContextValue {
  registerScrollView: (ref: ScrollViewRef | null) => void;
  onInputFocus: (event?: NativeSyntheticEvent<TargetedEvent>) => void;
}

const KeyboardScrollContext = createContext<KeyboardScrollContextValue>({
  registerScrollView: () => {},
  onInputFocus: () => {},
});

export function useKeyboardScroll(): KeyboardScrollContextValue {
  return useContext(KeyboardScrollContext);
}

export function KeyboardSafeView({
  children,
  className,
  style,
  iosOffset = 0,
}: PropsWithChildren<{
  className?: string;
  style?: StyleProp<ViewStyle>;
  iosOffset?: number;
}>) {
  const keyboardHeight = useKeyboardHeight();
  const [layoutHeight, setLayoutHeight] = useState(0);
  const [restingHeight, setRestingHeight] = useState(0);

  const scrollViewRef = useRef<ScrollViewRef | null>(null);
  const focusedTargetRef = useRef<unknown>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const registerScrollView = useCallback((ref: ScrollViewRef | null) => {
    scrollViewRef.current = ref;
  }, []);

  const scrollFocusedIntoView = useCallback((explicitTarget?: unknown) => {
    if (Platform.OS === "web") return;
    const scrollView = scrollViewRef.current;
    if (!scrollView) return;

    const target =
      explicitTarget ??
      focusedTargetRef.current ??
      TextInput.State?.currentlyFocusedInput?.();
    if (!target) return;

    const innerRef = (
      scrollView as unknown as { getInnerViewRef?: () => unknown }
    ).getInnerViewRef?.();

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
          (_x, y, _w, h) => {
            scrollView.scrollTo({
              y: Math.max(0, y + h - 140),
              animated: true,
            });
          },
          () => {},
        );
        return;
      } catch {
        // Fallback below
      }
    }

    const innerNode = (
      scrollView as unknown as { getInnerViewNode?: () => number }
    ).getInnerViewNode?.();
    if (typeof target === "number" && typeof innerNode === "number") {
      UIManager.measureLayout(
        target,
        innerNode,
        () => {},
        (_x, y, _w, h) => {
          scrollView.scrollTo({
            y: Math.max(0, y + h - 140),
            animated: true,
          });
        },
      );
    }
  }, []);

  const scheduleScroll = useCallback(
    (target?: unknown, delay = 60) => {
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => {
        scrollFocusedIntoView(target);
      }, delay);
    },
    [scrollFocusedIntoView],
  );

  useEffect(() => {
    const showEvent =
      Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow";
    const sub = Keyboard.addListener(showEvent, () => {
      scheduleScroll(undefined, 50);
    });
    return () => {
      sub.remove();
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [scheduleScroll]);

  const onInputFocus = useCallback(
    (event?: NativeSyntheticEvent<TargetedEvent>) => {
      const target =
        event?.nativeEvent?.target ??
        event?.target ??
        TextInput.State?.currentlyFocusedInput?.();
      if (target) {
        focusedTargetRef.current = target;
      }
      scheduleScroll(target, 50);
    },
    [scheduleScroll],
  );

  const ctx = useMemo(
    () => ({ registerScrollView, onInputFocus }),
    [registerScrollView, onInputFocus],
  );

  function handleLayout(event: LayoutChangeEvent) {
    const next = Math.round(event.nativeEvent.layout.height);
    if (next <= 0) return;
    setLayoutHeight(next);
    if (keyboardHeight === 0) {
      setRestingHeight(next);
    }
  }

  if (Platform.OS === "ios") {
    return (
      <KeyboardScrollContext.Provider value={ctx}>
        <KeyboardAvoidingView
          behavior="padding"
          keyboardVerticalOffset={iosOffset}
          className={className}
          style={style}
        >
          {children}
        </KeyboardAvoidingView>
      </KeyboardScrollContext.Provider>
    );
  }

  const shrunkBy =
    restingHeight > 0 && layoutHeight > 0
      ? Math.max(0, restingHeight - layoutHeight)
      : 0;

  const androidBottomPadding =
    Platform.OS === "android" && keyboardHeight > 0
      ? Math.max(0, keyboardHeight - shrunkBy)
      : 0;

  return (
    <KeyboardScrollContext.Provider value={ctx}>
      <View
        onLayout={handleLayout}
        className={className}
        style={[
          style,
          androidBottomPadding > 0
            ? { paddingBottom: androidBottomPadding }
            : null,
        ]}
      >
        {children}
      </View>
    </KeyboardScrollContext.Provider>
  );
}
