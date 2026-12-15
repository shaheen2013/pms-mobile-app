import * as WebBrowser from "expo-web-browser";
import {
  AtSign,
  Heart,
  ImagePlus,
  MessageCircle,
  Paperclip,
  RotateCcw,
  Search,
  SendHorizontal,
  X,
} from "lucide-react-native";
import { useEffect, useMemo, useRef, useState } from "react";
import { FlatList, Image, Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ApiFeedback, LoadMore } from "@/components/ui/api-feedback";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  CommentAttachmentRow,
  CommentRichText,
  detectActiveMention,
} from "@/components/ui/comment-ui";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { Text } from "@/components/ui/text";
import { useInfiniteScroll } from "@/hooks/use-infinite-scroll";
import { useKeyboardHeight } from "@/hooks/use-keyboard-height";
import {
  deleteChannelFiles,
  messageText,
  resolveChannelFileUrl,
  uploadChannelFile,
  type ApiMessage,
} from "@/lib/api/communication";
import { isRemoteHttpUrl, resolveMediaUrl } from "@/lib/api/config";
import { useCurrentEmployee } from "@/lib/api/hooks/use-business-units";
import {
  useMessages,
  useSearchChannelMessages,
  useSendMessage,
  useToggleMessageLike,
} from "@/lib/api/hooks/use-communication";
import type { ChannelMember } from "@/lib/api/types/communication";
import { isImageFile, pickFiles, pickImages } from "@/lib/api/uploads";
import { parseRichTextBlocks } from "@/lib/rich-text";
import { cn } from "@/lib/utils";
import { getCommunicationClient } from "@/lib/ws/communication-client";
import { useAuthStore } from "@/store/use-auth-store";
import { emptyDraft, useChatStore } from "@/store/use-chat-store";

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

export function ChatTimeline({
  channelId,
  parentId,
  members = [],
  presence = {},
  onThread,
  searchOpen = false,
  onCloseSearch,
}: {
  channelId: number;
  parentId?: number;
  members?: ChannelMember[];
  presence?: Record<number, string>;
  onThread?: (id: number) => void;
  searchOpen?: boolean;
  onCloseSearch?: () => void;
}) {
  const query = useMessages(channelId, parentId);
  const historyInfinite = useInfiniteScroll(query, { direction: "top" });
  const me = useCurrentEmployee();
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
  const [cursorPos, setCursorPos] = useState(0);
  const [mentionPickerForced, setMentionPickerForced] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const searchResults = useSearchChannelMessages(
    searchOpen ? channelId : 0,
    searchQuery,
  );
  const [typing, setTyping] = useState<
    Record<number, { name: string; until: number }>
  >({});
  const insets = useSafeAreaInsets();
  const keyboardHeight = useKeyboardHeight();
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

  const knownMentionNames = useMemo(
    () => members.map((m) => m.name).filter(Boolean),
    [members],
  );

  const activeMention = useMemo(
    () => detectActiveMention(draft.body, cursorPos),
    [draft.body, cursorPos],
  );

  const showMentionTray =
    members.length > 0 && (activeMention !== null || mentionPickerForced);

  const mentionSuggestions = useMemo(() => {
    if (!showMentionTray) return [];
    const q = (activeMention?.query ?? "").trim().toLowerCase();
    return members
      .filter((m) => !q || m.name.toLowerCase().includes(q))
      .slice(0, 6);
  }, [showMentionTray, activeMention, members]);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      controller.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (keyboardHeight <= 0 || rows.length === 0) return;
    const timer = setTimeout(() => {
      list.current?.scrollToEnd({ animated: true });
    }, 60);
    return () => clearTimeout(timer);
  }, [keyboardHeight, rows.length]);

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

  function selectMention(member: ChannelMember) {
    const insertText = `@${member.name} `;
    let nextBody: string;
    let nextCursor: number;

    if (activeMention) {
      nextBody =
        draft.body.slice(0, activeMention.start) +
        insertText +
        draft.body.slice(activeMention.end);
      nextCursor = activeMention.start + insertText.length;
    } else {
      const needsSpace =
        draft.body.length > 0 && !/\s$/.test(draft.body);
      const prefix = needsSpace ? `${draft.body} ` : draft.body;
      nextBody = `${prefix}${insertText}`;
      nextCursor = nextBody.length;
    }

    patch({ body: nextBody });
    setCursorPos(nextCursor);
    setMentionPickerForced(false);
  }

  async function attach() {
    try {
      const files = await pickFiles();
      if (alive.current && files.length)
        patch({ files: [...draft.files, ...files] });
    } catch (err) {
      setError(err);
    }
  }

  async function attachImages() {
    try {
      const images = await pickImages();
      if (alive.current && images.length)
        patch({ files: [...draft.files, ...images] });
    } catch (err) {
      setError(err);
    }
  }

  async function submit() {
    if (busy || (!draft.body.trim() && !draft.files.length)) return;
    setError(undefined);
    setBusy(true);
    setMentionPickerForced(false);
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
      const trimmedBody = draft.body.trim();
      const mentionIds = members
        .filter((m) => trimmedBody.includes(`@${m.name}`))
        .map((m) => m.id);
      useChatStore.getState().patchDraft(key, { attempted: true });
      await send.mutateAsync({
        clientId: draft.clientId,
        body: trimmedBody,
        fileIds: ids,
        mentionIds,
      });
      useChatStore.getState().clearDraft(key);
      setFallback(emptyDraft());
      setCursorPos(0);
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

  const typingNames = Object.values(typing).map((v) => v.name);
  const canSend =
    connected && !busy && (draft.body.trim().length > 0 || draft.files.length > 0);

  return (
    <View className="flex-1 bg-background">
      {searchOpen ? (
        <View className="gap-2 border-b border-border/70 bg-card px-4 py-2.5">
          <View className="flex-row items-center gap-2 rounded-xl border border-border/80 bg-background px-3">
            <Icon as={Search} size={15} className="text-muted-foreground" />
            <Input
              accessibilityLabel="Search channel messages"
              placeholder="Search messages in this channel..."
              value={searchQuery}
              onChangeText={setSearchQuery}
              autoFocus
              className="h-9 flex-1 border-0 bg-transparent px-1.5 text-sm shadow-none"
            />
            {searchQuery.length > 0 ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Clear message search"
                onPress={() => setSearchQuery("")}
                className="size-6 items-center justify-center rounded-full bg-secondary"
              >
                <Icon as={X} size={12} className="text-muted-foreground" />
              </Pressable>
            ) : null}
            {onCloseSearch ? (
              <Button
                variant="ghost"
                size="sm"
                className="h-7 px-2"
                onPress={() => {
                  setSearchQuery("");
                  onCloseSearch();
                }}
              >
                <Text className="text-xs font-semibold text-muted-foreground">
                  Done
                </Text>
              </Button>
            ) : null}
          </View>

          {searchQuery.trim().length > 0 ? (
            <View className="max-h-56 gap-1.5">
              <ApiFeedback
                error={searchResults.error}
                loading={searchResults.isFetching}
                skeletonVariant="compact"
              />
              {!searchResults.isFetching &&
              (searchResults.data?.length ?? 0) === 0 ? (
                <Text className="px-1 py-2 text-center text-xs text-muted-foreground">
                  No messages matching &ldquo;{searchQuery.trim()}&rdquo;
                </Text>
              ) : (
                <ScrollView
                  nestedScrollEnabled
                  keyboardShouldPersistTaps="handled"
                  showsVerticalScrollIndicator={false}
                  contentContainerClassName="gap-1.5"
                >
                  {(searchResults.data ?? []).slice(0, 15).map((hit) => {
                    const snippet =
                      messageText(hit.body ?? "").trim() ||
                      hit.files?.map((f) => f.filename).join(", ") ||
                      "(Attachment)";
                    return (
                      <Pressable
                        key={hit.id}
                        accessibilityRole="button"
                        onPress={() => {
                          const targetThread =
                            hit.parent_id ??
                            (hit.total_replies ? hit.id : undefined);
                          if (targetThread && onThread) {
                            onCloseSearch?.();
                            onThread(targetThread);
                            return;
                          }
                          const rowIdx = rows.findIndex((r) => r.id === hit.id);
                          if (rowIdx >= 0) {
                            onCloseSearch?.();
                            list.current?.scrollToIndex({
                              index: rowIdx,
                              animated: true,
                              viewPosition: 0.5,
                            });
                          }
                        }}
                        className="gap-0.5 rounded-xl border border-border/70 bg-background px-3 py-2 active:bg-secondary/50"
                      >
                        <View className="flex-row items-center justify-between gap-2">
                          <Text
                            numberOfLines={1}
                            className="flex-1 text-xs font-bold text-foreground"
                          >
                            {hit.sender?.full_name ?? "Member"}
                          </Text>
                          <Text className="text-micro text-muted-foreground">
                            {dayDividerLabel(hit.created_at)}
                          </Text>
                        </View>
                        <Text
                          numberOfLines={2}
                          className="text-xs text-muted-foreground"
                        >
                          {snippet}
                        </Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>
              )}
            </View>
          ) : null}
        </View>
      ) : null}

      <FlatList<ApiMessage>
        ref={list}
        data={rows}
        keyExtractor={(row) => String(row.id)}
        contentContainerClassName="gap-2 px-4 py-3"
        keyboardShouldPersistTaps="always"
        showsVerticalScrollIndicator={false}
        onScrollToIndexFailed={() => undefined}
        {...historyInfinite.flatListProps}
        ListHeaderComponent={
          <View className="gap-2">
            <LoadMore {...query} />
            <ApiFeedback
              error={query.error}
              loading={query.isLoading}
              skeletonVariant="compact"
              onRetry={() => void query.refetch()}
            />
          </View>
        }
        ListEmptyComponent={
          !query.isLoading && !query.isError ? (
            <ApiFeedback empty="Start the conversation." />
          ) : undefined
        }
        renderItem={({ item, index }) => {
          const prev = index > 0 ? rows[index - 1] : null;
          const currentDay = dayDividerLabel(item.created_at);
          const prevDay = prev ? dayDividerLabel(prev.created_at) : "";
          const showDayDivider = Boolean(currentDay && currentDay !== prevDay);
          const sameAuthor =
            !showDayDivider &&
            prev !== null &&
            prev.sender?.id != null &&
            prev.sender.id === item.sender?.id &&
            Math.abs(
              Date.parse(item.created_at) - Date.parse(prev.created_at),
            ) < 300_000;
          const isOwn =
            me.data?.id != null && item.sender?.id === me.data.id;
          const senderName = item.sender?.full_name ?? "Member";
          const senderAvatar = resolveMediaUrl(item.sender?.image);
          const timeLabel = new Date(item.created_at).toLocaleTimeString([], {
            hour: "2-digit",
            minute: "2-digit",
          });
          const isRichBlockBody = Boolean(parseRichTextBlocks(item.body));
          const hasFiles = Boolean(item.files && item.files.length > 0);

          return (
            <View className="gap-2">
              {showDayDivider ? (
                <View className="my-1 flex-row items-center gap-2.5">
                  <View className="h-px flex-1 bg-border/60" />
                  <View className="rounded-full border border-border/60 bg-secondary/60 px-2.5 py-0.5">
                    <Text className="text-micro font-semibold text-muted-foreground">
                      {currentDay}
                    </Text>
                  </View>
                  <View className="h-px flex-1 bg-border/60" />
                </View>
              ) : null}

              <View
                className={cn(
                  "flex-row items-start gap-2.5",
                  sameAuthor ? "mt-0" : "mt-1",
                )}
              >
                {sameAuthor ? (
                  <View className="w-9" />
                ) : (
                  <Avatar
                    alt={senderName}
                    className={cn(
                      "mt-0.5 size-9",
                      isOwn && "border border-primary/35",
                    )}
                  >
                    {senderAvatar ? (
                      <AvatarImage source={{ uri: senderAvatar }} />
                    ) : null}
                    <AvatarFallback className="bg-pastel-info">
                      <Text className="text-xs font-bold text-primary">
                        {initialsOf(senderName)}
                      </Text>
                    </AvatarFallback>
                  </Avatar>
                )}

                <View
                  className={cn(
                    "min-w-0 flex-1 rounded-2xl border px-3.5 py-2.5",
                    isOwn
                      ? "border-pastel-info-border bg-pastel-info/25"
                      : "border-border/70 bg-card",
                  )}
                >
                  {!sameAuthor ? (
                    <View className="mb-1 flex-row items-center justify-between gap-2">
                      <View className="flex-1 flex-row items-center gap-1.5">
                        <Text
                          numberOfLines={1}
                          className="shrink text-xs font-bold text-foreground"
                        >
                          {senderName}
                        </Text>
                        {isOwn ? (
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
                        {item.edited ? " · edited" : ""}
                      </Text>
                    </View>
                  ) : null}

                  {item.is_deleted ? (
                    <Text className="text-xs italic text-muted-foreground">
                      Message deleted
                    </Text>
                  ) : isRichBlockBody ? (
                    <CommentRichText
                      raw={item.body}
                      hasAttachments={hasFiles}
                    />
                  ) : (
                    <ChatMessageBody
                      body={messageText(item.body)}
                      mentionNames={knownMentionNames}
                    />
                  )}

                  {!item.is_deleted ? (
                    <>
                      {hasFiles ? (
                        <View className="mt-2 gap-2">
                          {item.files!.map((file) => {
                            const resolved =
                              resolveChannelFileUrl(file.file) ?? file.file;
                            return (
                              <CommentAttachmentRow
                                key={file.id}
                                file={resolved}
                                onOpen={() => {
                                  if (isRemoteHttpUrl(resolved)) {
                                    void WebBrowser.openBrowserAsync(
                                      resolved,
                                    ).catch(setError);
                                  }
                                }}
                              />
                            );
                          })}
                        </View>
                      ) : null}

                      <View className="mt-2 flex-row items-center gap-2">
                        <Pressable
                          accessibilityRole="button"
                          disabled={!connected || like.isPending}
                          onPress={() => like.mutate(item)}
                          className={cn(
                            "flex-row items-center gap-1 rounded-full border px-2.5 py-1",
                            item.liked_by_me
                              ? "border-pastel-info-border bg-pastel-info"
                              : "border-border/70 bg-secondary/40",
                          )}
                        >
                          <Icon
                            as={Heart}
                            size={12}
                            className={
                              item.liked_by_me
                                ? "text-primary"
                                : "text-muted-foreground"
                            }
                          />
                          <Text
                            className={cn(
                              "text-micro font-semibold",
                              item.liked_by_me
                                ? "text-primary"
                                : "text-muted-foreground",
                            )}
                          >
                            {item.liked_by?.length
                              ? `${item.liked_by.length}`
                              : "Like"}
                          </Text>
                        </Pressable>

                        {onThread ? (
                          <Pressable
                            accessibilityRole="button"
                            onPress={() => onThread(item.id)}
                            className="flex-row items-center gap-1 rounded-full border border-border/70 bg-secondary/40 px-2.5 py-1"
                          >
                            <Icon
                              as={MessageCircle}
                              size={12}
                              className="text-muted-foreground"
                            />
                            <Text className="text-micro font-semibold text-muted-foreground">
                              {item.total_replies
                                ? `${item.total_replies} replies`
                                : "Reply"}
                            </Text>
                          </Pressable>
                        ) : null}

                        {sameAuthor ? (
                          <Text className="ml-auto text-micro text-muted-foreground">
                            {timeLabel}
                          </Text>
                        ) : null}
                      </View>
                    </>
                  ) : null}
                </View>
              </View>
            </View>
          );
        }}
      />

      {/* Live @ mention autocomplete tray */}
      {showMentionTray ? (
        <View className="mx-3 mb-2 overflow-hidden rounded-2xl border border-border/80 bg-card shadow-lg shadow-black/10">
          <View className="flex-row items-center justify-between border-b border-border/60 bg-secondary/45 px-3 py-2">
            <View className="flex-row items-center gap-1.5">
              <Icon as={AtSign} size={13} className="text-primary" />
              <Text className="text-xs font-bold text-foreground">
                Mention a teammate
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close mention suggestions"
              onPress={() => setMentionPickerForced(false)}
              className="size-6 items-center justify-center rounded-full bg-background"
            >
              <Icon as={X} size={12} className="text-muted-foreground" />
            </Pressable>
          </View>

          {mentionSuggestions.length === 0 ? (
            <View className="px-3.5 py-3">
              <Text className="text-xs text-muted-foreground">
                No teammates matching &ldquo;{activeMention?.query}&rdquo;
              </Text>
            </View>
          ) : (
            mentionSuggestions.map((member, idx) => {
              const avatar = resolveMediaUrl(member.avatar_url);
              const isOnline =
                member.employee_id != null &&
                presence[member.employee_id] === "online";
              return (
                <Pressable
                  key={member.id}
                  accessibilityRole="button"
                  accessibilityLabel={`Mention ${member.name}`}
                  onPress={() => selectMention(member)}
                  className={cn(
                    "flex-row items-center gap-2.5 px-3 py-2.5 active:bg-secondary/60",
                    idx > 0 && "border-t border-border/60",
                  )}
                >
                  <View className="relative">
                    <Avatar alt={member.name} className="size-8">
                      {avatar ? <AvatarImage source={{ uri: avatar }} /> : null}
                      <AvatarFallback className="bg-pastel-info">
                        <Text className="text-micro font-bold text-primary">
                          {initialsOf(member.name)}
                        </Text>
                      </AvatarFallback>
                    </Avatar>
                    {isOnline ? (
                      <View className="absolute -bottom-0.5 -right-0.5 size-2.5 rounded-full border-2 border-card bg-success" />
                    ) : null}
                  </View>
                  <Text
                    numberOfLines={1}
                    className="flex-1 text-sm font-semibold text-foreground"
                  >
                    {member.name}
                  </Text>
                  <View className="rounded-full bg-pastel-info px-2 py-0.5">
                    <Text className="text-micro font-bold text-primary">
                      @
                    </Text>
                  </View>
                </Pressable>
              );
            })
          )}
        </View>
      ) : null}

      {/* Modern SafeArea bottom composer */}
      <View
        className="border-t border-border/70 bg-card px-3 pt-2.5"
        style={{
          paddingBottom:
            keyboardHeight > 0 ? 8 : Math.max(insets.bottom, 10) + 6,
        }}
      >
        <View className="gap-2">
          {!connected || typingNames.length > 0 ? (
            <View className="flex-row items-center gap-1.5 px-1">
              <View
                className={cn(
                  "size-2 rounded-full",
                  connected ? "bg-success" : "bg-warning",
                )}
              />
              <Text className="text-caption text-muted-foreground">
                {!connected
                  ? "Reconnecting..."
                  : `${typingNames.join(", ")} typing...`}
              </Text>
            </View>
          ) : null}

          <ApiFeedback error={error ?? like.error} />

          {draft.files.length > 0 ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerClassName="gap-2 py-0.5"
            >
              {draft.files.map((file, index) => {
                const isImage = isImageFile(file.name, file.mimeType);
                if (isImage && file.uri) {
                  return (
                    <View
                      key={`${file.uri}-${index}`}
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
                        disabled={busy || draft.attempted}
                        onPress={() => void remove(index)}
                        className="absolute right-1 top-1 size-5 items-center justify-center rounded-full bg-black/65"
                      >
                        <Icon as={X} size={11} className="text-white" />
                      </Pressable>
                    </View>
                  );
                }
                return (
                  <View
                    key={`${file.uri}-${index}`}
                    className="flex-row items-center gap-1.5 rounded-full border border-border/80 bg-secondary/50 py-1 pl-2.5 pr-1.5"
                  >
                    <Icon
                      as={Paperclip}
                      size={12}
                      className="text-primary"
                    />
                    <Text
                      className="max-w-36 text-xs font-medium text-foreground"
                      numberOfLines={1}
                    >
                      {file.name}
                    </Text>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Remove ${file.name}`}
                      disabled={busy || draft.attempted}
                      onPress={() => void remove(index)}
                      className="size-5 items-center justify-center rounded-full bg-background"
                    >
                      <Icon as={X} size={11} className="text-muted-foreground" />
                    </Pressable>
                  </View>
                );
              })}
            </ScrollView>
          ) : null}

          {draft.attempted && error ? (
            <Text className="px-1 text-xs text-muted-foreground">
              This send is unconfirmed. Retry keeps the same message identity.
            </Text>
          ) : null}

          <View className="flex-row items-end gap-1.5">
            {members.length > 0 ? (
              <Button
                variant={showMentionTray ? "navy" : "outline"}
                size="icon"
                accessibilityLabel="Mention teammate"
                className="size-10 rounded-full border-border/80"
                disabled={busy || draft.attempted}
                onPress={() => setMentionPickerForced((v) => !v)}
              >
                <Icon
                  as={AtSign}
                  size={16}
                  className={
                    showMentionTray ? "text-white" : "text-muted-foreground"
                  }
                />
              </Button>
            ) : null}

            <Button
              variant="outline"
              size="icon"
              accessibilityLabel="Attach image"
              className="size-10 rounded-full border-border/80"
              disabled={busy || draft.attempted}
              onPress={() => void attachImages()}
            >
              <Icon as={ImagePlus} size={16} className="text-primary" />
            </Button>

            <Button
              variant="outline"
              size="icon"
              accessibilityLabel="Attach file"
              className="size-10 rounded-full border-border/80"
              disabled={busy || draft.attempted}
              onPress={() => void attach()}
            >
              <Icon as={Paperclip} size={16} className="text-muted-foreground" />
            </Button>

            <Input
              accessibilityLabel="Message"
              placeholder={
                parentId ? "Reply in thread..." : "Message or type @ to mention"
              }
              multiline
              editable={!busy && !draft.attempted}
              value={draft.body}
              onFocus={() =>
                requestAnimationFrame(() =>
                  list.current?.scrollToEnd({ animated: true }),
                )
              }
              onSelectionChange={(e) =>
                setCursorPos(e.nativeEvent.selection.end)
              }
              onChangeText={(body) => {
                patch({ body });
                setCursorPos(body.length);
                if (Date.now() - lastTyping.current > 2000) {
                  lastTyping.current = Date.now();
                  getCommunicationClient()?.frame({
                    action: "typing",
                    channel_id: channelId,
                  });
                }
              }}
              className="max-h-28 min-h-10 flex-1 rounded-2xl border-border/80 bg-background px-3.5 py-2 text-sm"
            />

            <Button
              variant="navy"
              size="icon"
              accessibilityLabel={draft.attempted ? "Retry send" : "Send"}
              className="size-10 rounded-full"
              disabled={!canSend}
              onPress={() => void submit()}
            >
              <Icon
                as={draft.attempted ? RotateCcw : SendHorizontal}
                size={16}
                className="text-white"
              />
            </Button>
          </View>
        </View>
      </View>
    </View>
  );
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function ChatMessageBody({
  body,
  mentionNames,
}: {
  body: string;
  mentionNames: string[];
}) {
  if (!body) return null;
  const sortedNames = [...mentionNames]
    .filter(Boolean)
    .sort((a, b) => b.length - a.length);
  const patternParts = [
    "@\\[([^\\]]+)\\]\\([^)]+\\)",
    ...sortedNames.map((n) => `@${escapeRegExp(n)}`),
  ];
  const regex = new RegExp(`(${patternParts.join("|")})`, "g");
  const segments: { text: string; isMention: boolean }[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(body)) !== null) {
    if (match.index > lastIndex) {
      segments.push({
        text: body.slice(lastIndex, match.index),
        isMention: false,
      });
    }
    const token = match[0];
    const label = match[2] ? `@${match[2]}` : token;
    segments.push({ text: label, isMention: true });
    lastIndex = match.index + token.length;
  }
  if (lastIndex < body.length) {
    segments.push({ text: body.slice(lastIndex), isMention: false });
  }

  return (
    <Text className="text-sm leading-5 text-foreground">
      {segments.map((seg, i) => (
        <Text
          key={i}
          className={cn(
            "text-sm leading-5",
            seg.isMention
              ? "font-bold text-primary"
              : "text-foreground",
          )}
        >
          {seg.text}
        </Text>
      ))}
    </Text>
  );
}
