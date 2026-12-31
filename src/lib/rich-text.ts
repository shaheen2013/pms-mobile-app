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

export const RICH_TEXT_COLOR_OPTIONS = [
  { key: "default", label: "Default", color: undefined },
  { key: "gray", label: "Gray", color: "#9b9a97" },
  { key: "brown", label: "Brown", color: "#64473a" },
  { key: "red", label: "Red", color: "#e03e3e" },
  { key: "orange", label: "Orange", color: "#d9730d" },
  { key: "yellow", label: "Yellow", color: "#dfab01" },
  { key: "green", label: "Green", color: "#4d6461" },
  { key: "blue", label: "Blue", color: "#0b6e99" },
  { key: "purple", label: "Purple", color: "#6940a5" },
  { key: "pink", label: "Pink", color: "#ad1a72" },
] as const;

export const RICH_BG_COLOR_OPTIONS = [
  { key: "default", label: "None", color: undefined },
  { key: "yellow", label: "Yellow", color: "#fbf3db" },
  { key: "green", label: "Green", color: "#ddedea" },
  { key: "blue", label: "Blue", color: "#ddebf1" },
  { key: "purple", label: "Purple", color: "#eae4f2" },
  { key: "pink", label: "Pink", color: "#f4dfeb" },
  { key: "red", label: "Red", color: "#fbe4e4" },
  { key: "orange", label: "Orange", color: "#f6e9d9" },
  { key: "gray", label: "Gray", color: "#ebeced" },
  { key: "brown", label: "Brown", color: "#e9e5e3" },
] as const;

export const RICH_TEXT_COLORS: Record<string, string> = Object.fromEntries(
  RICH_TEXT_COLOR_OPTIONS.filter((item) => item.color).map((item) => [
    item.key,
    item.color as string,
  ]),
);

export const RICH_BG_COLORS: Record<string, string> = Object.fromEntries(
  RICH_BG_COLOR_OPTIONS.filter((item) => item.color).map((item) => [
    item.key,
    item.color as string,
  ]),
);

export type RichInlineStyleKey =
  | "bold"
  | "italic"
  | "underline"
  | "strike"
  | "code";

export interface RichInlineStyles {
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  strike?: boolean;
  code?: boolean;
  textColor?: string;
  backgroundColor?: string;
}

export type RichBlockKind =
  | "paragraph"
  | "heading1"
  | "heading2"
  | "heading3"
  | "bulletListItem"
  | "numberedListItem"
  | "checkListItem"
  | "quote"
  | "codeBlock"
  | "divider";

const EDITABLE_TEXT_BLOCK_TYPES = new Set<string>([
  "paragraph",
  "heading",
  "bulletListItem",
  "numberedListItem",
  "checkListItem",
  "toggleListItem",
  "quote",
  "codeBlock",
]);

let editableBlockSeq = 0;

export function nextEditableBlockId(): string {
  editableBlockSeq += 1;
  return `blk-${Date.now()}-${editableBlockSeq}`;
}

export function createEmptyParagraphBlock(): RichBlockNode {
  return {
    id: nextEditableBlockId(),
    type: "paragraph",
    content: [],
  };
}

export function createDividerBlock(): RichBlockNode {
  return {
    id: nextEditableBlockId(),
    type: "divider",
  };
}

export function isEditableTextBlock(block: RichBlockNode): boolean {
  const type = block.type ?? "paragraph";
  return EDITABLE_TEXT_BLOCK_TYPES.has(type);
}

export function isMediaBlock(block: RichBlockNode): boolean {
  return MEDIA_BLOCK_TYPES.has(block.type ?? "");
}

export function getBlockKind(block: RichBlockNode): RichBlockKind {
  const type = block.type ?? "paragraph";
  if (type === "heading") {
    const level = Number(block.props?.level ?? 1);
    if (level <= 1) return "heading1";
    if (level === 2) return "heading2";
    return "heading3";
  }
  if (
    type === "bulletListItem" ||
    type === "numberedListItem" ||
    type === "checkListItem" ||
    type === "quote" ||
    type === "codeBlock" ||
    type === "divider"
  ) {
    return type;
  }
  return "paragraph";
}

export function setBlockKind(
  block: RichBlockNode,
  kind: RichBlockKind,
): RichBlockNode {
  if (kind === "divider") {
    return { id: block.id ?? nextEditableBlockId(), type: "divider" };
  }
  const baseProps: Record<string, unknown> = { ...(block.props ?? {}) };
  delete baseProps.level;
  if (kind !== "checkListItem") {
    delete baseProps.checked;
  }

  let type: string = kind;
  if (kind === "heading1" || kind === "heading2" || kind === "heading3") {
    type = "heading";
    baseProps.level = kind === "heading1" ? 1 : kind === "heading2" ? 2 : 3;
  } else if (kind === "checkListItem") {
    baseProps.checked = Boolean(block.props?.checked);
  }

  const next: RichBlockNode = {
    ...block,
    id: block.id ?? nextEditableBlockId(),
    type,
    content: getBlockInlineNodes(block),
  };
  if (Object.keys(baseProps).length > 0) {
    next.props = baseProps;
  } else {
    delete next.props;
  }
  return next;
}

function cleanInlineStyles(
  raw?: Record<string, string | boolean | undefined> | RichInlineStyles,
): RichInlineStyles {
  if (!raw) return {};
  const next: RichInlineStyles = {};
  if (raw.bold === true) next.bold = true;
  if (raw.italic === true) next.italic = true;
  if (raw.underline === true) next.underline = true;
  if (raw.strike === true) next.strike = true;
  if (raw.code === true) next.code = true;
  if (
    typeof raw.textColor === "string" &&
    raw.textColor !== "default" &&
    raw.textColor in RICH_TEXT_COLORS
  ) {
    next.textColor = raw.textColor;
  }
  if (
    typeof raw.backgroundColor === "string" &&
    raw.backgroundColor !== "default" &&
    raw.backgroundColor in RICH_BG_COLORS
  ) {
    next.backgroundColor = raw.backgroundColor;
  }
  return next;
}

function stylesEqual(a?: RichInlineStyles, b?: RichInlineStyles): boolean {
  const ca = cleanInlineStyles(a);
  const cb = cleanInlineStyles(b);
  return (
    ca.bold === cb.bold &&
    ca.italic === cb.italic &&
    ca.underline === cb.underline &&
    ca.strike === cb.strike &&
    ca.code === cb.code &&
    ca.textColor === cb.textColor &&
    ca.backgroundColor === cb.backgroundColor
  );
}

function hasStyles(styles?: Record<string, string | boolean | undefined>): boolean {
  return Object.keys(cleanInlineStyles(styles)).length > 0;
}

function nodeToCharMeta(
  node: RichInlineNode,
): { char: string; styles: RichInlineStyles; href?: string; mention?: RichInlineNode }[] {
  if (node.type === "mention") {
    const name =
      node.props?.name ?? node.props?.full_name ?? node.props?.label ?? "";
    const text = name ? `@${name}` : "";
    if (!text) return [];
    return [{ char: text, styles: {}, mention: node }];
  }
  if (node.type === "link") {
    const href = typeof node.href === "string" ? node.href : undefined;
    const inner = Array.isArray(node.content)
      ? node.content
      : typeof node.content === "string"
        ? [{ type: "text", text: node.content, styles: {} }]
        : [];
    const chars: {
      char: string;
      styles: RichInlineStyles;
      href?: string;
    }[] = [];
    for (const child of inner) {
      if (!child || typeof child !== "object") continue;
      const text = typeof child.text === "string" ? child.text : "";
      const styles = cleanInlineStyles(child.styles);
      for (let i = 0; i < text.length; i += 1) {
        chars.push({ char: text[i]!, styles, href });
      }
    }
    return chars;
  }
  const text = typeof node.text === "string" ? node.text : "";
  const styles = cleanInlineStyles(node.styles);
  const chars: { char: string; styles: RichInlineStyles }[] = [];
  for (let i = 0; i < text.length; i += 1) {
    chars.push({ char: text[i]!, styles });
  }
  return chars;
}

function expandNodesToUnits(nodes: readonly RichInlineNode[]) {
  const units: {
    text: string;
    styles: RichInlineStyles;
    href?: string;
    mention?: RichInlineNode;
  }[] = [];
  for (const node of nodes) {
    if (!node || typeof node !== "object") continue;
    for (const item of nodeToCharMeta(node)) {
      units.push({
        text: item.char,
        styles: item.styles,
        href: item.href,
        mention: item.mention,
      });
    }
  }
  return units;
}

function collapseUnitsToNodes(
  units: readonly {
    text: string;
    styles: RichInlineStyles;
    href?: string;
    mention?: RichInlineNode;
  }[],
): RichInlineNode[] {
  const out: RichInlineNode[] = [];
  let i = 0;
  while (i < units.length) {
    const unit = units[i]!;
    if (unit.mention) {
      out.push(unit.mention);
      i += 1;
      continue;
    }
    if (unit.href) {
      const href = unit.href;
      const linkRuns: RichInlineNode[] = [];
      while (i < units.length && !units[i]!.mention && units[i]!.href === href) {
        const currentStyles = cleanInlineStyles(units[i]!.styles);
        let text = "";
        while (
          i < units.length &&
          !units[i]!.mention &&
          units[i]!.href === href &&
          stylesEqual(units[i]!.styles, currentStyles)
        ) {
          text += units[i]!.text;
          i += 1;
        }
        if (text) {
          linkRuns.push({
            type: "text",
            text,
            styles: currentStyles as Record<string, string | boolean | undefined>,
          });
        }
      }
      if (linkRuns.length > 0) {
        out.push({ type: "link", href, content: linkRuns });
      }
      continue;
    }
    const currentStyles = cleanInlineStyles(unit.styles);
    let text = "";
    while (
      i < units.length &&
      !units[i]!.mention &&
      !units[i]!.href &&
      stylesEqual(units[i]!.styles, currentStyles)
    ) {
      text += units[i]!.text;
      i += 1;
    }
    if (text) {
      out.push({
        type: "text",
        text,
        styles: currentStyles as Record<string, string | boolean | undefined>,
      });
    }
  }
  return out;
}

/**
 * Expands character-level units cleanly without breaking atomic mention tokens
 * so selection indices stay aligned with plain-text rendering.
 */
function expandUnitsToCharOffsets(
  nodes: readonly RichInlineNode[],
): {
  text: string;
  styles: RichInlineStyles;
  href?: string;
  mention?: RichInlineNode;
  start: number;
  end: number;
}[] {
  const raw = expandNodesToUnits(nodes);
  let cursor = 0;
  return raw.map((unit) => {
    const start = cursor;
    cursor += unit.text.length;
    return { ...unit, start, end: cursor };
  });
}

export function normalizeInlineNodes(
  nodes: readonly RichInlineNode[],
): RichInlineNode[] {
  return collapseUnitsToNodes(expandNodesToUnits(nodes));
}

export function getBlockInlineNodes(block: RichBlockNode): RichInlineNode[] {
  if (typeof block.content === "string") {
    return block.content
      ? [{ type: "text", text: block.content, styles: {} }]
      : [];
  }
  if (Array.isArray(block.content)) {
    const normalized: RichInlineNode[] = [];
    for (const item of block.content) {
      if (typeof item === "string") {
        if (item) normalized.push({ type: "text", text: item, styles: {} });
      } else if (item && typeof item === "object") {
        normalized.push(item);
      }
    }
    return normalizeInlineNodes(normalized);
  }
  return [];
}

export function inlineNodesToPlainText(
  nodes: readonly RichInlineNode[],
): string {
  return nodes
    .map((node) => {
      if (typeof node === "string") return node;
      if (!node || typeof node !== "object") return "";
      if (node.type === "mention") {
        const name =
          node.props?.name ?? node.props?.full_name ?? node.props?.label ?? "";
        return name ? `@${name}` : "";
      }
      if (node.type === "link") {
        return inlineContentToPlainText(node.content);
      }
      return typeof node.text === "string" ? node.text : "";
    })
    .join("");
}

export function hasAnyInlineFormatting(
  nodes: readonly RichInlineNode[],
): boolean {
  return nodes.some((node) => {
    if (!node || typeof node !== "object") return false;
    if (node.type === "link" || node.type === "mention") return true;
    return hasStyles(node.styles);
  });
}

export function getActiveStylesInRange(
  nodes: readonly RichInlineNode[],
  start: number,
  end: number,
): RichInlineStyles {
  const units = expandUnitsToCharOffsets(nodes);
  if (units.length === 0) return {};
  const totalLen = units[units.length - 1]!.end;
  const lo = Math.max(0, Math.min(start, end));
  const hi = Math.min(totalLen, Math.max(start, end));

  if (lo === hi) {
    const probe = lo > 0 ? lo - 1 : 0;
    const hit = units.find((u) => probe >= u.start && probe < u.end);
    return hit && !hit.mention ? cleanInlineStyles(hit.styles) : {};
  }

  const covered = units.filter((u) => !u.mention && u.end > lo && u.start < hi);
  if (covered.length === 0) return {};
  const first = cleanInlineStyles(covered[0]!.styles);
  const result: RichInlineStyles = {};
  if (covered.every((u) => u.styles.bold)) result.bold = true;
  if (covered.every((u) => u.styles.italic)) result.italic = true;
  if (covered.every((u) => u.styles.underline)) result.underline = true;
  if (covered.every((u) => u.styles.strike)) result.strike = true;
  if (covered.every((u) => u.styles.code)) result.code = true;
  if (
    first.textColor &&
    covered.every((u) => u.styles.textColor === first.textColor)
  ) {
    result.textColor = first.textColor;
  }
  if (
    first.backgroundColor &&
    covered.every((u) => u.styles.backgroundColor === first.backgroundColor)
  ) {
    result.backgroundColor = first.backgroundColor;
  }
  return result;
}

function mergeStylePatch(
  base: RichInlineStyles,
  patch: Partial<RichInlineStyles>,
): RichInlineStyles {
  const next: RichInlineStyles = { ...cleanInlineStyles(base) };
  for (const key of ["bold", "italic", "underline", "strike", "code"] as const) {
    if (key in patch) {
      if (patch[key]) next[key] = true;
      else delete next[key];
    }
  }
  if ("textColor" in patch) {
    if (
      patch.textColor &&
      patch.textColor !== "default" &&
      patch.textColor in RICH_TEXT_COLORS
    ) {
      next.textColor = patch.textColor;
    } else {
      delete next.textColor;
    }
  }
  if ("backgroundColor" in patch) {
    if (
      patch.backgroundColor &&
      patch.backgroundColor !== "default" &&
      patch.backgroundColor in RICH_BG_COLORS
    ) {
      next.backgroundColor = patch.backgroundColor;
    } else {
      delete next.backgroundColor;
    }
  }
  return next;
}

export function applyStylePatchToRange(
  nodes: readonly RichInlineNode[],
  start: number,
  end: number,
  patch: Partial<RichInlineStyles>,
): RichInlineNode[] {
  const units = expandUnitsToCharOffsets(nodes);
  const lo = Math.max(0, Math.min(start, end));
  const hi = Math.max(start, end);
  if (lo === hi) return normalizeInlineNodes(nodes);

  const next = units.map((unit) => {
    if (unit.mention || unit.end <= lo || unit.start >= hi) {
      return unit;
    }
    return {
      ...unit,
      styles: mergeStylePatch(unit.styles, patch),
    };
  });
  return collapseUnitsToNodes(next);
}

export function toggleStyleInRange(
  nodes: readonly RichInlineNode[],
  start: number,
  end: number,
  styleKey: RichInlineStyleKey,
): RichInlineNode[] {
  const active = getActiveStylesInRange(nodes, start, end);
  return applyStylePatchToRange(nodes, start, end, {
    [styleKey]: !active[styleKey],
  });
}

export function applyLinkToRange(
  nodes: readonly RichInlineNode[],
  start: number,
  end: number,
  href: string,
  label?: string,
): RichInlineNode[] {
  const normalizedHref = safeRichLinkHref(href);
  if (!normalizedHref) return normalizeInlineNodes(nodes);
  const units = expandUnitsToCharOffsets(nodes);
  const lo = Math.max(0, Math.min(start, end));
  const hi = Math.max(start, end);

  if (lo === hi) {
    const linkText = label?.trim() || normalizedHref;
    const inserted = [...linkText].map((ch) => ({
      text: ch,
      styles: {} as RichInlineStyles,
      href: normalizedHref,
    }));
    const out: {
      text: string;
      styles: RichInlineStyles;
      href?: string;
      mention?: RichInlineNode;
    }[] = [];
    let placed = false;
    for (const unit of units) {
      if (!placed && unit.start >= lo) {
        out.push(...inserted);
        placed = true;
      }
      out.push(unit);
    }
    if (!placed) out.push(...inserted);
    return collapseUnitsToNodes(out);
  }

  return collapseUnitsToNodes(
    units.map((unit) =>
      unit.mention || unit.end <= lo || unit.start >= hi
        ? unit
        : { ...unit, href: normalizedHref },
    ),
  );
}

export function updateInlineNodesFromTextChange(
  prevNodes: readonly RichInlineNode[],
  nextText: string,
  activeStyles: RichInlineStyles = {},
): RichInlineNode[] {
  const prevUnits = expandUnitsToCharOffsets(prevNodes);
  const prevText = prevUnits.map((u) => u.text).join("");
  if (nextText === prevText) return normalizeInlineNodes(prevNodes);

  let prefixLen = 0;
  const maxPrefix = Math.min(prevText.length, nextText.length);
  while (prefixLen < maxPrefix && prevText[prefixLen] === nextText[prefixLen]) {
    prefixLen += 1;
  }

  let suffixLen = 0;
  const maxSuffix = Math.min(
    prevText.length - prefixLen,
    nextText.length - prefixLen,
  );
  while (
    suffixLen < maxSuffix &&
    prevText[prevText.length - 1 - suffixLen] ===
      nextText[nextText.length - 1 - suffixLen]
  ) {
    suffixLen += 1;
  }

  const keepBeforeEnd = prefixLen;
  const keepAfterStart = prevText.length - suffixLen;
  const insertedText = nextText.slice(prefixLen, nextText.length - suffixLen);
  const cleanActive = cleanInlineStyles(activeStyles);

  const out: {
    text: string;
    styles: RichInlineStyles;
    href?: string;
    mention?: RichInlineNode;
  }[] = [];

  for (const unit of prevUnits) {
    if (unit.end <= keepBeforeEnd) {
      out.push(unit);
    } else if (unit.mention && unit.start < keepAfterStart && unit.end > keepBeforeEnd) {
      // Partial edit inside a mention degrades it to plain text matching nextText.
      const keepLeft = Math.max(0, keepBeforeEnd - unit.start);
      const keepRight = Math.max(0, unit.end - keepAfterStart);
      const keptStart = unit.text.slice(0, keepLeft);
      const keptEnd = keepRight > 0 ? unit.text.slice(unit.text.length - keepRight) : "";
      for (const ch of keptStart) out.push({ text: ch, styles: {} });
      if (unit.start <= keepBeforeEnd && unit.end >= keepAfterStart && insertedText) {
        for (const ch of insertedText) out.push({ text: ch, styles: cleanActive });
      }
      for (const ch of keptEnd) out.push({ text: ch, styles: {} });
    }
  }

  const alreadyInserted = prevUnits.some(
    (u) => u.mention && u.start <= keepBeforeEnd && u.end >= keepAfterStart && u.start < keepAfterStart && u.end > keepBeforeEnd,
  );
  if (!alreadyInserted && insertedText) {
    for (const ch of insertedText) {
      out.push({ text: ch, styles: cleanActive });
    }
  }

  for (const unit of prevUnits) {
    if (unit.start >= keepAfterStart) {
      out.push(unit);
    }
  }

  return collapseUnitsToNodes(out);
}

export function splitInlineNodesAt(
  nodes: readonly RichInlineNode[],
  offset: number,
): [RichInlineNode[], RichInlineNode[]] {
  const units = expandUnitsToCharOffsets(nodes);
  const totalLen = units.length > 0 ? units[units.length - 1]!.end : 0;
  const clamped = Math.max(0, Math.min(offset, totalLen));
  const left = units.filter(
    (u) => u.end <= clamped || (u.start < clamped && u.end > clamped),
  );
  const right = units.filter((u) => u.start >= clamped);
  return [collapseUnitsToNodes(left), collapseUnitsToNodes(right)];
}

/**
 * Ensures every block has a stable id for editing while keeping Web BlockNote
 * structure (headings, bold, highlights, lists, images, tables, mentions).
 */
export function parseEditableDescriptionBlocks(
  raw?: string | null,
): RichBlockNode[] {
  const parsed = parseRichTextBlocks(raw);
  if (parsed && parsed.length > 0) {
    return parsed.map((block) => ({
      ...block,
      id: block.id ?? nextEditableBlockId(),
      ...(isEditableTextBlock(block)
        ? { content: getBlockInlineNodes(block) }
        : {}),
    }));
  }
  const trimmed = (raw ?? "").replace(/\r\n/g, "\n");
  if (!trimmed) {
    return [createEmptyParagraphBlock()];
  }
  return trimmed.split("\n").map((line) => ({
    id: nextEditableBlockId(),
    type: "paragraph",
    content: line ? [{ type: "text", text: line, styles: {} }] : [],
  }));
}

export function hasBlockRichFormatting(
  blocks: readonly RichBlockNode[],
): boolean {
  return blocks.some((block) => {
    const type = block.type ?? "paragraph";
    if (type !== "paragraph") return true;
    if (Array.isArray(block.children) && block.children.length > 0) return true;
    if (hasAnyInlineFormatting(getBlockInlineNodes(block))) return true;
    return false;
  });
}

function canonicalBlocksForCompare(blocks: readonly RichBlockNode[]): string {
  return JSON.stringify(
    blocks.map((block) => ({
      type: block.type ?? "paragraph",
      props: block.props ?? {},
      content: isEditableTextBlock(block)
        ? getBlockInlineNodes(block)
        : block.content,
      children: Array.isArray(block.children) ? block.children : [],
    })),
  );
}

/**
 * Serializes editable BlockNote blocks back to the task `description` string:
 * - Preserves `originalRaw` verbatim when unchanged.
 * - Returns `""` when empty (only empty paragraph(s)).
 * - Returns BlockNote JSON whenever any rich formatting, heading, list, quote,
 *   code block, divider, link, mention, media, or table block is present.
 * - Returns plain text when strictly unstyled paragraph text.
 */
export function serializeDescriptionBlocks(
  blocks: readonly RichBlockNode[],
  originalRaw?: string | null,
): string {
  if (originalRaw) {
    const originalParsed = parseRichTextBlocks(originalRaw);
    if (
      originalParsed &&
      canonicalBlocksForCompare(originalParsed) ===
        canonicalBlocksForCompare(blocks)
    ) {
      return originalRaw;
    }
  }

  const isMeaningful = (block: RichBlockNode): boolean => {
    if (!isEditableTextBlock(block)) return true;
    const type = block.type ?? "paragraph";
    if (type !== "paragraph") return true;
    if (Array.isArray(block.children) && block.children.length > 0) return true;
    return inlineNodesToPlainText(getBlockInlineNodes(block)).length > 0;
  };

  const trimmedBlocks = [...blocks];
  while (
    trimmedBlocks.length > 1 &&
    !isMeaningful(trimmedBlocks[trimmedBlocks.length - 1]!)
  ) {
    trimmedBlocks.pop();
  }

  if (
    trimmedBlocks.length === 0 ||
    (trimmedBlocks.length === 1 && !isMeaningful(trimmedBlocks[0]!))
  ) {
    return "";
  }

  if (!hasBlockRichFormatting(trimmedBlocks)) {
    return trimmedBlocks
      .map((block) => inlineNodesToPlainText(getBlockInlineNodes(block)))
      .join("\n")
      .trimEnd();
  }

  return JSON.stringify(
    trimmedBlocks.map((block) => {
      if (!isEditableTextBlock(block)) return block;
      const normalized: RichBlockNode = {
        ...block,
        content: getBlockInlineNodes(block),
      };
      return normalized;
    }),
  );
}
