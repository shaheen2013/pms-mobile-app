import { ChevronRight, Hash, Send } from "lucide-react-native";
import { useState } from "react";
import { ScrollView, View } from "react-native";

import { Page, PageHeading } from "@/components/layout/page";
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
import { CHANNELS } from "@/features/workspace/data";

type Channel = (typeof CHANNELS)[number];
type Message = { id: number; channel: string; text: string };

export default function InboxScreen() {
  const [selected, setSelected] = useState<Channel | null>(null);
  const [draft, setDraft] = useState("");
  const [messages, setMessages] = useState<Message[]>([]);

  function send() {
    if (!selected || !draft.trim()) return;
    setMessages((current) => [
      ...current,
      { id: current.length + 1, channel: selected.id, text: draft.trim() },
    ]);
    setDraft("");
  }

  return (
    <Page nativeID="tab-panel-inbox">
      <PageHeading
        title="Inbox"
        description="A good conversation moves work forward."
      />
      <Text role="heading" aria-level={2} className="text-sm font-semibold">
        Your channels
      </Text>
      <View className="gap-3">
        {CHANNELS.map((channel) => (
          <Card key={channel.id} className="rounded-xl py-0 shadow-none">
            <Button
              variant="ghost"
              className="h-auto min-h-24 justify-start gap-3 px-3 py-4"
              onPress={() => {
                setSelected(channel);
                setDraft("");
              }}
            >
              <View className="size-11 items-center justify-center rounded-xl bg-primary/8">
                <Icon as={Hash} size={25} className="text-primary" />
              </View>
              <View className="flex-1 gap-1.5">
                <Text className="text-sm font-semibold"># {channel.name}</Text>
                <Text className="text-[11px] text-muted-foreground">
                  {channel.project} · Public · {channel.members} members
                </Text>
                <Text
                  numberOfLines={1}
                  className="text-xs text-muted-foreground"
                >
                  {channel.message}
                </Text>
              </View>
              <Icon
                as={ChevronRight}
                size={17}
                className="text-muted-foreground"
              />
            </Button>
          </Card>
        ))}
      </View>
      <Dialog
        open={!!selected}
        onOpenChange={(open) => {
          if (!open) setSelected(null);
        }}
      >
        <DialogContent className="max-w-md rounded-2xl sm:max-w-md">
          <DialogHeader>
            <DialogTitle># {selected?.name}</DialogTitle>
            <DialogDescription>
              {selected?.members} members · Public channel
            </DialogDescription>
          </DialogHeader>
          <ScrollView
            className="max-h-64"
            contentContainerClassName="gap-3 py-2"
            keyboardShouldPersistTaps="handled"
          >
            <Card className="gap-2 rounded-xl bg-muted/60 p-3 shadow-none">
              <Text className="text-xs font-semibold text-primary">
                Workspace team
              </Text>
              <Text className="text-sm leading-6">{selected?.message}</Text>
              <Text className="text-[10px] text-muted-foreground">
                {selected?.time}
              </Text>
            </Card>
            {messages
              .filter((message) => message.channel === selected?.id)
              .map((message) => (
                <Card
                  key={message.id}
                  className="ml-6 gap-1 self-end rounded-xl border-primary/15 bg-primary/6 p-3 shadow-none"
                >
                  <Text className="text-[10px] font-semibold text-primary">
                    You
                  </Text>
                  <Text className="text-sm leading-6">{message.text}</Text>
                </Card>
              ))}
          </ScrollView>
          <View className="flex-row items-center gap-2">
            <Input
              accessibilityLabel="Message"
              value={draft}
              onChangeText={setDraft}
              placeholder={`Message #${selected?.name ?? "channel"}`}
              maxLength={500}
              className="h-11 flex-1 rounded-xl sm:h-11"
              onSubmitEditing={send}
              returnKeyType="send"
            />
            <Button
              size="icon"
              disabled={!draft.trim()}
              className="size-11 rounded-xl sm:size-11"
              accessibilityLabel="Send message"
              onPress={send}
            >
              <Icon as={Send} size={18} className="text-primary-foreground" />
            </Button>
          </View>
        </DialogContent>
      </Dialog>
    </Page>
  );
}
