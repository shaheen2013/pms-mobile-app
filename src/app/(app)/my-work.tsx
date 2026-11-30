import { router, useLocalSearchParams } from "expo-router";
import { CircleCheck } from "lucide-react-native";
import { View } from "react-native";

import { Page, PageHeading } from "@/components/layout/page";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Icon } from "@/components/ui/icon";
import { Label } from "@/components/ui/label";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Text } from "@/components/ui/text";
import { CreateTaskDialog } from "@/features/dashboard/components/create-task-dialog";
import { useWork } from "@/features/workspace/provider";
import { cn } from "@/lib/utils";

export default function MyWorkScreen() {
  const params = useLocalSearchParams<{ filter?: string }>();
  const { tasks, toggleTask } = useWork();
  const filter =
    params.filter === "today" || params.filter === "completed"
      ? params.filter
      : "all";
  const filtered = tasks.filter((task) =>
    filter === "completed"
      ? task.completed
      : !task.completed && (filter !== "today" || task.due === "Today"),
  );

  return (
    <Page nativeID="tab-panel-my-work">
      <View className="flex-row items-center justify-between gap-3">
        <PageHeading
          className="flex-1"
          title="My Work"
          description="Make room for what matters."
        />
        <CreateTaskDialog />
      </View>
      <Tabs
        value={filter}
        onValueChange={(value) => router.setParams({ filter: value })}
      >
        <TabsList className="h-11 w-full rounded-xl">
          <TabsTrigger value="all" className="h-9 flex-1">
            <Text className="text-xs">All tasks</Text>
          </TabsTrigger>
          <TabsTrigger value="today" className="h-9 flex-1">
            <Text className="text-xs">Today</Text>
          </TabsTrigger>
          <TabsTrigger value="completed" className="h-9 flex-1">
            <Text className="text-xs">Completed</Text>
          </TabsTrigger>
        </TabsList>
      </Tabs>
      <View className="gap-3">
        {filtered.map((task) => (
          <Card
            key={task.id}
            className="flex-row items-center gap-3 rounded-xl p-4 shadow-none"
          >
            <Checkbox
              nativeID={task.id}
              aria-labelledby={`${task.id}-label`}
              checked={task.completed}
              onCheckedChange={() => toggleTask(task.id)}
              hitSlop={12}
              className="size-5 rounded-md"
            />
            <View className="flex-1 gap-2">
              <Label
                nativeID={`${task.id}-label`}
                htmlFor={task.id}
                className={cn(
                  "text-sm font-medium leading-5",
                  task.completed && "text-muted-foreground line-through",
                )}
              >
                {task.title}
              </Label>
              <View className="flex-row items-center gap-2">
                <Text className="text-[11px] text-muted-foreground">
                  {task.project}
                </Text>
                <Badge variant="secondary" className="border-0 px-2 py-0.5">
                  <Text className="text-[10px] text-muted-foreground">
                    {task.due}
                  </Text>
                </Badge>
              </View>
            </View>
          </Card>
        ))}
        {filtered.length === 0 && (
          <Card className="items-center gap-3 rounded-2xl px-6 py-12 shadow-none">
            <Icon as={CircleCheck} size={38} className="text-success" />
            <Text className="text-base font-semibold">All clear for now</Text>
            <Text className="text-center text-sm leading-6 text-muted-foreground">
              {filter === "completed"
                ? "Complete a task and it will appear here."
                : "You’re up to date. A little breathing room feels good."}
            </Text>
          </Card>
        )}
      </View>
    </Page>
  );
}
