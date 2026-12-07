import * as WebBrowser from "expo-web-browser";
import { useState } from "react";
import { View } from "react-native";
import { ApiFeedback, LoadMore } from "@/components/ui/api-feedback";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmAction } from "@/components/ui/confirm-action";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Text } from "@/components/ui/text";
import { resolveMediaUrl } from "@/lib/api/config";
import {
  useBoardTaskComments,
  useCreateBoardTaskComment,
  useDeleteBoardTaskComment,
  useToggleBoardTaskCommentReaction,
} from "@/lib/api/hooks/use-boards-blockers";
import { useCurrentEmployee } from "@/lib/api/hooks/use-business-units";
import {
  BOARD_COMMENT_REACTIONS,
  type BoardCommentReactionGroup,
  type SprintTaskComment,
} from "@/lib/api/types";
import { pickFiles, type UploadFile } from "@/lib/api/uploads";
import { useAttachInfiniteScroll } from "@/hooks/use-infinite-scroll";
import { useBoardMentionableUsers, useBoardCommentAction } from "./queries";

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
  function comment(row: SprintTaskComment, nested = false) {
    const own = Boolean(
      me.data?.email &&
      row.author_detail?.email?.toLowerCase() === me.data.email.toLowerCase(),
    );
    const reactions = (
      row as SprintTaskComment & { reactions?: BoardCommentReactionGroup[] }
    ).reactions;
    return (
      <Card
        key={row.id}
        className={`gap-3 rounded-2xl p-4 shadow-none ${nested ? "ml-3 bg-muted/30" : ""}`}
      >
        <View className="flex-row items-center justify-between gap-2">
          <Text className="flex-1 text-xs font-semibold text-primary">
            {row.author_detail?.name ?? "Member"}
          </Text>
          <Text className="text-[10px] text-muted-foreground">
            {row.created_at
              ? new Date(row.created_at).toLocaleDateString()
              : ""}
          </Text>
        </View>
        <Text className="text-sm leading-5">
          {row.body?.replace(/@\[([^\]]+)\]\(membership:\d+\)/g, "@$1") ||
            "(Attachment)"}
        </Text>
        {row.comment_attachments?.map((attachment) => (
          <View key={attachment.id} className="flex-row items-center gap-2">
            <Button
              variant="outline"
              className="flex-1"
              onPress={() => {
                const url = resolveMediaUrl(attachment.file);
                if (url) void WebBrowser.openBrowserAsync(url).catch(setError);
              }}
            >
              <Text className="text-xs">Open attachment</Text>
            </Button>
            {canEdit && (own || canManage) ? (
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
            ) : null}
          </View>
        ))}
        <View className="flex-row flex-wrap items-center gap-1">
          {canEdit && !nested ? (
            <Button
              variant="ghost"
              size="sm"
              onPress={() => {
                reset();
                setParent(row.id);
              }}
            >
              <Text>Reply</Text>
            </Button>
          ) : null}
          {canEdit && own ? (
            <Button
              variant="ghost"
              size="sm"
              onPress={() => {
                reset();
                setEditing(row.id);
                setParent(row.parent ?? undefined);
                setBody(row.body ?? "");
              }}
            >
              <Text>Edit</Text>
            </Button>
          ) : null}
          {canEdit && (own || canManage) ? (
            <ConfirmAction
              title="Delete comment?"
              onConfirm={() => remove.mutateAsync(row.id)}
            >
              Delete
            </ConfirmAction>
          ) : null}
          {canEdit ? (
            <Select
              value={undefined}
              onValueChange={(option) => {
                if (option)
                  react.mutate({
                    commentId: row.id,
                    reaction:
                      option.value as (typeof BOARD_COMMENT_REACTIONS)[number],
                  });
              }}
            >
              <SelectTrigger
                className="h-9 w-28"
                accessibilityLabel={`React to comment ${row.id}`}
              >
                <SelectValue placeholder="React" />
              </SelectTrigger>
              <SelectContent>
                {BOARD_COMMENT_REACTIONS.map((reaction) => (
                  <SelectItem
                    key={reaction}
                    value={reaction}
                    label={reaction}
                  />
                ))}
              </SelectContent>
            </Select>
          ) : null}
        </View>
        {Array.isArray(reactions) ? (
          <View className="flex-row flex-wrap gap-1">
            {reactions.map((group) => (
              <Button
                key={group.reaction}
                size="sm"
                variant={group.reacted_by_me ? "secondary" : "outline"}
                disabled={!canEdit || react.isPending}
                onPress={() =>
                  react.mutate({ commentId: row.id, reaction: group.reaction })
                }
              >
                <Text className="text-xs">
                  {group.reaction} {group.count}
                </Text>
              </Button>
            ))}
          </View>
        ) : null}
        {row.replies?.map((reply) => comment(reply, true))}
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
        <Card className="gap-3 rounded-2xl p-4 shadow-none">
          <View className="flex-row items-center justify-between">
            <Text className="text-sm font-semibold">
              {editing
                ? "Edit comment"
                : parent
                  ? "Reply to comment"
                  : "Join the conversation"}
            </Text>
            {editing || parent ? (
              <Button variant="ghost" size="sm" onPress={reset}>
                <Text>Cancel</Text>
              </Button>
            ) : null}
          </View>
          <Input
            accessibilityLabel="Board comment"
            placeholder="Write a comment..."
            value={body}
            onChangeText={setBody}
            multiline
            className="min-h-20"
          />
          <Select
            value={undefined}
            onValueChange={(option) => {
              if (option)
                setBody(
                  (old) =>
                    `${old}${old && !old.endsWith(" ") ? " " : ""}@${option.value === "everyone" ? "everyone" : `[${option.label}](membership:${option.value})`} `,
                );
            }}
          >
            <SelectTrigger>
              <SelectValue placeholder="Mention a teammate" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="everyone" label="everyone" />
              {people.data?.map((person) => (
                <SelectItem
                  key={person.id}
                  value={String(person.id)}
                  label={person.full_name ?? person.name ?? "Member"}
                />
              ))}
            </SelectContent>
          </Select>
          <ApiFeedback error={people.error} />
          {files.map((file, index) => (
            <Button
              key={`${file.uri}-${index}`}
              variant="outline"
              size="sm"
              onPress={() =>
                setFiles((old) => old.filter((_, i) => i !== index))
              }
            >
              <Text numberOfLines={1}>Remove {file.name}</Text>
            </Button>
          ))}
          <View className="flex-row gap-2">
            <Button
              variant="outline"
              disabled={busy}
              onPress={() => {
                void pickFiles()
                  .then((picked) => setFiles((old) => [...old, ...picked]))
                  .catch(setError);
              }}
            >
              <Text>Attach</Text>
            </Button>
            <Button
              variant="navy"
              className="flex-1"
              disabled={busy}
              onPress={() => void submit()}
            >
              <Text>
                {busy ? "Saving..." : editing ? "Save comment" : "Post comment"}
              </Text>
            </Button>
          </View>
        </Card>
      ) : null}
      {query.data?.pages
        .flatMap((page) => page.results)
        .map((row) => comment(row))}
      {!query.isLoading &&
      !query.isError &&
      !query.data?.pages.some((page) => page.results.length) ? (
        <Text className="p-4 text-center text-xs text-muted-foreground">
          No comments yet.
        </Text>
      ) : null}
      <LoadMore {...query} />
    </View>
  );
}
