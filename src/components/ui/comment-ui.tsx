import * as WebBrowser from "expo-web-browser";
import {
  AtSign,
  CheckSquare,
  CornerDownRight,
  ExternalLink,
  FileText,
  Film,
  ImageOff,
  ImagePlus,
  Maximize2,
  MessageSquare,
  Music,
  Paperclip,
  PencilLine,
  RefreshCw,
  Send,
  Smile,
  SmilePlus,
  Square,
  Users,
  X,
  ZoomIn,
} from "lucide-react-native";
import { type ReactNode, useState } from "react";
import {
  ActivityIndicator,
  Image,
  Linking,
  Pressable,
  ScrollView,
  type TextStyle,
  View,
} from "react-native";
import { ApiFeedback } from "@/components/ui/api-feedback";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { EmojiPickerTray } from "@/components/ui/emoji-picker-tray";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { Text } from "@/components/ui/text";
import { messageText } from "@/lib/api/communication";
import { isRemoteHttpUrl, resolveMediaUrl } from "@/lib/api/config";
import {
  BOARD_COMMENT_REACTIONS,
  type BoardCommentReaction,
  type BoardCommentReactionGroup,
} from "@/lib/api/types";
import {
  fileExtensionLabel,
  isImageFile,
  type UploadFile,
} from "@/lib/api/uploads";
import {
  buildEditedCommentBody,
  EVERYONE_MENTION_ID,
  hasRichTextMedia,
  parseRichTextBlocks,
  type RichBlockNode,
  type RichInlineNode,
  type RichMediaBlockItem,
  type RichMediaKind,
  type RichTableContentNode,
  richBlocksToPlainText,
  safeBlockMediaUrl,
  safeRichLinkHref,
} from "@/lib/rich-text";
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

function formatCommentTimestamp(createdAt?: string | null): string {
  if (!createdAt) return "";
  const date = new Date(createdAt);
  if (Number.isNaN(date.getTime())) return "";
  const diffMinutes = Math.floor((Date.now() - date.getTime()) / 60_000);
  if (diffMinutes >= 0 && diffMinutes < 1) return "Just now";
  if (diffMinutes >= 1 && diffMinutes < 60) return `${diffMinutes}m ago`;
  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours >= 1 && diffHours < 24) return `${diffHours}h ago`;
  return date.toLocaleString([], {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function authorInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function attachmentFileName(raw: string): string {
  if (/^data:/i.test(raw.trim())) return "Image";
  const clean = raw.split("?")[0] ?? raw;
  const last = clean.split("/").filter(Boolean).pop();
  if (!last) return "Attachment";
  try {
    return decodeURIComponent(last);
  } catch {
    return last;
  }
}

const RICH_TEXT_COLORS: Record<string, string> = {
  gray: "#9b9a97",
  brown: "#64473a",
  red: "#e03e3e",
  orange: "#d9730d",
  yellow: "#dfab01",
  green: "#4d6461",
  blue: "#0b6e99",
  purple: "#6940a5",
  pink: "#ad1a72",
};

const RICH_BG_COLORS: Record<string, string> = {
  gray: "#ebeced",
  brown: "#e9e5e3",
  red: "#fbe4e4",
  orange: "#f6e9d9",
  yellow: "#fbf3db",
  green: "#ddedea",
  blue: "#ddebf1",
  purple: "#eae4f2",
  pink: "#f4dfeb",
};

function openExternalLink(url: string) {
  if (/^mailto:/i.test(url)) {
    void Linking.openURL(url).catch(() => undefined);
    return;
  }
  if (isRemoteHttpUrl(url)) {
    void WebBrowser.openBrowserAsync(url).catch(() =>
      Linking.openURL(url).catch(() => undefined),
    );
  }
}

function renderPlainTextWithMentions(
  text: string,
  keyPrefix: string,
  extraStyle?: TextStyle,
): ReactNode {
  const tokenRegex = /(@\[[^\]]+\]\(membership:\d+\)|@everyone\b)/g;
  const parts = text.split(tokenRegex);
  if (parts.length <= 1) {
    return extraStyle ? (
      <Text key={keyPrefix} style={extraStyle}>
        {text}
      </Text>
    ) : (
      text
    );
  }
  return parts.map((part, index) => {
    if (!part) return null;
    if (part === "@everyone") {
      return (
        <Text
          key={`${keyPrefix}-m-${index}`}
          className="font-bold text-planning"
          style={extraStyle}
        >
          @everyone
        </Text>
      );
    }
    const mentionMatch = /^@\[([^\]]+)\]\(membership:\d+\)$/.exec(part);
    if (mentionMatch) {
      return (
        <Text
          key={`${keyPrefix}-m-${index}`}
          className="font-bold text-primary"
          style={extraStyle}
        >
          @{mentionMatch[1]}
        </Text>
      );
    }
    return extraStyle ? (
      <Text key={`${keyPrefix}-t-${index}`} style={extraStyle}>
        {part}
      </Text>
    ) : (
      part
    );
  });
}

function inlineNodeStyle(styles?: RichInlineNode["styles"]): TextStyle | undefined {
  if (!styles) return undefined;
  const decorations: ("underline" | "line-through")[] = [];
  if (styles.underline) decorations.push("underline");
  if (styles.strike) decorations.push("line-through");
  const textColor = RICH_TEXT_COLORS[String(styles.textColor)];
  const bgColor = RICH_BG_COLORS[String(styles.backgroundColor)];
  const backgroundColor =
    bgColor ?? (styles.code ? "rgba(128, 128, 128, 0.14)" : undefined);

  const style: TextStyle = {
    ...(styles.bold ? { fontWeight: "700" } : {}),
    ...(styles.italic ? { fontStyle: "italic" } : {}),
    ...(decorations.length > 0
      ? {
          textDecorationLine:
            decorations.length === 2 ? "underline line-through" : decorations[0],
        }
      : {}),
    ...(styles.code ? { fontFamily: "monospace" } : {}),
    ...(textColor ? { color: textColor } : {}),
    ...(backgroundColor ? { backgroundColor } : {}),
  };
  return Object.keys(style).length > 0 ? style : undefined;
}

function renderInlineContent(
  content: string | RichInlineNode[] | undefined,
  keyPrefix: string,
): ReactNode {
  if (typeof content === "string") {
    return renderPlainTextWithMentions(content, keyPrefix);
  }
  if (!Array.isArray(content) || content.length === 0) return null;

  return content.map((node, index) => {
    const key = `${keyPrefix}-${index}`;
    if (typeof node === "string") {
      return renderPlainTextWithMentions(node, key);
    }
    if (!node || typeof node !== "object") return null;

    if (node.type === "mention") {
      const name =
        node.props?.name ??
        node.props?.full_name ??
        node.props?.label ??
        "";
      if (!name) return null;
      const isEveryone =
        node.props?.id === EVERYONE_MENTION_ID ||
        name.toLowerCase() === "everyone";
      return (
        <Text
          key={key}
          className={cn(
            "font-bold",
            isEveryone ? "text-planning" : "text-primary",
          )}
        >
          @{name}
        </Text>
      );
    }

    if (node.type === "link") {
      const href = safeRichLinkHref(node.href);
      const inner = renderInlineContent(node.content, `${key}-link`);
      if (!href) return <Text key={key}>{inner}</Text>;
      return (
        <Text
          key={key}
          accessibilityRole="link"
          className="text-primary underline"
          onPress={() => openExternalLink(href)}
        >
          {inner}
        </Text>
      );
    }

    const text = typeof node.text === "string" ? node.text : "";
    const style = inlineNodeStyle(node.styles);
    if (!text) return null;
    return renderPlainTextWithMentions(text, key, style);
  });
}

function CommentImageCard({
  uri,
  name,
  caption,
  onOpen,
  rightAction,
  compact = false,
}: {
  uri: string;
  name: string;
  caption?: string;
  onOpen?: () => void;
  rightAction?: ReactNode;
  compact?: boolean;
}) {
  const [previewOpen, setPreviewOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [retryCount, setRetryCount] = useState(0);
  const label = caption?.trim() || name.trim() || "Image";
  const canOpenExternal = Boolean(onOpen && isRemoteHttpUrl(uri));

  return (
    <View className="gap-1.5">
      <View
        className={cn(
          "overflow-hidden bg-muted/30",
          compact
            ? "rounded-xl"
            : "rounded-2xl border border-border/80",
        )}
      >
        {failed ? (
          <View className="items-center justify-center gap-2 bg-muted/40 px-4 py-6">
            <Icon as={ImageOff} size={22} className="text-muted-foreground" />
            <Text className="text-center text-xs font-medium text-muted-foreground">
              Unable to load image
            </Text>
            <View className="flex-row items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                className="h-8 gap-1.5 rounded-xl px-3"
                onPress={() => {
                  setFailed(false);
                  setLoading(true);
                  setRetryCount((count) => count + 1);
                }}
              >
                <Icon as={RefreshCw} size={12} className="text-primary" />
                <Text className="text-xs font-medium text-foreground">
                  Retry
                </Text>
              </Button>
              {canOpenExternal ? (
                <Button
                  variant="outline"
                  size="sm"
                  className="h-8 gap-1.5 rounded-xl px-3"
                  onPress={onOpen}
                >
                  <Icon as={ExternalLink} size={12} className="text-primary" />
                  <Text className="text-xs font-medium text-foreground">
                    Open
                  </Text>
                </Button>
              ) : null}
            </View>
          </View>
        ) : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Preview image ${label}`}
            onPress={() => setPreviewOpen(true)}
            className="relative bg-muted/25 active:opacity-90"
          >
            <Image
              key={retryCount}
              source={{ uri }}
              accessibilityLabel={label}
              className={cn(
                "w-full bg-muted/30",
                compact ? "h-44 min-w-52" : "h-52",
              )}
              resizeMode={compact ? "cover" : "contain"}
              onLoadStart={() => setLoading(true)}
              onLoadEnd={() => setLoading(false)}
              onError={() => {
                setLoading(false);
                setFailed(true);
              }}
            />
            {loading ? (
              <View className="pointer-events-none absolute inset-0 items-center justify-center bg-muted/20">
                <ActivityIndicator size="small" />
              </View>
            ) : null}
            {compact ? (
              <View className="pointer-events-none absolute bottom-2 right-2 size-7 items-center justify-center rounded-full bg-black/55">
                <Icon as={Maximize2} size={13} className="text-white" />
              </View>
            ) : null}
          </Pressable>
        )}

        {!compact ? (
          <View className="flex-row items-center justify-between gap-2 border-t border-border/60 bg-card px-3 py-2">
            <Pressable
              accessibilityRole="button"
              disabled={failed}
              onPress={() => setPreviewOpen(true)}
              className="flex-1 flex-row items-center gap-2"
            >
              <Icon as={ZoomIn} size={14} className="text-primary" />
              <Text
                numberOfLines={1}
                className="flex-1 text-xs font-medium text-foreground"
              >
                {label}
              </Text>
            </Pressable>
            <View className="flex-row items-center gap-1">
              {canOpenExternal ? (
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-7 rounded-lg"
                  accessibilityLabel={`Open ${label} in browser`}
                  onPress={onOpen}
                >
                  <Icon
                    as={ExternalLink}
                    size={13}
                    className="text-muted-foreground"
                  />
                </Button>
              ) : null}
              {rightAction}
            </View>
          </View>
        ) : null}
      </View>

      <Dialog open={previewOpen} onOpenChange={setPreviewOpen}>
        <DialogContent variant="sheet" className="gap-3 px-4 pb-6 pt-3">
          <View className="mx-auto h-1 w-10 rounded-full bg-border" />
          <DialogHeader className="pr-10 text-left">
            <DialogTitle numberOfLines={1} className="text-base">
              {label}
            </DialogTitle>
          </DialogHeader>
          <View className="overflow-hidden rounded-2xl border border-border/70 bg-muted/30">
            <Image
              source={{ uri }}
              accessibilityLabel={`Full image ${label}`}
              className="h-96 w-full"
              resizeMode="contain"
            />
          </View>
          {canOpenExternal ? (
            <Button
              variant="outline"
              className="h-11 gap-2 rounded-xl"
              onPress={onOpen}
            >
              <Icon as={ExternalLink} size={15} className="text-primary" />
              <Text className="font-semibold text-foreground">
                Open original
              </Text>
            </Button>
          ) : null}
        </DialogContent>
      </Dialog>
    </View>
  );
}

function RichMediaBlock({
  type,
  uri,
  name,
  caption,
  compactImages = false,
}: {
  type: RichMediaKind;
  uri: string;
  name: string;
  caption: string;
  compactImages?: boolean;
}) {
  if (type === "image") {
    return (
      <CommentImageCard
        uri={uri}
        name={name || attachmentFileName(uri)}
        caption={caption}
        compact={compactImages}
        onOpen={
          isRemoteHttpUrl(uri) ? () => openExternalLink(uri) : undefined
        }
      />
    );
  }

  const label = caption || name || attachmentFileName(uri);
  const MediaIcon =
    type === "video" ? Film : type === "audio" ? Music : FileText;
  const canOpen = isRemoteHttpUrl(uri);

  return (
    <Pressable
      accessibilityRole="button"
      disabled={!canOpen}
      onPress={() => {
        if (canOpen) openExternalLink(uri);
      }}
      className="flex-row items-center justify-between gap-2.5 rounded-2xl border border-border/75 bg-card px-3 py-2.5 active:bg-muted/50"
    >
      <View className="flex-1 flex-row items-center gap-2.5">
        <View className="size-8 items-center justify-center rounded-xl border border-pastel-info-border bg-pastel-info/70">
          <Icon as={MediaIcon} size={15} className="text-primary" />
        </View>
        <View className="flex-1">
          <Text
            numberOfLines={1}
            className="text-xs font-medium text-foreground"
          >
            {label}
          </Text>
          <Text className="text-micro uppercase text-muted-foreground">
            {type}
          </Text>
        </View>
      </View>
      {canOpen ? (
        <Icon as={ExternalLink} size={14} className="text-muted-foreground" />
      ) : null}
    </Pressable>
  );
}

function RichTableBlock({ content }: { content: RichBlockNode["content"] }) {
  if (!content || typeof content === "string" || Array.isArray(content)) {
    return null;
  }
  const table = content as RichTableContentNode;
  const rows = table.rows ?? [];
  if (rows.length === 0) return null;
  const headerRows = table.headerRows ?? 0;
  const headerCols = table.headerCols ?? 0;

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      className="rounded-xl border border-border/80 bg-card"
    >
      <View>
        {rows.map((row, rowIndex) => (
          <View
            key={rowIndex}
            className={cn(
              "flex-row",
              rowIndex > 0 && "border-t border-border/70",
            )}
          >
            {(row.cells ?? []).map((cell, cellIndex) => {
              const isHeader =
                rowIndex < headerRows || cellIndex < headerCols;
              const cellContent =
                typeof cell === "object" && !Array.isArray(cell)
                  ? cell?.content
                  : cell;
              return (
                <View
                  key={cellIndex}
                  className={cn(
                    "min-w-24 max-w-52 px-2.5 py-1.5",
                    cellIndex > 0 && "border-l border-border/70",
                    isHeader && "bg-muted/60",
                  )}
                >
                  <Text
                    className={cn(
                      "text-xs text-foreground",
                      isHeader && "font-semibold",
                    )}
                  >
                    {renderInlineContent(
                      cellContent,
                      `tbl-${rowIndex}-${cellIndex}`,
                    )}
                  </Text>
                </View>
              );
            })}
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

function renderRichBlocks(
  blocks: readonly RichBlockNode[],
  keyPrefix: string,
  options?: { compactImages?: boolean; textClassName?: string },
): ReactNode[] {
  let numberedIndex = 0;

  return blocks.map((block, index) => {
    const type = block.type ?? "paragraph";
    const key = `${keyPrefix}-b-${index}`;
    if (type === "numberedListItem") {
      numberedIndex += 1;
    } else {
      numberedIndex = 0;
    }

    const inlineContent =
      typeof block.content === "string" || Array.isArray(block.content)
        ? renderInlineContent(block.content, `${key}-in`)
        : null;
    const childNodes =
      Array.isArray(block.children) && block.children.length > 0 ? (
        <View className="mt-1 gap-1.5 pl-3.5">
          {renderRichBlocks(block.children, `${key}-ch`, options)}
        </View>
      ) : null;

    let element: ReactNode = null;

    switch (type) {
      case "image":
      case "video":
      case "audio":
      case "file": {
        const uri = safeBlockMediaUrl(block.props?.url, type);
        if (!uri) {
          return childNodes ? <View key={key}>{childNodes}</View> : null;
        }
        element = (
          <RichMediaBlock
            type={type}
            uri={uri}
            name={typeof block.props?.name === "string" ? block.props.name : ""}
            caption={
              typeof block.props?.caption === "string"
                ? block.props.caption
                : ""
            }
            compactImages={options?.compactImages}
          />
        );
        break;
      }
      case "heading": {
        const level = Number(block.props?.level ?? 1);
        element = (
          <Text
            className={cn(
              "font-bold text-foreground",
              level === 1
                ? "text-base leading-6"
                : level === 2
                  ? "text-sm leading-5"
                  : "text-sm font-semibold leading-5",
            )}
          >
            {inlineContent}
          </Text>
        );
        break;
      }
      case "bulletListItem":
      case "toggleListItem": {
        element = (
          <View className="flex-row items-start gap-2 pl-1">
            <Text className="text-sm leading-5 text-muted-foreground">
              {type === "toggleListItem" ? "▸" : "•"}
            </Text>
            <Text className="flex-1 text-sm leading-5 text-foreground">
              {inlineContent}
            </Text>
          </View>
        );
        break;
      }
      case "numberedListItem": {
        element = (
          <View className="flex-row items-start gap-2 pl-1">
            <Text className="text-sm font-medium leading-5 text-muted-foreground">
              {numberedIndex}.
            </Text>
            <Text className="flex-1 text-sm leading-5 text-foreground">
              {inlineContent}
            </Text>
          </View>
        );
        break;
      }
      case "checkListItem": {
        const checked = Boolean(block.props?.checked);
        element = (
          <View className="flex-row items-start gap-2 pl-0.5">
            <View className="pt-0.5">
              <Icon
                as={checked ? CheckSquare : Square}
                size={15}
                className={checked ? "text-primary" : "text-muted-foreground"}
              />
            </View>
            <Text
              className={cn(
                "flex-1 text-sm leading-5 text-foreground",
                checked && "line-through opacity-70",
              )}
            >
              {inlineContent}
            </Text>
          </View>
        );
        break;
      }
      case "quote": {
        element = (
          <View className="border-l-2 border-border pl-3">
            <Text className="text-sm italic leading-5 text-muted-foreground">
              {inlineContent}
            </Text>
          </View>
        );
        break;
      }
      case "codeBlock": {
        element = (
          <View className="rounded-xl border border-border/60 bg-muted/60 px-3 py-2">
            <Text className="font-mono text-xs leading-5 text-foreground">
              {inlineContent}
            </Text>
          </View>
        );
        break;
      }
      case "divider": {
        element = <View className="my-1 h-px bg-border/80" />;
        break;
      }
      case "table": {
        element = <RichTableBlock content={block.content} />;
        break;
      }
      default: {
        if (!inlineContent) {
          if (!childNodes) return null;
          return <View key={key}>{childNodes}</View>;
        }
        element = (
          <Text
            className={cn(
              "text-sm leading-5 text-foreground",
              options?.textClassName,
            )}
          >
            {inlineContent}
          </Text>
        );
      }
    }

    if (!childNodes) {
      return <View key={key}>{element}</View>;
    }
    return (
      <View key={key} className="gap-1">
        {element}
        {childNodes}
      </View>
    );
  });
}

/**
 * Renders formatted comment bodies: full BlockNote rich-text JSON (including
 * inline images, headings, lists, checklists, tables, links, and mentions
 * created on Web) as well as plain text with `@everyone` and
 * `@[Name](membership:id)` tokens.
 */
export function CommentRichText({
  raw,
  hasAttachments = false,
  compactImages = false,
  textClassName,
}: {
  raw?: string | null;
  hasAttachments?: boolean;
  compactImages?: boolean;
  textClassName?: string;
}) {
  const blocks = parseRichTextBlocks(raw);
  if (blocks) {
    const hasText = richBlocksToPlainText(blocks).trim().length > 0;
    const hasMedia = hasRichTextMedia(raw);
    if (!hasText && !hasMedia) {
      if (hasAttachments) return null;
      return (
        <Text
          className={cn(
            "text-sm italic leading-6 text-muted-foreground",
            textClassName,
          )}
        >
          (Attachment)
        </Text>
      );
    }
    const rendered = renderRichBlocks(blocks, "root", {
      compactImages,
      textClassName,
    }).filter(Boolean);
    if (rendered.length === 1) {
      return <>{rendered[0]}</>;
    }
    return <View className="gap-2">{rendered}</View>;
  }

  const clean = messageText(raw ?? "").trim();
  if (!clean) {
    if (hasAttachments) return null;
    return (
      <Text
        className={cn(
          "text-sm italic leading-6 text-muted-foreground",
          textClassName,
        )}
      >
        (Attachment)
      </Text>
    );
  }

  const tokenRegex = /(@\[[^\]]+\]\(membership:\d+\)|@everyone\b)/g;
  const parts = clean.split(tokenRegex);
  if (parts.length <= 1) {
    return (
      <Text className={cn("text-sm leading-5 text-foreground", textClassName)}>
        {formatCommentBody(raw)}
      </Text>
    );
  }

  return (
    <Text className={cn("text-sm leading-5 text-foreground", textClassName)}>
      {renderPlainTextWithMentions(clean, "plain")}
    </Text>
  );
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
  const formattedTime = formatCommentTimestamp(createdAt);

  return (
    <View className="flex-row items-center gap-2.5">
      <Avatar
        alt={name}
        className={cn(
          compact ? "size-7" : "size-9",
          own && "border border-primary/35",
        )}
      >
        {uri ? <AvatarImage source={{ uri }} /> : null}
        <AvatarFallback className="bg-primary/12">
          <Text
            className={cn(
              "font-bold text-primary",
              compact ? "text-micro" : "text-xs",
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
            className="shrink text-sm font-semibold text-foreground"
          >
            {name}
          </Text>
          {own ? (
            <Badge
              variant="secondary"
              className="rounded-full bg-primary/10 px-2 py-0"
            >
              <Text className="text-micro font-semibold text-primary">
                You
              </Text>
            </Badge>
          ) : null}
        </View>
        {formattedTime ? (
          <Text className="text-caption text-muted-foreground">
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
  compact = false,
}: {
  file: string;
  onOpen: () => void;
  rightAction?: ReactNode;
  compact?: boolean;
}) {
  const resolvedUri = resolveMediaUrl(file);
  const name = attachmentFileName(file);
  const isImage = isImageFile(file) && Boolean(resolvedUri);

  if (isImage && resolvedUri) {
    return (
      <CommentImageCard
        uri={resolvedUri}
        name={name}
        onOpen={onOpen}
        rightAction={rightAction}
        compact={compact}
      />
    );
  }

  return (
    <View className="flex-row items-center gap-2">
      <Pressable
        accessibilityRole="button"
        onPress={onOpen}
        className="flex-1 flex-row items-center justify-between gap-2.5 rounded-2xl border border-border/75 bg-card px-3 py-2.5 active:bg-muted/50"
      >
        <View className="flex-1 flex-row items-center gap-2.5">
          <View className="h-8 min-w-10 items-center justify-center rounded-xl border border-pastel-info-border bg-pastel-info/70 px-1.5">
            <Text className="text-micro font-bold text-primary">
              {fileExtensionLabel(file)}
            </Text>
          </View>
          <Text
            numberOfLines={1}
            className="flex-1 text-left text-xs font-medium text-foreground"
          >
            {name}
          </Text>
        </View>
        <Icon as={ExternalLink} size={14} className="text-muted-foreground" />
      </Pressable>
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
        <View className="flex-row flex-wrap items-center gap-1 self-start rounded-full border border-border/80 bg-card px-2 py-1 shadow-md shadow-black/10">
          {BOARD_COMMENT_REACTIONS.map((reaction) => {
            const meta = COMMENT_REACTION_META[reaction];
            const selected = mine.has(reaction);
            return (
              <Pressable
                key={reaction}
                accessibilityRole="button"
                disabled={pending}
                className={cn(
                  "size-9 items-center justify-center rounded-full active:scale-95 active:bg-primary/15",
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
              </Pressable>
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
            <Pressable
              key={group.reaction}
              accessibilityRole="button"
              disabled={!canReact || pending}
              className={cn(
                "h-8 flex-row items-center gap-1.5 rounded-full border px-2.5 active:scale-95",
                group.reacted_by_me
                  ? "border-primary/45 bg-primary/10 active:bg-primary/20"
                  : "border-border/75 bg-muted/40 active:bg-muted/70",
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
            </Pressable>
          );
        })}

        {canReact ? (
          <Pressable
            accessibilityRole="button"
            disabled={pending}
            className={cn(
              "h-8 flex-row items-center justify-center rounded-full border px-2.5 active:scale-95",
              pickerOpen
                ? "border-primary bg-primary/12"
                : "border-dashed border-border/80 bg-background active:bg-muted/50",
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
          </Pressable>
        ) : null}

        {extraActions}
      </View>
    </View>
  );
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Encodes clean human-readable `@Full Name` mentions into the backend's
 * `@[Full Name](membership:id)` format while preserving any already-encoded tokens.
 */
export function encodeCommentMentions(
  body: string,
  mentionOptions: readonly CommentMentionOption[] = [],
): string {
  if (!body || mentionOptions.length === 0) return body;
  const sorted = [...mentionOptions]
    .filter((person) => person.label.trim().length > 0)
    .sort((a, b) => b.label.length - a.label.length);

  let encoded = body;
  for (const person of sorted) {
    const label = person.label.trim();
    const pattern = new RegExp(
      `(^|\\s)@${escapeRegex(label)}(?=$|[\\s.,!?;:)])`,
      "g",
    );
    encoded = encoded.replace(
      pattern,
      `$1@[${label}](membership:${person.id})`,
    );
  }
  return encoded;
}

/**
 * Builds the `SprintTaskCommentInput` payload (body, parent_id, mentioned_ids,
 * mention_everyone, files) shared by top-level, inline reply, and edit forms.
 */
export function buildCommentInput(
  body: string,
  files: readonly UploadFile[],
  parentId?: number,
  mentionOptions: readonly CommentMentionOption[] = [],
) {
  const encodedBody = encodeCommentMentions(body.trim(), mentionOptions);
  return {
    body: encodedBody,
    files: [...files],
    parent_id: parentId,
    mentioned_ids: [
      ...new Set(
        [...encodedBody.matchAll(/@\[[^\]]+\]\(membership:(\d+)\)/g)].map(
          (match) => Number(match[1]),
        ),
      ),
    ],
    mention_everyone: /(^|\s)@everyone\b/.test(encodedBody),
  };
}

/**
 * Builds the `SprintTaskCommentInput` payload for editing an existing comment
 * while preserving any inline BlockNote media blocks (such as Web images) that
 * the user kept in the edit draft.
 */
export function buildEditedCommentInput(
  body: string,
  files: readonly UploadFile[],
  keptMedia: readonly RichMediaBlockItem[] = [],
  mentionOptions: readonly CommentMentionOption[] = [],
) {
  const built = buildEditedCommentBody(body, keptMedia, mentionOptions);
  return {
    body: built.body,
    files: [...files],
    parent_id: undefined,
    mentioned_ids: built.mentioned_ids,
    mention_everyone: built.mention_everyone,
  };
}

export interface CommentMentionOption {
  id: number;
  label: string;
  image?: string | null;
  email?: string | null;
}

/**
 * Detects an active `@query` mention token immediately before `cursorPos`.
 * Ignores email addresses like `user@example.com` by requiring `@` to be at
 * the start of the text or preceded by whitespace.
 */
export function detectActiveMention(
  text: string,
  cursorPos: number,
): { query: string; start: number; end: number } | null {
  const safeEnd = Math.max(0, Math.min(cursorPos, text.length));
  const before = text.slice(0, safeEnd);
  const match = /(?:^|\s)(@[^\s@]*)$/.exec(before);
  if (!match) return null;
  const token = match[1];
  const start = safeEnd - token.length;
  return {
    query: token.slice(1),
    start,
    end: safeEnd,
  };
}

export function CommentComposerCard({
  title,
  inputLabel,
  placeholder = "Write a comment...",
  submitLabel,
  compact = false,
  autoFocus = false,
  body,
  onChangeBody,
  mentionOptions,
  mentionError,
  submitError,
  files,
  preservedMedia = [],
  onRemovePreservedMedia,
  onPickFiles,
  onPickImages,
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
  compact?: boolean;
  autoFocus?: boolean;
  body: string;
  onChangeBody: (next: string | ((prev: string) => string)) => void;
  mentionOptions: readonly CommentMentionOption[];
  mentionError?: unknown;
  submitError?: unknown;
  files: readonly UploadFile[];
  preservedMedia?: readonly RichMediaBlockItem[];
  onRemovePreservedMedia?: (key: string) => void;
  onPickFiles: () => void;
  onPickImages?: () => void;
  onRemoveFile: (index: number) => void;
  busy: boolean;
  editing: boolean;
  replying: boolean;
  onCancelContext: () => void;
  onSubmit: () => void;
}) {
  const [cursor, setCursor] = useState<number | null>(null);
  const [dismissedKey, setDismissedKey] = useState<string | null>(null);
  const [attachmentOptionsOpen, setAttachmentOptionsOpen] = useState(false);
  const [emojiPickerOpen, setEmojiPickerOpen] = useState(false);
  const headerTitle =
    title ??
    (editing
      ? "Edit comment"
      : replying
        ? "Reply to comment"
        : "Add a comment");
  const actionLabel =
    submitLabel ?? (editing ? "Save comment" : replying ? "Reply" : "Comment");
  const compactMode = compact && !editing && !replying;
  const ContextIcon = editing
    ? PencilLine
    : replying
      ? CornerDownRight
      : MessageSquare;

  const effectiveCursor = cursor === null ? body.length : Math.min(cursor, body.length);
  const activeMention = detectActiveMention(body, effectiveCursor);
  const mentionKey = activeMention
    ? `${activeMention.start}:${activeMention.query}`
    : null;
  const showMentionTray = Boolean(activeMention && mentionKey !== dismissedKey);
  const normalizedQuery = activeMention?.query.trim().toLowerCase() ?? "";
  const showEveryoneSuggestion =
    !normalizedQuery || "everyone".includes(normalizedQuery);
  const filteredMentions = activeMention
    ? mentionOptions.filter((person) => {
        if (!normalizedQuery) return true;
        return (
          person.label.toLowerCase().includes(normalizedQuery) ||
          (person.email ?? "").toLowerCase().includes(normalizedQuery)
        );
      })
    : [];

  const activeDraftMentions = mentionOptions.filter((person) => {
    const label = person.label.trim();
    if (!label) return false;
    const cleanPattern = new RegExp(
      `(^|\\s)@${escapeRegex(label)}(?=$|[\\s.,!?;:)])`,
    );
    return (
      cleanPattern.test(body) ||
      body.includes(`@[${label}](membership:${person.id})`)
    );
  });
  const hasEveryoneInDraft = /(^|\s)@everyone(?=$|[\s.,!?;:)])/.test(body);

  function insertMentionToken(option: { value: string; label: string }) {
    const token =
      option.value === "everyone" ? "@everyone " : `@${option.label} `;
    if (activeMention) {
      const nextText =
        body.slice(0, activeMention.start) +
        token +
        body.slice(activeMention.end);
      onChangeBody(nextText);
      setCursor(activeMention.start + token.length);
      setDismissedKey(null);
      return;
    }
    const nextText = `${body}${body && !body.endsWith(" ") ? " " : ""}${token}`;
    onChangeBody(nextText);
    setCursor(nextText.length);
  }

  function removeDraftMention(target: "everyone" | CommentMentionOption) {
    if (target === "everyone") {
      onChangeBody((old) =>
        old.replace(/(^|\s)@everyone(?=$|[\s.,!?;:)])\s?/g, "$1").trimStart(),
      );
      return;
    }
    const label = target.label.trim();
    const cleanPattern = new RegExp(
      `(^|\\s)@${escapeRegex(label)}(?=$|[\\s.,!?;:])\\s?`,
      "g",
    );
    const encodedPattern = new RegExp(
      `(^|\\s)@\\[${escapeRegex(label)}\\]\\(membership:${target.id}\\)\\s?`,
      "g",
    );
    onChangeBody((old) =>
      old
        .replace(cleanPattern, "$1")
        .replace(encodedPattern, "$1")
        .trimStart(),
    );
  }

  function triggerMentionAtCursor() {
    setEmojiPickerOpen(false);
    setAttachmentOptionsOpen(false);
    setDismissedKey(null);
    if (activeMention) return;
    const pos = effectiveCursor;
    const before = body.slice(0, pos);
    const after = body.slice(pos);
    const prefix = before && !/\s$/.test(before) ? " @" : "@";
    const nextText = `${before}${prefix}${after}`;
    onChangeBody(nextText);
    setCursor(before.length + prefix.length);
  }

  function insertEmoji(emoji: string) {
    const safePos = Math.max(0, Math.min(effectiveCursor, body.length));
    const nextText = body.slice(0, safePos) + emoji + body.slice(safePos);
    onChangeBody(nextText);
    setCursor(safePos + emoji.length);
  }

  const emojiAction = (
    <Button
      variant="outline"
      size="icon"
      className={cn(
        "size-9 rounded-xl border-border/80 bg-muted/40 shadow-none",
        compactMode && "size-8 rounded-full border-0 bg-transparent",
        emojiPickerOpen &&
          (compactMode ? "bg-pastel-info" : "border-primary bg-pastel-info"),
      )}
      accessibilityLabel={
        emojiPickerOpen ? "Close emoji picker" : "Open emoji picker"
      }
      accessibilityState={{ expanded: emojiPickerOpen }}
      disabled={busy}
      onPress={() => {
        setAttachmentOptionsOpen(false);
        setDismissedKey(mentionKey);
        setEmojiPickerOpen((prev) => !prev);
      }}
    >
      <Icon
        as={Smile}
        size={compactMode ? 16 : 15}
        className={emojiPickerOpen ? "text-primary" : "text-muted-foreground"}
      />
    </Button>
  );

  const mentionAction = (
    <Button
      variant="outline"
      size="icon"
      className={cn(
        "size-9 rounded-xl border-border/80 bg-muted/40 shadow-none",
        compactMode && "size-8 rounded-full border-0 bg-transparent",
        showMentionTray && "border-primary bg-pastel-info",
      )}
      accessibilityLabel="Mention a teammate"
      disabled={busy}
      onPress={triggerMentionAtCursor}
    >
      <Icon as={AtSign} size={15} className="text-primary" />
    </Button>
  );
  const imageAction = onPickImages ? (
    <Button
      variant="outline"
      size="icon"
      className={cn(
        "size-9 rounded-xl border-border/80 bg-muted/40 shadow-none",
        compactMode && "size-8 rounded-full border-0 bg-transparent",
      )}
      accessibilityLabel="Attach image"
      disabled={busy}
      onPress={onPickImages}
    >
      <Icon as={ImagePlus} size={15} className="text-primary" />
    </Button>
  ) : null;
  const fileAction = (
    <Button
      variant="outline"
      size="icon"
      className={cn(
        "size-9 rounded-xl border-border/80 bg-muted/40 shadow-none",
        compactMode && "size-8 rounded-full border-0 bg-transparent",
      )}
      accessibilityLabel="Attach file"
      disabled={busy}
      onPress={onPickFiles}
    >
      <Icon as={Paperclip} size={15} className="text-muted-foreground" />
    </Button>
  );
  const submitAction = (
    <Button
      variant="navy"
      className={cn(
        "h-9 gap-1.5 rounded-xl px-4",
        compactMode && "size-9 rounded-full px-0",
      )}
      accessibilityLabel={compactMode ? "Send comment" : actionLabel}
      disabled={busy}
      onPress={() => {
        setEmojiPickerOpen(false);
        onSubmit();
      }}
    >
      <Icon as={Send} size={13} className="text-white" />
      {!compactMode ? (
        <Text className="text-xs font-semibold text-white">
          {busy ? (files.length > 0 ? "Uploading..." : "Saving...") : actionLabel}
        </Text>
      ) : null}
    </Button>
  );
  const commentInput = (
    <Input
      accessibilityLabel={inputLabel}
      placeholder={placeholder}
      value={body}
      onChangeText={(next) => {
        setDismissedKey(null);
        if (cursor === null || cursor === body.length) {
          setCursor(next.length);
        }
        onChangeBody(next);
      }}
      onSelectionChange={(event) => {
        setCursor(event.nativeEvent.selection.end);
      }}
      onSubmitEditing={compactMode ? onSubmit : undefined}
      returnKeyType={compactMode ? "send" : "default"}
      autoFocus={autoFocus}
      multiline={!compactMode}
      className={
        compactMode
          ? "h-10 min-h-10 flex-1 rounded-full border-border/70 bg-muted/30 px-3 py-1 text-sm"
          : "min-h-20 rounded-xl border-border/70 bg-muted/30 px-3.5 py-2.5 text-sm leading-5"
      }
    />
  );

  return (
    <Card
      className={cn(
        "gap-3 rounded-2xl border-border/80 p-3.5 shadow-sm shadow-black/5",
        compactMode && "gap-2 border-border/70 bg-background p-2 shadow-none",
        (replying || editing) && "border-primary/35 bg-primary/[0.03]",
      )}
    >
      {!compactMode ? (
        <View className="flex-row items-center justify-between gap-2">
          <View className="flex-1 flex-row items-center gap-2">
            <View
              className={cn(
                "size-7 items-center justify-center rounded-xl",
                editing ? "bg-amber-500/15" : "bg-primary/12",
              )}
            >
              <Icon
                as={ContextIcon}
                size={14}
                className={editing ? "text-amber-600" : "text-primary"}
              />
            </View>
            <Text
              numberOfLines={1}
              className="flex-1 text-sm font-semibold text-foreground"
            >
              {headerTitle}
            </Text>
          </View>
          {editing || replying ? (
            <Button
              variant="ghost"
              size="sm"
              className="h-7 gap-1 rounded-full px-2.5"
              onPress={onCancelContext}
            >
              <Icon as={X} size={12} className="text-muted-foreground" />
              <Text className="text-xs text-muted-foreground">Cancel</Text>
            </Button>
          ) : null}
        </View>
      ) : null}

      {compactMode && emojiPickerOpen ? (
        <EmojiPickerTray
          className="mx-0 mb-0"
          onSelect={insertEmoji}
          onClose={() => setEmojiPickerOpen(false)}
        />
      ) : null}

      {compactMode ? (
        <View className="flex-row items-center gap-0.5">
          {mentionAction}
          {commentInput}
          {emojiAction}
          <Button
            variant="ghost"
            size="icon"
            className="size-8 rounded-full"
            accessibilityLabel="Choose an attachment"
            accessibilityState={{ expanded: attachmentOptionsOpen }}
            disabled={busy}
            onPress={() => {
              setEmojiPickerOpen(false);
              setAttachmentOptionsOpen((open) => !open);
            }}
          >
            <Icon as={Paperclip} size={16} className="text-muted-foreground" />
          </Button>
          {submitAction}
        </View>
      ) : (
        commentInput
      )}

      {!compactMode && emojiPickerOpen ? (
        <EmojiPickerTray
          className="mx-0 mb-0"
          onSelect={insertEmoji}
          onClose={() => setEmojiPickerOpen(false)}
        />
      ) : null}
      {compactMode && attachmentOptionsOpen ? (
        <View className="flex-row items-center gap-2 pl-9">
          <Button
            variant="outline"
            size="sm"
            className="h-8 gap-1.5 rounded-full px-3"
            disabled={busy}
            onPress={() => {
              setAttachmentOptionsOpen(false);
              onPickImages?.();
            }}
          >
            <Icon as={ImagePlus} size={13} className="text-primary" />
            <Text className="text-xs">Image</Text>
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="h-8 gap-1.5 rounded-full px-3"
            disabled={busy}
            onPress={() => {
              setAttachmentOptionsOpen(false);
              onPickFiles();
            }}
          >
            <Icon as={Paperclip} size={13} className="text-muted-foreground" />
            <Text className="text-xs">File</Text>
          </Button>
        </View>
      ) : null}

      {showMentionTray ? (
        <View className="overflow-hidden rounded-2xl border border-pastel-info-border bg-card shadow-md shadow-black/5">
          <View className="flex-row items-center justify-between border-b border-border/60 bg-secondary/50 px-3 py-2">
            <View className="flex-row items-center gap-1.5">
              <Icon as={AtSign} size={13} className="text-primary" />
              <Text className="text-micro font-bold uppercase tracking-wider text-muted-foreground">
                Mention someone
              </Text>
              <View className="rounded-xl bg-pastel-info px-1.5 py-0.5">
                <Text className="text-micro font-bold leading-none text-primary">
                  {filteredMentions.length + (showEveryoneSuggestion ? 1 : 0)}
                </Text>
              </View>
            </View>
            <Button
              variant="ghost"
              size="icon"
              className="size-6 rounded-full"
              accessibilityLabel="Close mention suggestions"
              onPress={() => setDismissedKey(mentionKey)}
            >
              <Icon as={X} size={13} className="text-muted-foreground" />
            </Button>
          </View>
          <ScrollView
            className="max-h-52"
            nestedScrollEnabled
            keyboardShouldPersistTaps="always"
            showsVerticalScrollIndicator={false}
          >
            {showEveryoneSuggestion ? (
              <Button
                variant="ghost"
                accessibilityLabel="Mention everyone"
                className="h-auto w-full flex-row items-center justify-between gap-2.5 rounded-none border-b border-border/40 px-3 py-2.5"
                onPress={() =>
                  insertMentionToken({ value: "everyone", label: "everyone" })
                }
              >
                <View className="flex-1 flex-row items-center gap-2.5">
                  <View className="size-7 items-center justify-center rounded-full bg-pastel-info">
                    <Icon as={Users} size={14} className="text-primary" />
                  </View>
                  <View className="flex-1">
                    <Text className="text-xs font-semibold text-foreground">
                      @everyone
                    </Text>
                    <Text
                      numberOfLines={1}
                      className="text-micro text-muted-foreground"
                    >
                      Notify everyone on this task
                    </Text>
                  </View>
                </View>
              </Button>
            ) : null}
            {filteredMentions.map((person, index) => {
              const avatarUri = resolveMediaUrl(person.image);
              const isLast = index === filteredMentions.length - 1;
              return (
                <Button
                  key={person.id}
                  variant="ghost"
                  accessibilityLabel={`Mention ${person.label}`}
                  className={cn(
                    "h-auto w-full flex-row items-center justify-between gap-2.5 rounded-none px-3 py-2.5",
                    !isLast && "border-b border-border/40",
                  )}
                  onPress={() =>
                    insertMentionToken({
                      value: String(person.id),
                      label: person.label,
                    })
                  }
                >
                  <View className="flex-1 flex-row items-center gap-2.5">
                    <Avatar alt={person.label} className="size-7">
                      {avatarUri ? (
                        <AvatarImage source={{ uri: avatarUri }} />
                      ) : null}
                      <AvatarFallback className="bg-primary/12">
                        <Text className="text-micro font-bold text-primary">
                          {authorInitials(person.label)}
                        </Text>
                      </AvatarFallback>
                    </Avatar>
                    <View className="flex-1">
                      <Text
                        numberOfLines={1}
                        className="text-xs font-semibold text-foreground"
                      >
                        {person.label}
                      </Text>
                      {person.email ? (
                        <Text
                          numberOfLines={1}
                          className="text-micro text-muted-foreground"
                        >
                          {person.email}
                        </Text>
                      ) : null}
                    </View>
                  </View>
                  <Icon as={AtSign} size={13} className="text-muted-foreground" />
                </Button>
              );
            })}
            {!showEveryoneSuggestion && filteredMentions.length === 0 ? (
              <Text className="px-3 py-3 text-center text-xs text-muted-foreground">
                No matching teammates
              </Text>
            ) : null}
          </ScrollView>
        </View>
      ) : null}

      {hasEveryoneInDraft || activeDraftMentions.length > 0 ? (
        <View className="flex-row flex-wrap items-center gap-1.5">
          {hasEveryoneInDraft ? (
            <Button
              variant="ghost"
              size="sm"
              className="h-7 gap-1 rounded-xl border border-planning/30 bg-pastel-planning px-2.5 shadow-none"
              accessibilityLabel="Remove mention everyone"
              onPress={() => removeDraftMention("everyone")}
            >
              <Text className="text-xs font-bold text-planning">@everyone</Text>
              <Icon as={X} size={11} className="text-planning" />
            </Button>
          ) : null}
          {activeDraftMentions.map((person) => (
            <Button
              key={person.id}
              variant="ghost"
              size="sm"
              className="h-7 gap-1 rounded-xl border border-pastel-info-border bg-pastel-info px-2.5 shadow-none"
              accessibilityLabel={`Remove mention ${person.label}`}
              onPress={() => removeDraftMention(person)}
            >
              <Text className="text-xs font-bold text-primary">
                @{person.label}
              </Text>
              <Icon as={X} size={11} className="text-primary" />
            </Button>
          ))}
        </View>
      ) : null}

      {preservedMedia.length > 0 || files.length > 0 ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerClassName="gap-2 py-0.5"
        >
          {preservedMedia.map((item) => {
            const label = item.caption || item.name || attachmentFileName(item.url);
            if (item.type === "image") {
              return (
                <View
                  key={item.key}
                  className="relative size-16 overflow-hidden rounded-xl border border-border/80 bg-muted/40"
                >
                  <Image
                    source={{ uri: item.url }}
                    accessibilityLabel={label}
                    className="size-full"
                    resizeMode="cover"
                  />
                  {onRemovePreservedMedia ? (
                    <Button
                      variant="ghost"
                      size="icon"
                      className="absolute right-1 top-1 size-5 rounded-full bg-black/65 active:bg-black/80"
                      accessibilityLabel={`Remove inline ${label}`}
                      onPress={() => onRemovePreservedMedia(item.key)}
                    >
                      <Icon as={X} size={11} className="text-white" />
                    </Button>
                  ) : null}
                </View>
              );
            }
            return (
              <Button
                key={item.key}
                variant="secondary"
                size="sm"
                className="h-9 gap-1.5 rounded-xl border border-border/75 bg-secondary/70 px-2.5 shadow-none"
                accessibilityLabel={`Remove inline ${label}`}
                disabled={!onRemovePreservedMedia}
                onPress={() => onRemovePreservedMedia?.(item.key)}
              >
                <Icon as={Paperclip} size={12} className="text-primary" />
                <Text numberOfLines={1} className="max-w-36 text-xs font-medium">
                  {label}
                </Text>
                {onRemovePreservedMedia ? (
                  <Icon as={X} size={12} className="text-muted-foreground" />
                ) : null}
              </Button>
            );
          })}
          {files.map((file, index) => {
            const image = isImageFile(file.name, file.mimeType);
            if (image && file.uri) {
              return (
                <View
                  key={`${file.uri}-${index}`}
                  className="relative size-16 overflow-hidden rounded-xl border border-border/80 bg-muted/40"
                >
                  <Image
                    source={{ uri: file.uri }}
                    className="size-full"
                    resizeMode="cover"
                  />
                  <Button
                    variant="ghost"
                    size="icon"
                    className="absolute right-1 top-1 size-5 rounded-full bg-black/65 active:bg-black/80"
                    accessibilityLabel={`Remove ${file.name}`}
                    onPress={() => onRemoveFile(index)}
                  >
                    <Icon as={X} size={11} className="text-white" />
                  </Button>
                </View>
              );
            }
            return (
              <Button
                key={`${file.uri}-${index}`}
                variant="secondary"
                size="sm"
                className="h-9 gap-1.5 rounded-xl border border-border/75 bg-secondary/70 px-2.5 shadow-none"
                accessibilityLabel={`Remove ${file.name}`}
                onPress={() => onRemoveFile(index)}
              >
                <Icon as={Paperclip} size={12} className="text-primary" />
                <Text numberOfLines={1} className="max-w-36 text-xs font-medium">
                  {file.name}
                </Text>
                <Icon as={X} size={12} className="text-muted-foreground" />
              </Button>
            );
          })}
        </ScrollView>
      ) : null}

      <ApiFeedback error={submitError ?? mentionError} />

      {!compactMode ? (
        <View className="flex-row items-center justify-between gap-2">
          <View className="flex-row items-center gap-1.5">
            {mentionAction}
            {emojiAction}
            {imageAction}
            {fileAction}
          </View>
          {submitAction}
        </View>
      ) : null}
    </Card>
  );
}
