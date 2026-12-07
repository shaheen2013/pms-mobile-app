import {
  AtSign,
  ExternalLink,
  MessageSquare,
  Paperclip,
  Send,
  SmilePlus,
  X,
} from "lucide-react-native";
import { useState } from "react";
import { View } from "react-native";
import { ApiFeedback } from "@/components/ui/api-feedback";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Text } from "@/components/ui/text";
import { messageText } from "@/lib/api/communication";
import { resolveMediaUrl } from "@/lib/api/config";
import {
  BOARD_COMMENT_REACTIONS,
  type BoardCommentReaction,
  type BoardCommentReactionGroup,
} from "@/lib/api/types";
import type { UploadFile } from "@/lib/api/uploads";
import { cn } from "@/lib/utils";

export const COMMENT_REACTION_META: Record<
  BoardCommentReaction,
  { label: string; emoji: string }
> = {
  like: { label: "Like", emoji: String.fromCodePoint(0x1f44d) },
  love: { label: "Love", emoji: String.fromCodePoint(0x2764, 0xfe0f) },
  haha: { label: "Haha", emoji: String.fromCodePoint(0x1f602) },
  wow: { label: "Wow", emoji: String.fromCodePoint(0x1f62e) },
  sad: { label: "Sad", emoji: String.fromCodePoint(0x1f622) },
  angry: { label: "Angry", emoji: String.fromCodePoint(0x1f620) },
  celebrate: { label: "Celebrate", emoji: String.fromCodePoint(0x1f389) },
};

/**
 * Extracts readable comment text from either BlockNote JSON arrays/objects
 * or plain text with `@[Name](membership:id)` tokens.
 */
export function formatCommentBody(raw?: string | null): string {
  if (!raw) return "";
  const parsed = messageText(raw);
  return parsed.replace(/@\[([^\]]+)\]\(membership:\d+\)/g, "@$1").trim();
}

function authorInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function attachmentFileName(raw: string): string {
  const clean = raw.split("?")[0] ?? raw;
  const last = clean.split("/").filter(Boolean).pop();
  if (!last) return "Attachment";
  try {
    return decodeURIComponent(last);
  } catch {
    return last;
  }
}

export function CommentAuthorHeader({
  name,
  image,
  createdAt,
  own,
  compact = false,
}: {
  name: string;
  image?: string | null;
  createdAt?: string | null;
  own?: boolean;
  compact?: boolean;
}) {
  const uri = resolveMediaUrl(image);
  const formattedTime = createdAt
    ? new Date(createdAt).toLocaleString([], {
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "";

  return (
    <View className="flex-row items-center gap-2.5">
      <Avatar alt={name} className={compact ? "size-7" : "size-8"}>
        {uri ? <AvatarImage source={{ uri }} /> : null}
        <AvatarFallback className="bg-primary/12">
          <Text
            className={cn(
              "font-bold text-primary",
              compact ? "text-[10px]" : "text-xs",
            )}
          >
            {authorInitials(name)}
          </Text>
        </AvatarFallback>
      </Avatar>
      <View className="flex-1 gap-0.5">
        <View className="flex-row items-center gap-1.5">
          <Text
            numberOfLines={1}
            className="shrink text-xs font-semibold text-foreground"
          >
            {name}
          </Text>
          {own ? (
            <Badge variant="secondary" className="rounded-full px-1.5 py-0">
              <Text className="text-[9px] font-semibold text-primary">You</Text>
            </Badge>
          ) : null}
        </View>
        {formattedTime ? (
          <Text className="text-[10px] text-muted-foreground">
            {formattedTime}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

export function CommentAttachmentRow({
  file,
  onOpen,
  rightAction,
}: {
  file: string;
  onOpen: () => void;
  rightAction?: React.ReactNode;
}) {
  return (
    <View className="flex-row items-center gap-2">
      <Button
        variant="outline"
        size="sm"
        className="h-9 flex-1 justify-between gap-2 rounded-xl border-border/80 bg-muted/30 px-3 shadow-none"
        onPress={onOpen}
      >
        <View className="flex-1 flex-row items-center gap-2">
          <Icon as={Paperclip} size={13} className="text-primary" />
          <Text
            numberOfLines={1}
            className="flex-1 text-left text-xs font-medium text-foreground"
          >
            {attachmentFileName(file)}
          </Text>
        </View>
        <Icon as={ExternalLink} size={13} className="text-muted-foreground" />
      </Button>
      {rightAction}
    </View>
  );
}

/**
 * Interactive emoji reaction strip + expandable 7-emoji picker tray
 * (`like`, `love`, `haha`, `wow`, `sad`, `angry`, `celebrate`).
 */
export function CommentReactionBar({
  commentId,
  reactions = [],
  canReact,
  pending = false,
  onReact,
  extraActions,
}: {
  commentId: number;
  reactions?: readonly BoardCommentReactionGroup[];
  canReact: boolean;
  pending?: boolean;
  onReact: (reaction: BoardCommentReaction) => void;
  extraActions?: React.ReactNode;
}) {
  const [pickerOpen, setPickerOpen] = useState(false);
  const mine = new Set(
    reactions
      .filter((group) => group.reacted_by_me)
      .map((group) => group.reaction),
  );

  return (
    <View className="gap-2 pt-0.5">
      {pickerOpen ? (
        <View className="flex-row flex-wrap items-center gap-1 self-start rounded-2xl border border-border/80 bg-card p-1.5 shadow-md shadow-black/10">
          {BOARD_COMMENT_REACTIONS.map((reaction) => {
            const meta = COMMENT_REACTION_META[reaction];
            const selected = mine.has(reaction);
            return (
              <Button
                key={reaction}
                variant="ghost"
                size="icon"
                disabled={pending}
                className={cn(
                  "size-9 rounded-full",
                  selected && "border border-primary/40 bg-primary/12",
                )}
                accessibilityLabel={`React ${meta.label} to comment ${commentId}`}
                accessibilityState={{ selected }}
                onPress={() => {
                  setPickerOpen(false);
                  onReact(reaction);
                }}
              >
                <Text className="text-lg leading-none">{meta.emoji}</Text>
              </Button>
            );
          })}
        </View>
      ) : null}

      <View className="flex-row flex-wrap items-center gap-1.5">
        {reactions.map((group) => {
          const meta = COMMENT_REACTION_META[group.reaction] ?? {
            label: group.reaction,
            emoji: String.fromCodePoint(0x1f44d),
          };
          return (
            <Button
              key={group.reaction}
              variant="outline"
              size="sm"
              disabled={!canReact || pending}
              className={cn(
                "h-8 gap-1.5 rounded-full px-2.5 shadow-none",
                group.reacted_by_me
                  ? "border-primary/45 bg-primary/10"
                  : "border-border/80 bg-muted/35",
              )}
              accessibilityLabel={`${meta.label} ${group.count}`}
              accessibilityState={{ selected: group.reacted_by_me }}
              onPress={() => onReact(group.reaction)}
            >
              <Text className="text-sm leading-none">{meta.emoji}</Text>
              <Text
                className={cn(
                  "text-xs font-semibold",
                  group.reacted_by_me ? "text-primary" : "text-foreground",
                )}
              >
                {group.count}
              </Text>
            </Button>
          );
        })}

        {canReact ? (
          <Button
            variant="outline"
            size="sm"
            disabled={pending}
            className={cn(
              "h-8 gap-1 rounded-full border-dashed px-2.5 shadow-none",
              pickerOpen
                ? "border-primary bg-primary/10"
                : "border-border/80 bg-background",
            )}
            accessibilityLabel={`React to comment ${commentId}`}
            accessibilityState={{ expanded: pickerOpen }}
            onPress={() => setPickerOpen((prev) => !prev)}
          >
            <Icon
              as={SmilePlus}
              size={14}
              className={pickerOpen ? "text-primary" : "text-muted-foreground"}
            />
          </Button>
        ) : null}

        {extraActions}
      </View>
    </View>
  );
}

/**
 * Builds the `SprintTaskCommentInput` payload (body, parent_id, mentioned_ids,
 * mention_everyone, files) shared by top-level, inline reply, and edit forms.
 */
export function buildCommentInput(
  body: string,
  files: readonly UploadFile[],
  parentId?: number,
) {
  return {
    body: body.trim(),
    files: [...files],
    parent_id: parentId,
    mentioned_ids: [
      ...new Set(
        [...body.matchAll(/@\[[^\]]+\]\(membership:(\d+)\)/g)].map((match) =>
          Number(match[1]),
        ),
      ),
    ],
    mention_everyone: /(^|\s)@everyone\b/.test(body),
  };
}

export function CommentComposerCard({
  title,
  inputLabel,
  placeholder = "Write a comment...",
  submitLabel,
  autoFocus = false,
  body,
  onChangeBody,
  mentionOptions,
  mentionError,
  submitError,
  files,
  onPickFiles,
  onRemoveFile,
  busy,
  editing,
  replying,
  onCancelContext,
  onSubmit,
}: {
  title?: string;
  inputLabel: string;
  placeholder?: string;
  submitLabel?: string;
  autoFocus?: boolean;
  body: string;
  onChangeBody: (next: string | ((prev: string) => string)) => void;
  mentionOptions: readonly { id: number; label: string }[];
  mentionError?: unknown;
  submitError?: unknown;
  files: readonly UploadFile[];
  onPickFiles: () => void;
  onRemoveFile: (index: number) => void;
  busy: boolean;
  editing: boolean;
  replying: boolean;
  onCancelContext: () => void;
  onSubmit: () => void;
}) {
  const headerTitle =
    title ??
    (editing
      ? "Edit comment"
      : replying
        ? "Reply to comment"
        : "Join the conversation");
  const actionLabel =
    submitLabel ?? (editing ? "Save comment" : replying ? "Reply" : "Post comment");

  return (
    <Card className="gap-3 rounded-2xl border-border/80 p-4 shadow-sm shadow-black/5">
      <View className="flex-row items-center justify-between gap-2">
        <View className="flex-1 flex-row items-center gap-2">
          <View className="size-7 items-center justify-center rounded-xl bg-primary/12">
            <Icon as={MessageSquare} size={14} className="text-primary" />
          </View>
          <Text numberOfLines={1} className="flex-1 text-sm font-semibold text-foreground">
            {headerTitle}
          </Text>
        </View>
        {editing || replying ? (
          <Button
            variant="ghost"
            size="sm"
            className="h-8 gap-1 rounded-full px-2.5"
            onPress={onCancelContext}
          >
            <Icon as={X} size={13} className="text-muted-foreground" />
            <Text className="text-xs">Cancel</Text>
          </Button>
        ) : null}
      </View>

      <Input
        accessibilityLabel={inputLabel}
        placeholder={placeholder}
        value={body}
        onChangeText={onChangeBody}
        autoFocus={autoFocus}
        multiline
        className="min-h-20 rounded-xl bg-muted/25 py-2.5"
      />

      {files.length > 0 ? (
        <View className="flex-row flex-wrap gap-1.5">
          {files.map((file, index) => (
            <Button
              key={`${file.uri}-${index}`}
              variant="secondary"
              size="sm"
              className="h-8 gap-1.5 rounded-full px-3"
              onPress={() => onRemoveFile(index)}
            >
              <Icon as={Paperclip} size={12} className="text-primary" />
              <Text numberOfLines={1} className="max-w-44 text-xs">
                {file.name}
              </Text>
              <Icon as={X} size={12} className="text-muted-foreground" />
            </Button>
          ))}
        </View>
      ) : null}

      <ApiFeedback error={submitError ?? mentionError} />

      <View className="flex-row items-center gap-2">
        <Select
          value={undefined}
          onValueChange={(option) => {
            if (option)
              onChangeBody(
                (old) =>
                  `${old}${old && !old.endsWith(" ") ? " " : ""}@${option.value === "everyone" ? "everyone" : `[${option.label}](membership:${option.value})`} `,
              );
          }}
        >
          <SelectTrigger
            accessibilityLabel="Mention a teammate"
            className="h-10 rounded-xl border-border/80 bg-background px-3 shadow-none"
          >
            <View className="flex-row items-center gap-1.5">
              <Icon as={AtSign} size={14} className="text-muted-foreground" />
              <SelectValue placeholder="Mention" />
            </View>
          </SelectTrigger>
          <SelectContent className="rounded-xl">
            <SelectItem value="everyone" label="everyone" />
            {mentionOptions.map((person) => (
              <SelectItem
                key={person.id}
                value={String(person.id)}
                label={person.label}
              />
            ))}
          </SelectContent>
        </Select>

        <Button
          variant="outline"
          size="icon"
          className="size-10 rounded-xl"
          accessibilityLabel="Attach file"
          disabled={busy}
          onPress={onPickFiles}
        >
          <Icon as={Paperclip} size={16} />
        </Button>

        <Button
          variant="navy"
          className="h-10 flex-1 gap-1.5 rounded-xl"
          disabled={busy}
          onPress={onSubmit}
        >
          <Icon as={Send} size={14} className="text-white" />
          <Text className="text-xs font-semibold text-white">
            {busy ? "Saving..." : actionLabel}
          </Text>
        </Button>
      </View>
    </Card>
  );
}
