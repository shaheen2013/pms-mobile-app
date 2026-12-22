import * as WebBrowser from "expo-web-browser";
import {
  AlertCircle,
  ArrowDown,
  AtSign,
  CheckCheck,
  Clock,
  CornerUpLeft,
  Heart,
  ImagePlus,
  MessageCircle,
  MoreVertical,
  Paperclip,
  Plus,
  RotateCcw,
  Search,
  SendHorizontal,
  Smile,
  X,
} from "lucide-react-native";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Animated,
  FlatList,
  Image,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  PanResponder,
  Pressable,
  ScrollView,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ApiFeedback, LoadMore } from "@/components/ui/api-feedback";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  CommentAttachmentRow,
  CommentRichText,
  detectActiveMention,
} from "@/components/ui/comment-ui";
import {
  Dialog,
  DialogContent,
  DialogTitle,
} from "@/components/ui/dialog";
import { EmojiPickerTray } from "@/components/ui/emoji-picker-tray";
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
import {
  getApiErrorMessage,
  isRemoteHttpUrl,
  resolveMediaUrl,
} from "@/lib/api/config";
import { useCurrentEmployee } from "@/lib/api/hooks/use-business-units";
import {
  useMessages,
  useSearchChannelMessages,
  useSendMessage,
  useToggleMessageLike,
} from "@/lib/api/hooks/use-communication";
import type { ChannelMember } from "@/lib/api/types/communication";
import {
  isImageFile,
  pickFiles,
  pickImages,
  type UploadFile,
} from "@/lib/api/uploads";
import { parseRichTextBlocks } from "@/lib/rich-text";
import { cn } from "@/lib/utils";
import { getCommunicationClient } from "@/lib/ws/communication-client";
import { useAuthStore } from "@/store/use-auth-store";
import {
  emptyDraft,
  newDraftId,
  useChatStore,
} from "@/store/use-chat-store";

type OptimisticMessage = {
  clientId: string;
  tempId: number;
  baselineMaxServerId: number;
  body: string;
  files: UploadFile[];
  fileIds: number[];
  mentionIds: number[];
  created_at: string;
  status: "sending" | "confirmed" | "failed";
  errorMessage?: string;
};

type TimelineMessage = ApiMessage & {
  _optimistic?: OptimisticMessage;
};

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
  channelName,
  initialUnreadCount = 0,
  parentId,
  members = [],
  presence = {},
  onThread,
  searchOpen = false,
  onCloseSearch,
}: {
  channelId: number;
  channelName?: string;
  initialUnreadCount?: number;
  parentId?: number;
  members?: ChannelMember[];
  presence?: Record<number, string>;
  onThread?: (id: number) => void;
  searchOpen?: boolean;
  onCloseSearch?: () => void;
}) {
  const query = useMessages(channelId, parentId);
  const historyInfinite = useInfiniteScroll(query, { direction: "bottom" });
  const me = useCurrentEmployee();
  const send = useSendMessage(channelId, parentId);
  const like = useToggleMessageLike(channelId, parentId);
  const connected = useChatStore((s) => s.connected);
  const token = useAuthStore((s) => s.accessToken);
  const key = `${channelId}:${parentId ?? "channel"}`;
  const [fallback, setFallback] = useState(emptyDraft);
  const draft = useChatStore((s) => s.drafts[key]) ?? fallback;
  const patch = (input: Partial<typeof draft>) =>
    useChatStore.getState().patchDraft(key, { ...draft, ...input });
  const [error, setError] = useState<unknown>();
  const [optimistic, setOptimistic] = useState<OptimisticMessage[]>([]);
  const [cursorPos, setCursorPos] = useState(0);
  const [mentionDismissedKey, setMentionDismissedKey] = useState<string | null>(
    null,
  );
  const [emojiPickerOpen, setEmojiPickerOpen] = useState(false);
  const [attachMenuOpen, setAttachMenuOpen] = useState(false);
  const [selectedMessageId, setSelectedMessageId] = useState<number | null>(
    null,
  );
  const [menuMessage, setMenuMessage] = useState<TimelineMessage | null>(null);
  const [unreadDividerCount] = useState(() =>
    initialUnreadCount > 0 ? initialUnreadCount : 0,
  );
  const [isScrolledUp, setIsScrolledUp] = useState(false);
  const [showJumpToLatest, setShowJumpToLatest] = useState(false);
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
  const list = useRef<FlatList<TimelineMessage>>(null);
  const controllers = useRef<Set<AbortController>>(new Set());
  const nextTempId = useRef(-1);
  const alive = useRef(true);
  const isNearBottomRef = useRef(true);
  const lastOffsetYRef = useRef(0);
  const pendingScrollToBottomRef = useRef(false);
  const prevKeyboardHeightRef = useRef(0);
  const stableKeysRef = useRef<Map<number, string>>(new Map());

  // Newest-first order: index 0 sits at offset 0 (visual bottom of inverted FlatList).
  const serverRows = useMemo(() => {
    const raw = query.data?.pages.flatMap((page) => page.results) ?? [];
    return [
      ...new Map(
        raw
          .filter((m) =>
            parentId ? m.parent_id === parentId : m.parent_id == null,
          )
          .map((m) => [m.id, m]),
      ).values(),
    ].sort((a, b) => {
      const cmp = b.created_at.localeCompare(a.created_at);
      return cmp !== 0 ? cmp : b.id - a.id;
    });
  }, [query.data, parentId]);

  const maxServerId = useMemo(
    () => serverRows.reduce((max, row) => (row.id > max ? row.id : max), 0),
    [serverRows],
  );

  // Reconcile optimistic messages against serverRows immediately — even while
  // status is still "sending" — using baselineMaxServerId so the real message
  // replaces its optimistic bubble on the exact same frame with zero duplicate
  // bounce and preserves its FlatList key in place.
  const { activeOptimistic, matchedPairs } = useMemo(() => {
    const myId = me.data?.id;
    const claimedServerIds = new Set<number>();
    const pairs: [number, string][] = [];
    const remaining: OptimisticMessage[] = [];

    for (const opt of optimistic) {
      if (opt.status === "failed") {
        remaining.push(opt);
        continue;
      }
      const optText = opt.body.trim();
      const match = serverRows.find((srv) => {
        if (srv.id <= opt.baselineMaxServerId || claimedServerIds.has(srv.id)) {
          return false;
        }
        if (myId != null && srv.sender?.id != null && srv.sender.id !== myId) {
          return false;
        }
        const srvText = messageText(srv.body ?? "").trim();
        if (optText && srvText === optText) return true;
        if (!optText && opt.files.length > 0 && (srv.files?.length ?? 0) > 0) {
          return true;
        }
        return false;
      });
      if (match) {
        claimedServerIds.add(match.id);
        pairs.push([match.id, `opt-${opt.clientId}`]);
      } else {
        remaining.push(opt);
      }
    }

    return { activeOptimistic: remaining, matchedPairs: pairs };
  }, [optimistic, serverRows, me.data?.id]);

  useEffect(() => {
    for (const [serverId, optKey] of matchedPairs) {
      if (!stableKeysRef.current.has(serverId)) {
        stableKeysRef.current.set(serverId, optKey);
      }
    }
  }, [matchedPairs]);

  const rows = useMemo<TimelineMessage[]>(() => {
    if (activeOptimistic.length === 0) return serverRows;
    const sender = me.data
      ? {
          id: me.data.id ?? 0,
          full_name: me.data.full_name ?? "You",
          image: me.data.image ?? null,
        }
      : { id: 0, full_name: "You", image: null };
    const optimisticAsMessages: TimelineMessage[] = activeOptimistic.map(
      (opt) => ({
        id: opt.tempId,
        parent_id: parentId ?? null,
        sender,
        body: opt.body,
        edited: false,
        created_at: opt.created_at,
        files: opt.files.map((file, idx) => ({
          id: opt.tempId * 100 - idx - 1,
          file: file.uri,
          filename: file.name,
        })),
        _optimistic: opt,
      }),
    );
    return [...[...optimisticAsMessages].reverse(), ...serverRows];
  }, [serverRows, activeOptimistic, me.data, parentId]);

  const latest = serverRows[0]?.id;

  const knownMentionNames = useMemo(
    () => members.map((m) => m.name).filter(Boolean),
    [members],
  );

  const activeMention = useMemo(
    () => detectActiveMention(draft.body, cursorPos),
    [draft.body, cursorPos],
  );
  const mentionKey = activeMention
    ? `${activeMention.start}:${activeMention.query}`
    : null;
  const showMentionTray = Boolean(
    members.length > 0 && activeMention && mentionKey !== mentionDismissedKey,
  );

  const mentionSuggestions = useMemo(() => {
    if (!showMentionTray) return [];
    const q = (activeMention?.query ?? "").trim().toLowerCase();
    return members
      .filter((m) => !q || m.name.toLowerCase().includes(q))
      .slice(0, 6);
  }, [showMentionTray, activeMention, members]);

  useEffect(() => {
    alive.current = true;
    const activeControllers = controllers.current;
    return () => {
      alive.current = false;
      activeControllers.forEach((ctrl) => ctrl.abort());
      activeControllers.clear();
    };
  }, []);

  function scrollToLatest(animated = true) {
    lastOffsetYRef.current = 0;
    isNearBottomRef.current = true;
    setIsScrolledUp(false);
    setShowJumpToLatest(false);
    list.current?.scrollToOffset({ offset: 0, animated });
  }

  // Keep offset 0 (bottom) anchored when keyboard opens if user is already near bottom.
  useEffect(() => {
    const opened = prevKeyboardHeightRef.current === 0 && keyboardHeight > 0;
    prevKeyboardHeightRef.current = keyboardHeight;
    if (!opened || !isNearBottomRef.current) return;
    const timer = setTimeout(() => {
      list.current?.scrollToOffset({ offset: 0, animated: true });
    }, 60);
    return () => clearTimeout(timer);
  }, [keyboardHeight]);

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
    setMentionDismissedKey(null);
  }

  function insertEmoji(emoji: string) {
    const safePos = Math.max(0, Math.min(cursorPos, draft.body.length));
    const nextBody =
      draft.body.slice(0, safePos) + emoji + draft.body.slice(safePos);
    patch({ body: nextBody });
    setCursorPos(safePos + emoji.length);
  }

  async function attach() {
    try {
      setAttachMenuOpen(false);
      const files = await pickFiles();
      if (alive.current && files.length)
        patch({ files: [...draft.files, ...files] });
    } catch (err) {
      setError(err);
    }
  }

  async function attachImages() {
    try {
      setAttachMenuOpen(false);
      const images = await pickImages();
      if (alive.current && images.length)
        patch({ files: [...draft.files, ...images] });
    } catch (err) {
      setError(err);
    }
  }

  async function deliverOptimistic(item: OptimisticMessage) {
    const ctrl = new AbortController();
    controllers.current.add(ctrl);
    try {
      let ids = [...item.fileIds];
      for (const file of item.files.slice(ids.length)) {
        const uploadedId = await uploadChannelFile(
          channelId,
          file,
          ctrl.signal,
        );
        ids = [...ids, uploadedId];
        if (alive.current) {
          const nextIds = ids;
          setOptimistic((old) =>
            old.map((entry) =>
              entry.clientId === item.clientId
                ? { ...entry, fileIds: nextIds }
                : entry,
            ),
          );
        }
      }
      await send.mutateAsync({
        clientId: item.clientId,
        body: item.body,
        fileIds: ids,
        mentionIds: item.mentionIds,
      });
      if (alive.current) {
        setOptimistic((old) =>
          old.map((entry) =>
            entry.clientId === item.clientId
              ? { ...entry, status: "confirmed", errorMessage: undefined }
              : entry,
          ),
        );
      }
    } catch (err) {
      if (alive.current) {
        const message = getApiErrorMessage(err, "Failed to send message.");
        setOptimistic((old) =>
          old.map((entry) =>
            entry.clientId === item.clientId
              ? { ...entry, status: "failed", errorMessage: message }
              : entry,
          ),
        );
      }
    } finally {
      controllers.current.delete(ctrl);
    }
  }

  function submit() {
    const trimmedBody = draft.body.trim();
    const filesSnapshot = [...draft.files];
    const fileIdsSnapshot = [...draft.fileIds];
    if (!trimmedBody && filesSnapshot.length === 0) return;

    setError(undefined);
    setMentionDismissedKey(null);
    setSelectedMessageId(null);

    const mentionIds = members
      .filter((m) => trimmedBody.includes(`@${m.name}`))
      .map((m) => m.id);
    const optimisticItem: OptimisticMessage = {
      clientId: draft.clientId || newDraftId(),
      tempId: nextTempId.current--,
      baselineMaxServerId: maxServerId,
      body: trimmedBody,
      files: filesSnapshot,
      fileIds: fileIdsSnapshot,
      mentionIds,
      created_at: new Date().toISOString(),
      status: "sending",
    };

    // Clear the composer synchronously while keeping TextInput editable so
    // the keyboard stays open and the user can immediately type the next message.
    useChatStore.getState().clearDraft(key);
    setFallback(emptyDraft());
    setCursorPos(0);

    isNearBottomRef.current = true;
    lastOffsetYRef.current = 0;
    pendingScrollToBottomRef.current = true;
    setIsScrolledUp(false);
    setShowJumpToLatest(false);
    setOptimistic([...activeOptimistic, optimisticItem]);
    requestAnimationFrame(() =>
      list.current?.scrollToOffset({ offset: 0, animated: true }),
    );
    void deliverOptimistic(optimisticItem);
  }

  function retryOptimistic(clientId: string) {
    const target = optimistic.find((entry) => entry.clientId === clientId);
    if (!target) return;
    const retried: OptimisticMessage = {
      ...target,
      status: "sending",
      errorMessage: undefined,
    };
    setOptimistic((old) =>
      old.map((entry) => (entry.clientId === clientId ? retried : entry)),
    );
    void deliverOptimistic(retried);
  }

  function dismissOptimistic(clientId: string) {
    const target = optimistic.find((entry) => entry.clientId === clientId);
    if (target?.fileIds.length) {
      void deleteChannelFiles(channelId, target.fileIds).catch(() => undefined);
    }
    setOptimistic((old) => old.filter((entry) => entry.clientId !== clientId));
  }

  function handleListScroll(event: NativeSyntheticEvent<NativeScrollEvent>) {
    // In an inverted FlatList, offset.y === 0 is the visual bottom (latest message)
    // and increases as the user scrolls visually up toward older history.
    const offsetY = event.nativeEvent.contentOffset.y;
    lastOffsetYRef.current = offsetY;
    isNearBottomRef.current = offsetY < 140;
    setIsScrolledUp(offsetY > 120);
    setShowJumpToLatest(offsetY > 240);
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
    connected && (draft.body.trim().length > 0 || draft.files.length > 0);
  const unreadBoundaryIndex =
    unreadDividerCount > 0 && rows.length > 0
      ? Math.min(unreadDividerCount, rows.length) - 1
      : -1;

  return (
    <View className="flex-1 bg-background">
      {searchOpen ? (
        <View className="gap-2 border-b border-border/70 bg-card px-4 py-2.5">
          <View className="flex-row items-center gap-2 rounded-2xl border border-border/80 bg-background px-3">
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

      {rows.length === 0 ? (
        <View className="flex-1 justify-center px-4">
          <ApiFeedback
            error={query.error}
            loading={query.isLoading}
            skeletonVariant="compact"
            empty={
              !query.isLoading && !query.isError
                ? "Start the conversation."
                : undefined
            }
            onRetry={() => void query.refetch()}
          />
        </View>
      ) : (
        <View className="relative flex-1">
          <FlatList<TimelineMessage>
            testID="chat-timeline-list"
            ref={list}
            inverted
            data={rows}
            keyExtractor={(row) => {
              if (row._optimistic) return `opt-${row._optimistic.clientId}`;
              const matchedPair = matchedPairs.find(
                ([srvId]) => srvId === row.id,
              );
              if (matchedPair) return matchedPair[1];
              return stableKeysRef.current.get(row.id) ?? String(row.id);
            }}
            contentContainerClassName="gap-1.5 px-4 py-3"
            keyboardShouldPersistTaps="always"
            showsVerticalScrollIndicator={false}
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
            onScrollToIndexFailed={() => undefined}
            {...historyInfinite.flatListProps}
            onScroll={handleListScroll}
            scrollEventThrottle={32}
            ListFooterComponent={
              <View className="gap-2 pb-1">
                <LoadMore {...query} />
                <ApiFeedback
                  error={query.error}
                  onRetry={() => void query.refetch()}
                />
              </View>
            }
            renderItem={({ item, index }) => {
              // In newest-first inverted order, index + 1 is chronologically older (visually above).
              const older = index < rows.length - 1 ? rows[index + 1] : null;
              const currentDay = dayDividerLabel(item.created_at);
              const olderDay = older ? dayDividerLabel(older.created_at) : "";
              const showDayDivider = Boolean(
                currentDay && currentDay !== olderDay,
              );
              const showUnreadDivider = index === unreadBoundaryIndex;
              const sameAuthor =
                !showDayDivider &&
                !showUnreadDivider &&
                older !== null &&
                older.sender?.id != null &&
                older.sender.id === item.sender?.id &&
                Math.abs(
                  Date.parse(item.created_at) - Date.parse(older.created_at),
                ) < 300_000;

              const optMeta = item._optimistic;
              const isOwn =
                Boolean(optMeta) ||
                (me.data?.id != null && item.sender?.id === me.data.id);
              const senderName = item.sender?.full_name ?? "Member";
              const senderAvatar = resolveMediaUrl(item.sender?.image);
              const timeLabel = new Date(item.created_at).toLocaleTimeString(
                [],
                {
                  hour: "numeric",
                  minute: "2-digit",
                },
              );
              const isRichBlockBody = Boolean(parseRichTextBlocks(item.body));
              const hasFiles = Boolean(item.files && item.files.length > 0);
              const likeCount = item.liked_by?.length ?? 0;
              const isSelected = selectedMessageId === item.id;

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

                  {showUnreadDivider ? (
                    <View className="my-1.5 flex-row items-center gap-2.5">
                      <View className="h-px flex-1 bg-warning/40" />
                      <View className="rounded-full bg-pastel-warning px-2.5 py-0.5">
                        <Text className="text-micro font-bold text-warning">
                          {unreadDividerCount} new{" "}
                          {unreadDividerCount === 1 ? "message" : "messages"}
                        </Text>
                      </View>
                      <View className="h-px flex-1 bg-warning/40" />
                    </View>
                  ) : null}

                  {isOwn ? (
                    <View
                      accessibilityLabel="Your message"
                      className={cn(
                        "items-end",
                        sameAuthor ? "mt-0.5" : "mt-2",
                      )}
                    >
                      <Pressable
                        onPress={() => {
                          if (!optMeta && !item.is_deleted) {
                            setSelectedMessageId((prev) =>
                              prev === item.id ? null : item.id,
                            );
                          }
                        }}
                        onLongPress={() => {
                          if (!optMeta && !item.is_deleted) {
                            setSelectedMessageId(item.id);
                          }
                        }}
                        className={cn(
                          "max-w-[82%] rounded-2xl px-3.5 py-2.5",
                          optMeta?.status === "failed"
                            ? "border border-destructive/40 bg-destructive/10"
                            : "bg-brand-navy",
                          optMeta?.status === "sending" && "opacity-80",
                        )}
                      >
                        {item.is_deleted ? (
                          <Text className="text-xs italic text-white/70">
                            Message deleted
                          </Text>
                        ) : isRichBlockBody ? (
                          <CommentRichText
                            raw={item.body}
                            hasAttachments={hasFiles}
                            compactImages
                            textClassName={
                              optMeta?.status === "failed"
                                ? "text-foreground"
                                : "text-white"
                            }
                          />
                        ) : (
                          <ChatMessageBody
                            body={messageText(item.body)}
                            mentionNames={knownMentionNames}
                            own={optMeta?.status !== "failed"}
                          />
                        )}

                        {!item.is_deleted && hasFiles ? (
                          <View className="mt-2 gap-2">
                            {item.files!.map((file) => {
                              const resolved =
                                resolveChannelFileUrl(file.file) ?? file.file;
                              return (
                                <CommentAttachmentRow
                                  key={file.id}
                                  file={resolved}
                                  compact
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
                      </Pressable>

                      {/* Own bubble footer: Sending / Failed / Read + Reactions */}
                      {optMeta ? (
                        <View className="mt-1 flex-row flex-wrap items-center justify-end gap-2">
                          {optMeta.status === "sending" ? (
                            <View className="flex-row items-center gap-1">
                              <Icon
                                as={Clock}
                                size={11}
                                className="text-muted-foreground"
                              />
                              <Text className="text-micro font-medium text-muted-foreground">
                                Sending...
                              </Text>
                            </View>
                          ) : optMeta.status === "failed" ? (
                            <>
                              <View className="flex-row items-center gap-1">
                                <Icon
                                  as={AlertCircle}
                                  size={12}
                                  className="text-destructive"
                                />
                                <Text className="text-micro font-medium text-destructive">
                                  {optMeta.errorMessage || "Failed to send"}
                                </Text>
                              </View>
                              <Pressable
                                accessibilityRole="button"
                                accessibilityLabel={`Retry message ${optMeta.clientId}`}
                                onPress={() => retryOptimistic(optMeta.clientId)}
                                className="flex-row items-center gap-1 rounded-full border border-primary/35 bg-pastel-info px-2.5 py-0.5"
                              >
                                <Icon
                                  as={RotateCcw}
                                  size={11}
                                  className="text-primary"
                                />
                                <Text className="text-micro font-semibold text-primary">
                                  Retry
                                </Text>
                              </Pressable>
                              <Pressable
                                accessibilityRole="button"
                                accessibilityLabel={`Dismiss failed message ${optMeta.clientId}`}
                                onPress={() =>
                                  dismissOptimistic(optMeta.clientId)
                                }
                                className="flex-row items-center gap-1 rounded-full border border-border/70 bg-background px-2 py-0.5"
                              >
                                <Icon
                                  as={X}
                                  size={11}
                                  className="text-muted-foreground"
                                />
                                <Text className="text-micro font-medium text-muted-foreground">
                                  Remove
                                </Text>
                              </Pressable>
                            </>
                          ) : null}
                        </View>
                      ) : (
                        <View className="mt-1 flex-row items-center justify-end gap-2">
                          {likeCount > 0 ? (
                            <Pressable
                              accessibilityRole="button"
                              disabled={!connected}
                              onPress={() => like.mutate(item)}
                              className="flex-row items-center gap-1 rounded-full border border-pastel-info-border bg-pastel-info px-2 py-0.5"
                            >
                              <Icon
                                as={Heart}
                                size={11}
                                className="text-primary"
                              />
                              <Text className="text-micro font-bold text-primary">
                                {likeCount}
                              </Text>
                            </Pressable>
                          ) : null}

                          {item.total_replies ? (
                            <Pressable
                              accessibilityRole="button"
                              onPress={() => onThread?.(item.id)}
                              className="flex-row items-center gap-1 rounded-full bg-secondary px-2 py-0.5"
                            >
                              <Icon
                                as={MessageCircle}
                                size={11}
                                className="text-primary"
                              />
                              <Text className="text-micro font-semibold text-primary">
                                {item.total_replies}
                              </Text>
                            </Pressable>
                          ) : null}

                          <View className="flex-row items-center gap-1">
                            <Icon
                              as={CheckCheck}
                              size={12}
                              className="text-primary"
                            />
                            <Text className="text-micro font-semibold text-primary">
                              Read · {timeLabel}
                            </Text>
                          </View>
                        </View>
                      )}

                      {isSelected && !optMeta && !item.is_deleted ? (
                        <MessageActionBar
                          item={item}
                          connected={connected}
                          onLike={() => {
                            like.mutate(item);
                            setSelectedMessageId(null);
                          }}
                          onEmoji={() => {
                            setSelectedMessageId(null);
                            setEmojiPickerOpen(true);
                          }}
                          onReply={
                            onThread
                              ? () => {
                                  setSelectedMessageId(null);
                                  onThread(item.id);
                                }
                              : undefined
                          }
                          onMore={() => {
                            setSelectedMessageId(null);
                            setMenuMessage(item);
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
                            {senderName}
                          </Text>
                          <Text className="text-micro text-muted-foreground">
                            {timeLabel}
                            {item.edited ? " · edited" : ""}
                          </Text>
                        </View>
                      ) : null}

                      <View className="flex-row items-start gap-2">
                        {sameAuthor ? (
                          <View className="w-8" />
                        ) : (
                          <Avatar alt={senderName} className="mt-0.5 size-8">
                            {senderAvatar ? (
                              <AvatarImage source={{ uri: senderAvatar }} />
                            ) : null}
                            <AvatarFallback className="bg-pastel-info">
                              <Text className="text-micro font-bold text-primary">
                                {initialsOf(senderName)}
                              </Text>
                            </AvatarFallback>
                          </Avatar>
                        )}

                        <View className="min-w-0 flex-1 items-start gap-1">
                          <Pressable
                            onPress={() => {
                              if (!item.is_deleted) {
                                setSelectedMessageId((prev) =>
                                  prev === item.id ? null : item.id,
                                );
                              }
                            }}
                            onLongPress={() => {
                              if (!item.is_deleted) {
                                setSelectedMessageId(item.id);
                              }
                            }}
                            className={cn(
                              "max-w-[92%] rounded-2xl bg-secondary px-3.5 py-2.5 active:opacity-90",
                              hasFiles && "w-full max-w-[92%]",
                            )}
                          >
                            {!item.is_deleted && hasFiles ? (
                              <View className="mb-2 gap-2">
                                {item.files!.map((file) => {
                                  const resolved =
                                    resolveChannelFileUrl(file.file) ??
                                    file.file;
                                  return (
                                    <CommentAttachmentRow
                                      key={file.id}
                                      file={resolved}
                                      compact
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

                            {item.is_deleted ? (
                              <Text className="text-xs italic text-muted-foreground">
                                Message deleted
                              </Text>
                            ) : isRichBlockBody ? (
                              <CommentRichText
                                raw={item.body}
                                hasAttachments={hasFiles}
                                compactImages
                              />
                            ) : (
                              <ChatMessageBody
                                body={messageText(item.body)}
                                mentionNames={knownMentionNames}
                              />
                            )}
                          </Pressable>

                          {likeCount > 0 || (item.total_replies ?? 0) > 0 ? (
                            <View className="flex-row items-center gap-1.5">
                              {likeCount > 0 ? (
                                <Pressable
                                  accessibilityRole="button"
                                  disabled={!connected}
                                  onPress={() => like.mutate(item)}
                                  className={cn(
                                    "flex-row items-center gap-1 rounded-full border px-2 py-0.5",
                                    item.liked_by_me
                                      ? "border-pastel-info-border bg-pastel-info"
                                      : "border-border/70 bg-card",
                                  )}
                                >
                                  <Icon
                                    as={Heart}
                                    size={11}
                                    className="text-primary"
                                  />
                                  <Text className="text-micro font-bold text-primary">
                                    {likeCount}
                                  </Text>
                                </Pressable>
                              ) : null}

                              {item.total_replies && onThread ? (
                                <Pressable
                                  accessibilityRole="button"
                                  onPress={() => onThread(item.id)}
                                  className="flex-row items-center gap-1 rounded-full border border-border/70 bg-card px-2 py-0.5"
                                >
                                  <Icon
                                    as={MessageCircle}
                                    size={11}
                                    className="text-primary"
                                  />
                                  <Text className="text-micro font-semibold text-primary">
                                    {item.total_replies}{" "}
                                    {item.total_replies === 1
                                      ? "reply"
                                      : "replies"}
                                  </Text>
                                </Pressable>
                              ) : null}
                            </View>
                          ) : null}

                          {isSelected && !item.is_deleted ? (
                            <MessageActionBar
                              item={item}
                              connected={connected}
                              onLike={() => {
                                like.mutate(item);
                                setSelectedMessageId(null);
                              }}
                              onEmoji={() => {
                                setSelectedMessageId(null);
                                setEmojiPickerOpen(true);
                              }}
                              onReply={
                                onThread
                                  ? () => {
                                      setSelectedMessageId(null);
                                      onThread(item.id);
                                    }
                                  : undefined
                              }
                              onMore={() => {
                                setSelectedMessageId(null);
                                setMenuMessage(item);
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

          {showJumpToLatest ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Jump to latest messages"
              onPress={() => scrollToLatest(true)}
              className="absolute bottom-3 right-4 flex-row items-center gap-1 rounded-full border border-border/80 bg-card px-3 py-1.5 shadow-md shadow-black/10 active:bg-secondary"
            >
              <Icon as={ArrowDown} size={14} className="text-primary" />
              <Text className="text-xs font-semibold text-foreground">
                Latest
              </Text>
            </Pressable>
          ) : null}
        </View>
      )}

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
              onPress={() => setMentionDismissedKey(mentionKey)}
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
                    <Text className="text-micro font-bold text-primary">@</Text>
                  </View>
                </Pressable>
              );
            })
          )}
        </View>
      ) : emojiPickerOpen ? (
        <EmojiPickerTray
          onSelect={insertEmoji}
          onClose={() => setEmojiPickerOpen(false)}
        />
      ) : null}

      {/* Quick attachment tray when + is tapped */}
      {attachMenuOpen ? (
        <View className="mx-3 mb-2 flex-row items-center gap-2 rounded-2xl border border-border/80 bg-card p-2 shadow-sm">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Attach image"
            onPress={() => void attachImages()}
            className="flex-1 flex-row items-center justify-center gap-2 rounded-xl bg-pastel-info py-2.5 active:opacity-80"
          >
            <Icon as={ImagePlus} size={16} className="text-primary" />
            <Text className="text-xs font-semibold text-primary">Photo</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Attach document"
            onPress={() => void attach()}
            className="flex-1 flex-row items-center justify-center gap-2 rounded-xl bg-secondary py-2.5 active:opacity-80"
          >
            <Icon as={Paperclip} size={16} className="text-foreground" />
            <Text className="text-xs font-semibold text-foreground">File</Text>
          </Pressable>
        </View>
      ) : null}

      {/* Modern SafeArea bottom composer */}
      <View
        className="border-t border-border/60 bg-background px-3 pt-2"
        style={{
          paddingBottom:
            keyboardHeight > 0 ? 8 : Math.max(insets.bottom, 10) + 6,
        }}
      >
        <View className="gap-2">
          {!connected || typingNames.length > 0 ? (
            <View className="flex-row items-center gap-1.5 px-1">
              {!connected ? (
                <View className="size-2 rounded-full bg-warning" />
              ) : null}
              <Text className="text-caption text-muted-foreground">
                {!connected
                  ? "Reconnecting..."
                  : typingNames.length === 1
                    ? `${typingNames[0]} is typing...`
                    : `${typingNames.join(", ")} are typing...`}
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
                      onPress={() => void remove(index)}
                      className="size-5 items-center justify-center rounded-full bg-background"
                    >
                      <Icon
                        as={X}
                        size={11}
                        className="text-muted-foreground"
                      />
                    </Pressable>
                  </View>
                );
              })}
            </ScrollView>
          ) : null}

          <View className="flex-row items-end gap-2">
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Open attachments"
              accessibilityState={{ expanded: attachMenuOpen }}
              onPress={() => {
                setEmojiPickerOpen(false);
                setAttachMenuOpen((prev) => !prev);
              }}
              className={cn(
                "mb-0.5 size-10 items-center justify-center rounded-full",
                attachMenuOpen ? "bg-brand-navy" : "bg-secondary active:bg-secondary/75",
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
                accessibilityLabel="Message"
                placeholder={
                  parentId
                    ? "Reply in thread..."
                    : channelName
                      ? `Message #${channelName}`
                      : "Message or @mention..."
                }
                multiline
                blurOnSubmit={false}
                value={draft.body}
                onFocus={() =>
                  requestAnimationFrame(() =>
                    list.current?.scrollToOffset({ offset: 0, animated: true }),
                  )
                }
                onSelectionChange={(e) =>
                  setCursorPos(e.nativeEvent.selection.end)
                }
                onChangeText={(body) => {
                  setMentionDismissedKey(null);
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
                className="max-h-28 min-h-9 flex-1 border-0 bg-transparent px-1.5 py-1.5 text-sm shadow-none"
              />

              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Attach file"
                onPress={() => void attach()}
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
              accessibilityLabel="Send"
              accessibilityState={{ disabled: !canSend }}
              disabled={!canSend}
              onPress={submit}
              className={cn(
                "mb-0.5 size-10 items-center justify-center rounded-full",
                canSend
                  ? "bg-brand-navy active:opacity-90"
                  : "bg-pastel-info",
              )}
            >
              <Icon
                as={SendHorizontal}
                size={16}
                className={canSend ? "text-white" : "text-primary/50"}
              />
            </Pressable>
          </View>
        </View>
      </View>

      {/* Message More Actions Sheet */}
      <Dialog
        open={!!menuMessage}
        onOpenChange={(open) => !open && setMenuMessage(null)}
      >
        {menuMessage ? (
          <DialogContent variant="sheet" className="gap-3 px-5 pt-3">
            <View className="mx-auto h-1 w-10 rounded-full bg-border" />
            <DialogTitle className="pr-10 text-base font-bold">
              Message actions
            </DialogTitle>
            <View className="divide-y divide-border/50 rounded-2xl border border-border/80 bg-card">
              <Pressable
                accessibilityRole="button"
                disabled={!connected}
                onPress={() => {
                  const m = menuMessage;
                  setMenuMessage(null);
                  like.mutate(m);
                }}
                className="flex-row items-center gap-3 px-4 py-3.5 active:bg-secondary/50"
              >
                <Icon as={Heart} size={17} className="text-primary" />
                <Text className="text-sm font-semibold text-foreground">
                  {menuMessage.liked_by_me ? "Remove reaction" : "React with heart"}
                </Text>
              </Pressable>
              {onThread ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    const id = menuMessage.id;
                    setMenuMessage(null);
                    onThread(id);
                  }}
                  className="flex-row items-center gap-3 px-4 py-3.5 active:bg-secondary/50"
                >
                  <Icon as={CornerUpLeft} size={17} className="text-foreground" />
                  <Text className="text-sm font-semibold text-foreground">
                    Reply in thread
                  </Text>
                </Pressable>
              ) : null}
            </View>
          </DialogContent>
        ) : null}
      </Dialog>
    </View>
  );
}

function MessageActionBar({
  item,
  connected,
  onLike,
  onEmoji,
  onReply,
  onMore,
}: {
  item: TimelineMessage;
  connected: boolean;
  onLike: () => void;
  onEmoji: () => void;
  onReply?: () => void;
  onMore: () => void;
}) {
  return (
    <View className="mt-1 flex-row items-center gap-1 rounded-full border border-border/80 bg-card px-2 py-1 shadow-md shadow-black/10">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={
          item.liked_by_me
            ? `Unlike message ${item.id}`
            : `Like message ${item.id}`
        }
        accessibilityState={{ selected: Boolean(item.liked_by_me) }}
        disabled={!connected}
        onPress={onLike}
        className={cn(
          "size-7 items-center justify-center rounded-full",
          item.liked_by_me ? "bg-pastel-info" : "active:bg-secondary",
        )}
      >
        <Icon
          as={Heart}
          size={14}
          className={item.liked_by_me ? "text-destructive" : "text-destructive/80"}
          fill={item.liked_by_me ? "#DC2626" : "none"}
        />
      </Pressable>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel="React with emoji"
        onPress={onEmoji}
        className="size-7 items-center justify-center rounded-full active:bg-secondary"
      >
        <Icon as={Smile} size={14} className="text-muted-foreground" />
      </Pressable>

      {onReply ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Reply to message ${item.id}`}
          onPress={onReply}
          className="flex-row items-center gap-1 rounded-full px-2 py-1 active:bg-secondary"
        >
          <Icon as={CornerUpLeft} size={13} className="text-foreground" />
          <Text className="text-xs font-semibold text-foreground">Reply</Text>
        </Pressable>
      ) : null}

      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Message actions"
        onPress={onMore}
        className="size-7 items-center justify-center rounded-full active:bg-secondary"
      >
        <Icon as={MoreVertical} size={14} className="text-muted-foreground" />
      </Pressable>
    </View>
  );
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function ChatMessageBody({
  body,
  mentionNames,
  own = false,
}: {
  body: string;
  mentionNames: string[];
  own?: boolean;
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
    <Text
      className={cn(
        "text-sm leading-5",
        own ? "text-white" : "text-foreground",
      )}
    >
      {segments.map((seg, i) => (
        <Text
          key={i}
          className={cn(
            "text-sm leading-5",
            seg.isMention
              ? own
                ? "font-bold text-blue-200"
                : "font-bold text-primary"
              : own
                ? "text-white"
                : "text-foreground",
          )}
        >
          {seg.text}
        </Text>
      ))}
    </Text>
  );
}
