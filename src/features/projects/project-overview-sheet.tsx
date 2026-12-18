import { router } from "expo-router";
import {
  AlertTriangle,
  ChevronRight,
  Clock,
  Trash2,
  Users,
} from "lucide-react-native";
import { Pressable, View } from "react-native";

import {
  Dialog,
  DialogContent,
  DialogTitle,
} from "@/components/ui/dialog";
import { Icon } from "@/components/ui/icon";
import { Text } from "@/components/ui/text";
import { formatShortDate } from "@/features/milestones/project-ui-helpers";
import type { ProjectDashboard } from "@/lib/api/types";

export function ProjectOverviewSheet({
  open,
  onOpenChange,
  dashboard,
  workspaceName,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  dashboard?: ProjectDashboard;
  workspaceName: string;
}) {
  const quickLinks = [
    {
      label: "Team Members",
      subtitle: "Roles and workspace directory",
      icon: Users,
      iconClass: "text-primary",
      bgClass: "bg-pastel-info",
      route: "/team" as const,
    },
    {
      label: "Time & Hours",
      subtitle: "Logged hours and billing status",
      icon: Clock,
      iconClass: "text-success",
      bgClass: "bg-pastel-success",
      route: "/hours" as const,
    },
    {
      label: "Blockers",
      subtitle: "Active project blockers",
      icon: AlertTriangle,
      iconClass: "text-warning",
      bgClass: "bg-pastel-warning",
      route: "/blockers" as const,
    },
    {
      label: "Trash",
      subtitle: "Restore recently deleted tasks",
      icon: Trash2,
      iconClass: "text-muted-foreground",
      bgClass: "bg-secondary",
      route: "/trash" as const,
    },
  ];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open ? (
        <DialogContent variant="sheet" className="gap-4 px-5 pb-6 pt-3">
          <View className="mx-auto h-1 w-10 rounded-full bg-border" />

          <View className="gap-1 pr-10">
            <Text className="text-xs font-semibold text-primary">
              {workspaceName}
            </Text>
            <DialogTitle className="text-lg font-bold text-foreground">
              {dashboard?.project?.title ?? "Project Overview"}
            </DialogTitle>
            {dashboard?.project?.created_at ? (
              <Text className="text-xs text-muted-foreground">
                Created {formatShortDate(dashboard.project.created_at)} ·{" "}
                {dashboard.project.active ? "Active project" : "Archived"}
              </Text>
            ) : null}
          </View>

          {dashboard?.tasks ? (
            <View className="flex-row gap-2.5">
              <View className="flex-1 rounded-2xl border border-border/75 bg-secondary/50 px-3.5 py-2.5">
                <Text className="text-lg font-extrabold text-foreground">
                  {dashboard.tasks.done}/{dashboard.tasks.total}
                </Text>
                <Text className="text-micro text-muted-foreground">
                  Tasks completed
                </Text>
              </View>
              <View className="flex-1 rounded-2xl border border-border/75 bg-secondary/50 px-3.5 py-2.5">
                <Text className="text-lg font-extrabold text-primary">
                  {Math.round(dashboard.tasks.completion_rate ?? 0)}%
                </Text>
                <Text className="text-micro text-muted-foreground">
                  Completion rate
                </Text>
              </View>
            </View>
          ) : null}

          <View className="overflow-hidden rounded-2xl border border-border/80 bg-card divide-y divide-border/50">
            {quickLinks.map((link) => (
              <Pressable
                key={link.route}
                accessibilityRole="button"
                onPress={() => {
                  onOpenChange(false);
                  router.push(link.route);
                }}
                className="flex-row items-center gap-3 px-4 py-3 active:bg-secondary/50"
              >
                <View
                  className={`size-9 items-center justify-center rounded-xl ${link.bgClass}`}
                >
                  <Icon as={link.icon} size={17} className={link.iconClass} />
                </View>
                <View className="min-w-0 flex-1">
                  <Text className="text-sm font-semibold text-foreground">
                    {link.label}
                  </Text>
                  <Text className="text-micro text-muted-foreground">
                    {link.subtitle}
                  </Text>
                </View>
                <Icon
                  as={ChevronRight}
                  size={16}
                  className="text-muted-foreground"
                />
              </Pressable>
            ))}
          </View>
        </DialogContent>
      ) : null}
    </Dialog>
  );
}
