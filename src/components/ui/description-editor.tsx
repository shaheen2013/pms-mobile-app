import { requireOptionalNativeModule } from "expo";
import * as DocumentPicker from "expo-document-picker";
import { File as ExpoFile } from "expo-file-system";
import { Image } from "expo-image";
import type * as ImagePickerTypes from "expo-image-picker";
import {
  Bold,
  Camera,
  Check,
  CheckSquare,
  Code,
  Eye,
  FileText,
  Highlighter,
  Images,
  Italic,
  Link2,
  List,
  ListOrdered,
  Minus,
  PencilLine,
  Plus,
  Quote,
  Square,
  SquareCode,
  Strikethrough,
  Table,
  Underline,
  X,
} from "lucide-react-native";
import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import {
  Platform,
  Pressable,
  ScrollView,
  type TextStyle,
  View,
} from "react-native";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { Text } from "@/components/ui/text";
import { inferMimeType } from "@/lib/api/uploads";
import {
  applyLinkToRange,
  applyStylePatchToRange,
  createDividerBlock,
  createEmptyParagraphBlock,
  createImageBlockItem,
  getActiveStylesInRange,
  getBlockInlineNodes,
  getBlockKind,
  hasAnyInlineFormatting,
  inlineNodesToPlainText,
  isEditableTextBlock,
  MAX_INLINE_IMAGE_BYTES,
  nextEditableBlockId,
  parseEditableDescriptionBlocks,
  RICH_BG_COLOR_OPTIONS,
  RICH_BG_COLORS,
  RICH_TEXT_COLOR_OPTIONS,
  RICH_TEXT_COLORS,
  type RichBlockKind,
  type RichBlockNode,
  type RichInlineNode,
  type RichInlineStyleKey,
  type RichInlineStyles,
  type RichMediaBlockItem,
  safeBlockMediaUrl,
  safeRichLinkHref,
  setBlockKind,
  splitInlineNodesAt,
  toggleStyleInRange,
  updateInlineNodesFromTextChange,
} from "@/lib/rich-text";
import { cn } from "@/lib/utils";

export type DescriptionImageSource = "gallery" | "camera";

const BASE64_ALPHABET =
  "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

function bytesToBase64(bytes: Uint8Array): string {
  let out = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i]!;
    const b = i + 1 < bytes.length ? bytes[i + 1]! : 0;
    const c = i + 2 < bytes.length ? bytes[i + 2]! : 0;
    const triple = (a << 16) | (b << 8) | c;
    out += BASE64_ALPHABET[(triple >> 18) & 63];
    out += BASE64_ALPHABET[(triple >> 12) & 63];
    out += i + 1 < bytes.length ? BASE64_ALPHABET[(triple >> 6) & 63] : "=";
    out += i + 2 < bytes.length ? BASE64_ALPHABET[triple & 63] : "=";
  }
  return out;
}

/**
 * Loads `expo-image-picker` lazily so older native binaries built before the
 * module was linked never crash at startup (`Cannot find native module 'ExponentImagePicker'`).
 */
async function loadImagePicker(): Promise<typeof ImagePickerTypes | null> {
  if (
    Platform.OS !== "web" &&
    !requireOptionalNativeModule("ExponentImagePicker")
  ) {
    return null;
  }
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require("expo-image-picker") as typeof ImagePickerTypes;
  } catch {
    return null;
  }
}

function validateImageMime(name: string, mimeType?: string | null): string {
  const mime = inferMimeType(name, mimeType ?? "image/jpeg");
  if (!mime.startsWith("image/") || mime === "image/svg+xml") {
    throw new Error("Only JPG, PNG, WebP, GIF, or HEIC images are supported.");
  }
  return mime;
}

async function pickImageViaDocumentPicker(): Promise<RichMediaBlockItem | null> {
  const result = await DocumentPicker.getDocumentAsync({
    type: ["image/*"],
    multiple: false,
    copyToCacheDirectory: true,
  });
  if (result.canceled || !result.assets?.length) {
    return null;
  }
  const asset = result.assets[0]!;
  const rawName =
    asset.name?.trim() ||
    asset.uri.split("?")[0]?.split("/").pop()?.trim() ||
    `image-${Date.now()}.jpg`;
  const mime = validateImageMime(rawName, asset.mimeType);

  if (typeof asset.size === "number" && asset.size > MAX_INLINE_IMAGE_BYTES) {
    throw new Error(
      "Image must be 5 MB or smaller to embed in the description.",
    );
  }

  let bytes: Uint8Array;
  if (Platform.OS === "web" && asset.file) {
    bytes = new Uint8Array(await asset.file.arrayBuffer());
  } else {
    bytes = await new ExpoFile(asset.uri).bytes();
  }
  if (bytes.byteLength === 0) {
    throw new Error(
      "Could not read the selected image. Please try another one.",
    );
  }
  if (bytes.byteLength > MAX_INLINE_IMAGE_BYTES) {
    throw new Error(
      "Image must be 5 MB or smaller to embed in the description.",
    );
  }
  return createImageBlockItem(
    `data:${mime};base64,${bytesToBase64(bytes)}`,
    rawName,
  );
}

export async function pickDescriptionImage(
  source: DescriptionImageSource,
): Promise<RichMediaBlockItem | null> {
  const ImagePicker = await loadImagePicker();
  if (!ImagePicker) {
    if (source === "camera") {
      throw new Error(
        "Camera requires an updated app build. Choose an image from gallery instead.",
      );
    }
    return pickImageViaDocumentPicker();
  }

  if (source === "camera") {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) {
      throw new Error("Camera permission is required to capture a photo.");
    }
  } else {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      throw new Error(
        "Photo library permission is required to choose an image.",
      );
    }
  }

  const options: ImagePickerTypes.ImagePickerOptions = {
    mediaTypes: ["images"],
    quality: 0.7,
    base64: true,
    allowsEditing: false,
  };

  const result =
    source === "camera"
      ? await ImagePicker.launchCameraAsync(options)
      : await ImagePicker.launchImageLibraryAsync(options);

  if (result.canceled || !result.assets?.length) {
    return null;
  }

  const asset = result.assets[0]!;
  const rawName =
    asset.fileName?.trim() ||
    asset.uri.split("?")[0]?.split("/").pop()?.trim() ||
    `image-${Date.now()}.jpg`;
  const mime = validateImageMime(rawName, asset.mimeType);

  const base64 = asset.base64?.trim();
  if (!base64) {
    throw new Error(
      "Could not read the selected image. Please try another one.",
    );
  }

  const approxBytes =
    typeof asset.fileSize === "number" && asset.fileSize > 0
      ? asset.fileSize
      : Math.ceil((base64.length * 3) / 4);
  if (approxBytes > MAX_INLINE_IMAGE_BYTES) {
    throw new Error(
      "Image must be 5 MB or smaller to embed in the description.",
    );
  }

  const dataUrl = `data:${mime};base64,${base64}`;
  return createImageBlockItem(dataUrl, rawName);
}

interface SelectionRange {
  start: number;
  end: number;
}

const BLOCK_INPUT_TEXT_CLASS: Record<RichBlockKind, string> = {
  paragraph: "text-sm leading-5 text-foreground",
  heading1: "text-xl font-bold leading-7 tracking-tight text-foreground",
  heading2: "text-lg font-bold leading-6 tracking-tight text-foreground",
  heading3: "text-base font-semibold leading-6 text-foreground",
  bulletListItem: "text-sm leading-5 text-foreground",
  numberedListItem: "text-sm leading-5 text-foreground",
  checkListItem: "text-sm leading-5 text-foreground",
  quote: "text-sm italic leading-5 text-muted-foreground",
  codeBlock: "font-mono text-xs leading-5 text-foreground",
  divider: "text-sm leading-5 text-foreground",
};

const BLOCK_PLACEHOLDER: Record<RichBlockKind, string> = {
  paragraph: "Write something...",
  heading1: "Heading 1",
  heading2: "Heading 2",
  heading3: "Heading 3",
  bulletListItem: "List item",
  numberedListItem: "Numbered item",
  checkListItem: "To-do",
  quote: "Quote",
  codeBlock: "Code",
  divider: "",
};

const STYLE_PILLS: { kind: RichBlockKind; short: string; label: string }[] = [
  { kind: "paragraph", short: "Body", label: "Normal text" },
  { kind: "heading1", short: "H1", label: "Heading 1" },
  { kind: "heading2", short: "H2", label: "Heading 2" },
  { kind: "heading3", short: "H3", label: "Heading 3" },
];

function styleObjectForInline(
  styles?: Record<string, string | boolean | undefined>,
): TextStyle | undefined {
  if (!styles) return undefined;
  const decorations: ("underline" | "line-through")[] = [];
  if (styles.underline) decorations.push("underline");
  if (styles.strike) decorations.push("line-through");
  const textColor = RICH_TEXT_COLORS[String(styles.textColor)];
  const bgColor = RICH_BG_COLORS[String(styles.backgroundColor)];
  const backgroundColor =
    bgColor ?? (styles.code ? "rgba(128, 128, 128, 0.16)" : undefined);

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

function renderInlineSpans(
  nodes: readonly RichInlineNode[],
  keyPrefix: string,
): ReactNode {
  if (nodes.length === 0) return null;
  return nodes.map((node, idx) => {
    const key = `${keyPrefix}-${idx}`;
    if (!node || typeof node !== "object") return null;
    if (node.type === "mention") {
      const name =
        node.props?.name ?? node.props?.full_name ?? node.props?.label ?? "";
      if (!name) return null;
      return (
        <Text key={key} className="font-bold text-primary">
          @{name}
        </Text>
      );
    }
    if (node.type === "link") {
      const content = Array.isArray(node.content)
        ? renderInlineSpans(node.content, `${key}-l`)
        : typeof node.content === "string"
          ? node.content
          : node.href;
      return (
        <Text key={key} className="text-primary underline">
          {content}
        </Text>
      );
    }
    const text = typeof node.text === "string" ? node.text : "";
    if (!text) return null;
    const style = styleObjectForInline(node.styles);
    if (!style) return text;
    return (
      <Text key={key} style={style}>
        {text}
      </Text>
    );
  });
}

function pendingChips(styles: RichInlineStyles): {
  key: string;
  label: string;
  swatch?: string;
}[] {
  const chips: { key: string; label: string; swatch?: string }[] = [];
  if (styles.bold) chips.push({ key: "bold", label: "Bold" });
  if (styles.italic) chips.push({ key: "italic", label: "Italic" });
  if (styles.underline) chips.push({ key: "underline", label: "Underline" });
  if (styles.strike) chips.push({ key: "strike", label: "Strike" });
  if (styles.code) chips.push({ key: "code", label: "Code" });
  if (styles.backgroundColor) {
    const option = RICH_BG_COLOR_OPTIONS.find(
      (item) => item.key === styles.backgroundColor,
    );
    chips.push({
      key: "bg",
      label: option?.label ?? styles.backgroundColor,
      swatch: option?.color,
    });
  }
  if (styles.textColor) {
    const option = RICH_TEXT_COLOR_OPTIONS.find(
      (item) => item.key === styles.textColor,
    );
    chips.push({
      key: "fg",
      label: `${option?.label ?? styles.textColor} text`,
      swatch: option?.color,
    });
  }
  return chips;
}

function normalizeLinkUrlInput(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  if (/^(?:https?:\/\/|mailto:)/i.test(trimmed)) return trimmed;
  if (/^[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}(\/.*)?$/.test(trimmed)) {
    return `https://${trimmed}`;
  }
  return trimmed;
}

function ensureBlockIds(blocks: readonly RichBlockNode[]): RichBlockNode[] {
  if (blocks.length === 0) return [createEmptyParagraphBlock()];
  return blocks.map((block) =>
    block.id ? block : { ...block, id: nextEditableBlockId() },
  );
}

function CompactBarButton({
  active = false,
  disabled = false,
  label,
  onPress,
  children,
}: {
  active?: boolean;
  disabled?: boolean;
  label: string;
  onPress: () => void;
  children: ReactNode;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: active, disabled }}
      disabled={disabled}
      onPress={onPress}
      className={cn(
        "h-8 min-w-8 flex-row items-center justify-center rounded-lg px-2 active:opacity-75",
        active ? "bg-pastel-info" : "bg-transparent",
        disabled && "opacity-40",
      )}
    >
      {children}
    </Pressable>
  );
}

function InsertTile({
  label,
  icon,
  tone = "neutral",
  onPress,
}: {
  label: string;
  icon: Parameters<typeof Icon>[0]["as"];
  tone?: "primary" | "success" | "neutral";
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      className="flex-1 flex-row items-center gap-2.5 rounded-2xl border border-border/75 bg-card px-3 py-3 active:bg-secondary/50"
    >
      <View
        className={cn(
          "size-8 items-center justify-center rounded-xl",
          tone === "primary"
            ? "bg-pastel-info"
            : tone === "success"
              ? "bg-pastel-success"
              : "bg-secondary",
        )}
      >
        <Icon
          as={icon}
          size={16}
          className={
            tone === "primary"
              ? "text-primary"
              : tone === "success"
                ? "text-success"
                : "text-foreground"
          }
        />
      </View>
      <Text
        numberOfLines={1}
        className="flex-1 text-sm font-medium text-foreground"
      >
        {label}
      </Text>
    </Pressable>
  );
}

function BlockChromeRow({
  kind,
  numberedIndex,
  checked,
  onToggleCheck,
  children,
}: {
  kind: RichBlockKind;
  numberedIndex: number;
  checked: boolean;
  onToggleCheck?: () => void;
  children: ReactNode;
}) {
  if (kind === "bulletListItem") {
    return (
      <View className="flex-row items-start gap-2.5 pl-0.5">
        <View className="mt-2 size-1.5 rounded-full bg-muted-foreground" />
        <View className="min-w-0 flex-1">{children}</View>
      </View>
    );
  }
  if (kind === "numberedListItem") {
    return (
      <View className="flex-row items-start gap-2 pl-0.5">
        <Text className="min-w-4 pt-0.5 text-sm font-semibold leading-5 text-muted-foreground">
          {numberedIndex}.
        </Text>
        <View className="min-w-0 flex-1">{children}</View>
      </View>
    );
  }
  if (kind === "checkListItem") {
    return (
      <View className="flex-row items-start gap-2.5">
        <Pressable
          accessibilityRole="checkbox"
          accessibilityState={{ checked }}
          accessibilityLabel={
            checked ? "Mark item incomplete" : "Mark item complete"
          }
          hitSlop={6}
          onPress={onToggleCheck}
          className="pt-0.5"
        >
          <Icon
            as={checked ? CheckSquare : Square}
            size={17}
            className={checked ? "text-primary" : "text-muted-foreground"}
          />
        </Pressable>
        <View className="min-w-0 flex-1">{children}</View>
      </View>
    );
  }
  if (kind === "quote") {
    return (
      <View className="border-l-2 border-primary/45 pl-3.5">{children}</View>
    );
  }
  if (kind === "codeBlock") {
    return (
      <View className="rounded-xl bg-muted/65 px-3 py-2">{children}</View>
    );
  }
  return <>{children}</>;
}

function RichImageCard({
  url,
  name,
  disabled,
  onRemove,
}: {
  url: string;
  name: string;
  disabled: boolean;
  onRemove: () => void;
}) {
  return (
    <View className="relative self-start overflow-hidden rounded-2xl border border-border/75 bg-secondary/40">
      <Image
        source={{ uri: url }}
        contentFit="cover"
        style={{ width: 120, height: 96 }}
        accessibilityLabel={name || "Embedded image"}
      />
      {!disabled ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Remove ${name || "image"}`}
          hitSlop={6}
          onPress={onRemove}
          className="absolute right-1.5 top-1.5 size-6 items-center justify-center rounded-full bg-black/65 active:opacity-80"
        >
          <Icon as={X} size={12} className="text-white" />
        </Pressable>
      ) : null}
    </View>
  );
}

export function DescriptionEditor({
  value = "",
  onChangeText,
  media = [],
  onChangeMedia,
  blocks,
  onChangeBlocks,
  placeholder = "Add a description...",
  accessibilityLabel = "Description",
  onFocus,
  disabled = false,
  className,
}: {
  value?: string;
  onChangeText?: (text: string) => void;
  media?: RichMediaBlockItem[];
  onChangeMedia?: (next: RichMediaBlockItem[]) => void;
  blocks?: RichBlockNode[];
  onChangeBlocks?: (next: RichBlockNode[]) => void;
  placeholder?: string;
  accessibilityLabel?: string;
  onFocus?: () => void;
  disabled?: boolean;
  className?: string;
}) {
  const isRichMode = blocks !== undefined && onChangeBlocks !== undefined;
  const legacyBlocks = useMemo(
    () => (isRichMode ? [] : parseEditableDescriptionBlocks(value)),
    [isRichMode, value],
  );
  const effectiveBlocks = useMemo(
    () => ensureBlockIds(isRichMode ? blocks : legacyBlocks),
    [isRichMode, blocks, legacyBlocks],
  );

  const [focusedBlockId, setFocusedBlockId] = useState<string | null>(null);
  const [editorFocused, setEditorFocused] = useState(false);
  const [previewMode, setPreviewMode] = useState(false);
  const [highlightTrayOpen, setHighlightTrayOpen] = useState(false);
  const [formatSheetOpen, setFormatSheetOpen] = useState(false);
  const [insertSheetOpen, setInsertSheetOpen] = useState(false);
  const [picking, setPicking] = useState(false);
  const [pickError, setPickError] = useState<string | null>(null);

  const [linkDialogOpen, setLinkDialogOpen] = useState(false);
  const [linkUrlDraft, setLinkUrlDraft] = useState("");
  const [linkLabelDraft, setLinkLabelDraft] = useState("");
  const [linkError, setLinkError] = useState<string | null>(null);

  const [pendingStyles, setPendingStyles] = useState<RichInlineStyles>({});
  const [selectionByBlock, setSelectionByBlock] = useState<
    Record<string, SelectionRange>
  >({});

  const selectionsRef = useRef<Map<string, SelectionRange>>(new Map());
  const manualPendingForRef = useRef<{ blockId: string; offset: number } | null>(
    null,
  );
  const inputRefs = useRef<Map<string, { focus: () => void } | null>>(
    new Map(),
  );
  const pendingFocusIdRef = useRef<string | null>(null);

  const firstEditableBlockId = useMemo(
    () => effectiveBlocks.find(isEditableTextBlock)?.id ?? null,
    [effectiveBlocks],
  );

  const activeBlockId = useMemo(() => {
    if (
      focusedBlockId &&
      effectiveBlocks.some(
        (b) => b.id === focusedBlockId && isEditableTextBlock(b),
      )
    ) {
      return focusedBlockId;
    }
    return firstEditableBlockId;
  }, [effectiveBlocks, focusedBlockId, firstEditableBlockId]);

  const activeBlock = useMemo(
    () => effectiveBlocks.find((b) => b.id === activeBlockId) ?? null,
    [effectiveBlocks, activeBlockId],
  );

  const activeSelection = useMemo<SelectionRange>(
    () =>
      activeBlockId
        ? (selectionByBlock[activeBlockId] ?? { start: 0, end: 0 })
        : { start: 0, end: 0 },
    [activeBlockId, selectionByBlock],
  );

  const activeKind: RichBlockKind = activeBlock
    ? getBlockKind(activeBlock)
    : "paragraph";

  const activeInlineNodes = useMemo(
    () => (activeBlock ? getBlockInlineNodes(activeBlock) : []),
    [activeBlock],
  );

  const toolbarStyles = useMemo<RichInlineStyles>(() => {
    if (!activeBlock) return {};
    if (activeSelection.start !== activeSelection.end) {
      return getActiveStylesInRange(
        activeInlineNodes,
        activeSelection.start,
        activeSelection.end,
      );
    }
    return pendingStyles;
  }, [activeBlock, activeInlineNodes, activeSelection, pendingStyles]);

  const activePendingChips = useMemo(
    () =>
      activeSelection.start === activeSelection.end
        ? pendingChips(pendingStyles)
        : [],
    [activeSelection.end, activeSelection.start, pendingStyles],
  );

  const attachmentCount = useMemo(() => {
    if (!isRichMode) return media.length;
    return effectiveBlocks.filter((block) => {
      const type = block.type ?? "";
      return (
        type === "image" ||
        type === "video" ||
        type === "audio" ||
        type === "file"
      );
    }).length;
  }, [effectiveBlocks, isRichMode, media.length]);

  useEffect(() => {
    const targetId = pendingFocusIdRef.current;
    if (!targetId) return;
    const input = inputRefs.current.get(targetId);
    if (input) {
      pendingFocusIdRef.current = null;
      input.focus();
    }
  }, [effectiveBlocks, previewMode]);

  function commitBlocks(next: RichBlockNode[]) {
    const safeNext = ensureBlockIds(next);
    if (isRichMode) {
      onChangeBlocks?.(safeNext);
      return;
    }
    const plain = safeNext
      .filter(isEditableTextBlock)
      .map((block) => inlineNodesToPlainText(getBlockInlineNodes(block)))
      .join("\n");
    onChangeText?.(plain);
  }

  function ensureEditableTarget(): {
    list: RichBlockNode[];
    targetId: string;
    index: number;
  } {
    if (activeBlockId) {
      const idx = effectiveBlocks.findIndex((b) => b.id === activeBlockId);
      if (idx >= 0) {
        return {
          list: [...effectiveBlocks],
          targetId: activeBlockId,
          index: idx,
        };
      }
    }
    const fresh = createEmptyParagraphBlock();
    return {
      list: [...effectiveBlocks, fresh],
      targetId: fresh.id!,
      index: effectiveBlocks.length,
    };
  }

  function handleSelectBlockKind(kind: RichBlockKind) {
    if (disabled || !isRichMode) return;
    setPreviewMode(false);
    setHighlightTrayOpen(false);
    const { list, targetId, index } = ensureEditableTarget();

    if (kind === "divider") {
      const divider = createDividerBlock();
      const next = [...list];
      next.splice(index + 1, 0, divider);
      const after = next[index + 2];
      if (!after || !isEditableTextBlock(after)) {
        const trailing = createEmptyParagraphBlock();
        next.splice(index + 2, 0, trailing);
        setFocusedBlockId(trailing.id!);
        pendingFocusIdRef.current = trailing.id!;
      }
      commitBlocks(next);
      return;
    }

    const current = list[index]!;
    const currentKind = getBlockKind(current);
    const nextKind =
      currentKind === kind && kind !== "paragraph" ? "paragraph" : kind;
    list[index] = setBlockKind(current, nextKind);
    commitBlocks(list);
    setFocusedBlockId(targetId);
  }

  function handleToggleInlineStyle(styleKey: RichInlineStyleKey) {
    if (disabled || !isRichMode || !activeBlock || !activeBlockId) return;
    setPreviewMode(false);
    const sel = selectionsRef.current.get(activeBlockId) ?? {
      start: 0,
      end: 0,
    };
    const nodes = getBlockInlineNodes(activeBlock);

    if (sel.start !== sel.end) {
      const updated = toggleStyleInRange(nodes, sel.start, sel.end, styleKey);
      commitBlocks(
        effectiveBlocks.map((block) =>
          block.id === activeBlockId ? { ...block, content: updated } : block,
        ),
      );
      return;
    }

    const nextPending: RichInlineStyles = { ...pendingStyles };
    if (nextPending[styleKey]) delete nextPending[styleKey];
    else nextPending[styleKey] = true;
    setPendingStyles(nextPending);
    manualPendingForRef.current = { blockId: activeBlockId, offset: sel.start };
  }

  function handleApplyColor(
    kind: "highlight" | "textColor",
    colorKey: string,
    closeInlineTray = false,
  ) {
    if (disabled || !isRichMode || !activeBlock || !activeBlockId) return;
    setPreviewMode(false);
    if (closeInlineTray) setHighlightTrayOpen(false);
    const field = kind === "highlight" ? "backgroundColor" : "textColor";
    const valueToSet = colorKey === "default" ? undefined : colorKey;
    const sel = selectionsRef.current.get(activeBlockId) ?? {
      start: 0,
      end: 0,
    };
    const nodes = getBlockInlineNodes(activeBlock);

    if (sel.start !== sel.end) {
      const updated = applyStylePatchToRange(nodes, sel.start, sel.end, {
        [field]: valueToSet,
      });
      commitBlocks(
        effectiveBlocks.map((block) =>
          block.id === activeBlockId ? { ...block, content: updated } : block,
        ),
      );
      return;
    }

    const nextPending: RichInlineStyles = { ...pendingStyles };
    if (valueToSet) nextPending[field] = valueToSet;
    else delete nextPending[field];
    setPendingStyles(nextPending);
    manualPendingForRef.current = { blockId: activeBlockId, offset: sel.start };
  }

  function handleOpenLinkDialog() {
    if (disabled || !isRichMode || !activeBlock || !activeBlockId) return;
    setPreviewMode(false);
    setInsertSheetOpen(false);
    setFormatSheetOpen(false);
    setHighlightTrayOpen(false);
    const sel = selectionsRef.current.get(activeBlockId) ?? {
      start: 0,
      end: 0,
    };
    const plain = inlineNodesToPlainText(getBlockInlineNodes(activeBlock));
    const lo = Math.max(0, Math.min(sel.start, sel.end));
    const hi = Math.min(plain.length, Math.max(sel.start, sel.end));
    setLinkLabelDraft(hi > lo ? plain.slice(lo, hi) : "");
    setLinkUrlDraft("");
    setLinkError(null);
    setLinkDialogOpen(true);
  }

  function handleInsertLink() {
    if (!activeBlock || !activeBlockId) return;
    const normalized = normalizeLinkUrlInput(linkUrlDraft);
    const safeUrl = safeRichLinkHref(normalized);
    if (!safeUrl) {
      setLinkError("Enter a valid https://, http://, or mailto: link.");
      return;
    }
    const sel = selectionsRef.current.get(activeBlockId) ?? {
      start: 0,
      end: 0,
    };
    const updated = applyLinkToRange(
      getBlockInlineNodes(activeBlock),
      sel.start,
      sel.end,
      safeUrl,
      linkLabelDraft,
    );
    commitBlocks(
      effectiveBlocks.map((block) =>
        block.id === activeBlockId ? { ...block, content: updated } : block,
      ),
    );
    setLinkDialogOpen(false);
    setLinkError(null);
    pendingFocusIdRef.current = activeBlockId;
  }

  function handleBlockTextChange(block: RichBlockNode, nextText: string) {
    const blockId = block.id!;
    if (!isRichMode) {
      onChangeText?.(nextText);
      return;
    }
    const prevNodes = getBlockInlineNodes(block);
    const prevText = inlineNodesToPlainText(prevNodes);
    const blockKind = getBlockKind(block);
    const stylesToApply = activeBlockId === blockId ? pendingStyles : {};

    if (blockKind !== "codeBlock" && nextText.includes("\n")) {
      let prefixLen = 0;
      const maxPrefix = Math.min(prevText.length, nextText.length);
      while (
        prefixLen < maxPrefix &&
        prevText[prefixLen] === nextText[prefixLen]
      ) {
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
      const inserted = nextText.slice(prefixLen, nextText.length - suffixLen);
      const isSingleEnter = inserted === "\n";
      const isListBlock =
        blockKind === "bulletListItem" ||
        blockKind === "numberedListItem" ||
        blockKind === "checkListItem";

      const index = effectiveBlocks.findIndex((item) => item.id === blockId);
      if (index < 0) return;

      if (isSingleEnter && isListBlock && prevText.length === 0) {
        const nextList = [...effectiveBlocks];
        nextList[index] = setBlockKind(block, "paragraph");
        commitBlocks(nextList);
        return;
      }

      if (inserted.includes("\n")) {
        const cleanedNoNewline =
          prevText.slice(0, prefixLen) +
          prevText.slice(prevText.length - suffixLen);
        const mergedWithoutNewline = updateInlineNodesFromTextChange(
          prevNodes,
          cleanedNoNewline,
          stylesToApply,
        );
        const [leftNodes, rightNodes] = splitInlineNodesAt(
          mergedWithoutNewline,
          prefixLen,
        );
        const insertedLines = inserted.split("\n");
        const newBlockType = isListBlock
          ? (block.type ?? "paragraph")
          : "paragraph";
        const newBlockProps =
          newBlockType === "checkListItem" ? { checked: false } : undefined;

        const firstLineNodes = insertedLines[0]
          ? [
              ...leftNodes,
              {
                type: "text" as const,
                text: insertedLines[0],
                styles: stylesToApply as Record<
                  string,
                  string | boolean | undefined
                >,
              },
            ]
          : leftNodes;

        const middleBlocks: RichBlockNode[] = [];
        for (let i = 1; i < insertedLines.length - 1; i += 1) {
          const lineText = insertedLines[i]!;
          middleBlocks.push({
            id: nextEditableBlockId(),
            type: newBlockType,
            ...(newBlockProps ? { props: newBlockProps } : {}),
            content: lineText
              ? [
                  {
                    type: "text",
                    text: lineText,
                    styles: stylesToApply as Record<
                      string,
                      string | boolean | undefined
                    >,
                  },
                ]
              : [],
          });
        }

        const lastLineText = insertedLines[insertedLines.length - 1] ?? "";
        const trailingContent: RichInlineNode[] = lastLineText
          ? [
              {
                type: "text",
                text: lastLineText,
                styles: stylesToApply as Record<
                  string,
                  string | boolean | undefined
                >,
              },
              ...rightNodes,
            ]
          : rightNodes;

        const trailingBlock: RichBlockNode = {
          id: nextEditableBlockId(),
          type: newBlockType,
          ...(newBlockProps ? { props: newBlockProps } : {}),
          content: trailingContent,
        };

        const nextList = [...effectiveBlocks];
        nextList.splice(
          index,
          1,
          { ...block, content: firstLineNodes },
          ...middleBlocks,
          trailingBlock,
        );
        const nextSel = {
          start: lastLineText.length,
          end: lastLineText.length,
        };
        selectionsRef.current.set(trailingBlock.id!, nextSel);
        setSelectionByBlock((prev) => ({
          ...prev,
          [trailingBlock.id!]: nextSel,
        }));
        setFocusedBlockId(trailingBlock.id!);
        pendingFocusIdRef.current = trailingBlock.id!;
        manualPendingForRef.current = null;
        setPendingStyles({});
        commitBlocks(nextList);
        return;
      }
    }

    const updatedNodes = updateInlineNodesFromTextChange(
      prevNodes,
      nextText,
      stylesToApply,
    );
    commitBlocks(
      effectiveBlocks.map((item) =>
        item.id === blockId ? { ...item, content: updatedNodes } : item,
      ),
    );
  }

  function handleSelectionChange(
    block: RichBlockNode,
    selection: SelectionRange,
  ) {
    const blockId = block.id!;
    const prev = selectionsRef.current.get(blockId);
    selectionsRef.current.set(blockId, selection);
    if (
      !prev ||
      prev.start !== selection.start ||
      prev.end !== selection.end
    ) {
      setSelectionByBlock((current) => ({ ...current, [blockId]: selection }));
    }

    if (selection.start === selection.end) {
      const manual = manualPendingForRef.current;
      if (
        manual &&
        manual.blockId === blockId &&
        manual.offset === selection.start
      ) {
        return;
      }
      manualPendingForRef.current = null;
      setPendingStyles(
        getActiveStylesInRange(
          getBlockInlineNodes(block),
          selection.start,
          selection.end,
        ),
      );
    }
  }

  function handleToggleCheck(blockId: string) {
    if (disabled || !isRichMode) return;
    commitBlocks(
      effectiveBlocks.map((block) =>
        block.id === blockId
          ? {
              ...block,
              props: {
                ...(block.props ?? {}),
                checked: !Boolean(block.props?.checked),
              },
            }
          : block,
      ),
    );
  }

  function handleRemoveBlock(blockId: string) {
    if (disabled) return;
    const filtered = effectiveBlocks.filter((block) => block.id !== blockId);
    const next = filtered.length > 0 ? filtered : [createEmptyParagraphBlock()];
    commitBlocks(next);
    if (focusedBlockId === blockId) {
      setFocusedBlockId(next.find(isEditableTextBlock)?.id ?? null);
    }
  }

  function handleInsertBlockFromSheet(kind: RichBlockKind) {
    setInsertSheetOpen(false);
    handleSelectBlockKind(kind);
  }

  async function handlePick(source: DescriptionImageSource) {
    setInsertSheetOpen(false);
    setPickError(null);
    setPicking(true);
    try {
      const item = await pickDescriptionImage(source);
      if (item) {
        if (isRichMode) {
          const next = [...effectiveBlocks];
          const insertAt = activeBlockId
            ? next.findIndex((b) => b.id === activeBlockId) + 1
            : next.length;
          const idx = insertAt > 0 ? insertAt : next.length;
          next.splice(idx, 0, { ...item.block, id: item.key });
          commitBlocks(next);
        } else {
          onChangeMedia?.([...media, item]);
        }
      }
    } catch (err) {
      setPickError(
        err instanceof Error ? err.message : "Could not insert image.",
      );
    } finally {
      setPicking(false);
    }
  }

  function handleRemoveLegacyMedia(key: string) {
    onChangeMedia?.(media.filter((item) => item.key !== key));
    setPickError(null);
  }

  function handleAppendTrailingParagraph() {
    if (disabled || !isRichMode) return;
    const trailing = createEmptyParagraphBlock();
    commitBlocks([...effectiveBlocks, trailing]);
    setFocusedBlockId(trailing.id!);
    pendingFocusIdRef.current = trailing.id!;
  }

  function handleTogglePreview() {
    setHighlightTrayOpen(false);
    setPreviewMode((prev) => {
      const next = !prev;
      if (!next && firstEditableBlockId) {
        setFocusedBlockId(firstEditableBlockId);
        pendingFocusIdRef.current = firstEditableBlockId;
      }
      return next;
    });
  }

  const lastBlock = effectiveBlocks[effectiveBlocks.length - 1];
  const needsTrailingWriter =
    isRichMode && lastBlock && !isEditableTextBlock(lastBlock);

  function renderBlockSequence(readOnlyPreview: boolean) {
    let numberedIndex = 0;
    return effectiveBlocks.map((block) => {
      const blockId = block.id!;
      const blockType = block.type ?? "paragraph";
      if (blockType === "numberedListItem") numberedIndex += 1;
      else numberedIndex = 0;

      if (blockType === "divider") {
        return (
          <View key={blockId} className="flex-row items-center gap-2 py-2">
            <View className="h-px flex-1 bg-border" />
            {!readOnlyPreview && !disabled ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Remove divider"
                hitSlop={6}
                onPress={() => handleRemoveBlock(blockId)}
                className="size-5 items-center justify-center rounded-full bg-secondary active:opacity-75"
              >
                <Icon as={X} size={11} className="text-muted-foreground" />
              </Pressable>
            ) : null}
          </View>
        );
      }

      if (blockType === "image") {
        const uri = safeBlockMediaUrl(block.props?.url, "image");
        if (!uri) return null;
        const name =
          typeof block.props?.name === "string" ? block.props.name : "";
        return (
          <RichImageCard
            key={blockId}
            url={uri}
            name={name}
            disabled={readOnlyPreview || disabled}
            onRemove={() => handleRemoveBlock(blockId)}
          />
        );
      }

      if (
        blockType === "video" ||
        blockType === "audio" ||
        blockType === "file"
      ) {
        const name =
          typeof block.props?.name === "string"
            ? block.props.name
            : blockType;
        return (
          <View
            key={blockId}
            className="flex-row items-center justify-between gap-2 rounded-xl bg-secondary/50 px-3 py-2"
          >
            <View className="flex-1 flex-row items-center gap-2">
              <Icon
                as={FileText}
                size={15}
                className="text-muted-foreground"
              />
              <Text
                numberOfLines={1}
                className="flex-1 text-xs font-medium text-foreground"
              >
                {name}
              </Text>
            </View>
            {!readOnlyPreview && !disabled ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Remove ${name}`}
                hitSlop={6}
                onPress={() => handleRemoveBlock(blockId)}
              >
                <Icon as={X} size={13} className="text-muted-foreground" />
              </Pressable>
            ) : null}
          </View>
        );
      }

      if (blockType === "table") {
        return (
          <View
            key={blockId}
            className="flex-row items-center gap-2 rounded-xl bg-secondary/45 px-3 py-2"
          >
            <Icon as={Table} size={14} className="text-primary" />
            <Text className="flex-1 text-xs font-medium text-muted-foreground">
              Table from web (preserved on save)
            </Text>
          </View>
        );
      }

      const kind = getBlockKind(block);
      const inlineNodes = getBlockInlineNodes(block);
      const plainText = inlineNodesToPlainText(inlineNodes);
      const hasInlineStyles = hasAnyInlineFormatting(inlineNodes);
      const checked = kind === "checkListItem" && Boolean(block.props?.checked);
      const isFocused = focusedBlockId === blockId;
      const showStyledOnly =
        readOnlyPreview || (isRichMode && !isFocused && hasInlineStyles);
      const isFirstEditable = blockId === firstEditableBlockId;

      if (showStyledOnly) {
        return (
          <BlockChromeRow
            key={blockId}
            kind={kind}
            numberedIndex={numberedIndex}
            checked={checked}
            onToggleCheck={() => handleToggleCheck(blockId)}
          >
            <Pressable
              accessibilityRole={readOnlyPreview ? undefined : "button"}
              accessibilityLabel={
                readOnlyPreview ? undefined : `Edit block ${plainText || kind}`
              }
              disabled={readOnlyPreview || disabled}
              onPress={() => {
                setFocusedBlockId(blockId);
                pendingFocusIdRef.current = blockId;
              }}
              className="py-0.5 active:opacity-80"
            >
              <Text
                className={cn(
                  BLOCK_INPUT_TEXT_CLASS[kind],
                  checked && "line-through opacity-70",
                )}
              >
                {plainText
                  ? renderInlineSpans(inlineNodes, blockId)
                  : readOnlyPreview
                    ? ""
                    : BLOCK_PLACEHOLDER[kind]}
              </Text>
            </Pressable>
          </BlockChromeRow>
        );
      }

      return (
        <BlockChromeRow
          key={blockId}
          kind={kind}
          numberedIndex={numberedIndex}
          checked={checked}
          onToggleCheck={() => handleToggleCheck(blockId)}
        >
          <View className="gap-1">
            <View className="flex-row items-start gap-1">
              <Input
                ref={(node) => {
                  inputRefs.current.set(blockId, node);
                }}
                accessibilityLabel={
                  isFirstEditable ? accessibilityLabel : BLOCK_PLACEHOLDER[kind]
                }
                placeholder={
                  isFirstEditable &&
                  effectiveBlocks.length === 1 &&
                  kind === "paragraph"
                    ? placeholder
                    : BLOCK_PLACEHOLDER[kind]
                }
                value={plainText}
                onChangeText={(next) => handleBlockTextChange(block, next)}
                onFocus={() => {
                  setEditorFocused(true);
                  setFocusedBlockId(blockId);
                  if (manualPendingForRef.current?.blockId !== blockId) {
                    setPendingStyles(
                      getActiveStylesInRange(
                        inlineNodes,
                        selectionsRef.current.get(blockId)?.start ??
                          plainText.length,
                        selectionsRef.current.get(blockId)?.end ??
                          plainText.length,
                      ),
                    );
                  }
                  onFocus?.();
                }}
                onBlur={() => setEditorFocused(false)}
                onSelectionChange={(event) => {
                  handleSelectionChange(block, event.nativeEvent.selection);
                }}
                editable={!disabled}
                multiline
                textAlignVertical="top"
                className={cn(
                  "h-auto flex-1 border-0 bg-transparent px-0 py-0.5 shadow-none sm:h-auto",
                  effectiveBlocks.length === 1 && kind === "paragraph"
                    ? "min-h-24"
                    : "min-h-7",
                  BLOCK_INPUT_TEXT_CLASS[kind],
                  checked && "line-through opacity-70",
                )}
              />
              {isRichMode &&
              !disabled &&
              effectiveBlocks.length > 1 &&
              plainText.length === 0 &&
              kind !== "paragraph" ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Remove empty block"
                  hitSlop={6}
                  onPress={() => handleRemoveBlock(blockId)}
                  className="mt-1 size-5 items-center justify-center rounded-full bg-secondary active:opacity-75"
                >
                  <Icon as={X} size={11} className="text-muted-foreground" />
                </Pressable>
              ) : null}
            </View>

            {isRichMode && isFocused && hasInlineStyles ? (
              <View className="rounded-lg bg-muted/45 px-2.5 py-1.5">
                <Text
                  className={cn(
                    BLOCK_INPUT_TEXT_CLASS[kind],
                    checked && "line-through opacity-70",
                  )}
                >
                  {renderInlineSpans(inlineNodes, `${blockId}-live`)}
                </Text>
              </View>
            ) : null}
          </View>
        </BlockChromeRow>
      );
    });
  }

  return (
    <View
      className={cn(
        "overflow-hidden rounded-2xl border bg-card",
        editorFocused ? "border-primary/45" : "border-border/80",
        disabled && "opacity-60",
        className,
      )}
    >
      {/* Calm, single-row modern toolbar (Apple Notes / Notion Mobile style) */}
      <View className="border-b border-border/60 bg-secondary/20 px-2 py-1.5">
        <View className="flex-row items-center justify-between gap-1">
          <View className="flex-row items-center gap-0.5">
            {isRichMode ? (
              <>
                <CompactBarButton
                  label="Format text"
                  active={formatSheetOpen || activeKind !== "paragraph"}
                  disabled={disabled}
                  onPress={() => {
                    setHighlightTrayOpen(false);
                    setFormatSheetOpen(true);
                  }}
                >
                  <Text
                    className={cn(
                      "text-sm font-bold tracking-tight",
                      formatSheetOpen || activeKind !== "paragraph"
                        ? "text-primary"
                        : "text-foreground",
                    )}
                  >
                    {activeKind === "heading1"
                      ? "H1"
                      : activeKind === "heading2"
                        ? "H2"
                        : activeKind === "heading3"
                          ? "H3"
                          : "Aa"}
                  </Text>
                </CompactBarButton>

                <CompactBarButton
                  label="Bold"
                  active={Boolean(toolbarStyles.bold)}
                  disabled={disabled}
                  onPress={() => handleToggleInlineStyle("bold")}
                >
                  <Icon
                    as={Bold}
                    size={16}
                    className={
                      toolbarStyles.bold ? "text-primary" : "text-foreground"
                    }
                  />
                </CompactBarButton>

                <CompactBarButton
                  label="Highlight color"
                  active={
                    highlightTrayOpen || Boolean(toolbarStyles.backgroundColor)
                  }
                  disabled={disabled}
                  onPress={() => setHighlightTrayOpen((prev) => !prev)}
                >
                  <View className="items-center">
                    <Icon
                      as={Highlighter}
                      size={15}
                      className={
                        highlightTrayOpen || toolbarStyles.backgroundColor
                          ? "text-primary"
                          : "text-foreground"
                      }
                    />
                    <View
                      style={{
                        backgroundColor: toolbarStyles.backgroundColor
                          ? RICH_BG_COLORS[toolbarStyles.backgroundColor]
                          : "#f59e0b",
                      }}
                      className="mt-0.5 h-1 w-3.5 rounded-full"
                    />
                  </View>
                </CompactBarButton>

                <CompactBarButton
                  label="Bullet list"
                  active={activeKind === "bulletListItem"}
                  disabled={disabled}
                  onPress={() => handleSelectBlockKind("bulletListItem")}
                >
                  <Icon
                    as={List}
                    size={16}
                    className={
                      activeKind === "bulletListItem"
                        ? "text-primary"
                        : "text-foreground"
                    }
                  />
                </CompactBarButton>

                <View className="mx-1 h-4 w-px bg-border/80" />
              </>
            ) : null}

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Insert"
              disabled={disabled || picking}
              onPress={() => {
                setHighlightTrayOpen(false);
                setPickError(null);
                setInsertSheetOpen(true);
              }}
              className="h-8 flex-row items-center gap-1 rounded-full bg-pastel-info px-2.5 active:opacity-80"
            >
              <Icon as={Plus} size={14} className="text-primary" />
              <Text className="text-xs font-semibold text-primary">
                {picking ? "Adding..." : "Insert"}
              </Text>
            </Pressable>
          </View>

          <View className="flex-row items-center gap-1">
            {attachmentCount > 0 ? (
              <View className="rounded-full bg-secondary px-2 py-0.5">
                <Text className="text-micro font-medium text-muted-foreground">
                  {attachmentCount}
                </Text>
              </View>
            ) : null}

            {isRichMode ? (
              <CompactBarButton
                label={previewMode ? "Edit description" : "Preview description"}
                active={previewMode}
                disabled={disabled}
                onPress={handleTogglePreview}
              >
                <Icon
                  as={previewMode ? PencilLine : Eye}
                  size={15}
                  className={
                    previewMode ? "text-primary" : "text-muted-foreground"
                  }
                />
              </CompactBarButton>
            ) : null}
          </View>
        </View>

        {/* Quick 1-tap highlight swatch strip */}
        {isRichMode && highlightTrayOpen ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            keyboardShouldPersistTaps="always"
            contentContainerClassName="flex-row items-center gap-2 px-1 pb-0.5 pt-2"
          >
            {RICH_BG_COLOR_OPTIONS.map((option) => {
              const selected =
                option.key === "default"
                  ? !toolbarStyles.backgroundColor
                  : toolbarStyles.backgroundColor === option.key;
              return (
                <Pressable
                  key={option.key}
                  accessibilityRole="button"
                  accessibilityLabel={`Highlight ${option.label}`}
                  onPress={() =>
                    handleApplyColor("highlight", option.key, true)
                  }
                  className={cn(
                    "size-7 items-center justify-center rounded-full border active:opacity-80",
                    selected
                      ? "border-primary bg-pastel-info"
                      : "border-border/80 bg-card",
                  )}
                  style={
                    option.color ? { backgroundColor: option.color } : undefined
                  }
                >
                  {option.key === "default" ? (
                    <Icon as={X} size={12} className="text-muted-foreground" />
                  ) : selected ? (
                    <Icon as={Check} size={12} className="text-foreground" />
                  ) : null}
                </Pressable>
              );
            })}
          </ScrollView>
        ) : null}
      </View>

      {/* Spacious Writing Canvas */}
      <View className="gap-2 px-4 py-3">
        {previewMode ? (
          <View className="min-h-24 gap-2">{renderBlockSequence(true)}</View>
        ) : (
          <>
            {renderBlockSequence(false)}
            {needsTrailingWriter ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Add paragraph below"
                onPress={handleAppendTrailingParagraph}
                className="py-1"
              >
                <Text className="text-xs italic text-muted-foreground">
                  Tap to continue writing...
                </Text>
              </Pressable>
            ) : null}
            {isRichMode && activePendingChips.length > 0 ? (
              <View className="flex-row flex-wrap items-center gap-1.5 pt-1">
                {activePendingChips.map((chip) => (
                  <View
                    key={chip.key}
                    className="flex-row items-center gap-1 rounded-full bg-pastel-info px-2 py-0.5"
                  >
                    {chip.swatch ? (
                      <View
                        style={{ backgroundColor: chip.swatch }}
                        className="size-2.5 rounded-full border border-black/10"
                      />
                    ) : null}
                    <Text className="text-micro font-medium text-primary">
                      {chip.label}
                    </Text>
                  </View>
                ))}
              </View>
            ) : null}
          </>
        )}
      </View>

      {/* Legacy media strip (for callers without rich blocks) */}
      {!isRichMode && media.length > 0 ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerClassName="flex-row items-center gap-2 px-4 pb-3"
        >
          {media.map((item) => (
            <RichImageCard
              key={item.key}
              url={item.url}
              name={item.name}
              disabled={disabled}
              onRemove={() => handleRemoveLegacyMedia(item.key)}
            />
          ))}
        </ScrollView>
      ) : null}

      {pickError ? (
        <Text className="px-4 pb-3 text-xs text-destructive">{pickError}</Text>
      ) : null}

      {/* Sheet 1: Text & Block Formatting ("Aa") */}
      <Dialog open={formatSheetOpen} onOpenChange={setFormatSheetOpen}>
        <DialogContent variant="sheet" className="gap-4 px-5 pt-3">
          <View className="mx-auto h-1 w-10 rounded-full bg-border" />
          <DialogHeader className="border-b border-border/70 pb-3 pr-10 text-left">
            <DialogTitle className="text-lg font-bold tracking-tight text-foreground">
              Format text
            </DialogTitle>
          </DialogHeader>

          {/* Block Style Segmented Pills */}
          <View className="flex-row gap-2">
            {STYLE_PILLS.map((pill) => {
              const selected = activeKind === pill.kind;
              return (
                <Pressable
                  key={pill.kind}
                  accessibilityRole="button"
                  accessibilityLabel={pill.label}
                  accessibilityState={{ selected }}
                  onPress={() => handleSelectBlockKind(pill.kind)}
                  className={cn(
                    "h-10 flex-1 items-center justify-center rounded-xl border active:opacity-80",
                    selected
                      ? "border-brand-navy bg-brand-navy"
                      : "border-border/80 bg-secondary/40",
                  )}
                >
                  <Text
                    className={cn(
                      "text-sm font-bold",
                      selected ? "text-white" : "text-foreground",
                    )}
                  >
                    {pill.short}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {/* Inline Emphasis Segmented Bar */}
          <View className="flex-row gap-1.5 rounded-2xl bg-secondary/50 p-1.5">
            {(
              [
                { key: "bold", label: "Bold", icon: Bold },
                { key: "italic", label: "Italic", icon: Italic },
                { key: "underline", label: "Underline", icon: Underline },
                { key: "strike", label: "Strikethrough", icon: Strikethrough },
                { key: "code", label: "Inline code", icon: Code },
              ] as const
            ).map((item) => {
              const active = Boolean(toolbarStyles[item.key]);
              return (
                <Pressable
                  key={item.key}
                  accessibilityRole="button"
                  accessibilityLabel={item.label}
                  accessibilityState={{ selected: active }}
                  onPress={() => handleToggleInlineStyle(item.key)}
                  className={cn(
                    "h-10 flex-1 items-center justify-center rounded-xl active:opacity-80",
                    active
                      ? "border border-primary/40 bg-card shadow-sm"
                      : "bg-transparent",
                  )}
                >
                  <Icon
                    as={item.icon}
                    size={17}
                    className={active ? "text-primary" : "text-foreground"}
                  />
                </Pressable>
              );
            })}
          </View>

          {/* Highlight Color Swatches */}
          <View className="gap-2">
            <Text className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Highlight
            </Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerClassName="flex-row items-center gap-2.5"
            >
              {RICH_BG_COLOR_OPTIONS.map((option) => {
                const selected =
                  option.key === "default"
                    ? !toolbarStyles.backgroundColor
                    : toolbarStyles.backgroundColor === option.key;
                return (
                  <Pressable
                    key={option.key}
                    accessibilityRole="button"
                    accessibilityLabel={`Highlight ${option.label}`}
                    onPress={() =>
                      handleApplyColor("highlight", option.key, false)
                    }
                    className={cn(
                      "size-9 items-center justify-center rounded-full border-2 active:opacity-80",
                      selected ? "border-primary" : "border-border/70",
                    )}
                    style={
                      option.color
                        ? { backgroundColor: option.color }
                        : { backgroundColor: "#ffffff" }
                    }
                  >
                    {option.key === "default" ? (
                      <Icon
                        as={X}
                        size={14}
                        className="text-muted-foreground"
                      />
                    ) : selected ? (
                      <Icon as={Check} size={14} className="text-foreground" />
                    ) : null}
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>

          {/* Text Color Swatches */}
          <View className="gap-2">
            <Text className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Text color
            </Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerClassName="flex-row items-center gap-2.5"
            >
              {RICH_TEXT_COLOR_OPTIONS.map((option) => {
                const selected =
                  option.key === "default"
                    ? !toolbarStyles.textColor
                    : toolbarStyles.textColor === option.key;
                return (
                  <Pressable
                    key={option.key}
                    accessibilityRole="button"
                    accessibilityLabel={`Text color ${option.label}`}
                    onPress={() =>
                      handleApplyColor("textColor", option.key, false)
                    }
                    className={cn(
                      "size-9 items-center justify-center rounded-full border-2 bg-card active:opacity-80",
                      selected ? "border-primary" : "border-border/70",
                    )}
                  >
                    <Text
                      style={option.color ? { color: option.color } : undefined}
                      className="text-sm font-bold text-foreground"
                    >
                      A
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>

          <Button
            variant="navy"
            className="mt-1 h-11 rounded-xl"
            onPress={() => setFormatSheetOpen(false)}
          >
            <Text className="text-sm font-semibold text-white">Done</Text>
          </Button>
        </DialogContent>
      </Dialog>

      {/* Sheet 2: Insert Menu ("+") — Media & Blocks */}
      <Dialog open={insertSheetOpen} onOpenChange={setInsertSheetOpen}>
        <DialogContent variant="sheet" className="gap-3.5 px-5 pt-3">
          <View className="mx-auto h-1 w-10 rounded-full bg-border" />
          <DialogHeader className="border-b border-border/70 pb-3 pr-10 text-left">
            <DialogTitle className="text-lg font-bold tracking-tight text-foreground">
              Insert
            </DialogTitle>
            <Text className="text-xs text-muted-foreground">
              Add media or formatting blocks (images max 5 MB)
            </Text>
          </DialogHeader>

          <View className="gap-2 pb-1">
            <View className="flex-row gap-2">
              <InsertTile
                label="Choose photo"
                icon={Images}
                tone="primary"
                onPress={() => void handlePick("gallery")}
              />
              <InsertTile
                label="Camera"
                icon={Camera}
                tone="success"
                onPress={() => void handlePick("camera")}
              />
            </View>

            {isRichMode ? (
              <>
                <View className="flex-row gap-2 pt-1">
                  <InsertTile
                    label="Checklist"
                    icon={CheckSquare}
                    onPress={() => handleInsertBlockFromSheet("checkListItem")}
                  />
                  <InsertTile
                    label="Bullet list"
                    icon={List}
                    onPress={() => handleInsertBlockFromSheet("bulletListItem")}
                  />
                </View>
                <View className="flex-row gap-2">
                  <InsertTile
                    label="Numbered"
                    icon={ListOrdered}
                    onPress={() =>
                      handleInsertBlockFromSheet("numberedListItem")
                    }
                  />
                  <InsertTile
                    label="Quote"
                    icon={Quote}
                    onPress={() => handleInsertBlockFromSheet("quote")}
                  />
                </View>
                <View className="flex-row gap-2">
                  <InsertTile
                    label="Code block"
                    icon={SquareCode}
                    onPress={() => handleInsertBlockFromSheet("codeBlock")}
                  />
                  <InsertTile
                    label="Link"
                    icon={Link2}
                    onPress={handleOpenLinkDialog}
                  />
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Insert divider"
                  onPress={() => handleInsertBlockFromSheet("divider")}
                  className="flex-row items-center gap-2.5 rounded-2xl border border-border/75 bg-card px-3 py-3 active:bg-secondary/50"
                >
                  <View className="size-8 items-center justify-center rounded-xl bg-secondary">
                    <Icon as={Minus} size={16} className="text-foreground" />
                  </View>
                  <Text className="text-sm font-medium text-foreground">
                    Divider
                  </Text>
                </Pressable>
              </>
            ) : null}
          </View>
        </DialogContent>
      </Dialog>

      {/* Sheet 3: Link Insertion */}
      <Dialog open={linkDialogOpen} onOpenChange={setLinkDialogOpen}>
        <DialogContent variant="sheet" className="gap-3 px-5 pt-3">
          <View className="mx-auto h-1 w-10 rounded-full bg-border" />
          <DialogHeader className="border-b border-border/70 pb-3 pr-10 text-left">
            <DialogTitle className="text-lg font-bold tracking-tight text-foreground">
              Insert link
            </DialogTitle>
            <Text className="text-xs text-muted-foreground">
              Attach a URL to the selected text or insert at your cursor
            </Text>
          </DialogHeader>

          <View className="gap-2.5 pb-1">
            <Input
              accessibilityLabel="Link URL"
              placeholder="https://example.com"
              value={linkUrlDraft}
              onChangeText={(val) => {
                setLinkUrlDraft(val);
                setLinkError(null);
              }}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="url"
            />
            <Input
              accessibilityLabel="Link text"
              placeholder="Link label (optional)"
              value={linkLabelDraft}
              onChangeText={setLinkLabelDraft}
            />
            {linkError ? (
              <Text className="text-xs text-destructive">{linkError}</Text>
            ) : null}
            <View className="flex-row items-center justify-end gap-2 pt-1">
              <Button
                variant="outline"
                size="sm"
                className="h-9 rounded-full px-4"
                onPress={() => setLinkDialogOpen(false)}
              >
                <Text className="text-sm font-medium text-muted-foreground">
                  Cancel
                </Text>
              </Button>
              <Button
                variant="navy"
                size="sm"
                className="h-9 rounded-full px-5"
                onPress={handleInsertLink}
              >
                <Text className="text-sm font-semibold text-white">
                  Apply link
                </Text>
              </Button>
            </View>
          </View>
        </DialogContent>
      </Dialog>
    </View>
  );
}
