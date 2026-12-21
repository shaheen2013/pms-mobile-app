import { useQuery } from "@tanstack/react-query";
import {
  ArrowDown,
  CheckCheck,
  CornerUpLeft,
  Download,
  ImagePlus,
  Maximize2,
  MessageCircle,
  Paperclip,
  PencilLine,
  Plus,
  RotateCcw,
  SendHorizontal,
  Smile,
  Trash2,
  X,
} from "lucide-react-native";
import { useEffect, useMemo, useRef, useState } from "react";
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
import { Button } from "@/components/ui/button";
import { ConfirmAlertDialog } from "@/components/ui/confirm-action";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  SheetScrollView,
  useSheetScroll,
} from "@/components/ui/dialog";
import { EmojiPickerTray } from "@/components/ui/emoji-picker-tray";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { Text } from "@/components/ui/text";
import { useInfiniteScroll } from "@/hooks/use-infinite-scroll";
import { useKeyboardHeight } from "@/hooks/use-keyboard-height";
import { resolveMediaUrl } from "@/lib/api/config";
import { useCurrentEmployee } from "@/lib/api/hooks/use-business-units";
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
import { useAuthStore } from "@/store/use-auth-store";
import { newDraftId } from "@/store/use-chat-store";

function initialsOf(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

function dayDividerLabel(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const now = new Date();
  const startOfToday = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
  ).getTime();
  const startOfItem = new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate(),
  ).getTime();
  const diffDays = Math.round((startOfToday - startOfItem) / 86_400_000);
  if (diffDays === 0) return "Today";
  if (diffDays === 1) return "Yesterday";
  return date.toLocaleDateString([], {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
}

function isOwnSlackMessage(
  item: SlackMessage,
  identity: {
    userIds: Set<number>;
    emails: Set<string>;
    slackUserId?: string;
  },
): boolean {
  const authorId = item.author?.id ?? item.sender?.erp_user?.id;
  if (typeof authorId === "number" && identity.userIds.has(authorId)) {
    return true;
  }
  const authorEmail = (
    item.author?.email ??
    item.sender?.erp_user?.email ??
    ""
  )
    .trim()
    .toLowerCase();
  if (authorEmail && identity.emails.has(authorEmail)) {
    return true;
  }
  if (
    identity.slackUserId &&
    item.sender?.external_id &&
    item.sender.external_id === identity.slackUserId
  ) {
    return true;
  }
  return false;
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
        <View className="overflow-hidden rounded-xl bg-muted/30">
          {previewQuery.isLoading ? (
            <View className="h-44 min-w-52 items-center justify-center bg-muted/30">
              <ActivityIndicator size="small" />
            </View>
          ) : previewQuery.data ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Preview image ${attachment.filename}`}
              onPress={() => setPreviewOpen(true)}
              className="relative bg-muted/25 active:opacity-90"
            >
              <Image
                source={{ uri: previewQuery.data }}
                accessibilityLabel={attachment.filename}
                className="h-44 w-full min-w-52"
                resizeMode="cover"
              />
              <View className="pointer-events-none absolute bottom-2 right-2 size-7 items-center justify-center rounded-full bg-black/55">
                <Icon as={Maximize2} size={13} className="text-white" />
              </View>
            </Pressable>
          ) : null}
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
  channelName,
  threadOf,
  canSend,
  slackUserId,
  slackUserEmail,
  openThread,
}: {
  conversationId: number;
  channelName?: string;
  threadOf?: number;
  canSend: boolean;
  slackUserId?: string;
  slackUserEmail?: string;
  openThread: (id: number) => void;
}) {
  const query = useSlackMessages(conversationId, threadOf);
  const historyInfinite = useInfiniteScroll(query, { direction: "bottom" });
  const me = useCurrentEmployee();
  const authUser = useAuthStore((s) => s.user);
  const authEmail = useAuthStore((s) => s.email);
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
  const [selectedMessageId, setSelectedMessageId] = useState<number | null>(
    null,
  );
  const [attachMenuOpen, setAttachMenuOpen] = useState(false);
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

  const identity = useMemo(() => {
    const userIds = new Set<number>();
    const addId = (val: unknown) => {
      if (typeof val === "number" && Number.isFinite(val) && val > 0) {
        userIds.add(val);
      }
    };
    addId(me.data?.id);
    addId((me.data?.user as { id?: unknown } | null)?.id);
    addId(authUser?.id);
    addId((authUser?.user as { id?: unknown } | null)?.id);

    const emails = new Set<string>();
    const addEmail = (val: unknown) => {
      if (typeof val === "string" && val.trim()) {
        emails.add(val.trim().toLowerCase());
      }
    };
    addEmail(me.data?.email);
    addEmail((me.data?.user as { email?: unknown } | null)?.email);
    addEmail(authUser?.email);
    addEmail((authUser?.user as { email?: unknown } | null)?.email);
    addEmail(authEmail);
    addEmail(slackUserEmail);

    return { userIds, emails, slackUserId };
  }, [authEmail, authUser, me.data, slackUserEmail, slackUserId]);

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
    setSelectedMessageId(null);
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
              error={query.error}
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
            contentContainerClassName="gap-1.5 px-4 py-3"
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
              query.error ? (
                <ApiFeedback
                  error={query.error}
                  onRetry={() => void query.refetch()}
                />
              ) : undefined
            }
            ListFooterComponent={<LoadMore {...query} />}
            renderItem={({ item, index }) => {
              const older = index < rows.length - 1 ? rows[index + 1] : null;
              const currentDay = dayDividerLabel(item.created_at);
              const olderDay = older ? dayDividerLabel(older.created_at) : "";
              const showDayDivider = Boolean(
                currentDay && currentDay !== olderDay,
              );

              const authorName =
                item.author?.name ||
                item.sender_name ||
                item.sender?.display_name ||
                "Member";
              const olderAuthorName = older
                ? older.author?.name ||
                  older.sender_name ||
                  older.sender?.display_name ||
                  "Member"
                : "";
              const sameAuthor =
                !showDayDivider &&
                older !== null &&
                olderAuthorName === authorName &&
                Math.abs(
                  Date.parse(item.created_at) - Date.parse(older.created_at),
                ) < 300_000;

              const aliased = !item.author?.name && Boolean(item.sender?.alias);
              const avatarUri = aliased
                ? null
                : resolveMediaUrl(
                    item.author?.avatar_url ||
                      item.sender?.avatar_url ||
                      item.sender_avatar_url,
                  );
              const isOwn = isOwnSlackMessage(item, identity);
              const canModify =
                isOwn &&
                item.direction === "out" &&
                !item.deleted_at &&
                item.status !== "failed" &&
                item.status !== "dead";
              const isSelected = selectedMessageId === item.id;
              const timeLabel = new Date(item.created_at).toLocaleTimeString(
                [],
                {
                  hour: "numeric",
                  minute: "2-digit",
                },
              );
              const showStatus =
                item.status === "failed" ||
                item.status === "dead" ||
                item.status === "queued" ||
                item.status === "sending";

              return (
                <View className="gap-1.5">
                  {showDayDivider ? (
                    <View className="my-2 flex-row items-center gap-2.5">
                      <View className="h-px flex-1 bg-border/60" />
                      <View className="rounded-full bg-secondary px-3 py-0.5">
                        <Text className="text-micro font-semibold text-muted-foreground">
                          {currentDay}
                        </Text>
                      </View>
                      <View className="h-px flex-1 bg-border/60" />
                    </View>
                  ) : null}

                  {isOwn ? (
                    <View
                      accessibilityLabel="Your Slack message"
                      className={cn(
                        "items-end",
                        sameAuthor ? "mt-0.5" : "mt-2",
                      )}
                    >
                      <Pressable
                        onPress={() =>
                          setSelectedMessageId((prev) =>
                            prev === item.id ? null : item.id,
                          )
                        }
                        onLongPress={() => setSelectedMessageId(item.id)}
                        className="max-w-[82%] gap-2 rounded-2xl bg-brand-navy px-3.5 py-2.5 active:opacity-90"
                      >
                        {item.text ? (
                          <Text className="text-sm leading-5 text-white">
                            {item.text}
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
                                        shareDownloadedFile(
                                          blob,
                                          attachment.filename,
                                        ),
                                      ),
                                  )
                                }
                              />
                            ))}
                          </View>
                        ) : null}
                      </Pressable>

                      <View className="mt-1 flex-row items-center justify-end gap-2">
                        {!threadOf && item.reply_count > 0 ? (
                          <Pressable
                            accessibilityRole="button"
                            onPress={() => openThread(item.id)}
                            className="flex-row items-center gap-1 rounded-full bg-secondary px-2 py-0.5"
                          >
                            <Icon
                              as={MessageCircle}
                              size={11}
                              className="text-primary"
                            />
                            <Text className="text-micro font-semibold text-primary">
                              {item.reply_count}
                            </Text>
                          </Pressable>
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
                        ) : (
                          <View className="flex-row items-center gap-1">
                            <Icon
                              as={CheckCheck}
                              size={12}
                              className="text-primary"
                            />
                            <Text className="text-micro font-semibold text-primary">
                              {item.edited_at
                                ? `Edited · ${timeLabel}`
                                : `Sent · ${timeLabel}`}
                            </Text>
                          </View>
                        )}
                      </View>

                      {isSelected ? (
                        <SlackMessageActionBar
                          item={item}
                          canReply={!threadOf}
                          canModify={canModify}
                          onReply={() => {
                            setSelectedMessageId(null);
                            openThread(item.id);
                          }}
                          onEdit={() => {
                            setSelectedMessageId(null);
                            action.reset();
                            setEdit(item);
                            setEditText(item.text);
                          }}
                          onDelete={() => {
                            setSelectedMessageId(null);
                            action.reset();
                            setRemove(item);
                          }}
                        />
                      ) : null}
                    </View>
                  ) : (
                    <View className={cn(sameAuthor ? "mt-0.5" : "mt-2")}>
                      {!sameAuthor ? (
                        <View className="mb-1 flex-row items-center gap-2 pl-10">
                          <Text
                            numberOfLines={1}
                            className="text-xs font-bold text-foreground"
                          >
                            {authorName}
                          </Text>
                          <Text className="text-micro text-muted-foreground">
                            {timeLabel}
                            {item.edited_at ? " · edited" : ""}
                          </Text>
                        </View>
                      ) : null}

                      <View className="flex-row items-start gap-2">
                        {sameAuthor ? (
                          <View className="w-8" />
                        ) : (
                          <Avatar alt={authorName} className="mt-0.5 size-8">
                            {avatarUri ? (
                              <AvatarImage source={{ uri: avatarUri }} />
                            ) : null}
                            <AvatarFallback className="bg-pastel-info">
                              <Text className="text-micro font-bold text-primary">
                                {initialsOf(authorName)}
                              </Text>
                            </AvatarFallback>
                          </Avatar>
                        )}

                        <View className="min-w-0 flex-1 items-start gap-1">
                          <Pressable
                            onPress={() =>
                              setSelectedMessageId((prev) =>
                                prev === item.id ? null : item.id,
                              )
                            }
                            onLongPress={() => setSelectedMessageId(item.id)}
                            className={cn(
                              "max-w-[92%] gap-2 rounded-2xl bg-secondary px-3.5 py-2.5 active:opacity-90",
                              item.attachments.length > 0 && "w-full max-w-[92%]",
                            )}
                          >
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
                                            shareDownloadedFile(
                                              blob,
                                              attachment.filename,
                                            ),
                                          ),
                                      )
                                    }
                                  />
                                ))}
                              </View>
                            ) : null}

                            {item.text ? (
                              <Text className="text-sm leading-5 text-foreground">
                                {item.text}
                              </Text>
                            ) : null}

                            {showStatus ? (
                              <Text
                                className={cn(
                                  "text-micro font-medium",
                                  item.status === "failed" ||
                                    item.status === "dead"
                                    ? "text-destructive"
                                    : "text-muted-foreground",
                                )}
                              >
                                {item.status}
                                {item.error_detail
                                  ? ` · ${item.error_detail}`
                                  : ""}
                              </Text>
                            ) : null}
                          </Pressable>

                          {!threadOf && item.reply_count > 0 ? (
                            <Pressable
                              accessibilityRole="button"
                              onPress={() => openThread(item.id)}
                              className="flex-row items-center gap-1 rounded-full border border-border/70 bg-card px-2.5 py-0.5"
                            >
                              <Icon
                                as={MessageCircle}
                                size={11}
                                className="text-primary"
                              />
                              <Text className="text-micro font-semibold text-primary">
                                {item.reply_count}{" "}
                                {item.reply_count === 1 ? "reply" : "replies"}
                              </Text>
                            </Pressable>
                          ) : null}

                          {isSelected && !threadOf ? (
                            <SlackMessageActionBar
                              item={item}
                              canReply
                              canModify={false}
                              onReply={() => {
                                setSelectedMessageId(null);
                                openThread(item.id);
                              }}
                            />
                          ) : null}
                        </View>
                      </View>
                    </View>
                  )}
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
            <Text className="text-xs font-semibold text-foreground">
              Latest
            </Text>
          </Pressable>
        ) : null}
      </View>

      {attachMenuOpen && canSend ? (
        <View className="mx-3 mb-2 flex-row items-center gap-2 rounded-2xl border border-border/80 bg-card p-2 shadow-sm">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Attach image"
            onPress={() => {
              setAttachMenuOpen(false);
              void pickImages()
                .then((selected) => setFiles((old) => [...old, ...selected]))
                .catch(setError);
            }}
            className="flex-1 flex-row items-center justify-center gap-2 rounded-xl bg-pastel-info py-2.5 active:opacity-80"
          >
            <Icon as={ImagePlus} size={16} className="text-primary" />
            <Text className="text-xs font-semibold text-primary">Photo</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Attach document"
            onPress={() => {
              setAttachMenuOpen(false);
              void pickFiles()
                .then((selected) => setFiles((old) => [...old, ...selected]))
                .catch(setError);
            }}
            className="flex-1 flex-row items-center justify-center gap-2 rounded-xl bg-secondary py-2.5 active:opacity-80"
          >
            <Icon as={Paperclip} size={16} className="text-foreground" />
            <Text className="text-xs font-semibold text-foreground">File</Text>
          </Pressable>
        </View>
      ) : null}

      <View
        className="gap-2 border-t border-border/60 bg-background px-3 pt-2"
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
          <View className="overflow-hidden rounded-2xl border border-border/80 bg-card">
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
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Open attachments"
            accessibilityState={{ expanded: attachMenuOpen }}
            disabled={!canSend}
            onPress={() => {
              setEmojiPickerOpen(false);
              setAttachMenuOpen((prev) => !prev);
            }}
            className={cn(
              "mb-0.5 size-10 items-center justify-center rounded-full",
              attachMenuOpen
                ? "bg-brand-navy"
                : "bg-secondary active:bg-secondary/75",
              !canSend && "opacity-50",
            )}
          >
            <Icon
              as={attachMenuOpen ? X : Plus}
              size={18}
              className={attachMenuOpen ? "text-white" : "text-primary"}
            />
          </Pressable>

          <View className="min-h-11 flex-1 flex-row items-end rounded-full border border-border/80 bg-secondary/45 px-2 py-1">
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={
                emojiPickerOpen ? "Close emoji picker" : "Open emoji picker"
              }
              accessibilityState={{ expanded: emojiPickerOpen }}
              disabled={!canSend}
              onPress={() => {
                setAttachMenuOpen(false);
                setEmojiPickerOpen((prev) => !prev);
              }}
              className={cn(
                "mb-0.5 size-8 items-center justify-center rounded-full",
                emojiPickerOpen ? "bg-pastel-info" : "active:bg-secondary",
              )}
            >
              <Icon
                as={Smile}
                size={18}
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
                threadOf
                  ? "Reply in thread..."
                  : channelName
                    ? `Message #${channelName}`
                    : "Message or @mention..."
              }
              multiline
              className="max-h-28 min-h-9 flex-1 border-0 bg-transparent px-1.5 py-1.5 text-sm shadow-none"
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Attach file"
              disabled={!canSend}
              onPress={() => {
                void pickFiles()
                  .then((selected) => setFiles((old) => [...old, ...selected]))
                  .catch(setError);
              }}
              className="mb-0.5 size-8 items-center justify-center rounded-full active:bg-secondary"
            >
              <Icon
                as={Paperclip}
                size={17}
                className="text-muted-foreground"
              />
            </Pressable>
          </View>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              failedRetry ? "Retry send" : "Send Slack message"
            }
            disabled={
              !canSend || send.isPending || (!body.trim() && !files.length)
            }
            onPress={() => void submit()}
            className={cn(
              "mb-0.5 size-10 items-center justify-center rounded-full",
              canSend && !send.isPending && (body.trim() || files.length > 0)
                ? "bg-brand-navy active:opacity-90"
                : "bg-pastel-info",
            )}
          >
            <Icon
              as={failedRetry ? RotateCcw : SendHorizontal}
              size={16}
              className={
                canSend && !send.isPending && (body.trim() || files.length > 0)
                  ? "text-white"
                  : "text-primary/50"
              }
            />
          </Pressable>
        </View>
      </View>

      <Dialog
        open={!!edit}
        onOpenChange={(open) => {
          if (!open) {
            setEdit(undefined);
            action.reset();
          }
        }}
      >
        <DialogContent variant="sheet" className="gap-3 px-5 pt-3">
          <SlackEditSheetBody
            editText={editText}
            setEditText={setEditText}
            error={action.error}
            pending={action.isPending}
            onSave={() => {
              if (!edit) return;
              action.mutate(() => slackApi.edit(edit.id, editText.trim()), {
                onSuccess: () => setEdit(undefined),
              });
            }}
          />
        </DialogContent>
      </Dialog>

      <ConfirmAlertDialog
        open={!!remove}
        onOpenChange={(open) => {
          if (!open) {
            setRemove(undefined);
            action.reset();
          }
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

function SlackMessageActionBar({
  item,
  canReply,
  canModify,
  onReply,
  onEdit,
  onDelete,
}: {
  item: SlackMessage;
  canReply: boolean;
  canModify: boolean;
  onReply: () => void;
  onEdit?: () => void;
  onDelete?: () => void;
}) {
  return (
    <View className="mt-1 flex-row items-center gap-1 rounded-full border border-border/80 bg-card px-2 py-1 shadow-md shadow-black/10">
      {canReply ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Reply to Slack message ${item.id}`}
          onPress={onReply}
          className="flex-row items-center gap-1 rounded-full px-2 py-1 active:bg-secondary"
        >
          <Icon as={CornerUpLeft} size={13} className="text-foreground" />
          <Text className="text-xs font-semibold text-foreground">Reply</Text>
        </Pressable>
      ) : null}
      {canModify && onEdit ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Edit Slack message ${item.id}`}
          onPress={onEdit}
          className="flex-row items-center gap-1 rounded-full px-2 py-1 active:bg-secondary"
        >
          <Icon as={PencilLine} size={12} className="text-foreground" />
          <Text className="text-xs font-semibold text-foreground">Edit</Text>
        </Pressable>
      ) : null}
      {canModify && onDelete ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Delete Slack message ${item.id}`}
          onPress={onDelete}
          className="flex-row items-center gap-1 rounded-full px-2 py-1 active:bg-destructive/10"
        >
          <Icon as={Trash2} size={12} className="text-destructive" />
          <Text className="text-xs font-semibold text-destructive">Delete</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

function SlackEditSheetBody({
  editText,
  setEditText,
  error,
  pending,
  onSave,
}: {
  editText: string;
  setEditText: (v: string) => void;
  error: unknown;
  pending: boolean;
  onSave: () => void;
}) {
  const { onInputFocus } = useSheetScroll();

  return (
    <>
      <View className="mx-auto h-1 w-10 rounded-full bg-border" />
      <DialogHeader className="pr-10 text-left">
        <DialogTitle>Edit message</DialogTitle>
      </DialogHeader>
      <SheetScrollView contentContainerClassName="gap-3 pb-2">
        <Input
          accessibilityLabel="Edit Slack message"
          value={editText}
          onChangeText={setEditText}
          onFocus={onInputFocus}
          multiline
          className="min-h-20 rounded-xl"
        />
        <ApiFeedback error={error} />
      </SheetScrollView>
      <Button
        variant="navy"
        className="h-11 rounded-xl"
        disabled={pending || !editText.trim()}
        onPress={onSave}
      >
        <Text className="font-semibold text-white">Save changes</Text>
      </Button>
    </>
  );
}
