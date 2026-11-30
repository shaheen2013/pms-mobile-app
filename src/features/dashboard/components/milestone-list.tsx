import { ChevronRight, Flag } from "lucide-react-native";
import { Fragment, useState } from "react";
import { View } from "react-native";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Icon } from "@/components/ui/icon";
import { Progress } from "@/components/ui/progress";
import { Separator } from "@/components/ui/separator";
import { Text } from "@/components/ui/text";
import { MILESTONES, type Milestone } from "@/features/workspace/data";

export function MilestoneList() {
  const [selected, setSelected] = useState<Milestone | null>(null);
  return (
    <>
      <Card className="gap-0 overflow-hidden rounded-xl py-0 shadow-none">
        {MILESTONES.map((milestone, index) => (
          <Fragment key={milestone.id}>
            {index > 0 && <Separator className="mx-3 w-auto" />}
            <Button
              variant="ghost"
              className="h-auto min-h-24 w-full justify-start gap-3 rounded-none px-3 py-4"
              onPress={() => setSelected(milestone)}
              accessibilityLabel={`Open ${milestone.title}`}
            >
              <View className="size-10 items-center justify-center rounded-xl bg-primary/9">
                <Icon
                  as={Flag}
                  size={21}
                  className="text-primary"
                  fill="currentColor"
                  strokeWidth={1.5}
                />
              </View>
              <View className="flex-1 gap-1.5">
                <Text numberOfLines={1} className="text-[13px] font-semibold">
                  {milestone.code} · {milestone.title}
                </Text>
                <Text className="text-[11px] text-muted-foreground">
                  {milestone.project} · {milestone.total} {milestone.unit}
                </Text>
                <View className="flex-row items-center gap-2">
                  <Progress
                    value={(milestone.completed / milestone.total) * 100}
                    className="h-1.5 flex-1 bg-muted"
                    indicatorClassName="bg-success"
                  />
                  <Text className="text-[10px] tabular-nums text-muted-foreground">
                    {milestone.completed}/{milestone.total}
                  </Text>
                </View>
              </View>
              <Icon
                as={ChevronRight}
                size={17}
                className="text-muted-foreground"
              />
            </Button>
          </Fragment>
        ))}
      </Card>
      <Dialog
        open={!!selected}
        onOpenChange={(open) => {
          if (!open) setSelected(null);
        }}
      >
        <DialogContent className="max-w-md rounded-2xl sm:max-w-md">
          {selected && (
            <>
              <View className="size-12 items-center justify-center rounded-xl bg-primary/10">
                <Icon as={Flag} size={25} className="text-primary" />
              </View>
              <DialogHeader>
                <DialogTitle className="leading-7">
                  {selected.code} · {selected.title}
                </DialogTitle>
                <DialogDescription className="leading-6">
                  {selected.description}
                </DialogDescription>
              </DialogHeader>
              <Badge variant="secondary" className="self-start">
                <Text>{selected.project}</Text>
              </Badge>
              <View className="gap-3">
                <View className="flex-row justify-between">
                  <Text className="text-sm font-medium">Progress</Text>
                  <Text className="text-sm text-muted-foreground">
                    {selected.completed} / {selected.total} {selected.unit}
                  </Text>
                </View>
                <Progress
                  value={(selected.completed / selected.total) * 100}
                  className="h-2 bg-muted"
                  indicatorClassName="bg-success"
                />
              </View>
              <Button
                className="mt-2 h-11 rounded-xl"
                onPress={() => setSelected(null)}
              >
                <Text>Got it</Text>
              </Button>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
