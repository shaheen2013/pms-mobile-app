import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { FlatList, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ApiFeedback, LoadMore } from "@/components/ui/api-feedback";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmAlertDialog } from "@/components/ui/confirm-action";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Text } from "@/components/ui/text";
import {
  useSlackAction,
  useSlackMessages,
  useSlackSend,
} from "@/lib/api/hooks/use-slack";
import { slackApi } from "@/lib/api/slack";
import type { SlackMessage } from "@/lib/api/types/slack";
import { pickFiles, type UploadFile } from "@/lib/api/uploads";
import { shareDownloadedFile } from "@/lib/files";
import { useInfiniteScroll } from "@/hooks/use-infinite-scroll";
import { useKeyboardHeight } from "@/hooks/use-keyboard-height";
import { watchSlackConversation } from "@/lib/ws/slack-live";
import { newDraftId } from "@/store/use-chat-store";

export function SlackChat({
  conversationId,
  threadOf,
  canSend,
  openThread,
}: {
  conversationId: number;
  threadOf?: number;
  canSend: boolean;
  openThread: (id: number) => void;
}) {
  const query = useSlackMessages(conversationId, threadOf);
  const historyInfinite = useInfiniteScroll(query, { direction: "top" });
  const send = useSlackSend();
  const action = useSlackAction();
  const [body, setBody] = useState("");
  const [files, setFiles] = useState<UploadFile[]>([]);
  const [mentions, setMentions] = useState<{ text: string; handle: string }[]>(
    [],
  );
  const [error, setError] = useState<unknown>();
  const [edit, setEdit] = useState<SlackMessage>();
  const [editText, setEditText] = useState("");
  const [remove, setRemove] = useState<SlackMessage>();
  const insets = useSafeAreaInsets();
  const keyboardHeight = useKeyboardHeight();
  const list = useRef<FlatList<SlackMessage>>(null);
  const id = useRef(newDraftId());
  const [attempted, setAttempted] = useState(false);
  const search = body.match(/@([^@\n]*)$/)?.[1];
  const options = useQuery({
    queryKey: ["slack", "mentions", conversationId, search],
    queryFn: ({ signal }) =>
      slackApi.mentions(conversationId, search ?? "", signal),
    enabled: search !== undefined && !attempted,
  });
  const rows = [
    ...new Map(
      (query.data?.pages.flatMap((p) => p.results) ?? [])
        .filter((m) => !m.deleted_at)
        .map((m) => [m.id, m] as const),
    ).values(),
  ].sort((a, b) => a.created_at.localeCompare(b.created_at));
  useEffect(() => {
    watchSlackConversation(conversationId);
    return () => watchSlackConversation(null);
  }, [conversationId]);
  useEffect(() => {
    if (keyboardHeight <= 0 || rows.length === 0) return;
    const timer = setTimeout(() => {
      list.current?.scrollToEnd({ animated: true });
    }, 60);
    return () => clearTimeout(timer);
  }, [keyboardHeight, rows.length]);
  async function submit() {
    if (send.isPending || (!body.trim() && !files.length)) return;
    setError(undefined);
    setAttempted(true);
    try {
      await send.mutateAsync({
        conversationId,
        replyTo: threadOf,
        text: body.trim(),
        files,
        mentions,
        clientKey: id.current,
      });
      setBody("");
      setFiles([]);
      setMentions([]);
      id.current = newDraftId();
      setAttempted(false);
    } catch (err) {
      setError(err);
    }
  }
  return (
    <View className="flex-1">
      <FlatList<SlackMessage>
        ref={list}
        data={rows}
        keyExtractor={(m) => String(m.id)}
        keyboardShouldPersistTaps="handled"
        contentContainerClassName="gap-3 p-4"
        {...historyInfinite.flatListProps}
        ListHeaderComponent={
          <View className="gap-2">
            <LoadMore {...query} />
            <ApiFeedback
              error={query.error ?? action.error}
              loading={query.isLoading}
              onRetry={() => void query.refetch()}
            />
          </View>
        }
        renderItem={({ item }) => (
          <Card className="gap-2 rounded-xl p-3 shadow-none">
            <Text className="text-xs font-semibold text-primary">
              {item.author?.name ||
                item.sender?.display_name ||
                item.sender_name ||
                "Member"}
            </Text>
            <Text className="text-sm leading-6">{item.text}</Text>
            <Text className="text-micro text-muted-foreground">
              {item.status}
              {item.error_detail ? ` · ${item.error_detail}` : ""}
            </Text>
            {item.attachments.map((attachment) => (
              <Button
                key={attachment.id}
                variant="link"
                disabled={attachment.status !== "stored" || action.isPending}
                onPress={() =>
                  action.mutate(() =>
                    slackApi
                      .attachment(item.id, attachment.id)
                      .then((blob) =>
                        shareDownloadedFile(blob, attachment.filename),
                      ),
                  )
                }
              >
                <Text className="text-xs">
                  {attachment.filename} · {attachment.status}
                </Text>
              </Button>
            ))}
            <View className="flex-row flex-wrap gap-2">
              {!threadOf ? (
                <Button
                  variant="ghost"
                  size="sm"
                  onPress={() => openThread(item.id)}
                >
                  <Text>
                    Reply{item.reply_count ? ` (${item.reply_count})` : ""}
                  </Text>
                </Button>
              ) : null}
              {item.direction === "out" &&
              item.status !== "failed" &&
              item.status !== "dead" ? (
                <>
                  <Button
                    variant="ghost"
                    size="sm"
                    onPress={() => {
                      setEdit(item);
                      setEditText(item.text);
                    }}
                  >
                    <Text>Edit</Text>
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onPress={() => setRemove(item)}
                  >
                    <Text>Delete</Text>
                  </Button>
                </>
              ) : null}
            </View>
          </Card>
        )}
      />
      <View
        className="gap-2 border-t border-border bg-card px-3 pt-3"
        style={{
          paddingBottom:
            keyboardHeight > 0 ? 8 : Math.max(insets.bottom, 12) + 6,
        }}
      >
        <ApiFeedback error={error ?? options.error} />
        {!canSend ? (
          <Text className="text-sm text-muted-foreground">
            Link your Slack account from the workspace screen to send messages.
          </Text>
        ) : null}
        {files.map((file, i) => (
          <Button
            key={`${file.uri}-${i}`}
            variant="outline"
            size="sm"
            disabled={attempted}
            onPress={() =>
              setFiles((old) => old.filter((_, index) => index !== i))
            }
          >
            <Text numberOfLines={1}>Remove {file.name}</Text>
          </Button>
        ))}
        {search !== undefined && !attempted
          ? options.data?.slice(0, 5).map((person) => (
              <Button
                key={person.handle}
                variant="ghost"
                size="sm"
                onPress={() => {
                  const text = `@${person.name}`;
                  setBody((old) => old.replace(/@([^@\n]*)$/, text + " "));
                  setMentions((old) => [
                    ...old,
                    { text, handle: person.handle },
                  ]);
                }}
              >
                <Text>{person.name}</Text>
              </Button>
            ))
          : null}
        <Input
          accessibilityLabel="Slack message"
          value={body}
          editable={canSend && !attempted}
          onChangeText={setBody}
          placeholder={threadOf ? "Reply in thread..." : "Write a message..."}
          multiline
        />
        <View className="flex-row gap-2">
          <Button
            variant="outline"
            disabled={!canSend || attempted}
            onPress={() => {
              void pickFiles()
                .then((selected) => setFiles((old) => [...old, ...selected]))
                .catch(setError);
            }}
          >
            <Text>Attach</Text>
          </Button>
          <Button
            className="flex-1"
            disabled={
              !canSend || send.isPending || (!body.trim() && !files.length)
            }
            onPress={() => void submit()}
          >
            <Text>
              {send.isPending
                ? "Sending..."
                : attempted
                  ? "Retry send"
                  : "Send"}
            </Text>
          </Button>
        </View>
      </View>
      <Dialog
        open={!!edit}
        onOpenChange={(open) => {
          if (!open) setEdit(undefined);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit message</DialogTitle>
          </DialogHeader>
          <Input value={editText} onChangeText={setEditText} multiline />
          <ApiFeedback error={action.error} />
          <Button
            disabled={action.isPending || !editText.trim()}
            onPress={() => {
              if (!edit) return;
              action.mutate(() => slackApi.edit(edit.id, editText.trim()), {
                onSuccess: () => setEdit(undefined),
              });
            }}
          >
            <Text>Save</Text>
          </Button>
        </DialogContent>
      </Dialog>
      <ConfirmAlertDialog
        open={!!remove}
        onOpenChange={(open) => {
          if (!open) setRemove(undefined);
        }}
        title="Delete message?"
        description="This message will be permanently removed from the conversation."
        confirmLabel="Delete message"
        pending={action.isPending}
        error={action.error}
        onConfirm={() => {
          if (!remove) return;
          action.mutate(() => slackApi.deleteMessage(remove.id), {
            onSuccess: () => setRemove(undefined),
          });
        }}
      />
    </View>
  );
}
