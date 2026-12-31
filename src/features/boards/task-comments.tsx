import * as WebBrowser from "expo-web-browser";
import {
  ChevronDown,
  ChevronUp,
  CornerDownRight,
  MessageSquare,
  PencilLine,
  Trash2,
} from "lucide-react-native";
import { useMemo, useState } from "react";
import { Pressable, View } from "react-native";

import { ApiFeedback, LoadMore } from "@/components/ui/api-feedback";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  buildCommentInput,
  buildEditedCommentInput,
  CommentAttachmentRow,
  CommentComposerCard,
  CommentReactionBar,
  CommentRichText,
  formatCommentBody,
} from "@/components/ui/comment-ui";
import { ConfirmAlertDialog } from "@/components/ui/confirm-action";
import { Icon } from "@/components/ui/icon";
import { Text } from "@/components/ui/text";
import { useAttachInfiniteScroll } from "@/hooks/use-infinite-scroll";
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
  if (diffMin < 60) return diffMin + "m ago";
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return diffHr + "h ago";
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return diffDay + "d ago";
  return new Date(ms).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });
}

export function BoardTaskComments({
  unitId,
  boardId,
  columnId,
  taskId,
  canEdit,
  canManage,
  activeReplyParentId,
  onReplyToComment,
}: {
  unitId: number;
  boardId: number;
  columnId: number;
  taskId: number;
  canEdit: boolean;
  canManage: boolean;
  activeReplyParentId?: number | null;
  onReplyToComment?: (target: { parentId: number; authorName: string }) => void;
}) {
  const query = useBoardTaskComments(unitId, boardId, columnId, taskId);
  useAttachInfiniteScroll(query);

  const people = useBoardMentionableUsers(unitId, boardId, columnId, taskId);
  const me = useCurrentEmployee();
  const remove = useDeleteBoardTaskComment(unitId, boardId, columnId, taskId);
  const extra = useBoardCommentAction(unitId, boardId, columnId, taskId);
  const react = useToggleBoardTaskCommentReaction(unitId, boardId, taskId);
  const create = useCreateBoardTaskComment(unitId, boardId, columnId, taskId);

  const [filter, setFilter] = useState<CommentFilter>("all");
  const [collapsedThreads, setCollapsedThreads] = useState<
    Record<number, boolean>
  >({});
  const [error, setError] = useState<unknown>();

  const [editing, setEditing] = useState<number>();
  const [editBody, setEditBody] = useState("");
  const [editFiles, setEditFiles] = useState<UploadFile[]>([]);
  const [editPreservedMedia, setEditPreservedMedia] = useState<
    RichMediaBlockItem[]
  >([]);
  const [editError, setEditError] = useState<unknown>();
  const [body, setBody] = useState("");
  const [files, setFiles] = useState<UploadFile[]>([]);
  const [replyTo, setReplyTo] = useState<{
    parentId: number;
    authorName: string;
  }>();
  const [replyBody, setReplyBody] = useState("");
  const [replyFiles, setReplyFiles] = useState<UploadFile[]>([]);
  const [replyError, setReplyError] = useState<unknown>();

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

  const busy = extra.isPending;
  const mentionOptions =
    people.data?.map((person) => ({
      id: person.id,
      label: person.full_name ?? person.name ?? "Member",
      image: person.image,
      email: person.email,
    })) ?? [];

  function closeEdit() {
    setEditing(undefined);
    setEditBody("");
    setEditFiles([]);
    setEditPreservedMedia([]);
    setEditError(undefined);
  }

  function closeReply() {
    setReplyTo(undefined);
    setReplyBody("");
    setReplyFiles([]);
    setReplyError(undefined);
  }

  async function submitTopLevel() {
    if (!body.trim() && !files.length) {
      setError(new Error("Write a comment or attach a file."));
      return;
    }
    setError(undefined);
    try {
      await create.mutateAsync(
        buildCommentInput(body, files, undefined, mentionOptions),
      );
      setBody("");
      setFiles([]);
    } catch (err) {
      setError(err);
    }
  }

  async function submitReply(parentId: number) {
    if (!replyBody.trim() && !replyFiles.length) {
      setReplyError(new Error("Write a reply or attach a file."));
      return;
    }
    setReplyError(undefined);
    try {
      await create.mutateAsync(
        buildCommentInput(replyBody, replyFiles, parentId, mentionOptions),
      );
      closeReply();
    } catch (err) {
      setReplyError(err);
    }
  }

  async function submitEdit(commentId: number, existingAttachmentCount = 0) {
    if (
      !editBody.trim() &&
      !editFiles.length &&
      !editPreservedMedia.length &&
      existingAttachmentCount === 0
    ) {
      setEditError(new Error("Write a comment or attach a file."));
      return;
    }
    setEditError(undefined);
    try {
      await extra.mutateAsync({
        kind: "edit",
        commentId,
        input: buildEditedCommentInput(
          editBody,
          editFiles,
          editPreservedMedia,
          mentionOptions,
        ),
      });
      closeEdit();
    } catch (err) {
      setEditError(err);
    }
  }

  function renderComment(
    row: SprintTaskComment,
    nested = false,
    threadParentId?: number,
  ) {
    const own = isOwnComment(row);
    const fullAuthorName = nested
      ? (rows.find((item) => item.id === threadParentId)?.author_detail?.name ??
        row.author_detail?.name ??
        "Member")
      : (row.author_detail?.name ?? "Member");
    const authorName =
      fullAuthorName.trim().split(/\s+/)[0] || "Member";
    const avatarUri = resolveMediaUrl(row.author_detail?.image);
    const timeLabel = compactTimeAgo(row.created_at);
    const reactions = (
      row as SprintTaskComment & { reactions?: BoardCommentReactionGroup[] }
    ).reactions;
    const isEditingThis = editing === row.id;
    const targetParentId = nested
      ? (threadParentId ?? row.parent ?? row.id)
      : row.id;
    const isActiveReplyTarget = activeReplyParentId === targetParentId;
    const replies = row.replies ?? [];
    const isCollapsed = Boolean(collapsedThreads[row.id]);
    const attachments = [
      ...(row.comment_attachments ?? []),
      ...(row.file_url &&
      !(row.comment_attachments ?? []).some((a) => a.file === row.file_url)
        ? [{ id: -row.id, file: row.file_url }]
        : []),
    ];

    if (isEditingThis) {
      return (
        <View key={row.id} className={cn(nested ? "py-1" : "py-1.5")}>
          <CommentComposerCard
            title="Edit comment"
            inputLabel="Edit board comment"
            submitLabel="Save comment"
            autoFocus
            body={editBody}
            onChangeBody={setEditBody}
            mentionOptions={mentionOptions}
            mentionError={people.error}
            submitError={editError}
            files={editFiles}
            preservedMedia={editPreservedMedia}
            onRemovePreservedMedia={(key) =>
              setEditPreservedMedia((old) =>
                old.filter((item) => item.key !== key),
              )
            }
            onPickImages={() => {
              void pickImages()
                .then((picked) => setEditFiles((old) => [...old, ...picked]))
                .catch(setEditError);
            }}
            onPickFiles={() => {
              void pickFiles()
                .then((picked) => setEditFiles((old) => [...old, ...picked]))
                .catch(setEditError);
            }}
            onRemoveFile={(index) =>
              setEditFiles((old) => old.filter((_, i) => i !== index))
            }
            busy={busy}
            editing
            replying={false}
            onCancelContext={closeEdit}
            onSubmit={() => void submitEdit(row.id, attachments.length)}
          />
        </View>
      );
    }

    return (
      <View key={row.id} className="flex-row items-start gap-2.5">
        <View className="items-center">
          <Avatar
            alt={authorName}
            className={cn(
              nested ? "size-6" : "size-8",
              "shrink-0",
              own && "border border-primary/40",
            )}
          >
            {avatarUri ? <AvatarImage source={{ uri: avatarUri }} /> : null}
            <AvatarFallback className="bg-pastel-info">
              <Text className="text-micro font-bold text-primary">
                {initialsOf(authorName)}
              </Text>
            </AvatarFallback>
          </Avatar>

          {!nested && replies.length > 0 ? (
            <View className="mt-1.5 w-0.5 flex-1 rounded-full bg-border" />
          ) : null}
        </View>

        <View className="min-w-0 flex-1 gap-2">
          <View
            className={cn(
              "gap-1.5 rounded-2xl rounded-tl-sm border px-3 py-2.5",
              own
                ? "border-pastel-info-border bg-pastel-info/35"
                : nested
                  ? "border-border/70 bg-secondary/45"
                  : "border-border/80 bg-card",
              isActiveReplyTarget && "border-primary",
            )}
          >
            <View className="flex-row items-center justify-between gap-2">
              <View className="min-w-0 flex-1 flex-row items-center gap-1.5">
                <Text
                  numberOfLines={1}
                  className="shrink text-xs font-bold text-foreground"
                >
                  {authorName}
                </Text>

                {own ? (
                  <View className="shrink-0 rounded-full bg-primary/15 px-1.5 py-0.5">
                    <Text className="text-micro font-bold leading-none text-primary">
                      You
                    </Text>
                  </View>
                ) : null}

                {timeLabel ? (
                  <Text className="shrink-0 text-xs text-muted-foreground">
                    · {timeLabel}
                  </Text>
                ) : null}
              </View>

              {canEdit && (own || canManage) ? (
                <View className="shrink-0 flex-row items-center gap-1">
                  {own ? (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={"Edit comment " + row.id}
                      hitSlop={6}
                      onPress={() => {
                        setEditing(row.id);
                        setEditBody(formatCommentBody(row.body));
                        setEditFiles([]);
                        setEditPreservedMedia(extractRichTextMedia(row.body));
                        setEditError(undefined);
                      }}
                      className="size-6 items-center justify-center rounded-full active:bg-secondary"
                    >
                      <Icon
                        as={PencilLine}
                        size={12}
                        className="text-muted-foreground"
                      />
                    </Pressable>
                  ) : null}

                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={"Delete comment " + row.id}
                    hitSlop={6}
                    onPress={() => setPendingDeleteCommentId(row.id)}
                    className="size-6 items-center justify-center rounded-full active:bg-destructive/10"
                  >
                    <Icon
                      as={Trash2}
                      size={12}
                      className="text-destructive/80"
                    />
                  </Pressable>
                </View>
              ) : null}
            </View>

            <CommentRichText
              raw={row.body}
              hasAttachments={attachments.length > 0}
              compactImages
            />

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
                  canEdit && (own || canManage) && attachment.id > 0 ? (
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

            <CommentReactionBar
              commentId={row.id}
              reactions={Array.isArray(reactions) ? reactions : []}
              canReact={canEdit}
              pending={react.isPending}
              onReact={(reaction) =>
                react.mutate({ commentId: row.id, reaction })
              }
              extraActions={
                <View className="flex-row items-center gap-1">
                  {canEdit ? (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={"Reply to comment " + row.id}
                      onPress={() => {
                        closeEdit();
                        setCollapsedThreads((prev) => ({
                          ...prev,
                          [targetParentId]: false,
                        }));
                        const target = {
                          parentId: targetParentId,
                          authorName,
                        };
                        setReplyTo(target);
                        onReplyToComment?.(target);
                      }}
                      className={cn(
                        "h-7 flex-row items-center gap-1 rounded-full px-2.5 active:opacity-80",
                        isActiveReplyTarget
                          ? "bg-brand-navy"
                          : "bg-secondary/70",
                      )}
                    >
                      <Icon
                        as={CornerDownRight}
                        size={12}
                        className={
                          isActiveReplyTarget
                            ? "text-white"
                            : "text-muted-foreground"
                        }
                      />
                      <Text
                        className={cn(
                          "text-xs font-semibold",
                          isActiveReplyTarget
                            ? "text-white"
                            : "text-foreground",
                        )}
                      >
                        Reply
                      </Text>
                    </Pressable>
                  ) : null}

                  {!nested && replies.length > 1 ? (
                    <Pressable
                      accessibilityRole="button"
                      onPress={() =>
                        setCollapsedThreads((prev) => ({
                          ...prev,
                          [row.id]: !prev[row.id],
                        }))
                      }
                      className="h-7 flex-row items-center gap-1 rounded-full bg-pastel-info px-2.5 active:opacity-80"
                    >
                      <Icon
                        as={isCollapsed ? ChevronDown : ChevronUp}
                        size={12}
                        className="text-primary"
                      />
                      <Text className="text-xs font-semibold text-primary">
                        {isCollapsed ? replies.length + " replies" : "Hide"}
                      </Text>
                    </Pressable>
                  ) : null}
                </View>
              }
            />
          </View>

          {replies.length > 0 && !isCollapsed ? (
            <View className="gap-2 pl-1">
              {replies.map((reply) => renderComment(reply, true, row.id))}
            </View>
          ) : null}
        </View>
      </View>
    );
  }

  return (
    <View className="gap-3">
      <ApiFeedback
        error={error ?? query.error ?? remove.error ?? react.error}
        loading={query.isLoading}
        skeletonVariant="comments"
        onRetry={() => void query.refetch()}
      />

      {!query.isLoading && rows.length > 0 ? (
        <View className="flex-row items-center justify-between gap-2">
          <Text className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            {rows.length} {rows.length === 1 ? "Comment" : "Comments"}
          </Text>

          {myCommentCount > 0 && myCommentCount < rows.length ? (
            <View className="flex-row items-center gap-1">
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
                      "rounded-full border px-2.5 py-0.5",
                      active
                        ? "border-brand-navy bg-brand-navy"
                        : "border-border/80 bg-card",
                    )}
                  >
                    <Text
                      className={cn(
                        "text-xs font-semibold",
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
        </View>
      ) : null}

      {!query.isLoading && !query.isError && rows.length === 0 ? (
        <View className="items-center justify-center rounded-2xl border border-dashed border-border/80 bg-secondary/20 px-6 py-10">
          <View className="size-12 items-center justify-center rounded-2xl border border-pastel-info-border bg-pastel-info/70">
            <Icon as={MessageSquare} size={22} className="text-primary" />
          </View>
          <Text className="mt-3 text-base font-bold text-foreground">
            No comments yet
          </Text>
          <Text className="mt-1 max-w-64 text-center text-xs leading-5 text-muted-foreground">
            {canEdit
              ? "Start the conversation using the pinned comment box at the bottom."
              : "There are no comments on this card yet."}
          </Text>
        </View>
      ) : null}

      {!query.isLoading &&
      rows.length > 0 &&
      visibleRows.length === 0 &&
      filter === "mine" ? (
        <View className="items-center justify-center rounded-2xl border border-dashed border-border/80 bg-secondary/20 px-4 py-6">
          <Text className="text-xs font-semibold text-foreground">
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
        <View className="gap-3.5">
          {visibleRows.map((row) => renderComment(row))}
        </View>
      ) : null}

      {replyTo ? (
        <CommentComposerCard
          title={`Reply to ${replyTo.authorName}`}
          inputLabel="Reply to board comment"
          submitLabel="Reply"
          compact
          autoFocus
          editing={false}
          replying
          body={replyBody}
          onChangeBody={(next) =>
            setReplyBody(typeof next === "function" ? next(replyBody) : next)
          }
          mentionOptions={mentionOptions}
          mentionError={people.error}
          submitError={replyError}
          files={replyFiles}
          onRemoveFile={(index) =>
            setReplyFiles((old) => old.filter((_, i) => i !== index))
          }
          onPickImages={() => {
            void pickImages()
              .then((picked) => setReplyFiles((old) => [...old, ...picked]))
              .catch(setReplyError);
          }}
          onPickFiles={() => {
            void pickFiles()
              .then((picked) => setReplyFiles((old) => [...old, ...picked]))
              .catch(setReplyError);
          }}
          busy={create.isPending}
          onCancelContext={closeReply}
          onSubmit={() => void submitReply(replyTo.parentId)}
        />
      ) : canEdit ? (
        <CommentComposerCard
          inputLabel="Board comment"
          submitLabel="Comment"
          compact
          editing={false}
          replying={false}
          body={body}
          onChangeBody={(next) =>
            setBody(typeof next === "function" ? next(body) : next)
          }
          mentionOptions={mentionOptions}
          mentionError={people.error}
          submitError={error}
          files={files}
          onRemoveFile={(index) =>
            setFiles((old) => old.filter((_, i) => i !== index))
          }
          onPickImages={() => {
            void pickImages()
              .then((picked) => setFiles((old) => [...old, ...picked]))
              .catch(setError);
          }}
          onPickFiles={() => {
            void pickFiles()
              .then((picked) => setFiles((old) => [...old, ...picked]))
              .catch(setError);
          }}
          busy={create.isPending}
          onCancelContext={() => {
            setBody("");
            setFiles([]);
            setError(undefined);
          }}
          onSubmit={() => void submitTopLevel()}
        />
      ) : null}

      <LoadMore {...query} />

      <ConfirmAlertDialog
        open={pendingDeleteCommentId !== null}
        onOpenChange={(open) => {
          if (!open) setPendingDeleteCommentId(null);
        }}
        title="Delete comment?"
        description="This comment will be permanently removed."
        confirmLabel="Delete"
        tone="destructive"
        pending={remove.isPending}
        error={remove.error}
        onConfirm={() => {
          if (pendingDeleteCommentId === null) return;
          void remove.mutateAsync(pendingDeleteCommentId).then(() => {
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
        description="This file will be removed from the comment."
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
