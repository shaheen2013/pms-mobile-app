import { resolveMediaUrl } from "@/lib/api/config";

/** The id an `@everyone` mention carries in Web BlockNote JSON. */
export const EVERYONE_MENTION_ID = -1;

export interface RichInlineNode {
  type?: string;
  text?: string;
  href?: string;
  styles?: Record<string, string | boolean | undefined>;
  content?: string | RichInlineNode[];
  props?: {
    id?: number | string;
    name?: string;
    label?: string;
    full_name?: string;
  };
}

export interface RichTableCellObject {
  type?: string;
  props?: Record<string, unknown>;
  content?: string | RichInlineNode[];
}

export type RichTableCell = string | RichInlineNode[] | RichTableCellObject;

export interface RichTableContentNode {
  type?: "tableContent";
  headerRows?: number;
  headerCols?: number;
  rows?: {
    cells?: RichTableCell[];
  }[];
}

export interface RichBlockNode {
  id?: string;
  type?: string;
  props?: Record<string, unknown>;
  content?: string | RichInlineNode[] | RichTableContentNode;
  children?: RichBlockNode[];
}

export type RichMediaKind = "image" | "video" | "audio" | "file";

export interface RichMediaBlockItem {
  key: string;
  type: RichMediaKind;
  url: string;
  name: string;
  caption: string;
  block: RichBlockNode;
}

const MEDIA_BLOCK_TYPES = new Set<string>(["image", "video", "audio", "file"]);

function isBlockArray(value: unknown): value is RichBlockNode[] {
  return (
    Array.isArray(value) &&
    value.length > 0 &&
    value.every(
      (block) =>
        Boolean(block) &&
        typeof block === "object" &&
        typeof (block as RichBlockNode).type === "string",
    )
  );
}

/**
 * Parses a BlockNote JSON document (`PartialBlock[]` or `{ blocks: [...] }`).
 * Returns `null` for plain text, empty strings, or non-BlockNote JSON.
 */
export function parseRichTextBlocks(
  raw?: string | null,
): RichBlockNode[] | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed || (!trimmed.startsWith("[") && !trimmed.startsWith("{"))) {
    return null;
  }
  try {
    const parsed: unknown = JSON.parse(trimmed);
    if (isBlockArray(parsed)) return parsed;
    if (
      parsed &&
      typeof parsed === "object" &&
      isBlockArray((parsed as { blocks?: unknown }).blocks)
    ) {
      return (parsed as { blocks: RichBlockNode[] }).blocks;
    }
  } catch {
    // Plain text, not JSON.
  }
  return null;
}

/**
 * Validates and resolves a media block URL (`image`, `video`, `audio`, `file`).
 * Allows `data:<kind>/...` embedded by the web editor as well as http(s) and
 * relative `/media/...` paths; drops unsafe protocols like `javascript:`.
 */
export function safeBlockMediaUrl(
  rawUrl: unknown,
  kind: RichMediaKind,
): string | null {
  if (typeof rawUrl !== "string") return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  if (/^data:/i.test(trimmed)) {
    if (/^data:text\/html/i.test(trimmed)) return null;
    if (kind === "file") return trimmed;
    if (kind === "image" && /^data:image\/(?!svg\+xml)/i.test(trimmed)) {
      return trimmed;
    }
    if (trimmed.toLowerCase().startsWith(`data:${kind}/`)) return trimmed;
    return null;
  }
  return resolveMediaUrl(trimmed);
}

/** Only http(s) and mailto links are safe to open from rich text. */
export function safeRichLinkHref(href: unknown): string | null {
  if (typeof href !== "string") return null;
  const trimmed = href.trim();
  if (!trimmed) return null;
  if (/^(?:https?:\/\/|mailto:)/i.test(trimmed)) return trimmed;
  return null;
}

function stringProp(value: unknown): string {
  return typeof value === "string" ? value : "";
}

/**
 * Recursively collects all valid media blocks (`image`, `video`, `audio`, `file`)
 * embedded inside a BlockNote JSON comment body.
 */
export function extractRichTextMedia(
  raw?: string | null,
): RichMediaBlockItem[] {
  const blocks = parseRichTextBlocks(raw);
  if (!blocks) return [];
  const items: RichMediaBlockItem[] = [];
  let counter = 0;

  const visit = (nodes: readonly RichBlockNode[]) => {
    for (const block of nodes) {
      const type = block.type ?? "";
      if (MEDIA_BLOCK_TYPES.has(type)) {
        const kind = type as RichMediaKind;
        const url = safeBlockMediaUrl(block.props?.url, kind);
        if (url) {
          items.push({
            key: block.id ? `${block.id}:${counter}` : `media-${counter}`,
            type: kind,
            url,
            name: stringProp(block.props?.name),
            caption: stringProp(block.props?.caption),
            block,
          });
          counter += 1;
        }
      }
      if (Array.isArray(block.children) && block.children.length > 0) {
        visit(block.children);
      }
    }
  };

  visit(blocks);
  return items;
}

/**
 * True when a BlockNote JSON body holds an image, video, audio, file, or table
 * block (content that plain text extraction omits).
 */
export function hasRichTextMedia(raw?: string | null): boolean {
  const blocks = parseRichTextBlocks(raw);
  if (!blocks) return false;

  const visit = (nodes: readonly RichBlockNode[]): boolean =>
    nodes.some((block) => {
      const type = block.type ?? "";
      if (type === "table") return true;
      if (
        MEDIA_BLOCK_TYPES.has(type) &&
        safeBlockMediaUrl(block.props?.url, type as RichMediaKind) !== null
      ) {
        return true;
      }
      return Array.isArray(block.children) && visit(block.children);
    });

  return visit(blocks);
}

function inlineContentToPlainText(
  content: RichBlockNode["content"],
): string {
  if (typeof content === "string") return content;
  if (!content) return "";
  if (Array.isArray(content)) {
    return content
      .map((node) => {
        if (typeof node === "string") return node;
        if (!node || typeof node !== "object") return "";
        if (node.type === "mention") {
          const name =
            node.props?.name ??
            node.props?.full_name ??
            node.props?.label ??
            "";
          return name ? `@${name}` : "";
        }
        if (typeof node.text === "string") return node.text;
        return inlineContentToPlainText(node.content);
      })
      .join("");
  }
  if (typeof content === "object" && Array.isArray(content.rows)) {
    return content.rows
      .map((row) =>
        (row.cells ?? [])
          .map((cell) => {
            if (typeof cell === "string") return cell;
            if (Array.isArray(cell)) return inlineContentToPlainText(cell);
            return inlineContentToPlainText(cell?.content);
          })
          .filter(Boolean)
          .join(" | "),
      )
      .filter(Boolean)
      .join("\n");
  }
  return "";
}

/**
 * Converts BlockNote blocks into clean multi-line plain text without smashing
 * headings, lists, quotes, code blocks, or tables onto a single line.
 */
export function richBlocksToPlainText(
  blocks: readonly RichBlockNode[],
): string {
  return blocks
    .map((block) => {
      const ownText = inlineContentToPlainText(block.content);
      const childText =
        Array.isArray(block.children) && block.children.length > 0
          ? richBlocksToPlainText(block.children)
          : "";
      return [ownText, childText].filter(Boolean).join("\n");
    })
    .filter(Boolean)
    .join("\n");
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function encodePlainTextMentions(
  body: string,
  mentionOptions: readonly { id: number; label: string }[] = [],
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

function plainTextToBlockNoteParagraphs(encodedText: string): RichBlockNode[] {
  const trimmed = encodedText.trim();
  if (!trimmed) return [];
  const tokenPattern = /@\[([^\]]+)\]\(membership:(\d+)\)|@everyone\b/g;

  return trimmed.split("\n").map((line) => {
    const content: RichInlineNode[] = [];
    let cursor = 0;
    for (const match of line.matchAll(tokenPattern)) {
      const start = match.index ?? 0;
      if (start > cursor) {
        content.push({
          type: "text",
          text: line.slice(cursor, start),
          styles: {},
        });
      }
      if (match[1] !== undefined && match[2] !== undefined) {
        content.push({
          type: "mention",
          props: { id: Number(match[2]), name: match[1] },
        });
      } else {
        content.push({
          type: "mention",
          props: { id: EVERYONE_MENTION_ID, name: "everyone" },
        });
      }
      cursor = start + match[0].length;
    }
    if (cursor < line.length) {
      content.push({
        type: "text",
        text: line.slice(cursor),
        styles: {},
      });
    }
    return { type: "paragraph", content };
  });
}

/**
 * Builds the serialized `body` for an edited comment. If the comment carries
 * kept BlockNote inline media blocks (such as images posted from Web), emits
 * BlockNote JSON preserving those media blocks alongside the edited paragraphs
 * and mentions so mobile edits never wipe Web images.
 */
export function buildEditedCommentBody(
  editedText: string,
  keptMedia: readonly RichMediaBlockItem[] = [],
  mentionOptions: readonly { id: number; label: string }[] = [],
): {
  body: string;
  mentioned_ids: number[];
  mention_everyone: boolean;
} {
  const encodedText = encodePlainTextMentions(
    editedText.trim(),
    mentionOptions,
  );
  const mentioned_ids = [
    ...new Set(
      [...encodedText.matchAll(/@\[[^\]]+\]\(membership:(\d+)\)/g)].map(
        (match) => Number(match[1]),
      ),
    ),
  ];
  const mention_everyone = /(^|\s)@everyone\b/.test(encodedText);

  if (keptMedia.length === 0) {
    return { body: encodedText, mentioned_ids, mention_everyone };
  }

  const blocks: RichBlockNode[] = [
    ...plainTextToBlockNoteParagraphs(encodedText),
    ...keptMedia.map((item) => item.block),
  ];

  return {
    body: JSON.stringify(blocks),
    mentioned_ids,
    mention_everyone,
  };
}

/** Matches Web DocEditor's inline image limit (5 MB). */
export const MAX_INLINE_IMAGE_BYTES = 5 * 1024 * 1024;

let inlineMediaSeq = 0;

/**
 * Wraps an inline image URL (typically `data:image/...;base64,...`) as a
 * BlockNote image block identical to what the Web DocEditor saves.
 */
export function createImageBlockItem(
  url: string,
  name = "image.jpg",
): RichMediaBlockItem {
  inlineMediaSeq += 1;
  const key = `inline-img-${Date.now()}-${inlineMediaSeq}`;
  const cleanName = name.trim() || "image.jpg";
  const block: RichBlockNode = {
    id: key,
    type: "image",
    props: {
      url,
      name: cleanName,
      caption: "",
    },
  };
  return {
    key,
    type: "image",
    url,
    name: cleanName,
    caption: "",
    block,
  };
}

/**
 * Serializes a task description combining plain text with BlockNote media
 * blocks (images inserted on Mobile or existing Web media blocks).
 * Preserves original BlockNote formatting/order when unchanged.
 */
export function buildEditedDescription(
  editedText: string,
  media: readonly RichMediaBlockItem[] = [],
  originalRaw?: string | null,
): string {
  const trimmedText = editedText.trim();
  const originalBlocks = parseRichTextBlocks(originalRaw);
  const originalPlain = originalBlocks
    ? richBlocksToPlainText(originalBlocks).trim()
    : (originalRaw ?? "").trim();
  const textUnchanged = trimmedText === originalPlain;

  if (originalBlocks && textUnchanged) {
    const originalMedia = extractRichTextMedia(originalRaw);
    const sameMedia =
      originalMedia.length === media.length &&
      originalMedia.every(
        (item, index) => item.url === media[index]?.url && item.type === media[index]?.type,
      );
    if (sameMedia) {
      return originalRaw ?? "";
    }
  }

  if (media.length === 0) {
    return trimmedText;
  }

  const textBlocks: RichBlockNode[] =
    originalBlocks && textUnchanged
      ? originalBlocks.filter((block) => !MEDIA_BLOCK_TYPES.has(block.type ?? ""))
      : trimmedText
        ? trimmedText.split("\n").map((line) => ({
            type: "paragraph",
            content: line
              ? [{ type: "text", text: line, styles: {} }]
              : [],
          }))
        : [];

  return JSON.stringify([...textBlocks, ...media.map((item) => item.block)]);
}
