import { router } from "expo-router";
import { Bell, ChevronRight, Search, Star } from "lucide-react-native";
import { useMemo, useState } from "react";
import { ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { BrandMark, BrandWaves } from "@/components/brand/brand-mark";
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
import {
  useGlobalSearch,
  useTaskSearch,
} from "@/lib/api/hooks/use-search-favorites";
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
  const globalSearch = useGlobalSearch(query, searchOpen);
  const taskSearch = useTaskSearch(query, searchOpen);

  const results = useMemo(() => {
    const trimmed = query.trim().toLowerCase();
    const seen = new Set<string>();
    const combined: {
      id: string;
      title: string;
      type: string;
      href: Parameters<typeof router.push>[0];
    }[] = [];

    const pushUnique = (item: (typeof combined)[number]) => {
      if (seen.has(item.id)) return;
      seen.add(item.id);
      combined.push(item);
    };

    for (const item of globalSearch.data?.results ?? []) {
      if (item.type === "project") {
        pushUnique({
          id: `project-${item.project_id || item.id}`,
          title: item.name,
          type: item.unit_name ? `Project · ${item.unit_name}` : "Project",
          href: {
            pathname: "/projects/[projectId]",
            params: { projectId: String(item.project_id || item.id) },
          },
        });
      } else if (item.type === "milestone" && item.milestone_id) {
        pushUnique({
          id: `milestone-${item.milestone_id}`,
          title: item.name,
          type: item.project_name
            ? `Milestone · ${item.project_name}`
            : "Milestone",
          href: {
            pathname: "/milestones/[milestoneId]",
            params: {
              milestoneId: String(item.milestone_id),
              projectId: String(item.project_id),
              unitId: String(item.unit_id),
            },
          },
        });
      } else if (item.type === "board") {
        const bId = item.board_id ?? item.id;
        pushUnique({
          id: `board-${bId}`,
          title: item.name,
          type: item.unit_name ? `Board · ${item.unit_name}` : "Board",
          href: {
            pathname: "/boards/[boardId]",
            params: { boardId: String(bId), unitId: String(item.unit_id) },
          },
        });
      }
    }

    for (const task of taskSearch.data ?? []) {
      pushUnique({
        id: `task-${task.id}`,
        title: task.title,
        type: task.project_title ? `Task · ${task.project_title}` : "Task",
        href: {
          pathname: "/tasks/[taskId]",
          params: {
            taskId: String(task.id),
            unitId: String(task.unit_id),
            projectId: String(task.project_id),
            milestoneId: String(task.milestone_id),
            sprintId: String(task.sprint_id),
          },
        },
      });
    }

    for (const project of projects.data ?? []) {
      if (!trimmed || project.title.toLowerCase().includes(trimmed)) {
        pushUnique({
          id: `project-${project.id}`,
          title: project.title,
          type: "Project",
          href: {
            pathname: "/projects/[projectId]",
            params: { projectId: String(project.id) },
          },
        });
      }
    }

    for (const task of tasks.data?.pages.flatMap((page) => page.results) ?? []) {
      if (
        task.unit_id === unitId &&
        (!trimmed || task.title.toLowerCase().includes(trimmed))
      ) {
        pushUnique({
          id: `task-${task.id}`,
          title: task.title,
          type: "Assigned task",
          href: {
            pathname: "/tasks/[taskId]",
            params: {
              taskId: String(task.id),
              unitId: String(task.unit_id),
              projectId: String(task.project_id),
              milestoneId: String(task.milestone_id),
              sprintId: String(task.sprint),
            },
          },
        });
      }
    }

    return combined.slice(0, 25);
  }, [
    globalSearch.data,
    taskSearch.data,
    projects.data,
    tasks.data,
    unitId,
    query,
  ]);

  return (
    <SafeAreaView
      edges={["top"]}
      className="relative overflow-hidden bg-header-surface"
    >
      <View pointerEvents="none" className="absolute inset-0">
        <BrandWaves />
      </View>
      <View className="h-16 flex-row items-center gap-2 px-5">
        <BrandMark size={34} variant="inverse" className="rounded-xl" />
        <Text
          numberOfLines={1}
          className="ml-0.5 flex-1 text-subhead font-semibold tracking-tight text-white"
        >
          Mediusware PMS
        </Text>
        <Button
          variant="navyGhost"
          size="icon"
          className="size-10 rounded-2xl sm:size-10"
          accessibilityLabel="Search workspace"
          onPress={() => setSearchOpen(true)}
        >
          <Icon as={Search} size={19} className="text-white" />
        </Button>
        <Button
          variant="navyGhost"
          size="icon"
          className="size-10 rounded-2xl sm:size-10"
          accessibilityLabel="Favorites"
          onPress={() => router.push("/favorites")}
        >
          <Icon as={Star} size={19} className="text-amber-300" />
        </Button>
        <Button
          variant="navyGhost"
          size="icon"
          className="relative size-10 rounded-2xl sm:size-10"
          accessibilityLabel={
            unread > 0 ? `Notifications, ${unread} unread` : "Notifications"
          }
          onPress={() => router.push("/notifications")}
        >
          <Icon as={Bell} size={19} className="text-white" />
          {unread > 0 && (
            <View
              pointerEvents="none"
              className="absolute right-1 top-1 min-w-4 items-center justify-center rounded-full border border-header-surface bg-warning px-1"
            >
              <Text className="text-micro font-bold text-slate-950">
                {unread > 99 ? "99+" : String(unread)}
              </Text>
            </View>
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
            loading={
              tasks.isLoading ||
              globalSearch.isFetching ||
              taskSearch.isFetching
            }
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
