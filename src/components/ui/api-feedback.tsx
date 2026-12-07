import type { ReactNode } from "react";
import { View } from "react-native";

import { getApiErrorMessage } from "@/lib/api/config";
import {
  CardListSkeleton,
  CommentListSkeleton,
  CompactRowSkeleton,
  LoadMoreSkeleton,
  TaskDetailSkeleton,
} from "./app-skeletons";
import { Button } from "./button";
import { Text } from "./text";

export type ApiFeedbackSkeletonVariant =
  | "compact"
  | "cards"
  | "comments"
  | "detail";

export function ApiFeedback({
  error,
  loading,
  empty,
  skeleton,
  skeletonVariant = "compact",
  onRetry,
}: {
  error?: unknown;
  loading?: boolean;
  empty?: string;
  skeleton?: ReactNode;
  skeletonVariant?: ApiFeedbackSkeletonVariant;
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
  if (loading) {
    if (skeleton) return <>{skeleton}</>;
    if (skeletonVariant === "cards") return <CardListSkeleton />;
    if (skeletonVariant === "comments") return <CommentListSkeleton />;
    if (skeletonVariant === "detail") return <TaskDetailSkeleton />;
    return <CompactRowSkeleton />;
  }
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
  label = "Load more",
}: {
  hasNextPage: boolean;
  isFetchingNextPage: boolean;
  fetchNextPage: () => unknown;
  label?: string;
}) {
  if (!hasNextPage && !isFetchingNextPage) return null;

  if (isFetchingNextPage) {
    return <LoadMoreSkeleton />;
  }

  return (
    <Button
      variant="outline"
      size="sm"
      className="self-center rounded-full px-5"
      onPress={() => {
        void fetchNextPage();
      }}
    >
      <Text className="text-xs">{label}</Text>
    </Button>
  );
}
