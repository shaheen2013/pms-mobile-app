import { router } from "expo-router";
import { Bell, ChevronRight, Search } from "lucide-react-native";
import { useMemo, useState } from "react";
import { ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { BrandMark } from "@/components/brand/brand-mark";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { Text } from "@/components/ui/text";
import { useUnseenCount } from "@/lib/api/hooks/use-notifications";
import { useMyTasks } from "@/lib/api/hooks/use-pms";
import { useBusinessUnitProjects } from "@/lib/api/hooks/use-business-units";
import { useAuthStore } from "@/store/use-auth-store";
import { ApiFeedback } from "@/components/ui/api-feedback";

export function AppHeader() {
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");
  const unitId = Number(useAuthStore((s) => s.selectedWorkspace.id));
  const unseen = useUnseenCount();
  const unread = unseen.data ?? 0;
  const tasks = useMyTasks(searchOpen);
  const projects = useBusinessUnitProjects(unitId);
  const results = useMemo(
    () =>
      [
        ...(projects.data ?? []).map((project) => ({
          id: `project-${project.id}`,
          title: project.title,
          type: "Project",
          href: {
            pathname: "/projects/[projectId]" as const,
            params: { projectId: String(project.id) },
          },
        })),
        ...(tasks.data?.pages.flatMap((page) => page.results) ?? [])
          .filter((task) => task.unit_id === unitId)
          .map((task) => ({
            id: `task-${task.id}`,
            title: task.title,
            type: "Assigned task",
            href: {
              pathname: "/tasks/[taskId]" as const,
              params: {
                taskId: String(task.id),
                unitId: String(task.unit_id),
                projectId: String(task.project_id),
                milestoneId: String(task.milestone_id),
                sprintId: String(task.sprint),
              },
            },
          })),
      ]
        .filter((item) =>
          item.title.toLowerCase().includes(query.trim().toLowerCase()),
        )
        .slice(0, 20),
    [projects.data, tasks.data, unitId, query],
  );

  return (
    <SafeAreaView edges={["top"]} className="bg-brand-navy">
      <View className="h-16 flex-row items-center gap-2 px-5">
        <BrandMark size={30} variant="inverse" />
        <Text className="ml-1 flex-1 text-subhead font-semibold tracking-tight text-white">
          Mediusware PMS
        </Text>
        <Button
          variant="navyGhost"
          size="icon"
          className="size-10 border-transparent bg-transparent active:border-white/20 active:bg-white/15 sm:size-10"
          accessibilityLabel="Search workspace"
          onPress={() => setSearchOpen(true)}
        >
          <Icon as={Search} size={21} className="text-white" />
        </Button>
        <Button
          variant="navyGhost"
          size="icon"
          className="relative size-10 border-transparent bg-transparent active:border-white/20 active:bg-white/15 sm:size-10"
          accessibilityLabel={
            unread > 0 ? `Notifications, ${unread} unread` : "Notifications"
          }
          onPress={() => router.push("/notifications")}
        >
          <Icon as={Bell} size={21} className="text-white" />
          {unread > 0 && (
            <View
              pointerEvents="none"
              className="absolute right-3 top-2 size-2 rounded-full border border-brand-navy bg-orange-500"
            />
          )}
        </Button>
      </View>
      <Dialog open={searchOpen} onOpenChange={setSearchOpen}>
        <DialogContent className="max-w-md rounded-2xl sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Search your workspace</DialogTitle>
            <DialogDescription>
              Find a project or an assigned task in this workspace.
            </DialogDescription>
          </DialogHeader>
          <Input
            accessibilityLabel="Search projects and assigned tasks"
            placeholder="What are you looking for?"
            value={query}
            onChangeText={setQuery}
            className="h-12 rounded-xl sm:h-12"
            autoFocus
          />
          <ApiFeedback
            error={tasks.error ?? projects.error}
            loading={tasks.isLoading}
          />
          <ScrollView className="max-h-80" keyboardShouldPersistTaps="handled">
            {results.map((result) => (
              <Button
                key={result.id}
                variant="ghost"
                className="h-auto min-h-16 justify-start gap-3 px-2 py-3"
                onPress={() => {
                  setSearchOpen(false);
                  router.push(result.href);
                }}
              >
                <View className="flex-1 gap-1">
                  <Text className="text-sm font-medium">{result.title}</Text>
                  <Text className="text-xs text-muted-foreground">
                    {result.type}
                  </Text>
                </View>
                <Icon
                  as={ChevronRight}
                  size={16}
                  className="text-muted-foreground"
                />
              </Button>
            ))}
            {results.length === 0 && (
              <Text className="py-6 text-center text-sm text-muted-foreground">
                No results. Try a different search.
              </Text>
            )}
          </ScrollView>
        </DialogContent>
      </Dialog>
    </SafeAreaView>
  );
}
