import { router } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { PageHeading } from "@/components/layout/page";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Text } from "@/components/ui/text";
import { ChannelList } from "@/features/communication/channel-list";
import { NotificationList } from "@/features/notifications/notification-list";

export default function InboxScreen() {
  const [tab, setTab] = useState("notifications");
  return (
    <View nativeID="tab-panel-inbox" className="flex-1 bg-background">
      <View className="gap-4 p-5">
        <PageHeading
          title="Inbox"
          description="Keep up with your team and workspace."
        />
        <Tabs value={tab} onValueChange={setTab}>
          <TabsList className="w-full">
            <TabsTrigger value="notifications" className="flex-1">
              <Text className="text-xs">Updates</Text>
            </TabsTrigger>
            <TabsTrigger value="channels" className="flex-1">
              <Text className="text-xs">Channels</Text>
            </TabsTrigger>
            <TabsTrigger value="slack" className="flex-1">
              <Text className="text-xs">Slack</Text>
            </TabsTrigger>
          </TabsList>
        </Tabs>
      </View>
      {tab === "notifications" ? (
        <NotificationList />
      ) : tab === "channels" ? (
        <ChannelList />
      ) : (
        <Card className="mx-5 gap-3 rounded-xl p-5 shadow-none">
          <Text className="font-semibold">Your connected Slack workspaces</Text>
          <Text className="text-sm text-muted-foreground">
            Open invited channels and continue conversations.
          </Text>
          <Button onPress={() => router.push("/slack")}>
            <Text>Open Slack</Text>
          </Button>
        </Card>
      )}
    </View>
  );
}
