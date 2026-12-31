import * as WebBrowser from "expo-web-browser";
import {
  ArrowLeft,
  ArrowUp,
  AtSign,
  Check,
  ChevronRight,
  CornerDownRight,
  Image as ImageIcon,
  Lock,
  MessageSquare,
  MoreHorizontal,
  Paperclip,
  PencilLine,
  Trash2,
  X,
} from "lucide-react-native";
import {
  type ComponentRef,
  type ReactNode,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  Pressable,
  RefreshControl,
  ScrollView,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useKeyboardScroll } from "@/components/layout/keyboard-safe-view";
import { ApiFeedback, LoadMore } from "@/components/ui/api-feedback";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  buildCommentInput,
  buildEditedCommentInput,
  CommentAttachmentRow,
  CommentReactionBar,
  CommentRichText,
  formatCommentBody,
} from "@/components/ui/comment-ui";
import { ConfirmAlertDialog } from "@/components/ui/confirm-action";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { Text } from "@/components/ui/text";
import {
  ScrollLoadMoreProvider,
  useInfiniteScroll,
  useScrollLoadMoreContainer,
} from "@/hooks/use-infinite-scroll";
import { useKeyboardHeight } from "@/hooks/use-keyboard-height";
import { isRemoteHttpUrl, resolveMediaUrl } from "@/lib/api/config";
import {
  useBoardTaskComments,
  useCreateBoardTaskComment,
  useDeleteBoardTaskComment,
  useToggleBoardTaskCommentReaction,
} from "@/lib/api/hooks/use-boards-blockers";
import { useCurrentEmployee } from "@/lib/api/hooks/use-business-units";
import type {
  BoardCommentReactionGroup,
  SprintTaskComment,
} from "@/lib/api/types";
import { pickFiles, pickImages, type UploadFile } from "@/lib/api/uploads";
import {
  extractRichTextMedia,
  type RichMediaBlockItem,
} from "@/lib/rich-text";
import { cn } from "@/lib/utils";
import { useBoardCommentAction, useBoardMentionableUsers } from "./queries";

type CommentFilter = "all" | "mine";

type ComposerContext =
  | null
  | { kind: "reply"; parentId: number; authorName: string }
  | { kind: "edit"; commentId: number; existingAttachmentCount: number };

function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function compactTimeAgo(createdAt?: string | null): string {
  if (!createdAt) return "";
  const ms = Date.parse(createdAt);
  if (!Number.isFinite(ms)) return "";
  const diffMin = Math.floor((Date.now() - ms) / 60_000);
  if (diffMin < 1) return "Just now";
  if (diffMin === 1) return "1 minute ago";
  if (diffMin < 60) return `${diffMin} minutes ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr === 1) return "1 hour ago";
  if (diffHr < 24) return `${diffHr} hours ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay === 1) return "1 day ago";
  if (diffDay < 7) return `${diffDay} days ago`;
  return new Date(ms).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });
}

function ComposerInsetContainer({
  children,
  closedBottomPadding,
}: {
  children: ReactNode;
  closedBottomPadding: number;
}) {
  const keyboardOpen = useKeyboardHeight() > 0;
  return (
    <View
      style={{
        flexShrink: 0,
        paddingBottom: keyboardOpen ? 8 : closedBottomPadding,
      }}
      className="w-full bg-background px-3.5 pt-2"
    >
      {children}
    </View>
  );
}


export function BoardTaskComments({
  unitId,
  boardId,
  columnId,
  taskId,
  canEdit,
  canManage,
}: {
  unitId: number;
  boardId: number;
  columnId: number;
  taskId: number;
  canEdit: boolean;
  canManage: boolean;
}) {
  const insets = useSafeAreaInsets();
  const keyboardScroll = useKeyboardScroll();

  const query = useBoardTaskComments(unitId, boardId, columnId, taskId);
  const scrollContainer = useScrollLoadMoreContainer();
  const commentsInfinite = useInfiniteScroll(query, { enabled: true });

  const people = useBoardMentionableUsers(unitId, boardId, columnId, taskId);
  const me = useCurrentEmployee();
  const remove = useDeleteBoardTaskComment(unitId, boardId, columnId, taskId);
  const extra = useBoardCommentAction(unitId, boardId, columnId, taskId);
  const react = useToggleBoardTaskCommentReaction(unitId, boardId, taskId);
  const create = useCreateBoardTaskComment(unitId, boardId, columnId, taskId);

  const [filter, setFilter] = useState<CommentFilter>("all");
  const [activeThreadId, setActiveThreadId] = useState<number | null>(null);

  // 3-dot action sheet target
  const [menuTarget, setMenuTarget] = useState<{
    comment: SprintTaskComment;
    own: boolean;
    attachmentCount: number;
  } | null>(null);

  // Unified floating bottom composer state
  const inputRef = useRef<ComponentRef<typeof Input> & { focus?: () => void }>(
    null,
  );
  const [context, setContext] = useState<ComposerContext>(null);
  const [body, setBody] = useState("");
  const [files, setFiles] = useState<UploadFile[]>([]);
  const [preservedMedia, setPreservedMedia] = useState<RichMediaBlockItem[]>(
    [],
  );
  const [mentionTrayOpen, setMentionTrayOpen] = useState(false);
  const [error, setError] = useState<unknown>();

  const [pendingDeleteCommentId, setPendingDeleteCommentId] = useState<
    number | null
  >(null);
  const [pendingDeleteAttachment, setPendingDeleteAttachment] = useState<{
    commentId: number;
    attachmentId: number;
  } | null>(null);

  const rows = useMemo(
    () =>
      (query.data?.pages.flatMap((page) => page.results) ?? []).filter(
        (comment, index, all) =>
          all.findIndex((other) => other.id === comment.id) === index,
      ),
    [query.data],
  );

  const activeThreadComment = useMemo(
    () =>
      activeThreadId !== null
        ? (rows.find((row) => row.id === activeThreadId) ?? null)
        : null,
    [rows, activeThreadId],
  );

  const isOwnComment = (comment: SprintTaskComment) =>
    Boolean(
      me.data?.email &&
        comment.author_detail?.email?.toLowerCase() ===
          me.data.email.toLowerCase(),
    );

  const myCommentCount = useMemo(
    () => rows.filter(isOwnComment).length,
    [rows, me.data?.email],
  );

  const visibleRows = useMemo(() => {
    if (filter === "mine") {
      return rows.filter(isOwnComment);
    }
    return rows;
  }, [rows, filter, me.data?.email]);

  const mentionOptions = useMemo(
    () =>
      people.data?.map((person) => ({
        id: person.id,
        label: person.full_name ?? person.name ?? "Member",
        image: person.image,
        email: person.email,
      })) ?? [],
    [people.data],
  );

  const activeMentionFilter = useMemo(() => {
    const match = /(?:^|\s)@([a-zA-Z0-9._-]*)$/.exec(body);
    return match ? match[1].toLowerCase() : null;
  }, [body]);

  const filteredMentions = useMemo(() => {
    if (activeMentionFilter === null && !mentionTrayOpen) return [];
    const q = activeMentionFilter ?? "";
    return mentionOptions.filter(
      (opt) =>
        opt.label.toLowerCase().includes(q) ||
        (opt.email ?? "").toLowerCase().includes(q),
    );
  }, [activeMentionFilter, mentionTrayOpen, mentionOptions]);

  function focusInputSoon() {
    setTimeout(() => {
      inputRef.current?.focus?.();
    }, 70);
  }

  function resetComposer() {
    setContext(null);
    setBody("");
    setFiles([]);
    setPreservedMedia([]);
    setMentionTrayOpen(false);
    setError(undefined);
  }

  function openThread(parentComment: SprintTaskComment, autoFocusReply = false) {
    const firstName =
      (parentComment.author_detail?.name ?? "Member")
        .trim()
        .split(/\s+/)[0] || "Member";
    setActiveThreadId(parentComment.id);
    setContext(
      autoFocusReply
        ? {
            kind: "reply",
            parentId: parentComment.id,
            authorName: firstName,
          }
        : null,
    );
    setBody("");
    setFiles([]);
    setPreservedMedia([]);
    setMentionTrayOpen(false);
    setError(undefined);
    if (autoFocusReply) {
      focusInputSoon();
    }
  }

  function closeThread() {
    setActiveThreadId(null);
    resetComposer();
  }

  function startEdit(row: SprintTaskComment, attachmentCount: number) {
    if (context?.kind === "edit" && context.commentId === row.id) {
      resetComposer();
      return;
    }
    setContext({
      kind: "edit",
      commentId: row.id,
      existingAttachmentCount: attachmentCount,
    });
    setBody(formatCommentBody(row.body));
    setFiles([]);
    setPreservedMedia(extractRichTextMedia(row.body));
    setMentionTrayOpen(false);
    setError(undefined);
    focusInputSoon();
  }

  function insertMention(label: string) {
    const clean = label.trim();
    if (!clean) return;
    if (activeMentionFilter !== null) {
      setBody((prev) =>
        prev.replace(/(?:^|\s)@[a-zA-Z0-9._-]*$/, (m) =>
          (m.startsWith(" ") ? " " : "") + `@${clean} `,
        ),
      );
    } else {
      setBody((prev) =>
        prev && !prev.endsWith(" ") ? `${prev} @${clean} ` : `${prev}@${clean} `,
      );
    }
    setMentionTrayOpen(false);
    focusInputSoon();
  }

  const effectiveReplyParentId =
    context?.kind === "reply"
      ? context.parentId
      : activeThreadComment
        ? activeThreadComment.id
        : undefined;

  async function handleComposerSubmit() {
    if (context?.kind === "edit") {
      if (
        !body.trim() &&
        !files.length &&
        !preservedMedia.length &&
        context.existingAttachmentCount === 0
      ) {
        setError(new Error("Write a comment or attach a file."));
        return;
      }
      setError(undefined);
      try {
        await extra.mutateAsync({
          kind: "edit",
          commentId: context.commentId,
          input: buildEditedCommentInput(
            body,
            files,
            preservedMedia,
            mentionOptions,
          ),
        });
        resetComposer();
      } catch (err) {
        setError(err);
      }
      return;
    }

    if (!body.trim() && !files.length) {
      setError(
        new Error(
          effectiveReplyParentId
            ? "Write a reply or attach a file."
            : "Write a comment or attach a file.",
        ),
      );
      return;
    }
    setError(undefined);
    try {
      await create.mutateAsync(
        buildCommentInput(
          body,
          files,
          effectiveReplyParentId,
          mentionOptions,
        ),
      );
      resetComposer();
    } catch (err) {
      setError(err);
    }
  }

  function renderMessageRow(
    row: SprintTaskComment,
    options?: {
      nested?: boolean;
      isThreadLead?: boolean;
      showBottomDivider?: boolean;
    },
  ) {
    const nested = Boolean(options?.nested);
    const isThreadLead = Boolean(options?.isThreadLead);
    const showBottomDivider = Boolean(options?.showBottomDivider);

    const own = isOwnComment(row);
    const fullAuthorName = row.author_detail?.name ?? "Member";
    const authorName = fullAuthorName.trim() || "Member";
    const avatarUri = resolveMediaUrl(row.author_detail?.image);
    const timeLabel = compactTimeAgo(row.created_at);
    const reactions = (
      row as SprintTaskComment & { reactions?: BoardCommentReactionGroup[] }
    ).reactions;
    const isEditingThis =
      context?.kind === "edit" && context.commentId === row.id;
    const replies = row.replies ?? [];
    const attachments = [
      ...(row.comment_attachments ?? []),
      ...(row.file_url &&
      !(row.comment_attachments ?? []).some((a) => a.file === row.file_url)
        ? [{ id: -row.id, file: row.file_url }]
        : []),
    ];
    const canShowActions = canEdit && (own || canManage);

    return (
      <View
        key={row.id}
        className={cn(
          showBottomDivider && "border-b border-border/60 pb-4 pt-3.5",
          nested && "py-2.5",
          isThreadLead && "pb-4 pt-3",
        )}
      >
        <View
          className={cn(
            "flex-row items-start gap-3 rounded-xl px-1 py-0.5",
            isEditingThis && "bg-pastel-info/30",
          )}
        >
          <Avatar
            alt={authorName}
            className={cn(nested ? "size-8" : "size-10", "mt-0.5 shrink-0")}
          >
            {avatarUri ? <AvatarImage source={{ uri: avatarUri }} /> : null}
            <AvatarFallback className="bg-amber-400/90">
              <Text
                className={cn(
                  nested ? "text-[11px]" : "text-xs",
                  "font-bold text-slate-900",
                )}
              >
                {initialsOf(authorName)}
              </Text>
            </AvatarFallback>
          </Avatar>

          <View className="min-w-0 flex-1">
            <View className="flex-row items-start justify-between gap-2">
              <View className="min-w-0 flex-1">
                {nested ? (
                  <View className="flex-row flex-wrap items-center gap-1.5">
                    <Text
                      numberOfLines={1}
                      className="text-[14px] font-bold text-foreground"
                    >
                      {authorName}
                    </Text>
                    {timeLabel ? (
                      <Text className="text-xs text-muted-foreground">
                        · {timeLabel}
                      </Text>
                    ) : null}
                    {isEditingThis ? (
                      <Text className="text-[11px] font-semibold text-warning">
                        · Editing
                      </Text>
                    ) : null}
                  </View>
                ) : (
                  <View className="gap-0.5">
                    <View className="flex-row items-center gap-1.5">
                      <Text
                        numberOfLines={1}
                        className="text-[15px] font-bold text-foreground"
                      >
                        {authorName}
                      </Text>
                      {isEditingThis ? (
                        <Text className="text-[11px] font-semibold text-warning">
                          · Editing
                        </Text>
                      ) : null}
                    </View>
                    {timeLabel ? (
                      <Text className="text-xs text-muted-foreground">
                        {timeLabel}
                      </Text>
                    ) : null}
                  </View>
                )}
              </View>

              {canShowActions ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={"More options for comment " + row.id}
                  hitSlop={8}
                  onPress={() =>
                    setMenuTarget({
                      comment: row,
                      own,
                      attachmentCount: attachments.length,
                    })
                  }
                  className="size-8 shrink-0 items-center justify-center rounded-full active:bg-secondary/70"
                >
                  <Icon
                    as={MoreHorizontal}
                    size={18}
                    className="text-muted-foreground"
                  />
                </Pressable>
              ) : null}
            </View>

            <View className={cn(nested ? "mt-1" : "mt-2")}>
              <CommentRichText
                raw={row.body}
                hasAttachments={attachments.length > 0}
                compactImages
                textClassName="text-[15px] leading-[22px] text-foreground"
              />
            </View>

            {attachments.length > 0 ? (
              <View className="mt-2 gap-1.5">
                {attachments.map((attachment) => (
                  <CommentAttachmentRow
                    key={attachment.id}
                    file={attachment.file}
                    compact
                    onOpen={() => {
                      const url = resolveMediaUrl(attachment.file);
                      if (url && isRemoteHttpUrl(url)) {
                        void WebBrowser.openBrowserAsync(url).catch(setError);
                      }
                    }}
                    rightAction={
                      canShowActions && attachment.id > 0 ? (
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel="Remove attachment"
                          hitSlop={6}
                          onPress={() =>
                            setPendingDeleteAttachment({
                              commentId: row.id,
                              attachmentId: attachment.id,
                            })
                          }
                          className="size-6 items-center justify-center rounded-lg bg-destructive/10 active:opacity-75"
                        >
                          <Icon
                            as={Trash2}
                            size={12}
                            className="text-destructive"
                          />
                        </Pressable>
                      ) : undefined
                    }
                  />
                ))}
              </View>
            ) : null}

            <View className="mt-2 flex-row flex-wrap items-center gap-2">
              <CommentReactionBar
                commentId={row.id}
                reactions={Array.isArray(reactions) ? reactions : []}
                canReact={canEdit}
                pending={react.isPending}
                onReact={(reaction) =>
                  react.mutate({ commentId: row.id, reaction })
                }
                extraActions={
                  !nested && !isThreadLead && canEdit ? (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={"Reply to comment " + row.id}
                      hitSlop={6}
                      onPress={() => openThread(row, true)}
                      className="h-7 flex-row items-center gap-1 rounded-full px-2.5 active:bg-secondary/70"
                    >
                      <Icon
                        as={CornerDownRight}
                        size={12}
                        className="text-muted-foreground"
                      />
                      <Text className="text-xs font-medium text-muted-foreground">
                        Reply
                      </Text>
                    </Pressable>
                  ) : undefined
                }
              />
            </View>

            {!nested && !isThreadLead && replies.length > 0 ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Open thread with ${replies.length} replies`}
                onPress={() => openThread(row, false)}
                className="mt-2.5 flex-row items-center gap-2 self-start rounded-xl bg-pastel-info/55 px-3 py-1.5 active:opacity-80"
              >
                <View className="flex-row items-center">
                  {replies.slice(0, 3).map((rep, idx) => {
                    const repName = rep.author_detail?.name ?? "Member";
                    const repUri = resolveMediaUrl(rep.author_detail?.image);
                    return (
                      <Avatar
                        key={rep.id}
                        alt={repName}
                        className={cn(
                          "size-5 border border-background",
                          idx > 0 && "-ml-1.5",
                        )}
                      >
                        {repUri ? <AvatarImage source={{ uri: repUri }} /> : null}
                        <AvatarFallback className="bg-amber-400/90">
                          <Text className="text-[8px] font-bold text-slate-900">
                            {initialsOf(repName)}
                          </Text>
                        </AvatarFallback>
                      </Avatar>
                    );
                  })}
                </View>

                <Text className="text-xs font-semibold text-primary">
                  {replies.length} {replies.length === 1 ? "reply" : "replies"}
                </Text>

                <Icon as={ChevronRight} size={13} className="text-primary" />
              </Pressable>
            ) : null}
          </View>
        </View>
      </View>
    );
  }

  const isEditing = context?.kind === "edit";
  const isReplying = Boolean(effectiveReplyParentId) && !isEditing;
  const replyAuthorLabel =
    context?.kind === "reply"
      ? context.authorName
      : activeThreadComment
        ? (activeThreadComment.author_detail?.name ?? "Member")
            .trim()
            .split(/\s+/)[0] || "Member"
        : "";
  const composerBusy = isEditing ? extra.isPending : create.isPending;
  const hasSubmittableContent =
    Boolean(body.trim()) ||
    files.length > 0 ||
    (isEditing &&
      (preservedMedia.length > 0 || context.existingAttachmentCount > 0));

  return (
    <View style={{ flex: 1, minHeight: 0 }} className="bg-background">
      {activeThreadComment ? (
        <View className="flex-row items-center justify-between border-b border-border/60 bg-background px-3 py-2.5">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Back to all comments"
            hitSlop={8}
            onPress={closeThread}
            className="flex-row items-center gap-2 rounded-full px-1.5 py-1 active:bg-secondary/70"
          >
            <Icon as={ArrowLeft} size={18} className="text-foreground" />
            <Text className="text-[15px] font-bold text-foreground">
              Thread
            </Text>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            onPress={closeThread}
            className="rounded-full bg-secondary/70 px-3 py-1 active:bg-secondary"
          >
            <Text className="text-xs font-medium text-muted-foreground">
              All comments ({rows.length})
            </Text>
          </Pressable>
        </View>
      ) : null}

      <View style={{ flex: 1, minHeight: 0 }}>
        <ScrollLoadMoreProvider register={scrollContainer.register}>
          <ScrollView
            ref={keyboardScroll.registerScrollView}
            style={{ flex: 1 }}
            keyboardShouldPersistTaps="handled"
            contentContainerClassName="px-4 pt-1 pb-6"
            scrollEventThrottle={32}
            onScroll={(event) => {
              scrollContainer.handleScroll(event);
              commentsInfinite.handleScroll(event);
            }}
            refreshControl={
              <RefreshControl
                refreshing={query.isRefetching}
                onRefresh={() => void query.refetch()}
              />
            }
          >
            <ApiFeedback
              error={query.error ?? remove.error ?? react.error}
              loading={query.isLoading}
              skeletonVariant="comments"
              onRetry={() => void query.refetch()}
            />

            {activeThreadComment ? (
              <View>
                {renderMessageRow(activeThreadComment, {
                  isThreadLead: true,
                })}

                <View className="border-t border-border/60 pt-3">
                  <Text className="mb-1 px-1 text-[15px] font-bold text-foreground">
                    {activeThreadComment.replies?.length ?? 0}{" "}
                    {(activeThreadComment.replies?.length ?? 0) === 1
                      ? "reply"
                      : "replies"}
                  </Text>

                  {(activeThreadComment.replies ?? []).length > 0 ? (
                    <View className="gap-1">
                      {(activeThreadComment.replies ?? []).map((reply) =>
                        renderMessageRow(reply, { nested: true }),
                      )}
                    </View>
                  ) : (
                    <Text className="px-1 py-4 text-xs text-muted-foreground">
                      No replies yet. Add the first reply below.
                    </Text>
                  )}
                </View>
              </View>
            ) : (
              <>
                {!query.isLoading &&
                rows.length > 0 &&
                myCommentCount > 0 &&
                myCommentCount < rows.length ? (
                  <View className="flex-row items-center justify-end gap-1.5 border-b border-border/50 py-2">
                    {(
                      [
                        { key: "all" as const, label: "All" },
                        { key: "mine" as const, label: "Mine" },
                      ] as const
                    ).map((item) => {
                      const active = filter === item.key;
                      return (
                        <Pressable
                          key={item.key}
                          accessibilityRole="button"
                          accessibilityState={{ selected: active }}
                          onPress={() => setFilter(item.key)}
                          className={cn(
                            "rounded-full px-3 py-1",
                            active ? "bg-brand-navy" : "bg-secondary/60",
                          )}
                        >
                          <Text
                            className={cn(
                              "text-xs font-medium",
                              active ? "text-white" : "text-muted-foreground",
                            )}
                          >
                            {item.label}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                ) : null}

                {!query.isLoading && !query.isError && rows.length === 0 ? (
                  <View className="mt-8 items-center justify-center px-6 py-12">
                    <View className="size-12 items-center justify-center rounded-full bg-pastel-info/70">
                      <Icon
                        as={MessageSquare}
                        size={22}
                        className="text-primary"
                      />
                    </View>
                    <Text className="mt-3 text-base font-semibold text-foreground">
                      No messages in this thread yet
                    </Text>
                    <Text className="mt-1 max-w-64 text-center text-xs leading-5 text-muted-foreground">
                      {canEdit
                        ? "Start the conversation using the message box below."
                        : "There are no comments on this card yet."}
                    </Text>
                  </View>
                ) : null}

                {!query.isLoading &&
                rows.length > 0 &&
                visibleRows.length === 0 &&
                filter === "mine" ? (
                  <View className="mt-6 items-center justify-center px-4 py-8">
                    <Text className="text-xs font-medium text-foreground">
                      You haven&apos;t commented on this card yet
                    </Text>
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => setFilter("all")}
                      className="mt-2 rounded-full bg-pastel-info px-3 py-1"
                    >
                      <Text className="text-xs font-semibold text-primary">
                        Show all {rows.length} comments
                      </Text>
                    </Pressable>
                  </View>
                ) : null}

                {visibleRows.length > 0 ? (
                  <View>
                    {visibleRows.map((row) =>
                      renderMessageRow(row, { showBottomDivider: true }),
                    )}
                  </View>
                ) : null}

                <LoadMore {...query} />
              </>
            )}
          </ScrollView>
        </ScrollLoadMoreProvider>
      </View>

      {canEdit ? (
        <ComposerInsetContainer
          closedBottomPadding={Math.max(insets.bottom + 8, 14)}
        >
          <ApiFeedback error={error ?? people.error} />

          {filteredMentions.length > 0 ? (
            <ScrollView
              horizontal
              keyboardShouldPersistTaps="always"
              showsHorizontalScrollIndicator={false}
              contentContainerClassName="mb-2 flex-row items-center gap-1.5"
            >
              {filteredMentions.map((person) => {
                const uri = resolveMediaUrl(person.image);
                return (
                  <Pressable
                    key={person.id}
                    accessibilityRole="button"
                    onPress={() => insertMention(person.label)}
                    className="flex-row items-center gap-1.5 rounded-full border border-border/70 bg-card py-1 pl-1.5 pr-2.5 shadow-2xs shadow-black/5 active:bg-secondary"
                  >
                    <Avatar alt={person.label} className="size-5">
                      {uri ? <AvatarImage source={{ uri }} /> : null}
                      <AvatarFallback className="bg-amber-400/90">
                        <Text className="text-[9px] font-bold text-slate-900">
                          {initialsOf(person.label)}
                        </Text>
                      </AvatarFallback>
                    </Avatar>
                    <Text className="text-xs font-medium text-foreground">
                      {person.label}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          ) : null}

          <View className="rounded-3xl border border-border/60 bg-card px-3.5 pb-2.5 pt-2 shadow-xs shadow-black/5">
            {isEditing || isReplying ? (
              <View className="mb-1 flex-row items-center gap-1.5">
                <Icon
                  as={isEditing ? PencilLine : CornerDownRight}
                  size={12}
                  className="text-primary"
                />
                <Text
                  numberOfLines={1}
                  className="text-xs font-medium text-primary"
                >
                  {isEditing
                    ? "Editing message"
                    : `Replying to ${replyAuthorLabel}`}
                </Text>
              </View>
            ) : null}

            {files.length > 0 || (isEditing && preservedMedia.length > 0) ? (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerClassName="mb-1.5 flex-row items-center gap-1.5"
              >
                {isEditing
                  ? preservedMedia.map((media) => (
                      <View
                        key={media.key}
                        className="flex-row items-center gap-1.5 rounded-full bg-secondary/70 px-2.5 py-1"
                      >
                        <Text
                          numberOfLines={1}
                          className="max-w-32 text-xs font-medium text-foreground"
                        >
                          {media.alt || "Media"}
                        </Text>
                        <Pressable
                          hitSlop={6}
                          onPress={() =>
                            setPreservedMedia((old) =>
                              old.filter((m) => m.key !== media.key),
                            )
                          }
                        >
                          <Icon
                            as={X}
                            size={12}
                            className="text-muted-foreground"
                          />
                        </Pressable>
                      </View>
                    ))
                  : null}

                {files.map((file, idx) => (
                  <View
                    key={`${file.uri}-${idx}`}
                    className="flex-row items-center gap-1.5 rounded-full bg-secondary/70 px-2.5 py-1"
                  >
                    <Text
                      numberOfLines={1}
                      className="max-w-32 text-xs font-medium text-foreground"
                    >
                      {file.name}
                    </Text>
                    <Pressable
                      hitSlop={6}
                      onPress={() =>
                        setFiles((old) => old.filter((_, i) => i !== idx))
                      }
                    >
                      <Icon
                        as={X}
                        size={12}
                        className="text-muted-foreground"
                      />
                    </Pressable>
                  </View>
                ))}
              </ScrollView>
            ) : null}

            <Input
              ref={inputRef}
              accessibilityLabel={
                isEditing
                  ? "Edit message"
                  : isReplying
                    ? "Write a reply"
                    : "Write a message"
              }
              placeholder={
                isEditing
                  ? "Edit your message..."
                  : isReplying
                    ? `Reply to ${replyAuthorLabel}...`
                    : "Write a comment..."
              }
              value={body}
              onChangeText={setBody}
              multiline
              className="max-h-28 min-h-10 border-0 bg-transparent px-0 py-1.5 text-[15px] leading-[22px] text-foreground shadow-none sm:h-auto"
            />

            <View className="mt-1 flex-row items-center justify-between">
              <View className="flex-row items-center gap-1">
                {mentionOptions.length > 0 ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Mention a member"
                    hitSlop={6}
                    onPress={() => setMentionTrayOpen((v) => !v)}
                    className={cn(
                      "size-8 items-center justify-center rounded-full active:bg-secondary",
                      mentionTrayOpen && "bg-pastel-info",
                    )}
                  >
                    <Icon
                      as={AtSign}
                      size={18}
                      className={
                        mentionTrayOpen
                          ? "text-primary"
                          : "text-muted-foreground"
                      }
                    />
                  </Pressable>
                ) : null}

                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Attach image"
                  disabled={composerBusy}
                  hitSlop={6}
                  onPress={() => {
                    void pickImages()
                      .then((picked) => setFiles((old) => [...old, ...picked]))
                      .catch(setError);
                  }}
                  className="size-8 items-center justify-center rounded-full active:bg-secondary"
                >
                  <Icon
                    as={ImageIcon}
                    size={18}
                    className="text-muted-foreground"
                  />
                </Pressable>

                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Attach file"
                  disabled={composerBusy}
                  hitSlop={6}
                  onPress={() => {
                    void pickFiles()
                      .then((picked) => setFiles((old) => [...old, ...picked]))
                      .catch(setError);
                  }}
                  className="size-8 items-center justify-center rounded-full active:bg-secondary"
                >
                  <Icon
                    as={Paperclip}
                    size={17}
                    className="text-muted-foreground"
                  />
                </Pressable>
              </View>

              <View className="flex-row items-center gap-2">
                {context || body.length > 0 || files.length > 0 ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={
                      isEditing ? "Cancel edit" : "Clear input"
                    }
                    hitSlop={6}
                    onPress={resetComposer}
                    className="size-8 items-center justify-center rounded-full bg-secondary/80 active:bg-secondary"
                  >
                    <Icon
                      as={X}
                      size={15}
                      className="text-muted-foreground"
                    />
                  </Pressable>
                ) : null}

                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={
                    isEditing
                      ? "Save changes"
                      : isReplying
                        ? "Send reply"
                        : "Send comment"
                  }
                  disabled={composerBusy || !hasSubmittableContent}
                  onPress={() => void handleComposerSubmit()}
                  className={cn(
                    "size-9 items-center justify-center rounded-full active:opacity-85",
                    hasSubmittableContent && !composerBusy
                      ? "bg-primary"
                      : "bg-primary/35",
                  )}
                >
                  <Icon
                    as={isEditing ? Check : ArrowUp}
                    size={18}
                    className="text-white"
                  />
                </Pressable>
              </View>
            </View>
          </View>
        </ComposerInsetContainer>
      ) : (
        <View
          style={{
            flexShrink: 0,
            paddingBottom: Math.max(insets.bottom + 10, 16),
          }}
          className="w-full flex-row items-center justify-center gap-2 border-t border-border/60 bg-background px-4 py-3"
        >
          <Icon as={Lock} size={13} className="text-muted-foreground" />
          <Text className="text-xs font-medium text-muted-foreground">
            Read-only access · Commenting is disabled
          </Text>
        </View>
      )}

      <Dialog
        open={menuTarget !== null}
        onOpenChange={(open) => {
          if (!open) setMenuTarget(null);
        }}
      >
        <DialogContent variant="sheet" className="gap-3 px-5 pt-3">
          <View className="mx-auto h-1 w-10 rounded-full bg-border" />
          <DialogHeader className="border-b border-border/60 pb-3 pr-10 text-left">
            <DialogTitle className="text-base font-bold text-foreground">
              Message actions
            </DialogTitle>
            {menuTarget ? (
              <Text
                numberOfLines={1}
                className="text-xs text-muted-foreground"
              >
                {menuTarget.comment.author_detail?.name ?? "Member"} ·{" "}
                {compactTimeAgo(menuTarget.comment.created_at) || "Message"}
              </Text>
            ) : null}
          </DialogHeader>

          {menuTarget ? (
            <View className="divide-y divide-border/50 overflow-hidden rounded-2xl border border-border/70 bg-card">
              {menuTarget.own ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    const target = menuTarget;
                    setMenuTarget(null);
                    startEdit(target.comment, target.attachmentCount);
                  }}
                  className="flex-row items-center gap-3 px-4 py-3.5 active:bg-secondary/50"
                >
                  <Icon as={PencilLine} size={18} className="text-primary" />
                  <Text className="text-sm font-medium text-foreground">
                    Edit message
                  </Text>
                </Pressable>
              ) : null}

              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  const id = menuTarget.comment.id;
                  setMenuTarget(null);
                  setPendingDeleteCommentId(id);
                }}
                className="flex-row items-center gap-3 px-4 py-3.5 active:bg-destructive/10"
              >
                <Icon as={Trash2} size={18} className="text-destructive" />
                <Text className="text-sm font-medium text-destructive">
                  Delete message
                </Text>
              </Pressable>
            </View>
          ) : null}
        </DialogContent>
      </Dialog>

      <ConfirmAlertDialog
        open={pendingDeleteCommentId !== null}
        onOpenChange={(open) => {
          if (!open) setPendingDeleteCommentId(null);
        }}
        title="Delete message?"
        description="This message will be permanently removed."
        confirmLabel="Delete"
        tone="destructive"
        pending={remove.isPending}
        error={remove.error}
        onConfirm={() => {
          if (pendingDeleteCommentId === null) return;
          const deletedId = pendingDeleteCommentId;
          void remove.mutateAsync(deletedId).then(() => {
            if (activeThreadId === deletedId) {
              setActiveThreadId(null);
            }
            if (
              context?.kind === "edit" &&
              context.commentId === deletedId
            ) {
              resetComposer();
            }
            setPendingDeleteCommentId(null);
          });
        }}
      />

      <ConfirmAlertDialog
        open={pendingDeleteAttachment !== null}
        onOpenChange={(open) => {
          if (!open) setPendingDeleteAttachment(null);
        }}
        title="Remove attachment?"
        description="This file will be removed from the message."
        confirmLabel="Remove"
        tone="destructive"
        pending={extra.isPending}
        error={extra.error}
        onConfirm={() => {
          if (!pendingDeleteAttachment) return;
          void extra
            .mutateAsync({
              kind: "attachment",
              commentId: pendingDeleteAttachment.commentId,
              attachmentId: pendingDeleteAttachment.attachmentId,
            })
            .then(() => {
              setPendingDeleteAttachment(null);
            });
        }}
      />
    </View>
  );
}
