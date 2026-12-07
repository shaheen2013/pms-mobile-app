import * as WebBrowser from "expo-web-browser";
import { CornerDownRight, PencilLine } from "lucide-react-native";
import { useState } from "react";
import { View } from "react-native";
import { ApiFeedback, LoadMore } from "@/components/ui/api-feedback";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  CommentAttachmentRow,
  CommentAuthorHeader,
  CommentComposerCard,
  CommentReactionBar,
  formatCommentBody,
} from "@/components/ui/comment-ui";
import { ConfirmAction } from "@/components/ui/confirm-action";
import { Icon } from "@/components/ui/icon";
import { Text } from "@/components/ui/text";
import { useAttachInfiniteScroll } from "@/hooks/use-infinite-scroll";
import { resolveMediaUrl } from "@/lib/api/config";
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
import { pickFiles, type UploadFile } from "@/lib/api/uploads";
import { useBoardCommentAction, useBoardMentionableUsers } from "./queries";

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
  const query = useBoardTaskComments(unitId, boardId, columnId, taskId);
  useAttachInfiniteScroll(query);
  const people = useBoardMentionableUsers(unitId, boardId, columnId, taskId);
  const me = useCurrentEmployee();
  const add = useCreateBoardTaskComment(unitId, boardId, columnId, taskId);
  const remove = useDeleteBoardTaskComment(unitId, boardId, columnId, taskId);
  const extra = useBoardCommentAction(unitId, boardId, columnId, taskId);
  const react = useToggleBoardTaskCommentReaction(unitId, boardId, taskId);
  const [body, setBody] = useState("");
  const [files, setFiles] = useState<UploadFile[]>([]);
  const [parent, setParent] = useState<number>();
  const [editing, setEditing] = useState<number>();
  const [error, setError] = useState<unknown>();
  const busy = add.isPending || extra.isPending;

  function reset() {
    setBody("");
    setFiles([]);
    setParent(undefined);
    setEditing(undefined);
  }

  async function submit() {
    if (!body.trim() && !files.length) {
      setError(new Error("Write a comment or attach a file."));
      return;
    }
    setError(undefined);
    const input = {
      body: body.trim(),
      files,
      parent_id: parent,
      mentioned_ids: [
        ...new Set(
          [...body.matchAll(/@\[[^\]]+\]\(membership:(\d+)\)/g)].map((match) =>
            Number(match[1]),
          ),
        ),
      ],
      mention_everyone: /(^|\s)@everyone\b/.test(body),
    };
    try {
      if (editing)
        await extra.mutateAsync({ kind: "edit", commentId: editing, input });
      else await add.mutateAsync(input);
      reset();
    } catch (err) {
      setError(err);
    }
  }

  function renderComment(row: SprintTaskComment, nested = false) {
    const own = Boolean(
      me.data?.email &&
        row.author_detail?.email?.toLowerCase() === me.data.email.toLowerCase(),
    );
    const reactions = (
      row as SprintTaskComment & { reactions?: BoardCommentReactionGroup[] }
    ).reactions;
    const textBody = formatCommentBody(row.body);

    const content = (
      <View className="gap-2.5">
        <View className="flex-row items-start justify-between gap-2">
          <View className="flex-1">
            <CommentAuthorHeader
              name={row.author_detail?.name ?? "Member"}
              image={row.author_detail?.image}
              createdAt={row.created_at}
              own={own}
              compact={nested}
            />
          </View>
          {canEdit && (own || canManage) ? (
            <View className="flex-row items-center gap-0.5">
              {own ? (
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-8 rounded-full"
                  accessibilityLabel={`Edit comment ${row.id}`}
                  onPress={() => {
                    reset();
                    setEditing(row.id);
                    setParent(row.parent ?? undefined);
                    setBody(formatCommentBody(row.body));
                  }}
                >
                  <Icon
                    as={PencilLine}
                    size={14}
                    className="text-muted-foreground"
                  />
                </Button>
              ) : null}
              <ConfirmAction
                title="Delete comment?"
                triggerVariant="ghost"
                triggerSize="sm"
                triggerClassName="h-8 rounded-full px-2 text-destructive"
                onConfirm={() => remove.mutateAsync(row.id)}
              >
                Delete
              </ConfirmAction>
            </View>
          ) : null}
        </View>

        <Text className="text-sm leading-6 text-foreground">
          {textBody || "(Attachment)"}
        </Text>

        {row.comment_attachments?.map((attachment) => (
          <CommentAttachmentRow
            key={attachment.id}
            file={attachment.file}
            onOpen={() => {
              const url = resolveMediaUrl(attachment.file);
              if (url) void WebBrowser.openBrowserAsync(url).catch(setError);
            }}
            rightAction={
              canEdit && (own || canManage) ? (
                <ConfirmAction
                  title="Remove attachment?"
                  onConfirm={() =>
                    extra.mutateAsync({
                      kind: "attachment",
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

        <CommentReactionBar
          commentId={row.id}
          reactions={Array.isArray(reactions) ? reactions : []}
          canReact={canEdit}
          pending={react.isPending}
          onReact={(reaction) => react.mutate({ commentId: row.id, reaction })}
          extraActions={
            canEdit && !nested ? (
              <Button
                variant="ghost"
                size="sm"
                className="h-8 gap-1 rounded-full px-2.5"
                onPress={() => {
                  reset();
                  setParent(row.id);
                }}
              >
                <Icon
                  as={CornerDownRight}
                  size={13}
                  className="text-muted-foreground"
                />
                <Text className="text-xs text-muted-foreground">Reply</Text>
              </Button>
            ) : null
          }
        />

        {(row.replies?.length ?? 0) > 0 ? (
          <View className="mt-1 gap-3 border-l-2 border-primary/20 pl-3">
            {row.replies?.map((reply) => renderComment(reply, true))}
          </View>
        ) : null}
      </View>
    );

    if (nested) {
      return (
        <View
          key={row.id}
          className="rounded-xl bg-muted/35 p-3"
        >
          {content}
        </View>
      );
    }

    return (
      <Card
        key={row.id}
        className="rounded-2xl border-border/80 p-4 shadow-sm shadow-black/5"
      >
        {content}
      </Card>
    );
  }

  return (
    <View className="gap-3">
      <ApiFeedback
        error={error ?? query.error ?? remove.error ?? react.error}
        loading={query.isLoading}
        onRetry={() => void query.refetch()}
      />
      {canEdit ? (
        <CommentComposerCard
          inputLabel="Board comment"
          body={body}
          onChangeBody={setBody}
          mentionOptions={
            people.data?.map((person) => ({
              id: person.id,
              label: person.full_name ?? person.name ?? "Member",
            })) ?? []
          }
          mentionError={people.error}
          files={files}
          onPickFiles={() => {
            void pickFiles()
              .then((picked) => setFiles((old) => [...old, ...picked]))
              .catch(setError);
          }}
          onRemoveFile={(index) =>
            setFiles((old) => old.filter((_, i) => i !== index))
          }
          busy={busy}
          editing={editing !== undefined}
          replying={parent !== undefined}
          onCancelContext={reset}
          onSubmit={() => void submit()}
        />
      ) : null}
      {query.data?.pages
        .flatMap((page) => page.results)
        .map((row) => renderComment(row))}
      {!query.isLoading &&
      !query.isError &&
      !query.data?.pages.some((page) => page.results.length) ? (
        <Card className="items-center rounded-2xl border-dashed p-6 shadow-none">
          <Text className="text-xs text-muted-foreground">
            No comments yet. Start the conversation above.
          </Text>
        </Card>
      ) : null}
      <LoadMore {...query} />
    </View>
  );
}
