import { View } from "react-native";

import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

/**
 * Reusable card-list skeleton matching Board, Overview Task, Project,
 * Milestone, and Blocker card proportions.
 */
export function CardListSkeleton({
  count = 3,
  showProgress = false,
  showAvatars = false,
}: {
  count?: number;
  showProgress?: boolean;
  showAvatars?: boolean;
}) {
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel="Loading items"
      className="gap-3"
    >
      {Array.from({ length: count }).map((_, index) => (
        <Card
          key={index}
          className="rounded-2xl border-border/70 bg-card py-0 shadow-none"
        >
          <CardContent className="gap-3 p-4">
            <View className="flex-row items-center gap-3">
              <Skeleton className="size-10 rounded-xl" />
              <View className="flex-1 gap-2">
                <Skeleton className="h-4 w-3/5 rounded-md" />
                <Skeleton className="h-3 w-2/5 rounded-md" />
              </View>
              <Skeleton className="size-8 rounded-full" />
            </View>
            {showProgress ? (
              <View className="gap-2">
                <View className="flex-row items-center justify-between">
                  <Skeleton className="h-3 w-32 rounded-md" />
                  <Skeleton className="h-3 w-10 rounded-md" />
                </View>
                <Skeleton className="h-2 w-full rounded-full" />
              </View>
            ) : null}
            <View className="flex-row items-center justify-between pt-0.5">
              <Skeleton className="h-3 w-24 rounded-md" />
              {showAvatars ? (
                <View className="flex-row items-center">
                  <Skeleton className="size-6 rounded-full" />
                  <Skeleton className="-ml-1.5 size-6 rounded-full" />
                  <Skeleton className="-ml-1.5 size-6 rounded-full" />
                </View>
              ) : (
                <Skeleton className="h-5 w-14 rounded-full" />
              )}
            </View>
          </CardContent>
        </Card>
      ))}
    </View>
  );
}

/**
 * Compact row skeleton used for activity feeds, subtasks, picker lists,
 * notifications, and time logs.
 */
export function CompactRowSkeleton({ count = 3 }: { count?: number }) {
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel="Loading list"
      className="gap-2.5"
    >
      {Array.from({ length: count }).map((_, index) => (
        <Card
          key={index}
          className="rounded-xl border-border/60 bg-card py-0 shadow-none"
        >
          <CardContent className="flex-row items-center gap-3 p-3.5">
            <Skeleton className="size-8 rounded-xl" />
            <View className="flex-1 gap-1.5">
              <Skeleton className="h-3.5 w-3/4 rounded-md" />
              <Skeleton className="h-3 w-1/2 rounded-md" />
            </View>
          </CardContent>
        </Card>
      ))}
    </View>
  );
}

/** Comment thread skeleton mirroring author header, body lines, and reactions. */
export function CommentListSkeleton({ count = 3 }: { count?: number }) {
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel="Loading comments"
      className="gap-3"
    >
      {Array.from({ length: count }).map((_, index) => (
        <Card
          key={index}
          className="rounded-2xl border-border/70 bg-card py-0 shadow-none"
        >
          <CardContent className="gap-3 p-4">
            <View className="flex-row items-center gap-2.5">
              <Skeleton className="size-9 rounded-full" />
              <View className="flex-1 gap-1.5">
                <Skeleton className="h-3.5 w-28 rounded-md" />
                <Skeleton className="h-2.5 w-16 rounded-md" />
              </View>
            </View>
            <View className="gap-1.5">
              <Skeleton className="h-3.5 w-full rounded-md" />
              <Skeleton className="h-3.5 w-4/5 rounded-md" />
            </View>
            <View className="flex-row items-center gap-2">
              <Skeleton className="h-7 w-14 rounded-full" />
              <Skeleton className="h-7 w-10 rounded-full" />
              <Skeleton className="h-7 w-16 rounded-full" />
            </View>
          </CardContent>
        </Card>
      ))}
    </View>
  );
}

/** Task detail page skeleton matching header summary, status select, and tabs. */
export function TaskDetailSkeleton() {
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel="Loading task details"
      className="gap-4"
    >
      <View className="gap-3">
        <View className="flex-row items-start justify-between gap-3">
          <View className="flex-1 gap-2">
            <Skeleton className="h-6 w-4/5 rounded-md" />
            <Skeleton className="h-4 w-2/5 rounded-md" />
          </View>
          <Skeleton className="h-6 w-14 rounded-full" />
        </View>
        <Skeleton className="h-12 w-full rounded-xl" />
      </View>

      <Skeleton className="h-11 w-full rounded-xl" />

      <Card className="rounded-2xl border-border/70 bg-card py-0 shadow-none">
        <CardContent className="gap-3 p-4">
          <View className="flex-row items-center gap-2.5">
            <Skeleton className="size-8 rounded-xl" />
            <Skeleton className="h-4 w-28 rounded-md" />
          </View>
          <Skeleton className="h-20 w-full rounded-xl" />
        </CardContent>
      </Card>

      <CardListSkeleton count={1} showAvatars />
    </View>
  );
}

/** Horizontal Kanban board skeleton mirroring column headers and task cards. */
export function KanbanBoardSkeleton() {
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel="Loading board columns"
      className="flex-row gap-3 px-4 pt-3"
    >
      {[0, 1].map((col) => (
        <View
          key={col}
          className="w-72 gap-3 rounded-2xl border border-border/60 bg-muted/45 p-3"
        >
          <View className="flex-row items-center justify-between gap-2 px-1 py-1">
            <View className="flex-row items-center gap-2">
              <Skeleton className="size-2.5 rounded-full" />
              <Skeleton className="h-4 w-24 rounded-md" />
            </View>
            <Skeleton className="h-5 w-8 rounded-full" />
          </View>
          <CardListSkeleton count={2} showAvatars />
        </View>
      ))}
    </View>
  );
}

/** Home KPI 2x2 grid + progress skeleton matching DashboardScreen cards. */
export function DashboardSkeleton() {
  const tiles = [
    "border-primary/15 bg-pastel-info/50",
    "border-warning/20 bg-pastel-warning/50",
    "border-success/20 bg-pastel-success/50",
    "border-planning/20 bg-pastel-planning/50",
  ];

  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel="Loading dashboard"
      className="gap-3"
    >
      {[0, 2].map((offset) => (
        <View key={offset} className="flex-row gap-3">
          {tiles.slice(offset, offset + 2).map((tone, idx) => (
            <Card
              key={idx}
              className={cn("flex-1 rounded-2xl border py-0 shadow-none", tone)}
            >
              <CardContent className="gap-3 p-3.5">
                <View className="flex-row items-center justify-between">
                  <Skeleton className="size-9 rounded-xl" />
                  <Skeleton className="h-4 w-10 rounded-full" />
                </View>
                <View className="gap-1.5">
                  <Skeleton className="h-6 w-12 rounded-md" />
                  <Skeleton className="h-3 w-24 rounded-md" />
                </View>
              </CardContent>
            </Card>
          ))}
        </View>
      ))}
      <Card className="rounded-2xl border-border/70 py-0 shadow-none">
        <CardContent className="gap-3 p-4">
          <View className="flex-row items-center justify-between">
            <View className="gap-1.5">
              <Skeleton className="h-4 w-28 rounded-md" />
              <Skeleton className="h-3 w-36 rounded-md" />
            </View>
            <Skeleton className="h-6 w-12 rounded-full" />
          </View>
          <Skeleton className="h-2.5 w-full rounded-full" />
        </CardContent>
      </Card>
    </View>
  );
}

/** Compact pagination skeleton used when infinite scroll loads the next page. */
export function LoadMoreSkeleton() {
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel="Loading more items"
      className="gap-2 py-2"
    >
      <Card className="rounded-2xl border-border/60 bg-card/80 py-0 shadow-none">
        <CardContent className="flex-row items-center gap-3 p-3.5">
          <Skeleton className="size-9 rounded-xl" />
          <View className="flex-1 gap-1.5">
            <Skeleton className="h-3.5 w-2/3 rounded-md" />
            <Skeleton className="h-3 w-1/3 rounded-md" />
          </View>
        </CardContent>
      </Card>
    </View>
  );
}
