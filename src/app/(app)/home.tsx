import { router } from "expo-router";
import {
  CalendarDays,
  ChevronRight,
  CircleCheck,
  Hash,
} from "lucide-react-native";
import { useState } from "react";
import { View } from "react-native";

import { Page } from "@/components/layout/page";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";
import { Text } from "@/components/ui/text";
import { CreateTaskDialog } from "@/features/dashboard/components/create-task-dialog";
import { MilestoneList } from "@/features/dashboard/components/milestone-list";
import { WorkspaceSwitcher } from "@/features/dashboard/components/workspace-switcher";
import { useWork } from "@/features/workspace/provider";

export default function DashboardScreen() {
  const { tasks } = useWork();
  const [created, setCreated] = useState(false);
  const pending = tasks.filter((task) => !task.completed);

  return (
    <View nativeID="tab-panel-home" className="flex-1 bg-background">
      <Page className="gap-5 pb-24 pt-4">
        <WorkspaceSwitcher />
        <View className="gap-1">
          <Text
            role="heading"
            aria-level={1}
            className="text-[23px] font-bold tracking-tight"
          >
            Good morning!
          </Text>
          <Text className="text-xs text-muted-foreground">
            Here’s what’s happening in your workspace.
          </Text>
        </View>
        <View className="flex-row gap-3">
          <Card className="flex-1 rounded-xl border-0 bg-success/6 py-0 shadow-none">
            <Button
              variant="ghost"
              className="h-20 justify-start gap-3 rounded-xl px-3 sm:h-20"
              onPress={() => router.push("/my-work")}
            >
              <View className="size-10 items-center justify-center rounded-full bg-success/12">
                <Icon as={CircleCheck} size={24} className="text-success" />
              </View>
              <View className="gap-1">
                <Text className="text-sm font-semibold">My Work</Text>
                <Text className="text-xs text-muted-foreground">
                  {pending.length} tasks
                </Text>
              </View>
            </Button>
          </Card>
          <Card className="flex-1 rounded-xl border-0 bg-warning/6 py-0 shadow-none">
            <Button
              variant="ghost"
              className="h-20 justify-start gap-3 rounded-xl px-3 sm:h-20"
              onPress={() =>
                router.push({
                  pathname: "/my-work",
                  params: { filter: "today" },
                })
              }
            >
              <View className="size-10 items-center justify-center rounded-xl bg-warning/10">
                <Icon as={CalendarDays} size={24} className="text-warning" />
              </View>
              <View className="gap-1">
                <Text className="text-sm font-semibold">Today</Text>
                <Text className="text-xs text-muted-foreground">
                  {pending.filter((task) => task.due === "Today").length} due
                </Text>
              </View>
            </Button>
          </Card>
        </View>
        {created && (
          <Text
            role="status"
            className="rounded-xl bg-success/8 px-3 py-2.5 text-xs text-success"
          >
            Task added. You’ll find it in My Work.
          </Text>
        )}
        <View className="gap-2">
          <View className="flex-row items-center justify-between">
            <Text
              role="heading"
              aria-level={2}
              className="text-sm font-semibold"
            >
              Recent Milestones
            </Text>
            <Button
              variant="link"
              className="h-8 px-0"
              onPress={() => router.push("/milestones")}
            >
              <Text className="text-xs font-semibold">See all</Text>
            </Button>
          </View>
          <MilestoneList />
        </View>
        <View className="gap-2">
          <View className="flex-row items-center justify-between">
            <Text
              role="heading"
              aria-level={2}
              className="text-sm font-semibold"
            >
              Recent Channel
            </Text>
            <Button
              variant="link"
              className="h-8 px-0"
              onPress={() => router.push("/inbox")}
            >
              <Text className="text-xs font-semibold">See all</Text>
            </Button>
          </View>
          <Card className="rounded-xl py-0 shadow-none">
            <Button
              variant="ghost"
              className="h-auto min-h-20 justify-start gap-3 rounded-xl px-3 py-4"
              onPress={() => router.push("/inbox")}
            >
              <View className="size-10 items-center justify-center rounded-xl bg-indigo-500/10">
                <Icon
                  as={Hash}
                  size={24}
                  className="text-indigo-600 dark:text-indigo-400"
                />
              </View>
              <View className="flex-1 gap-1.5">
                <Text className="text-sm font-semibold"># general</Text>
                <Text className="text-[11px] text-muted-foreground">
                  HR · Public · 14 members
                </Text>
              </View>
              <Icon
                as={ChevronRight}
                size={17}
                className="text-muted-foreground"
              />
            </Button>
          </Card>
        </View>
      </Page>
      <CreateTaskDialog floating onCreated={() => setCreated(true)} />
    </View>
  );
}
