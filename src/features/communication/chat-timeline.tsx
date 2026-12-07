import * as WebBrowser from "expo-web-browser";
import { useEffect, useRef, useState } from "react";
import { FlatList, View } from "react-native";
import { ApiFeedback, LoadMore } from "@/components/ui/api-feedback";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Text } from "@/components/ui/text";
import {
  deleteChannelFiles,
  messageText,
  uploadChannelFile,
  type ApiMessage,
} from "@/lib/api/communication";
import { resolveMediaUrl } from "@/lib/api/config";
import {
  useMessages,
  useSendMessage,
  useToggleMessageLike,
} from "@/lib/api/hooks/use-communication";
import { pickFiles } from "@/lib/api/uploads";
import { useInfiniteScroll } from "@/hooks/use-infinite-scroll";
import { getCommunicationClient } from "@/lib/ws/communication-client";
import { useAuthStore } from "@/store/use-auth-store";
import { emptyDraft, useChatStore } from "@/store/use-chat-store";

export function ChatTimeline({
  channelId,
  parentId,
  onThread,
}: {
  channelId: number;
  parentId?: number;
  onThread?: (id: number) => void;
}) {
  const query = useMessages(channelId, parentId);
  const historyInfinite = useInfiniteScroll(query, { direction: "top" });
  const send = useSendMessage(channelId, parentId);
  const like = useToggleMessageLike(channelId);
  const connected = useChatStore((s) => s.connected);
  const token = useAuthStore((s) => s.accessToken);
  const key = `${channelId}:${parentId ?? "channel"}`;
  const [fallback, setFallback] = useState(emptyDraft);
  const draft = useChatStore((s) => s.drafts[key]) ?? fallback;
  const patch = (input: Partial<typeof draft>) =>
    useChatStore.getState().patchDraft(key, { ...draft, ...input });
  const [error, setError] = useState<unknown>();
  const [busy, setBusy] = useState(false);
  const [typing, setTyping] = useState<
    Record<number, { name: string; until: number }>
  >({});
  const lastTyping = useRef(0);
  const list = useRef<FlatList<ApiMessage>>(null);
  const controller = useRef<AbortController | null>(null);
  const alive = useRef(true);
  const raw = query.data?.pages.flatMap((page) => page.results) ?? [];
  const rows = [
    ...new Map(
      raw
        .filter((m) =>
          parentId ? m.parent_id === parentId : m.parent_id == null,
        )
        .map((m) => [m.id, m]),
    ).values(),
  ].sort((a, b) => a.created_at.localeCompare(b.created_at));
  const latest = rows.at(-1)?.id;

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      controller.current?.abort();
    };
  }, []);
  useEffect(() => {
    if (!connected || !latest) return;
    getCommunicationClient()?.frame({
      action: "read",
      channel_id: channelId,
      last_read_message_id: latest,
    });
  }, [connected, latest, channelId]);
  useEffect(() => {
    const client = getCommunicationClient();
    const timers = setInterval(
      () =>
        setTyping((old) =>
          Object.fromEntries(
            Object.entries(old).filter(([, item]) => item.until > Date.now()),
          ),
        ),
      1000,
    );
    const unsubscribe = client?.subscribe((event) => {
      if (
        event.channel_id === channelId &&
        event.type === "user.typing" &&
        event.sender
      ) {
        const sender = event.sender;
        setTyping((old) => ({
          ...old,
          [sender.id]: {
            name: sender.name ?? "A teammate",
            until: Date.now() + 5000,
          },
        }));
      }
      if (event.type === "disconnected") setTyping({});
    });
    return () => {
      clearInterval(timers);
      unsubscribe?.();
    };
  }, [channelId, token, connected]);

  async function attach() {
    try {
      const files = await pickFiles();
      if (alive.current && files.length)
        patch({ files: [...draft.files, ...files] });
    } catch (err) {
      setError(err);
    }
  }
  async function submit() {
    if (busy || (!draft.body.trim() && !draft.files.length)) return;
    setError(undefined);
    setBusy(true);
    controller.current = new AbortController();
    try {
      const ids = [...draft.fileIds];
      for (const file of draft.files.slice(ids.length)) {
        ids.push(
          await uploadChannelFile(channelId, file, controller.current.signal),
        );
        useChatStore
          .getState()
          .patchDraft(key, { fileIds: [...ids], clientId: draft.clientId });
      }
      useChatStore.getState().patchDraft(key, { attempted: true });
      await send.mutateAsync({
        clientId: draft.clientId,
        body: draft.body.trim(),
        fileIds: ids,
      });
      useChatStore.getState().clearDraft(key);
      setFallback(emptyDraft());
      requestAnimationFrame(() =>
        list.current?.scrollToEnd({ animated: true }),
      );
    } catch (err) {
      if (alive.current) setError(err);
    } finally {
      if (alive.current) setBusy(false);
    }
  }
  async function remove(index: number) {
    try {
      if (draft.fileIds[index])
        await deleteChannelFiles(channelId, [draft.fileIds[index]]);
      patch({
        files: draft.files.filter((_, i) => i !== index),
        fileIds: draft.fileIds.filter((_, i) => i !== index),
      });
    } catch (err) {
      setError(err);
    }
  }
  return (
    <View className="flex-1">
      <FlatList<ApiMessage>
        ref={list}
        data={rows}
        keyExtractor={(row) => String(row.id)}
        contentContainerClassName="gap-3 p-4"
        keyboardShouldPersistTaps="handled"
        {...historyInfinite.flatListProps}
        ListHeaderComponent={
          <View className="gap-2">
            <LoadMore {...query} />
            <ApiFeedback
              error={query.error}
              loading={query.isLoading}
              onRetry={() => void query.refetch()}
            />
          </View>
        }
        ListEmptyComponent={
          !query.isLoading && !query.isError ? (
            <ApiFeedback empty="Start the conversation." />
          ) : undefined
        }
        renderItem={({ item }) => (
          <Card className="gap-2 rounded-xl p-3 shadow-none">
            <View className="flex-row items-center justify-between">
              <Text className="text-xs font-semibold text-primary">
                {item.sender?.full_name ?? "Member"}
              </Text>
              <Text className="text-micro text-muted-foreground">
                {new Date(item.created_at).toLocaleTimeString([], {
                  hour: "2-digit",
                  minute: "2-digit",
                })}
                {item.edited ? " · edited" : ""}
              </Text>
            </View>
            <Text className="text-sm leading-6">
              {item.is_deleted ? "Message deleted" : messageText(item.body)}
            </Text>
            {!item.is_deleted ? (
              <>
                {item.files?.map((file) => (
                  <Button
                    key={file.id}
                    variant="link"
                    className="h-auto justify-start px-0"
                    onPress={() => {
                      const url = resolveMediaUrl(file.file);
                      if (url)
                        void WebBrowser.openBrowserAsync(url).catch(setError);
                    }}
                  >
                    <Text className="text-xs">{file.filename}</Text>
                  </Button>
                ))}
                <View className="flex-row gap-2">
                  <Button
                    variant={item.liked_by_me ? "secondary" : "ghost"}
                    size="sm"
                    disabled={!connected || like.isPending}
                    onPress={() => like.mutate(item)}
                  >
                    <Text className="text-xs">
                      Like
                      {item.liked_by?.length
                        ? ` (${item.liked_by.length})`
                        : ""}
                    </Text>
                  </Button>
                  {onThread ? (
                    <Button
                      variant="ghost"
                      size="sm"
                      onPress={() => onThread(item.id)}
                    >
                      <Text className="text-xs">
                        {item.total_replies
                          ? `${item.total_replies} replies`
                          : "Reply"}
                      </Text>
                    </Button>
                  ) : null}
                </View>
              </>
            ) : null}
          </Card>
        )}
      />
      <View className="gap-2 border-t border-border bg-card p-3 pb-5">
        <Text className="text-caption text-muted-foreground">
          {connected
            ? Object.values(typing).length
              ? `${Object.values(typing)
                  .map((v) => v.name)
                  .join(", ")} typing...`
              : "Connected"
            : "Reconnecting..."}
        </Text>
        <ApiFeedback error={error ?? like.error} />
        {draft.files.map((file, index) => (
          <View
            key={`${file.uri}-${index}`}
            className="flex-row items-center gap-2"
          >
            <Text className="flex-1 text-xs" numberOfLines={1}>
              {file.name}
            </Text>
            <Button
              variant="ghost"
              size="sm"
              disabled={busy || draft.attempted}
              onPress={() => void remove(index)}
            >
              <Text>Remove</Text>
            </Button>
          </View>
        ))}
        {draft.attempted && error ? (
          <Text className="text-xs text-muted-foreground">
            This send is unconfirmed. Retry keeps the same message identity.
          </Text>
        ) : null}
        <Input
          accessibilityLabel="Message"
          placeholder={parentId ? "Reply in thread..." : "Write a message..."}
          multiline
          editable={!busy && !draft.attempted}
          value={draft.body}
          onChangeText={(body) => {
            patch({ body });
            if (Date.now() - lastTyping.current > 2000) {
              lastTyping.current = Date.now();
              getCommunicationClient()?.frame({
                action: "typing",
                channel_id: channelId,
              });
            }
          }}
        />
        <View className="flex-row gap-2">
          <Button
            variant="outline"
            disabled={busy || draft.attempted}
            onPress={() => void attach()}
          >
            <Text>Attach</Text>
          </Button>
          <Button
            className="flex-1"
            disabled={
              !connected || busy || (!draft.body.trim() && !draft.files.length)
            }
            onPress={() => void submit()}
          >
            <Text>
              {busy ? "Sending..." : draft.attempted ? "Retry send" : "Send"}
            </Text>
          </Button>
        </View>
      </View>
    </View>
  );
}
