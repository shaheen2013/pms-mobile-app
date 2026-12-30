import {
  ChevronDown,
  Inbox,
  RotateCw,
  X,
} from "lucide-react-native";
import { type ReactNode, useState } from "react";
import { LayoutAnimation, Pressable, View } from "react-native";

import { getApiErrorMessage } from "@/lib/api/config";
import {
  CardListSkeleton,
  CommentListSkeleton,
  CompactRowSkeleton,
  LoadMoreSkeleton,
  TaskDetailSkeleton,
} from "./app-skeletons";
import { Icon } from "./icon";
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
  emptyTitle,
  skeleton,
  skeletonVariant = "compact",
  onRetry,
  onDismiss,
  dismissible = true,
}: {
  error?: unknown;
  loading?: boolean;
  empty?: string;
  emptyTitle?: string;
  skeleton?: ReactNode;
  skeletonVariant?: ApiFeedbackSkeletonVariant;
  onRetry?: () => void;
  onDismiss?: () => void;
  dismissible?: boolean;
}) {
  const [dismissedError, setDismissedError] = useState<unknown>(null);
  const [prevError, setPrevError] = useState<unknown>(error);

  if (prevError !== error) {
    setPrevError(error);
    if (!error && dismissedError !== null) {
      setDismissedError(null);
    }
  }

  if (error && dismissedError !== error) {
    const message = getApiErrorMessage(
      error,
      "Please check your connection and try again.",
    );

    return (
      <View
        accessibilityRole="alert"
        className="mb-3.5 flex-row items-start gap-3 rounded-2xl border border-destructive/15 bg-destructive/5 px-4 py-3.5"
      >
        

        <View className="min-w-0 flex-1 gap-1">
          <Text className="text-sm font-semibold leading-5 text-foreground">
            Unable to complete request
          </Text>
          <Text className="text-caption text-muted-foreground">
            {message}
          </Text>

          {onRetry ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Retry request"
              hitSlop={6}
              onPress={() => {
                LayoutAnimation.configureNext(
                  LayoutAnimation.Presets.easeInEaseOut,
                );
                setDismissedError(null);
                onRetry();
              }}
              className="mt-2 flex-row items-center gap-1.5 self-start rounded-full border border-border/70 bg-card px-3.5 py-1.5 active:opacity-75"
            >
              <Icon as={RotateCw} size={13} className="text-foreground/80" />
              <Text className="text-caption font-medium text-foreground">
                Try again
              </Text>
            </Pressable>
          ) : null}
        </View>

        {dismissible ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close alert"
            hitSlop={10}
            onPress={() => {
              LayoutAnimation.configureNext(
                LayoutAnimation.Presets.easeInEaseOut,
              );
              setDismissedError(error);
              onDismiss?.();
            }}
            className="size-7 shrink-0 items-center justify-center rounded-full bg-background/70 active:opacity-70"
          >
            <Icon as={X} size={15} className="text-muted-foreground" />
          </Pressable>
        ) : null}
      </View>
    );
  }

  if (loading) {
    if (skeleton) return <>{skeleton}</>;
    if (skeletonVariant === "cards") return <CardListSkeleton />;
    if (skeletonVariant === "comments") return <CommentListSkeleton />;
    if (skeletonVariant === "detail") return <TaskDetailSkeleton />;
    return <CompactRowSkeleton />;
  }

  if (empty) {
    return (
      <View className="items-center justify-center gap-2 rounded-2xl border border-border/50 bg-secondary/25 px-6 py-8">
        <View className="size-10 items-center justify-center rounded-full bg-background">
          <Icon as={Inbox} size={18} className="text-muted-foreground/80" />
        </View>
        {emptyTitle ? (
          <Text className="text-center text-sm font-semibold leading-5 text-foreground">
            {emptyTitle}
          </Text>
        ) : null}
        <Text className="text-center text-caption text-muted-foreground">
          {empty}
        </Text>
      </View>
    );
  }

  return null;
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
    <Pressable
      accessibilityRole="button"
      onPress={() => {
        void fetchNextPage();
      }}
      className="h-9 flex-row items-center gap-1.5 self-center rounded-full border border-border/70 bg-card px-4 active:bg-secondary/60"
    >
      <Text className="text-caption font-medium text-foreground">{label}</Text>
      <Icon as={ChevronDown} size={14} className="text-muted-foreground" />
    </Pressable>
  );
}
