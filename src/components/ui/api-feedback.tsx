import { View } from "react-native";
import { Button } from "./button";
import { Text } from "./text";
import { getApiErrorMessage } from "@/lib/api/config";

export function ApiFeedback({
  error,
  loading,
  empty,
  onRetry,
}: {
  error?: unknown;
  loading?: boolean;
  empty?: string;
  onRetry?: () => void;
}) {
  if (error)
    return (
      <View className="gap-2 rounded-xl border border-destructive/30 bg-destructive/5 p-3">
        <Text accessibilityRole="alert" className="text-sm text-destructive">
          {getApiErrorMessage(error, "Unable to complete this request.")}
        </Text>
        {onRetry ? (
          <Button variant="outline" size="sm" onPress={onRetry}>
            <Text>Retry</Text>
          </Button>
        ) : null}
      </View>
    );
  if (loading)
    return (
      <Text className="p-3 text-sm text-muted-foreground">Loading...</Text>
    );
  return empty ? (
    <Text className="p-3 text-center text-sm text-muted-foreground">
      {empty}
    </Text>
  ) : null;
}

export function LoadMore({
  hasNextPage,
  isFetchingNextPage,
  fetchNextPage,
}: {
  hasNextPage: boolean;
  isFetchingNextPage: boolean;
  fetchNextPage: () => unknown;
}) {
  return hasNextPage ? (
    <Button
      variant="outline"
      disabled={isFetchingNextPage}
      onPress={() => {
        void fetchNextPage();
      }}
    >
      <Text>{isFetchingNextPage ? "Loading..." : "Load more"}</Text>
    </Button>
  ) : null;
}
