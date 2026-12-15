import { useQuery } from "@tanstack/react-query";
import {
  ArrowDown,
  Download,
  ImagePlus,
  MessageCircle,
  Paperclip,
  PencilLine,
  RotateCcw,
  SendHorizontal,
  Smile,
  Trash2,
  X,
  ZoomIn,
} from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Image,
  Pressable,
  ScrollView,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ApiFeedback, LoadMore } from "@/components/ui/api-feedback";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmAlertDialog } from "@/components/ui/confirm-action";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { EmojiPickerTray } from "@/components/ui/emoji-picker-tray";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { Text } from "@/components/ui/text";
import { useInfiniteScroll } from "@/hooks/use-infinite-scroll";
import { useKeyboardHeight } from "@/hooks/use-keyboard-height";
import { resolveMediaUrl } from "@/lib/api/config";
import {
  useSlackAction,
  useSlackMessages,
  useSlackSend,
} from "@/lib/api/hooks/use-slack";
import { slackApi } from "@/lib/api/slack";
import type { SlackAttachment, SlackMessage } from "@/lib/api/types/slack";
import {
  fileExtensionLabel,
  isImageFile,
  pickFiles,
  pickImages,
  type UploadFile,
} from "@/lib/api/uploads";
import { shareDownloadedFile } from "@/lib/files";
import { cn } from "@/lib/utils";
import { watchSlackConversation } from "@/lib/ws/slack-live";
import { newDraftId } from "@/store/use-chat-store";

function initialsOf(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === "string") resolve(reader.result);
      else reject(new Error("Could not decode attachment preview."));
    };
    reader.onerror = () =>
      reject(reader.error ?? new Error("Could not read attachment preview."));
    reader.readAsDataURL(blob);
  });
}

function SlackAttachmentRow({
  messageId,
  attachment,
  busy,
  onShare,
}: {
  messageId: number;
  attachment: SlackAttachment;
  busy: boolean;
  onShare: () => void;
}) {
  const [previewOpen, setPreviewOpen] = useState(false);
  const isImage =
    attachment.status === "stored" &&
    isImageFile(attachment.filename, attachment.mime_type);

  const previewQuery = useQuery({
    queryKey: ["slack", "attachment-preview", messageId, attachment.id],
    queryFn: async () => {
      const blob = await slackApi.attachment(messageId, attachment.id);
      return blobToDataUrl(blob);
    },
    enabled: isImage,
    staleTime: Infinity,
    retry: 1,
  });

  if (isImage) {
    return (
      <View className="gap-1.5">
        <View className="overflow-hidden rounded-2xl border border-border/80 bg-muted/30">
          {previewQuery.isLoading ? (
            <View className="h-44 items-center justify-center bg-muted/30">
              <ActivityIndicator size="small" />
            </View>
          ) : previewQuery.data ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Preview image ${attachment.filename}`}
              onPress={() => setPreviewOpen(true)}
              className="bg-muted/25 active:opacity-90"
            >
              <Image
                source={{ uri: previewQuery.data }}
                accessibilityLabel={attachment.filename}
                className="h-48 w-full"
                resizeMode="contain"
              />
            </Pressable>
          ) : null}

          <View className="flex-row items-center justify-between gap-2 border-t border-border/60 bg-card px-3 py-2">
            <Pressable
              accessibilityRole="button"
              disabled={!previewQuery.data}
              onPress={() => setPreviewOpen(true)}
              className="flex-1 flex-row items-center gap-2"
            >
              <Icon as={ZoomIn} size={14} className="text-primary" />
              <Text
                numberOfLines={1}
                className="flex-1 text-xs font-medium text-foreground"
              >
                {attachment.filename}
              </Text>
            </Pressable>
            <Button
              variant="ghost"
              size="icon"
              className="size-7 rounded-lg"
              accessibilityLabel={`Download ${attachment.filename}`}
              disabled={busy}
              onPress={onShare}
            >
              <Icon as={Download} size={13} className="text-muted-foreground" />
            </Button>
          </View>
        </View>

        {previewQuery.data ? (
          <Dialog open={previewOpen} onOpenChange={setPreviewOpen}>
            <DialogContent variant="sheet" className="gap-3 px-4 pb-6 pt-3">
              <View className="mx-auto h-1 w-10 rounded-full bg-border" />
              <DialogHeader className="pr-10 text-left">
                <DialogTitle numberOfLines={1} className="text-base">
                  {attachment.filename}
                </DialogTitle>
              </DialogHeader>
              <View className="overflow-hidden rounded-2xl border border-border/70 bg-muted/30">
                <Image
                  source={{ uri: previewQuery.data }}
                  accessibilityLabel={`Full image ${attachment.filename}`}
                  className="h-96 w-full"
                  resizeMode="contain"
                />
              </View>
              <Button
                variant="outline"
                className="h-11 gap-2 rounded-xl"
                disabled={busy}
                onPress={onShare}
              >
                <Icon as={Download} size={15} className="text-primary" />
                <Text className="font-semibold text-foreground">
                  Save or share
                </Text>
              </Button>
            </DialogContent>
          </Dialog>
        ) : null}
      </View>
    );
  }

  return (
    <Pressable
      accessibilityRole="button"
      disabled={attachment.status !== "stored" || busy}
      onPress={onShare}
      className="flex-row items-center justify-between gap-2.5 rounded-2xl border border-border/75 bg-background px-3 py-2 active:bg-muted/50"
    >
      <View className="flex-1 flex-row items-center gap-2.5">
        <View className="h-7 min-w-9 items-center justify-center rounded-lg border border-pastel-info-border bg-pastel-info/70 px-1.5">
          <Text className="text-micro font-bold text-primary">
            {fileExtensionLabel(attachment.filename)}
          </Text>
        </View>
        <View className="flex-1">
          <Text
            numberOfLines={1}
            className="text-xs font-medium text-foreground"
          >
            {attachment.filename}
          </Text>
          {attachment.status !== "stored" ? (
            <Text className="text-micro capitalize text-muted-foreground">
              {attachment.status}
            </Text>
          ) : null}
        </View>
      </View>
      <Icon as={Download} size={14} className="text-muted-foreground" />
    </Pressable>
  );
}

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
  const historyInfinite = useInfiniteScroll(query, { direction: "bottom" });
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
  const prevKeyboardHeightRef = useRef(0);
  const lastOffsetYRef = useRef(0);
  const pendingScrollToBottomRef = useRef(false);
  const [isScrolledUp, setIsScrolledUp] = useState(false);
  const [showJumpToLatest, setShowJumpToLatest] = useState(false);
  const [failedRetry, setFailedRetry] = useState(false);
  const [emojiPickerOpen, setEmojiPickerOpen] = useState(false);
  const [cursorPos, setCursorPos] = useState(0);
  const search = body.match(/@([^@\n]*)$/)?.[1];
  const options = useQuery({
    queryKey: ["slack", "mentions", conversationId, search],
    queryFn: ({ signal }) =>
      slackApi.mentions(conversationId, search ?? "", signal),
    enabled: search !== undefined && !send.isPending,
  });
  // Newest-first order so inverted FlatList opens anchored at the very bottom
  // and tall images/messages stay 100% visible above the composer.
  const rows = [
    ...new Map(
      (query.data?.pages.flatMap((p) => p.results) ?? [])
        .filter((m) => !m.deleted_at)
        .map((m) => [m.id, m] as const),
    ).values(),
  ].sort(
    (a, b) => b.created_at.localeCompare(a.created_at) || b.id - a.id,
  );

  useEffect(() => {
    watchSlackConversation(conversationId);
    return () => watchSlackConversation(null);
  }, [conversationId]);

  useEffect(() => {
    const opened = prevKeyboardHeightRef.current === 0 && keyboardHeight > 0;
    prevKeyboardHeightRef.current = keyboardHeight;
    if (!opened || rows.length === 0) return;
    const timer = setTimeout(() => {
      list.current?.scrollToOffset({ offset: 0, animated: true });
    }, 60);
    return () => clearTimeout(timer);
  }, [keyboardHeight, rows.length]);

  async function submit() {
    const trimmed = body.trim();
    const filesSnapshot = [...files];
    const mentionsSnapshot = [...mentions];
    if (send.isPending || (!trimmed && !filesSnapshot.length)) return;
    const clientKey = id.current;
    setError(undefined);
    setFailedRetry(false);
    // Clear composer synchronously and keep TextInput editable so keyboard stays open.
    setBody("");
    setFiles([]);
    setMentions([]);
    id.current = newDraftId();
    lastOffsetYRef.current = 0;
    pendingScrollToBottomRef.current = true;
    setIsScrolledUp(false);
    setShowJumpToLatest(false);
    requestAnimationFrame(() => {
      list.current?.scrollToOffset({ offset: 0, animated: true });
    });
    try {
      await send.mutateAsync({
        conversationId,
        replyTo: threadOf,
        text: trimmed,
        files: filesSnapshot,
        mentions: mentionsSnapshot,
        clientKey,
      });
    } catch (err) {
      setError(err);
      setFailedRetry(true);
      // Restore draft with same clientKey if user hasn't started typing something else.
      setBody((current) => (current ? current : trimmed));
      setFiles((current) => (current.length ? current : filesSnapshot));
      setMentions(mentionsSnapshot);
      id.current = clientKey;
    }
  }

  return (
    <View className="flex-1 bg-background">
      <View className="relative flex-1">
        {rows.length === 0 ? (
          <View className="flex-1 justify-center px-4">
            <ApiFeedback
              error={query.error ?? action.error}
              loading={query.isLoading}
              skeletonVariant="compact"
              empty={
                !query.isLoading && !query.isError
                  ? "No Slack messages yet."
                  : undefined
              }
              onRetry={() => void query.refetch()}
            />
          </View>
        ) : (
          <FlatList<SlackMessage>
            ref={list}
            inverted
            data={rows}
            keyExtractor={(m) => String(m.id)}
            keyboardShouldPersistTaps="always"
            showsVerticalScrollIndicator={false}
            contentContainerClassName="gap-2.5 px-4 py-3"
            maintainVisibleContentPosition={
              isScrolledUp
                ? { minIndexForVisible: 0, autoscrollToTopThreshold: 300 }
                : undefined
            }
            onContentSizeChange={() => {
              if (pendingScrollToBottomRef.current) {
                pendingScrollToBottomRef.current = false;
                list.current?.scrollToOffset({ offset: 0, animated: true });
              } else if (lastOffsetYRef.current <= 24) {
                list.current?.scrollToOffset({ offset: 0, animated: false });
              }
            }}
            scrollEventThrottle={100}
            {...historyInfinite.flatListProps}
            onScroll={(e) => {
              const offsetY = e.nativeEvent.contentOffset.y;
              lastOffsetYRef.current = offsetY;
              setIsScrolledUp(offsetY > 120);
              setShowJumpToLatest(offsetY > 240);
            }}
            ListHeaderComponent={
              query.error || action.error ? (
                <ApiFeedback
                  error={query.error ?? action.error}
                  onRetry={() => void query.refetch()}
                />
              ) : undefined
            }
            ListFooterComponent={<LoadMore {...query} />}
        renderItem={({ item }) => {
          const authorName =
            item.author?.name ||
            item.sender?.display_name ||
            item.sender_name ||
            "Member";
          const avatarUri = resolveMediaUrl(
            item.author?.avatar_url ||
              item.sender?.avatar_url ||
              item.sender_avatar_url,
          );
          const isOutgoing = item.direction === "out";
          const timeLabel = new Date(item.created_at).toLocaleTimeString([], {
            hour: "2-digit",
            minute: "2-digit",
          });
          const showStatus =
            item.status === "failed" ||
            item.status === "dead" ||
            item.status === "queued" ||
            item.status === "sending";

          return (
            <View className="flex-row items-start gap-2.5">
              <Avatar
                alt={authorName}
                className={cn(
                  "mt-0.5 size-9",
                  isOutgoing && "border border-primary/35",
                )}
              >
                {avatarUri ? <AvatarImage source={{ uri: avatarUri }} /> : null}
                <AvatarFallback className="bg-pastel-info">
                  <Text className="text-xs font-bold text-primary">
                    {initialsOf(authorName)}
                  </Text>
                </AvatarFallback>
              </Avatar>

              <View
                className={cn(
                  "min-w-0 flex-1 gap-2 rounded-2xl border px-3.5 py-2.5",
                  isOutgoing
                    ? "border-pastel-info-border bg-pastel-info/25"
                    : "border-border/70 bg-card",
                )}
              >
                <View className="flex-row items-center justify-between gap-2">
                  <View className="flex-1 flex-row items-center gap-1.5">
                    <Text
                      numberOfLines={1}
                      className="shrink text-xs font-bold text-foreground"
                    >
                      {authorName}
                    </Text>
                    {isOutgoing ? (
                      <Badge
                        variant="secondary"
                        className="rounded-full bg-primary/10 px-1.5 py-0"
                      >
                        <Text className="text-micro font-semibold text-primary">
                          You
                        </Text>
                      </Badge>
                    ) : null}
                  </View>
                  <Text className="text-micro text-muted-foreground">
                    {timeLabel}
                    {item.edited_at ? " · edited" : ""}
                  </Text>
                </View>

                {item.text ? (
                  <Text className="text-sm leading-5 text-foreground">
                    {item.text}
                  </Text>
                ) : null}

                {showStatus ? (
                  <Text
                    className={cn(
                      "text-micro font-medium",
                      item.status === "failed" || item.status === "dead"
                        ? "text-destructive"
                        : "text-muted-foreground",
                    )}
                  >
                    {item.status}
                    {item.error_detail ? ` · ${item.error_detail}` : ""}
                  </Text>
                ) : null}

                {item.attachments.length > 0 ? (
                  <View className="gap-2">
                    {item.attachments.map((attachment) => (
                      <SlackAttachmentRow
                        key={attachment.id}
                        messageId={item.id}
                        attachment={attachment}
                        busy={action.isPending}
                        onShare={() =>
                          action.mutate(() =>
                            slackApi
                              .attachment(item.id, attachment.id)
                              .then((blob) =>
                                shareDownloadedFile(blob, attachment.filename),
                              ),
                          )
                        }
                      />
                    ))}
                  </View>
                ) : null}

                <View className="flex-row flex-wrap items-center gap-1.5">
                  {!threadOf ? (
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => openThread(item.id)}
                      className="flex-row items-center gap-1 rounded-full border border-border/70 bg-secondary/40 px-2.5 py-1"
                    >
                      <Icon
                        as={MessageCircle}
                        size={12}
                        className="text-muted-foreground"
                      />
                      <Text className="text-micro font-semibold text-muted-foreground">
                        {item.reply_count
                          ? `${item.reply_count} replies`
                          : "Reply"}
                      </Text>
                    </Pressable>
                  ) : null}
                  {isOutgoing &&
                  item.status !== "failed" &&
                  item.status !== "dead" ? (
                    <>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Edit Slack message ${item.id}`}
                        onPress={() => {
                          setEdit(item);
                          setEditText(item.text);
                        }}
                        className="flex-row items-center gap-1 rounded-full border border-border/70 bg-secondary/40 px-2.5 py-1"
                      >
                        <Icon
                          as={PencilLine}
                          size={11}
                          className="text-muted-foreground"
                        />
                        <Text className="text-micro font-semibold text-muted-foreground">
                          Edit
                        </Text>
                      </Pressable>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Delete Slack message ${item.id}`}
                        onPress={() => setRemove(item)}
                        className="flex-row items-center gap-1 rounded-full border border-destructive/25 bg-destructive/5 px-2.5 py-1"
                      >
                        <Icon
                          as={Trash2}
                          size={11}
                          className="text-destructive"
                        />
                        <Text className="text-micro font-semibold text-destructive">
                          Delete
                        </Text>
                      </Pressable>
                    </>
                  ) : null}
                </View>
              </View>
            </View>
          );
        }}
          />
        )}

        {showJumpToLatest && rows.length > 0 ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Jump to latest messages"
            onPress={() => {
              lastOffsetYRef.current = 0;
              setIsScrolledUp(false);
              setShowJumpToLatest(false);
              list.current?.scrollToOffset({ offset: 0, animated: true });
            }}
            className="absolute bottom-3 right-4 flex-row items-center gap-1 rounded-full border border-border/80 bg-card px-3 py-1.5 shadow-sm active:opacity-80"
          >
            <Icon as={ArrowDown} size={14} className="text-primary" />
            <Text className="text-xs font-semibold text-foreground">Latest</Text>
          </Pressable>
        ) : null}
      </View>

      <View
        className="gap-2 border-t border-border/70 bg-card px-3 pt-2.5"
        style={{
          paddingBottom:
            keyboardHeight > 0 ? 8 : Math.max(insets.bottom, 10) + 6,
        }}
      >
        <ApiFeedback error={error ?? options.error} />
        {!canSend ? (
          <Text className="px-1 text-xs text-muted-foreground">
            Link your Slack account from Manage Slack to send messages.
          </Text>
        ) : null}

        {files.length > 0 ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerClassName="gap-2 py-0.5"
          >
            {files.map((file, i) => {
              const isImg = isImageFile(file.name, file.mimeType);
              if (isImg && file.uri) {
                return (
                  <View
                    key={`${file.uri}-${i}`}
                    className="relative size-16 overflow-hidden rounded-xl border border-border/80 bg-muted/40"
                  >
                    <Image
                      source={{ uri: file.uri }}
                      accessibilityLabel={file.name}
                      className="size-full"
                      resizeMode="cover"
                    />
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Remove ${file.name}`}
                      disabled={send.isPending}
                      onPress={() =>
                        setFiles((old) => old.filter((_, index) => index !== i))
                      }
                      className="absolute right-1 top-1 size-5 items-center justify-center rounded-full bg-black/65"
                    >
                      <Icon as={X} size={11} className="text-white" />
                    </Pressable>
                  </View>
                );
              }
              return (
                <View
                  key={`${file.uri}-${i}`}
                  className="flex-row items-center gap-1.5 rounded-full border border-border/80 bg-secondary/50 py-1 pl-2.5 pr-1.5"
                >
                  <Icon as={Paperclip} size={12} className="text-primary" />
                  <Text
                    numberOfLines={1}
                    className="max-w-36 text-xs font-medium text-foreground"
                  >
                    {file.name}
                  </Text>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Remove ${file.name}`}
                    disabled={send.isPending}
                    onPress={() =>
                      setFiles((old) => old.filter((_, index) => index !== i))
                    }
                    className="size-5 items-center justify-center rounded-full bg-background"
                  >
                    <Icon as={X} size={11} className="text-muted-foreground" />
                  </Pressable>
                </View>
              );
            })}
          </ScrollView>
        ) : null}

        {search !== undefined && !send.isPending && (options.data?.length ?? 0) > 0 ? (
          <View className="overflow-hidden rounded-2xl border border-border/80 bg-background">
            {options.data?.slice(0, 5).map((person, idx) => (
              <Pressable
                key={person.handle}
                accessibilityRole="button"
                onPress={() => {
                  const text = `@${person.name}`;
                  setBody((old) => old.replace(/@([^@\n]*)$/, text + " "));
                  setMentions((old) => [
                    ...old,
                    { text, handle: person.handle },
                  ]);
                }}
                className={cn(
                  "flex-row items-center justify-between px-3 py-2 active:bg-secondary/60",
                  idx > 0 && "border-t border-border/60",
                )}
              >
                <Text className="text-xs font-semibold text-foreground">
                  {person.name}
                </Text>
                <Text className="text-micro text-primary">@{person.handle}</Text>
              </Pressable>
            ))}
          </View>
        ) : emojiPickerOpen ? (
          <EmojiPickerTray
            onSelect={(emoji) => {
              const safePos = Math.max(0, Math.min(cursorPos, body.length));
              const nextBody =
                body.slice(0, safePos) + emoji + body.slice(safePos);
              setBody(nextBody);
              setCursorPos(safePos + emoji.length);
            }}
            onClose={() => setEmojiPickerOpen(false)}
          />
        ) : null}

        <View className="flex-row items-end gap-2">
          <View className="min-h-11 flex-1 flex-row items-end rounded-3xl border border-border/80 bg-background px-1.5 py-1">
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={
                emojiPickerOpen ? "Close emoji picker" : "Open emoji picker"
              }
              accessibilityState={{ expanded: emojiPickerOpen }}
              disabled={!canSend}
              onPress={() => setEmojiPickerOpen((prev) => !prev)}
              className={cn(
                "mb-0.5 size-8 items-center justify-center rounded-full",
                emojiPickerOpen ? "bg-pastel-info" : "active:bg-secondary",
              )}
            >
              <Icon
                as={Smile}
                size={19}
                className={
                  emojiPickerOpen ? "text-primary" : "text-muted-foreground"
                }
              />
            </Pressable>
            <Input
              accessibilityLabel="Slack message"
              value={body}
              editable={canSend}
              blurOnSubmit={false}
              onSelectionChange={(e) =>
                setCursorPos(e.nativeEvent.selection.end)
              }
              onChangeText={(next) => {
                setBody(next);
                setCursorPos(next.length);
              }}
              placeholder={
                threadOf ? "Reply in thread..." : "Message or @mention..."
              }
              multiline
              className="max-h-28 min-h-9 flex-1 border-0 bg-transparent px-2 py-1.5 text-sm shadow-none"
            />
            <View className="mb-0.5 flex-row items-center gap-0.5">
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Attach image"
                disabled={!canSend}
                onPress={() => {
                  void pickImages()
                    .then((selected) => setFiles((old) => [...old, ...selected]))
                    .catch(setError);
                }}
                className="size-8 items-center justify-center rounded-full active:bg-secondary"
              >
                <Icon as={ImagePlus} size={18} className="text-primary" />
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Attach file"
                disabled={!canSend}
                onPress={() => {
                  void pickFiles()
                    .then((selected) => setFiles((old) => [...old, ...selected]))
                    .catch(setError);
                }}
                className="size-8 items-center justify-center rounded-full active:bg-secondary"
              >
                <Icon
                  as={Paperclip}
                  size={18}
                  className="text-muted-foreground"
                />
              </Pressable>
            </View>
          </View>

          <Button
            variant="navy"
            size="icon"
            accessibilityLabel={failedRetry ? "Retry send" : "Send Slack message"}
            className="size-11 rounded-full"
            disabled={
              !canSend || send.isPending || (!body.trim() && !files.length)
            }
            onPress={() => void submit()}
          >
            <Icon
              as={failedRetry ? RotateCcw : SendHorizontal}
              size={17}
              className="text-white"
            />
          </Button>
        </View>
      </View>

      <Dialog
        open={!!edit}
        onOpenChange={(open) => {
          if (!open) setEdit(undefined);
        }}
      >
        <DialogContent variant="sheet" className="gap-3 px-5 pb-6 pt-3">
          <View className="mx-auto h-1 w-10 rounded-full bg-border" />
          <DialogHeader className="pr-10 text-left">
            <DialogTitle>Edit message</DialogTitle>
          </DialogHeader>
          <Input
            accessibilityLabel="Edit Slack message"
            value={editText}
            onChangeText={setEditText}
            multiline
            className="min-h-20 rounded-xl"
          />
          <ApiFeedback error={action.error} />
          <Button
            variant="navy"
            className="h-11 rounded-xl"
            disabled={action.isPending || !editText.trim()}
            onPress={() => {
              if (!edit) return;
              action.mutate(() => slackApi.edit(edit.id, editText.trim()), {
                onSuccess: () => setEdit(undefined),
              });
            }}
          >
            <Text className="font-semibold text-white">Save changes</Text>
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
