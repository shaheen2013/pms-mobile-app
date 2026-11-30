import { Flag } from "lucide-react-native";
import { View } from "react-native";

import { Page, PageHeading } from "@/components/layout/page";
import { Card } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";
import { Text } from "@/components/ui/text";
import { MilestoneList } from "@/features/dashboard/components/milestone-list";

export default function MilestonesScreen() {
  return (
    <Page nativeID="tab-panel-milestones">
      <PageHeading
        title="Milestones"
        description="Big goals. Clear progress. One connected team."
      />
      <Card className="flex-row items-center gap-4 rounded-2xl border-primary/15 bg-primary/5 p-5 shadow-none">
        <View className="size-12 items-center justify-center rounded-xl bg-primary/10">
          <Icon as={Flag} size={25} className="text-primary" />
        </View>
        <View className="gap-1">
          <Text className="text-xl font-bold">2 active milestones</Text>
          <Text className="text-xs text-muted-foreground">
            Building toward your next launch
          </Text>
        </View>
      </Card>
      <Text role="heading" aria-level={2} className="text-sm font-semibold">
        Your milestones
      </Text>
      <MilestoneList />
    </Page>
  );
}
