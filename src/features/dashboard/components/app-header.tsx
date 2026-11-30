import { router } from "expo-router";
import { Bell, CheckCheck, ChevronRight, Search } from "lucide-react-native";
import { useMemo, useState } from "react";
import { ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { BrandMark } from "@/components/brand/brand-mark";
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
import { Input } from "@/components/ui/input";
import { Text } from "@/components/ui/text";
import { CHANNELS, MILESTONES } from "@/features/workspace/data";
import { useWork } from "@/features/workspace/provider";

export function AppHeader() {
  const { tasks } = useWork();
  const [searchOpen, setSearchOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [hasUnread, setHasUnread] = useState(true);
  const [query, setQuery] = useState("");
  const results = useMemo(() => {
    const items = [
      ...MILESTONES.map((item) => ({
        id: item.id,
        title: `${item.code} · ${item.title}`,
        type: "Milestone",
        href: "/milestones" as const,
      })),
      ...CHANNELS.map((item) => ({
        id: item.id,
        title: `# ${item.name}`,
        type: "Channel",
        href: "/inbox" as const,
      })),
      ...tasks.map((item) => ({
        id: item.id,
        title: item.title,
        type: "Task",
        href: "/my-work" as const,
      })),
    ];
    return items
      .filter((item) =>
        item.title.toLowerCase().includes(query.trim().toLowerCase()),
      )
      .slice(0, 8);
  }, [query, tasks]);

  return (
    <SafeAreaView edges={["top"]} className="bg-brand-navy">
      <View className="h-16 flex-row items-center gap-2 px-5">
        <BrandMark size={30} variant="inverse" />
        <Text className="ml-1 flex-1 text-[15px] font-semibold tracking-tight text-white">
          Mediusware PMS
        </Text>
        <Button
          variant="ghost"
          size="icon"
          className="size-11 rounded-full active:bg-white/10 sm:size-11"
          accessibilityLabel="Search workspace"
          onPress={() => setSearchOpen(true)}
        >
          <Icon as={Search} size={21} className="text-white" />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          className="relative size-11 rounded-full active:bg-white/10 sm:size-11"
          accessibilityLabel={
            hasUnread ? "Notifications, 2 unread" : "Notifications"
          }
          onPress={() => setNotificationsOpen(true)}
        >
          <Icon as={Bell} size={21} className="text-white" />
          {hasUnread && (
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
              Find a task, milestone, or conversation.
            </DialogDescription>
          </DialogHeader>
          <Input
            accessibilityLabel="Search tasks, milestones, and channels"
            placeholder="What are you looking for?"
            value={query}
            onChangeText={setQuery}
            className="h-12 rounded-xl sm:h-12"
            autoFocus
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
      <Dialog open={notificationsOpen} onOpenChange={setNotificationsOpen}>
        <DialogContent className="max-w-md rounded-2xl sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Notifications</DialogTitle>
            <DialogDescription>
              {hasUnread
                ? "You have 2 new workspace updates."
                : "You’re all caught up."}
            </DialogDescription>
          </DialogHeader>
          <Card className="gap-3 rounded-xl p-4 shadow-none">
            <Text className="text-sm font-semibold">
              Your workspace is ready
            </Text>
            <Text className="text-xs leading-5 text-muted-foreground">
              Your team’s projects, tasks, and conversations are all in one
              place.
            </Text>
          </Card>
          <Card className="gap-3 rounded-xl p-4 shadow-none">
            <Text className="text-sm font-semibold">
              The launch is getting closer
            </Text>
            <Text className="text-xs leading-5 text-muted-foreground">
              31 of 64 tasks are complete in the Final Launch Milestone.
            </Text>
          </Card>
          <Button
            variant="outline"
            disabled={!hasUnread}
            className="h-11 rounded-xl"
            onPress={() => setHasUnread(false)}
          >
            <Icon as={CheckCheck} size={17} />
            <Text>Mark all as read</Text>
          </Button>
        </DialogContent>
      </Dialog>
    </SafeAreaView>
  );
}
