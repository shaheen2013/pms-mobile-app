import { Check } from "lucide-react-native";
import { ActivityIndicator, Pressable, ScrollView, View } from "react-native";

import { ApiFeedback } from "@/components/ui/api-feedback";
import {
  Dialog,
  DialogContent,
  DialogTitle,
} from "@/components/ui/dialog";
import { Icon } from "@/components/ui/icon";
import { Text } from "@/components/ui/text";
import { getTaskStatusDotColor } from "@/features/milestones/project-ui-helpers";
import type { SprintStatus, SprintTask } from "@/lib/api/types";
import {
  filterPickerStatuses,
  getStatusDisplayName,
} from "@/lib/milestone-status";
import { cn } from "@/lib/utils";

export function MoveTaskSheet({
  open,
  onOpenChange,
  task,
  statuses,
  allStatuses,
  selectedStatusId,
  canMoveToStatus,
  pending,
  error,
  onSelectStatus,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  task: SprintTask | null;
  statuses: SprintStatus[];
  allStatuses?: SprintStatus[];
  selectedStatusId?: number | null;
  canMoveToStatus?: (category: 0 | 1 | 2 | 3) => boolean;
  pending: boolean;
  error?: unknown;
  onSelectStatus: (statusId: number) => void;
}) {
  const currentStatusId =
    selectedStatusId !== undefined ? selectedStatusId : (task?.status ?? null);
  const visibleStatuses = filterPickerStatuses(
    statuses,
    currentStatusId,
    allStatuses,
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open && task ? (
        <DialogContent variant="sheet" className="gap-3 px-5 pb-6 pt-3">
          <View className="mx-auto h-1 w-10 rounded-full bg-border" />

          <View className="gap-1 pr-10">
            <Text className="text-xs font-medium text-muted-foreground">
              Move task
            </Text>
            <DialogTitle
              numberOfLines={2}
              className="text-lg font-bold leading-snug text-foreground"
            >
              {task.title}
            </DialogTitle>
          </View>

          <ApiFeedback error={error} />

          <View className="h-px bg-border/70" />

          <ScrollView
            showsVerticalScrollIndicator={false}
            className="max-h-80"
          >
            <View className="divide-y divide-border/50">
              {visibleStatuses.map((st) => {
                const label = getStatusDisplayName(st);
                const selected = currentStatusId === st.id;
                const allowed =
                  selected ||
                  (canMoveToStatus ? canMoveToStatus(st.category) : true);
                const dotColor = getTaskStatusDotColor(label, st.color);

                return (
                  <Pressable
                    key={st.id}
                    accessibilityRole="button"
                    accessibilityLabel={`Move task to ${label}`}
                    accessibilityState={{
                      selected,
                      disabled: pending || !allowed,
                    }}
                    disabled={pending || !allowed}
                    onPress={() => onSelectStatus(st.id)}
                    className={cn(
                      "flex-row items-center justify-between py-3.5 active:bg-secondary/50",
                      (!allowed || pending) && "opacity-50",
                    )}
                  >
                    <View className="flex-row items-center gap-3">
                      <View
                        className="size-2.5 rounded-full"
                        style={{ backgroundColor: dotColor }}
                      />
                      <Text className="text-sm font-semibold text-foreground">
                        {label}
                      </Text>
                    </View>
                    {selected ? (
                      pending ? (
                        <ActivityIndicator size="small" />
                      ) : (
                        <Icon as={Check} size={18} className="text-primary" />
                      )
                    ) : null}
                  </Pressable>
                );
              })}
            </View>
          </ScrollView>
        </DialogContent>
      ) : null}
    </Dialog>
  );
}
