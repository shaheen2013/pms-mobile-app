import { router, useLocalSearchParams } from "expo-router";
import {
  AlertCircle,
  Calendar,
  ChevronRight,
  CircleCheck,
  Clock3,
  Layers,
} from "lucide-react-native";
import { useState } from "react";
import { RefreshControl, ScrollView, View } from "react-native";

import { PageHeading } from "@/components/layout/page";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Text } from "@/components/ui/text";
import { CreateTaskDialog } from "@/features/dashboard/components/create-task-dialog";
import { getApiErrorMessage } from "@/lib/api/config";
import { useMyTasks } from "@/lib/api/hooks/use-pms";
import type { MyTask, TaskPriority } from "@/lib/api/types";

const PRIORITIES: { value: "all" | TaskPriority; label: string }[] = [
  { value: "all", label: "All priorities" },
  { value: "urgent", label: "Urgent" },
  { value: "high", label: "High" },
  { value: "normal", label: "Normal" },
  { value: "low", label: "Low" },
];

function isCompletedTask(task: MyTask): boolean {
  const status = (task.status_name ?? "").toLowerCase();
  return (
    status.includes("done") ||
    status.includes("complete") ||
    status.includes("closed")
  );
}

function priorityBadgeClass(priority: MyTask["priority"]): {
  bg: string;
  text: string;
} {
  switch (priority) {
    case "urgent":
      return { bg: "bg-destructive/12", text: "text-destructive" };
    case "high":
      return { bg: "bg-warning/15", text: "text-warning" };
    case "normal":
      return { bg: "bg-primary/10", text: "text-primary" };
    default:
      return { bg: "bg-muted", text: "text-muted-foreground" };
  }
}

export default function MyWorkScreen() {
  const params = useLocalSearchParams<{ filter?: string }>();
  const filter =
    params.filter === "active" || params.filter === "completed"
      ? params.filter
      : "all";

  const [priorityFilter, setPriorityFilter] = useState<"all" | TaskPriority>(
    "all",
  );

  const query = useMyTasks();
  const allTasks = query.data?.pages.flatMap((p) => p.results) ?? [];

  const filtered = allTasks.filter((task) => {
    if (filter === "completed" && !isCompletedTask(task)) return false;
    if (filter === "active" && isCompletedTask(task)) return false;
    if (priorityFilter !== "all" && task.priority !== priorityFilter) {
      return false;
    }
    return true;
  });

  return (
    <View nativeID="tab-panel-my-work" className="flex-1 bg-background">
      <ScrollView
        className="flex-1 bg-background"
        contentContainerClassName="gap-4 px-5 pb-24 pt-5"
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={query.isRefetching}
            onRefresh={() => void query.refetch()}
          />
        }
      >
        <PageHeading
          title="My Work"
          description="Your assigned tasks across all sprints."
        />

        <CreateTaskDialog />

        <Tabs
          value={filter}
          onValueChange={(value) => router.setParams({ filter: value })}
        >
          <TabsList className="h-11 w-full rounded-xl">
            <TabsTrigger value="all" className="h-9 flex-1">
              <Text className="text-xs">All ({allTasks.length})</Text>
            </TabsTrigger>
            <TabsTrigger value="active" className="h-9 flex-1">
              <Text className="text-xs">Active</Text>
            </TabsTrigger>
            <TabsTrigger value="completed" className="h-9 flex-1">
              <Text className="text-xs">Completed</Text>
            </TabsTrigger>
          </TabsList>
        </Tabs>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerClassName="gap-2"
        >
          {PRIORITIES.map((item) => {
            const active = priorityFilter === item.value;
            return (
              <Button
                key={item.value}
                variant={active ? "navy" : "outline"}
                size="sm"
                className="h-8 rounded-full px-3 sm:h-8"
                onPress={() => setPriorityFilter(item.value)}
              >
                <Text className="text-xs">{item.label}</Text>
              </Button>
            );
          })}
        </ScrollView>

        {query.isError ? (
          <Card className="rounded-2xl border-destructive/30 bg-destructive/5 py-0 shadow-none">
            <CardContent className="gap-3 p-4">
              <View className="flex-row items-center gap-2">
                <Icon as={AlertCircle} size={18} className="text-destructive" />
                <Text className="flex-1 text-sm text-destructive">
                  {getApiErrorMessage(
                    query.error,
                    "Unable to load your tasks.",
                  )}
                </Text>
              </View>
              <Button
                variant="outline"
                size="sm"
                onPress={() => void query.refetch()}
              >
                <Text>Retry</Text>
              </Button>
            </CardContent>
          </Card>
        ) : null}

        {query.isLoading && allTasks.length === 0 ? (
          <View className="gap-3">
            <Card className="h-24 rounded-2xl border-border/50 bg-muted/40 py-0 shadow-none" />
            <Card className="h-24 rounded-2xl border-border/50 bg-muted/40 py-0 shadow-none" />
            <Card className="h-24 rounded-2xl border-border/50 bg-muted/40 py-0 shadow-none" />
          </View>
        ) : null}

        <View className="gap-3">
          {filtered.map((task) => {
            const pStyle = priorityBadgeClass(task.priority);
            return (
              <Card
                key={task.id}
                className="rounded-2xl border-border/70 py-0 shadow-none"
              >
                <Button
                  variant="ghost"
                  className="h-auto justify-start gap-3 rounded-2xl p-4"
                  onPress={() =>
                    router.push({
                      pathname: "/tasks/[taskId]",
                      params: {
                        taskId: String(task.id),
                        unitId: String(task.unit_id),
                        projectId: String(task.project_id),
                        milestoneId: String(task.milestone_id),
                        sprintId: String(task.sprint),
                      },
                    })
                  }
                >
                  <View className="flex-1 gap-2">
                    <View className="flex-row items-center justify-between gap-2">
                      <Badge
                        variant="secondary"
                        className={`border-0 px-2 py-0.5 ${pStyle.bg}`}
                      >
                        <Text
                          className={`text-[10px] font-semibold uppercase ${pStyle.text}`}
                        >
                          {task.priority}
                        </Text>
                      </Badge>
                      <Badge
                        variant="secondary"
                        className="border-0 bg-muted px-2 py-0.5"
                      >
                        <Text className="text-[10px] font-medium text-muted-foreground">
                          {task.status_name}
                        </Text>
                      </Badge>
                    </View>

                    <Text
                      className="text-sm font-semibold leading-5"
                      numberOfLines={2}
                    >
                      {task.title}
                    </Text>

                    <View className="flex-row flex-wrap items-center gap-3">
                      <View className="flex-row items-center gap-1">
                        <Icon
                          as={Layers}
                          size={12}
                          className="text-muted-foreground"
                        />
                        <Text className="text-[11px] text-muted-foreground">
                          {task.sprint_name}
                        </Text>
                      </View>
                      {task.due_date ? (
                        <View className="flex-row items-center gap-1">
                          <Icon
                            as={Calendar}
                            size={12}
                            className="text-muted-foreground"
                          />
                          <Text className="text-[11px] text-muted-foreground">
                            {task.due_date}
                          </Text>
                        </View>
                      ) : null}
                      {task.total_working_time ? (
                        <View className="flex-row items-center gap-1">
                          <Icon
                            as={Clock3}
                            size={12}
                            className="text-muted-foreground"
                          />
                          <Text className="text-[11px] text-muted-foreground">
                            {Math.round(task.total_working_time)}m
                          </Text>
                        </View>
                      ) : null}
                    </View>
                  </View>
                  <Icon
                    as={ChevronRight}
                    size={18}
                    className="text-muted-foreground"
                  />
                </Button>
              </Card>
            );
          })}

          {query.hasNextPage ? (
            <Button
              variant="outline"
              disabled={query.isFetchingNextPage}
              onPress={() => void query.fetchNextPage()}
            >
              <Text>
                {query.isFetchingNextPage
                  ? "Loading more..."
                  : "Load more tasks"}
              </Text>
            </Button>
          ) : null}

          {!query.isLoading && !query.isError && filtered.length === 0 ? (
            <Card className="items-center gap-3 rounded-2xl px-6 py-12 shadow-none">
              <Icon as={CircleCheck} size={38} className="text-success" />
              <Text className="text-base font-semibold">All clear for now</Text>
              <Text className="text-center text-sm leading-6 text-muted-foreground">
                {filter === "completed"
                  ? "Complete a task and it will appear here."
                  : "No assigned tasks found in this filter."}
              </Text>
            </Card>
          ) : null}
        </View>
      </ScrollView>
    </View>
  );
}
