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
  formatCommentBody,
} from "@/components/ui/comment-ui";
import { ConfirmAction } from "@/components/ui/confirm-action";
import { Icon } from "@/components/ui/icon";
import { Text } from "@/components/ui/text";
import { useAttachInfiniteScroll } from "@/hooks/use-infinite-scroll";
import { resolveMediaUrl } from "@/lib/api/config";
import {
  useAddTaskComment,
  useDeleteTaskComment,
  useExtraTaskAction,
  useTaskComments,
  useTaskMentionableUsers,
} from "@/lib/api/hooks/use-pms";
import type { TaskScope } from "@/lib/api/tasks";
import type { SprintTaskComment } from "@/lib/api/types";
import { pickFiles, type UploadFile } from "@/lib/api/uploads";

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
  const add = useAddTaskComment(scope);
  const remove = useDeleteTaskComment(scope);
  const extra = useExtraTaskAction(scope);
  const [body, setBody] = useState("");
  const [files, setFiles] = useState<UploadFile[]>([]);
  const [parent, setParent] = useState<number>();
  const [editing, setEditing] = useState<number>();
  const [error, setError] = useState<unknown>();
  const rows = query.data?.pages.flatMap((p) => p.results) ?? [];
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
    const mentioned = [
      ...body.matchAll(/@\[[^\]]+\]\(membership:(\d+)\)/g),
    ].map((match) => Number(match[1]));
    const input = {
      body: body.trim(),
      files,
      mentioned_ids: [...new Set(mentioned)],
      mention_everyone: /(^|\s)@everyone\b/.test(body),
      parent_id: parent,
    };
    try {
      setError(undefined);
      if (editing)
        await extra.mutateAsync({
          kind: "edit-comment",
          commentId: editing,
          input,
        });
      else await add.mutateAsync(input);
      reset();
    } catch (err) {
      setError(err);
    }
  }

  function renderComment(row: SprintTaskComment, nested = false) {
    const textBody = formatCommentBody(row.body);
    const content = (
      <View className="gap-2.5">
        <View className="flex-row items-start justify-between gap-2">
          <View className="flex-1">
            <CommentAuthorHeader
              name={row.author_detail?.name ?? "Member"}
              image={row.author_detail?.image}
              createdAt={row.created_at}
              compact={nested}
            />
          </View>
          {canChange || canDelete ? (
            <View className="flex-row items-center gap-0.5">
              {canChange ? (
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-8 rounded-full"
                  accessibilityLabel={`Edit comment ${row.id}`}
                  onPress={() => {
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
              {canDelete ? (
                <ConfirmAction
                  title="Delete comment?"
                  triggerVariant="ghost"
                  triggerSize="sm"
                  triggerClassName="h-8 rounded-full px-2 text-destructive"
                  onConfirm={() => remove.mutateAsync(row.id)}
                >
                  Delete
                </ConfirmAction>
              ) : null}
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
          />
        ))}

        {canAdd && !nested ? (
          <View className="flex-row items-center">
            <Button
              variant="ghost"
              size="sm"
              className="h-8 gap-1 rounded-full px-2.5"
              onPress={() => {
                setParent(row.id);
                setEditing(undefined);
                setBody("");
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

        {(row.replies?.length ?? 0) > 0 ? (
          <View className="mt-1 gap-3 border-l-2 border-primary/20 pl-3">
            {row.replies?.map((reply) => renderComment(reply, true))}
          </View>
        ) : null}
      </View>
    );

    if (nested) {
      return (
        <View key={row.id} className="rounded-xl bg-muted/35 p-3">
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
        error={query.error ?? error ?? remove.error}
        loading={query.isLoading}
        onRetry={() => void query.refetch()}
      />
      {canAdd || editing ? (
        <CommentComposerCard
          inputLabel="Comment"
          body={body}
          onChangeBody={setBody}
          mentionOptions={
            people.data?.map((person) => ({
              id: person.id,
              label: person.name,
            })) ?? []
          }
          mentionError={people.error}
          files={files}
          onPickFiles={() => {
            void pickFiles()
              .then((selected) => setFiles((old) => [...old, ...selected]))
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
      {rows.map((row) => renderComment(row))}
      <LoadMore {...query} />
    </View>
  );
}
