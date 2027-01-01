import { router, type ErrorBoundaryProps } from "expo-router";
import { AlertTriangle, Home, RotateCcw } from "lucide-react-native";
import {
  Component,
  type ErrorInfo,
  type PropsWithChildren,
  useEffect,
  useRef,
} from "react";
import { ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { BrandMark } from "@/components/brand/brand-mark";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Text } from "@/components/ui/text";
import {
  captureException,
  sanitizeCrashText,
} from "@/lib/monitoring/crash-reporter";
import { useAuthStore } from "@/store/use-auth-store";

type ErrorFallbackProps = ErrorBoundaryProps & {
  alreadyReported?: boolean;
};

function ErrorFallbackView({
  error,
  retry,
  alreadyReported = false,
}: ErrorFallbackProps) {
  const reportedErrorRef = useRef<Error | null>(null);
  const signedIn = useAuthStore((s) => s.signedIn);

  useEffect(() => {
    if (alreadyReported || reportedErrorRef.current === error) return;
    reportedErrorRef.current = error;
    captureException(error, {
      source: "expo_router_error_boundary",
      level: "error",
    });
  }, [alreadyReported, error]);

  const devSummary = __DEV__
    ? `${sanitizeCrashText(error.name || "Error", 80)}: ${sanitizeCrashText(error.message || "Unknown error", 240)}`
    : null;

  function handleRetry() {
    void Promise.resolve(retry()).catch(() => undefined);
  }

  function handleEscape() {
    const target = signedIn ? "/home" : "/sign-in";
    try {
      router.replace(target);
    } catch {
      // Router may be unavailable if the crash happened above navigation.
    }
    void Promise.resolve(retry()).catch(() => undefined);
  }

  return (
    <SafeAreaView
      edges={["top", "bottom"]}
      className="flex-1 bg-background"
    >
      <ScrollView
        contentContainerClassName="flex-grow items-center justify-center px-6 py-10"
        showsVerticalScrollIndicator={false}
      >
        <View
          accessibilityRole="alert"
          className="w-full max-w-md items-center rounded-3xl border border-border/80 bg-card px-6 py-8 shadow-sm shadow-black/5"
        >
          <BrandMark size={48} />

          <View className="mt-6 size-14 items-center justify-center rounded-2xl bg-destructive/10">
            <Icon as={AlertTriangle} size={28} className="text-destructive" />
          </View>

          <Text variant="h3" className="mt-5 text-center text-foreground">
            Something went wrong
          </Text>

          <Text
            variant="muted"
            className="mt-2.5 text-center text-sm leading-6"
          >
            An unexpected error interrupted this screen. You can try again or
            return to a safe screen.
          </Text>

          {devSummary ? (
            <View className="mt-4 w-full rounded-2xl border border-border/70 bg-muted/60 px-3.5 py-2.5">
              <Text className="font-mono text-xs text-muted-foreground">
                {devSummary}
              </Text>
            </View>
          ) : null}

          <View className="mt-7 w-full gap-2.5">
            <Button
              variant="navy"
              size="lg"
              className="w-full"
              accessibilityLabel="Try again"
              onPress={handleRetry}
            >
              <Icon
                as={RotateCcw}
                size={18}
                className="text-primary-foreground"
              />
              <Text>Try again</Text>
            </Button>

            <Button
              variant="outline"
              size="lg"
              className="w-full"
              accessibilityLabel={signedIn ? "Go to Home" : "Back to Sign In"}
              onPress={handleEscape}
            >
              <Icon as={Home} size={18} className="text-foreground" />
              <Text>{signedIn ? "Go to Home" : "Back to Sign In"}</Text>
            </Button>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

/**
 * Expo Router route-level error boundary exported from `src/app/_layout.tsx`.
 */
export function AppErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  return <ErrorFallbackView error={error} retry={retry} />;
}

type RuntimeErrorBoundaryState = {
  error: Error | null;
};

/**
 * React class boundary wrapping the root provider/navigator shell so render
 * errors outside Expo Router's route boundary still recover gracefully.
 */
export class RuntimeErrorBoundary extends Component<
  PropsWithChildren,
  RuntimeErrorBoundaryState
> {
  state: RuntimeErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): RuntimeErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    captureException(error, {
      source: "root_runtime_boundary",
      level: "fatal",
      context: info.componentStack
        ? { componentStack: info.componentStack }
        : undefined,
    });
  }

  private retry = async () => {
    this.setState({ error: null });
  };

  render() {
    if (this.state.error) {
      return (
        <ErrorFallbackView
          error={this.state.error}
          retry={this.retry}
          alreadyReported
        />
      );
    }
    return this.props.children;
  }
}
