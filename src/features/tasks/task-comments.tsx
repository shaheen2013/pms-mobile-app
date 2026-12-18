import * as WebBrowser from "expo-web-browser";
import {
  CornerDownRight,
  MessageSquare,
  MoreVertical,
  PencilLine,
} from "lucide-react-native";
import { useState } from "react";
import { View } from "react-native";
import { ApiFeedback, LoadMore } from "@/components/ui/api-feedback";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  buildCommentInput,
  buildEditedCommentInput,
  CommentAttachmentRow,
  CommentAuthorHeader,
  CommentComposerCard,
  CommentRichText,
  formatCommentBody,
} from "@/components/ui/comment-ui";
import { ConfirmAction } from "@/components/ui/confirm-action";
import { Icon } from "@/components/ui/icon";
import { Text } from "@/components/ui/text";
import { useAttachInfiniteScroll } from "@/hooks/use-infinite-scroll";
import { isRemoteHttpUrl, resolveMediaUrl } from "@/lib/api/config";
import { useCurrentEmployee } from "@/lib/api/hooks/use-business-units";
import {
  useAddTaskComment,
  useDeleteTaskComment,
  useExtraTaskAction,
  useTaskComments,
  useTaskMentionableUsers,
} from "@/lib/api/hooks/use-pms";
import type { TaskScope } from "@/lib/api/tasks";
import type { SprintTaskComment } from "@/lib/api/types";
import { pickFiles, pickImages, type UploadFile } from "@/lib/api/uploads";
import {
  extractRichTextMedia,
  type RichMediaBlockItem,
} from "@/lib/rich-text";

export function TaskComments({
  scope,
  canAdd,
  canChange,
  canDelete,
}: {
  scope: TaskScope & { taskId: number };
  canAdd: boolean;
  canChange: boolean;
  canDelete: boolean;
}) {
  const query = useTaskComments(scope);
  useAttachInfiniteScroll(query);
  const people = useTaskMentionableUsers(scope);
  const me = useCurrentEmployee();
  const add = useAddTaskComment(scope);
  const remove = useDeleteTaskComment(scope);
  const extra = useExtraTaskAction(scope);

  const [body, setBody] = useState("");
  const [files, setFiles] = useState<UploadFile[]>([]);
  const [error, setError] = useState<unknown>();

  const [replyTo, setReplyTo] = useState<number>();
  const [replyBody, setReplyBody] = useState("");
  const [replyFiles, setReplyFiles] = useState<UploadFile[]>([]);
  const [replyError, setReplyError] = useState<unknown>();

  const [editing, setEditing] = useState<number>();
  const [actionsFor, setActionsFor] = useState<number>();
  const [editBody, setEditBody] = useState("");
  const [editFiles, setEditFiles] = useState<UploadFile[]>([]);
  const [editPreservedMedia, setEditPreservedMedia] = useState<
    RichMediaBlockItem[]
  >([]);
  const [editError, setEditError] = useState<unknown>();

  const rows = (query.data?.pages.flatMap((p) => p.results) ?? []).filter(
    (comment, index, all) =>
      all.findIndex((other) => other.id === comment.id) === index,
  );
  const busy = add.isPending || extra.isPending;
  const mentionOptions =
    people.data?.map((person) => ({
      id: person.id,
      label: person.name,
      image: person.image,
      email: person.email,
    })) ?? [];

  function closeReply() {
    setReplyTo(undefined);
    setReplyBody("");
    setReplyFiles([]);
    setReplyError(undefined);
  }

  function closeEdit() {
    setEditing(undefined);
    setEditBody("");
    setEditFiles([]);
    setEditPreservedMedia([]);
    setEditError(undefined);
  }

  async function submitTopLevel() {
    if (!body.trim() && !files.length) {
      setError(new Error("Write a comment or attach a file."));
      return;
    }
    setError(undefined);
    try {
      await add.mutateAsync(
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
      await add.mutateAsync(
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
        kind: "edit-comment",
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
    const own = Boolean(
      me.data?.email &&
        row.author_detail?.email?.toLowerCase() === me.data.email.toLowerCase(),
    );
    const canEditRow = canChange && own;
    const canDeleteRow = canDelete && own;
    const isEditingThis = editing === row.id;
    const isReplyingHere = !nested && replyTo === row.id;
    const hasThreadContent = (row.replies?.length ?? 0) > 0 || isReplyingHere;
    const attachments = [
      ...(row.comment_attachments ?? []),
      ...(row.file_url &&
      !(row.comment_attachments ?? []).some((a) => a.file === row.file_url)
        ? [{ id: -row.id, file: row.file_url }]
        : []),
    ];

    const content = isEditingThis ? (
      <CommentComposerCard
        title="Edit comment"
        inputLabel="Edit comment"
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
          setEditPreservedMedia((old) => old.filter((item) => item.key !== key))
        }
        onPickImages={() => {
          void pickImages()
            .then((selected) => setEditFiles((old) => [...old, ...selected]))
            .catch(setEditError);
        }}
        onPickFiles={() => {
          void pickFiles()
            .then((selected) => setEditFiles((old) => [...old, ...selected]))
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
    ) : (
      <View className="gap-2.5">
        <View className="flex-row items-start justify-between gap-2">
          <View className="flex-1">
            <CommentAuthorHeader
              name={row.author_detail?.name ?? "Member"}
              image={row.author_detail?.image}
              createdAt={row.created_at}
              own={own}
              compact
            />
          </View>
          {canEditRow || canDeleteRow ? (
            <View className="relative">
              <Button
                variant="ghost"
                size="icon"
                className="size-8 rounded-full"
                accessibilityLabel={`Comment actions ${row.id}`}
                accessibilityState={{ expanded: actionsFor === row.id }}
                onPress={() =>
                  setActionsFor((current) =>
                    current === row.id ? undefined : row.id,
                  )
                }
              >
                <Icon
                  as={MoreVertical}
                  size={16}
                  className="text-muted-foreground"
                />
              </Button>
              {actionsFor === row.id ? (
                <View className="absolute right-8 top-0 z-20 min-w-28 gap-1 rounded-xl border border-border/80 bg-card p-1 shadow-lg shadow-black/10">
                  {canEditRow ? (
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-8 justify-start gap-2 rounded-lg px-2"
                      onPress={() => {
                        setActionsFor(undefined);
                        closeReply();
                        setEditing(row.id);
                        setEditBody(formatCommentBody(row.body));
                        setEditFiles([]);
                        setEditPreservedMedia(extractRichTextMedia(row.body));
                        setEditError(undefined);
                      }}
                    >
                      <Icon
                        as={PencilLine}
                        size={13}
                        className="text-muted-foreground"
                      />
                      <Text className="text-xs">Edit</Text>
                    </Button>
                  ) : null}
                  {canDeleteRow ? (
                    <ConfirmAction
                      title="Delete comment?"
                      triggerVariant="ghost"
                      triggerSize="sm"
                      triggerClassName="h-8 justify-start rounded-lg px-2"
                      triggerTextClassName="text-xs text-destructive"
                      onConfirm={async () => {
                        setActionsFor(undefined);
                        await remove.mutateAsync(row.id);
                      }}
                    >
                      Delete
                    </ConfirmAction>
                  ) : null}
                </View>
              ) : null}
            </View>
          ) : null}
        </View>

        <CommentRichText
          raw={row.body}
          hasAttachments={attachments.length > 0}
        />

        {attachments.map((attachment) => (
          <CommentAttachmentRow
            key={attachment.id}
            file={attachment.file}
            onOpen={() => {
              const url = resolveMediaUrl(attachment.file);
              if (url && isRemoteHttpUrl(url)) {
                void WebBrowser.openBrowserAsync(url).catch(setError);
              }
            }}
            rightAction={
              canEditRow && attachment.id > 0 ? (
                <ConfirmAction
                  title="Remove attachment?"
                  onConfirm={() =>
                    extra.mutateAsync({
                      kind: "delete-comment-attachment",
                      commentId: row.id,
                      attachmentId: attachment.id,
                    })
                  }
                >
                  Remove
                </ConfirmAction>
              ) : undefined
            }
          />
        ))}

        {canAdd ? (
          <View className="flex-row items-center">
            <Button
              variant={replyTo === (nested ? (threadParentId ?? row.parent ?? row.id) : row.id) ? "secondary" : "ghost"}
              size="sm"
              className="h-8 gap-1 rounded-full px-2.5"
              accessibilityLabel={`Reply to comment ${row.id}`}
              onPress={() => {
                const targetParent = nested
                  ? (threadParentId ?? row.parent ?? row.id)
                  : row.id;
                closeEdit();
                if (replyTo === targetParent && !nested) {
                  closeReply();
                  return;
                }
                setReplyTo(targetParent);
                setReplyBody("");
                setReplyFiles([]);
                setReplyError(undefined);
              }}
            >
              <Icon
                as={CornerDownRight}
                size={13}
                className="text-muted-foreground"
              />
              <Text className="text-xs text-muted-foreground">Reply</Text>
            </Button>
          </View>
        ) : null}

        {hasThreadContent ? (
          <View className="mt-1 gap-2.5 border-l-2 border-primary/25 pl-3">
            {row.replies?.map((reply) => renderComment(reply, true, row.id))}
            {isReplyingHere ? (
              <CommentComposerCard
                title={`Reply to ${row.author_detail?.name ?? "comment"}`}
                inputLabel="Reply to comment"
                placeholder="Write a reply..."
                submitLabel="Reply"
                autoFocus
                body={replyBody}
                onChangeBody={setReplyBody}
                mentionOptions={mentionOptions}
                mentionError={people.error}
                submitError={replyError}
                files={replyFiles}
                onPickImages={() => {
                  void pickImages()
                    .then((selected) =>
                      setReplyFiles((old) => [...old, ...selected]),
                    )
                    .catch(setReplyError);
                }}
                onPickFiles={() => {
                  void pickFiles()
                    .then((selected) =>
                      setReplyFiles((old) => [...old, ...selected]),
                    )
                    .catch(setReplyError);
                }}
                onRemoveFile={(index) =>
                  setReplyFiles((old) => old.filter((_, i) => i !== index))
                }
                busy={busy}
                editing={false}
                replying
                onCancelContext={closeReply}
                onSubmit={() => void submitReply(row.id)}
              />
            ) : null}
          </View>
        ) : null}
      </View>
    );

    if (nested) {
      return (
        <View
          key={row.id}
          className="rounded-2xl border border-border/50 bg-muted/35 p-3.5"
        >
          {content}
        </View>
      );
    }

    return (
      <Card
        key={row.id}
        className="rounded-2xl border-border/70 bg-card p-3.5 shadow-none"
      >
        {content}
      </Card>
    );
  }

  return (
    <View className="flex-1 justify-between gap-3">
      <View className="gap-3">
        <ApiFeedback
          error={query.error ?? error ?? remove.error}
          loading={query.isLoading}
          skeletonVariant="comments"
          onRetry={() => void query.refetch()}
        />
        {rows.map((row) => renderComment(row))}
        {!query.isLoading && !query.isError && rows.length === 0 ? (
          <Card className="items-center gap-2 rounded-2xl border-dashed border-border/80 p-6 shadow-none">
            <View className="size-10 items-center justify-center rounded-full bg-primary/10">
              <Icon as={MessageSquare} size={18} className="text-primary" />
            </View>
            <Text className="text-sm font-semibold text-foreground">
              No comments yet
            </Text>
            <Text className="text-center text-xs text-muted-foreground">
              Start the conversation below.
            </Text>
          </Card>
        ) : null}
        <LoadMore {...query} />
      </View>
      {canAdd ? (
        <CommentComposerCard
          inputLabel="Comment"
          body={body}
          onChangeBody={setBody}
          mentionOptions={mentionOptions}
          mentionError={people.error}
          files={files}
          onPickImages={() => {
            void pickImages()
              .then((selected) => setFiles((old) => [...old, ...selected]))
              .catch(setError);
          }}
          onPickFiles={() => {
            void pickFiles()
              .then((selected) => setFiles((old) => [...old, ...selected]))
              .catch(setError);
          }}
          onRemoveFile={(index) =>
            setFiles((old) => old.filter((_, i) => i !== index))
          }
          busy={busy}
          editing={false}
          replying={false}
          compact
          onCancelContext={() => {
            setBody("");
            setFiles([]);
          }}
          onSubmit={() => void submitTopLevel()}
        />
      ) : null}
    </View>
  );
}
