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
  useAddTaskComment,
  useDeleteTaskComment,
  useExtraTaskAction,
  useTaskComments,
  useTaskMentionableUsers,
} from "@/lib/api/hooks/use-pms";
import type { TaskScope } from "@/lib/api/tasks";
import type { SprintTaskComment } from "@/lib/api/types";
import { pickFiles, type UploadFile } from "@/lib/api/uploads";
import { useAttachInfiniteScroll } from "@/hooks/use-infinite-scroll";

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
      setBody("");
      setFiles([]);
      setParent(undefined);
      setEditing(undefined);
    } catch (err) {
      setError(err);
    }
  }
  function comment(row: SprintTaskComment, nested = false) {
    return (
      <Card
        key={row.id}
        className={`gap-2 rounded-xl p-3 shadow-none ${nested ? "ml-4 bg-muted/30" : ""}`}
      >
        <Text className="text-xs font-semibold text-primary">
          {row.author_detail?.name ?? "Member"}
        </Text>
        <Text className="text-sm leading-5">
          {row.body?.replace(/@\[([^\]]+)\]\(membership:\d+\)/g, "@$1") ||
            "(Attachment)"}
        </Text>
        {row.comment_attachments?.map((attachment) => (
          <Button
            key={attachment.id}
            variant="link"
            onPress={() => {
              const url = resolveMediaUrl(attachment.file);
              if (url) void WebBrowser.openBrowserAsync(url).catch(setError);
            }}
          >
            <Text className="text-xs">Open attachment</Text>
          </Button>
        ))}
        <View className="flex-row flex-wrap gap-2">
          {canAdd && !nested ? (
            <Button
              variant="ghost"
              size="sm"
              onPress={() => {
                setParent(row.id);
                setEditing(undefined);
                setBody("");
              }}
            >
              <Text>Reply</Text>
            </Button>
          ) : null}
          {canChange ? (
            <Button
              variant="ghost"
              size="sm"
              onPress={() => {
                setEditing(row.id);
                setParent(row.parent ?? undefined);
                setBody(row.body ?? "");
              }}
            >
              <Text>Edit</Text>
            </Button>
          ) : null}
          {canDelete ? (
            <ConfirmAction
              title="Delete comment?"
              onConfirm={() => remove.mutateAsync(row.id)}
            >
              Delete
            </ConfirmAction>
          ) : null}
        </View>
        {row.replies?.map((reply) => comment(reply, true))}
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
        <Card className="gap-3 rounded-xl p-3 shadow-none">
          {parent || editing ? (
            <View className="flex-row items-center justify-between">
              <Text className="text-xs">
                {editing ? "Editing comment" : "Replying to comment"}
              </Text>
              <Button
                variant="ghost"
                size="sm"
                onPress={() => {
                  setParent(undefined);
                  setEditing(undefined);
                  setBody("");
                }}
              >
                <Text>Cancel</Text>
              </Button>
            </View>
          ) : null}
          <Input
            accessibilityLabel="Comment"
            value={body}
            onChangeText={setBody}
            placeholder="Write a comment..."
            multiline
          />
          <Select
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
                  label={person.name}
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
                  .then((selected) => setFiles((old) => [...old, ...selected]))
                  .catch(setError);
              }}
            >
              <Text>Attach</Text>
            </Button>
            <Button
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
      {rows.map((row) => comment(row))}
      <LoadMore {...query} />
    </View>
  );
}
