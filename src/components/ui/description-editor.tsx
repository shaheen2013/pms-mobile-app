import { requireOptionalNativeModule } from "expo";
import * as DocumentPicker from "expo-document-picker";
import { File as ExpoFile } from "expo-file-system";
import { Image } from "expo-image";
import type * as ImagePickerTypes from "expo-image-picker";
import {
  Camera,
  FileText,
  ImagePlus,
  Images,
  Plus,
  X,
} from "lucide-react-native";
import { useState } from "react";
import { Platform, Pressable, ScrollView, View } from "react-native";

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
  createImageBlockItem,
  MAX_INLINE_IMAGE_BYTES,
  type RichMediaBlockItem,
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
  if (Platform.OS !== "web" && !requireOptionalNativeModule("ExponentImagePicker")) {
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

  if (
    typeof asset.size === "number" &&
    asset.size > MAX_INLINE_IMAGE_BYTES
  ) {
    throw new Error("Image must be 5 MB or smaller to embed in the description.");
  }

  let bytes: Uint8Array;
  if (Platform.OS === "web" && asset.file) {
    bytes = new Uint8Array(await asset.file.arrayBuffer());
  } else {
    bytes = await new ExpoFile(asset.uri).bytes();
  }
  if (bytes.byteLength === 0) {
    throw new Error("Could not read the selected image. Please try another one.");
  }
  if (bytes.byteLength > MAX_INLINE_IMAGE_BYTES) {
    throw new Error("Image must be 5 MB or smaller to embed in the description.");
  }
  return createImageBlockItem(`data:${mime};base64,${bytesToBase64(bytes)}`, rawName);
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
      throw new Error("Photo library permission is required to choose an image.");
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
    throw new Error("Could not read the selected image. Please try another one.");
  }

  const approxBytes =
    typeof asset.fileSize === "number" && asset.fileSize > 0
      ? asset.fileSize
      : Math.ceil((base64.length * 3) / 4);
  if (approxBytes > MAX_INLINE_IMAGE_BYTES) {
    throw new Error("Image must be 5 MB or smaller to embed in the description.");
  }

  const dataUrl = `data:${mime};base64,${base64}`;
  return createImageBlockItem(dataUrl, rawName);
}

export function DescriptionEditor({
  value,
  onChangeText,
  media,
  onChangeMedia,
  placeholder = "Add details, links, or insert an image...",
  accessibilityLabel = "Description",
  onFocus,
  disabled = false,
  className,
}: {
  value: string;
  onChangeText: (text: string) => void;
  media: RichMediaBlockItem[];
  onChangeMedia: (next: RichMediaBlockItem[]) => void;
  placeholder?: string;
  accessibilityLabel?: string;
  onFocus?: () => void;
  disabled?: boolean;
  className?: string;
}) {
  const [pickerOpen, setPickerOpen] = useState(false);
  const [picking, setPicking] = useState(false);
  const [pickError, setPickError] = useState<string | null>(null);

  async function handlePick(source: DescriptionImageSource) {
    setPickerOpen(false);
    setPickError(null);
    setPicking(true);
    try {
      const item = await pickDescriptionImage(source);
      if (item) {
        onChangeMedia([...media, item]);
      }
    } catch (err) {
      setPickError(
        err instanceof Error ? err.message : "Could not insert image.",
      );
    } finally {
      setPicking(false);
    }
  }

  function handleRemove(key: string) {
    onChangeMedia(media.filter((item) => item.key !== key));
    setPickError(null);
  }

  return (
    <View
      className={cn(
        "overflow-hidden rounded-xl border border-border/80 bg-card",
        disabled && "opacity-60",
        className,
      )}
    >
      <Input
        accessibilityLabel={accessibilityLabel}
        placeholder={placeholder}
        value={value}
        onChangeText={onChangeText}
        onFocus={onFocus}
        editable={!disabled}
        multiline
        textAlignVertical="top"
        className="h-auto min-h-24 border-0 bg-transparent px-3.5 py-2.5 text-sm shadow-none sm:h-auto"
      />

      {media.length > 0 ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerClassName="flex-row items-center gap-2 px-3 pb-2.5"
        >
          {media.map((item) => (
            <View
              key={item.key}
              className="relative overflow-hidden rounded-xl border border-border/80 bg-secondary/40"
            >
              {item.type === "image" ? (
                <Image
                  source={{ uri: item.url }}
                  contentFit="cover"
                  style={{ width: 68, height: 68 }}
                  accessibilityLabel={item.name || "Embedded image"}
                />
              ) : (
                <View className="h-[68px] w-24 items-center justify-center gap-1 px-2">
                  <Icon
                    as={FileText}
                    size={16}
                    className="text-muted-foreground"
                  />
                  <Text
                    numberOfLines={1}
                    className="text-micro font-medium text-foreground"
                  >
                    {item.name || item.type}
                  </Text>
                </View>
              )}

              {!disabled ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Remove ${item.name || "image"}`}
                  hitSlop={6}
                  onPress={() => handleRemove(item.key)}
                  className="absolute right-1 top-1 size-5 items-center justify-center rounded-full bg-black/70 active:opacity-80"
                >
                  <Icon as={X} size={11} className="text-white" />
                </Pressable>
              ) : null}
            </View>
          ))}
        </ScrollView>
      ) : null}

      {pickError ? (
        <Text className="px-3.5 pb-2 text-xs text-destructive">
          {pickError}
        </Text>
      ) : null}

      <View className="flex-row items-center justify-between border-t border-border/60 bg-secondary/25 px-2.5 py-1.5">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Insert image"
          disabled={disabled || picking}
          onPress={() => {
            setPickError(null);
            setPickerOpen(true);
          }}
          className="h-8 flex-row items-center gap-1.5 rounded-full border border-pastel-info-border bg-pastel-info px-2.5 active:opacity-80"
        >
          <Icon as={Plus} size={13} className="text-primary" />
          <Icon as={ImagePlus} size={13} className="text-primary" />
          <Text className="text-micro font-semibold text-primary">
            {picking ? "Adding..." : "Insert image"}
          </Text>
        </Pressable>

        {media.length > 0 ? (
          <Text className="px-1 text-micro font-medium text-muted-foreground">
            {media.length} {media.length === 1 ? "attachment" : "attachments"}
          </Text>
        ) : (
          <Text className="px-1 text-micro text-muted-foreground">
            Max 5 MB
          </Text>
        )}
      </View>

      <Dialog open={pickerOpen} onOpenChange={setPickerOpen}>
        <DialogContent variant="sheet" className="gap-3 px-5 pt-3">
          <View className="mx-auto h-1 w-10 rounded-full bg-border" />
          <DialogHeader className="border-b border-border/70 pb-3 pr-10 text-left">
            <DialogTitle className="text-lg font-bold tracking-tight text-foreground">
              Insert image
            </DialogTitle>
            <Text className="text-xs text-muted-foreground">
              Choose an image to embed inline in this description
            </Text>
          </DialogHeader>

          <View className="gap-2 pb-1">
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Choose image from gallery"
              onPress={() => void handlePick("gallery")}
              className="flex-row items-center gap-3 rounded-2xl border border-border/80 bg-card px-4 py-3.5 active:bg-secondary/50"
            >
              <View className="size-10 items-center justify-center rounded-xl bg-pastel-info">
                <Icon as={Images} size={18} className="text-primary" />
              </View>
              <View className="min-w-0 flex-1 gap-0.5">
                <Text className="text-sm font-semibold text-foreground">
                  Choose from gallery
                </Text>
                <Text className="text-xs text-muted-foreground">
                  Pick a photo or screenshot from your device
                </Text>
              </View>
            </Pressable>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Capture image with camera"
              onPress={() => void handlePick("camera")}
              className="flex-row items-center gap-3 rounded-2xl border border-border/80 bg-card px-4 py-3.5 active:bg-secondary/50"
            >
              <View className="size-10 items-center justify-center rounded-xl bg-pastel-success">
                <Icon as={Camera} size={18} className="text-success" />
              </View>
              <View className="min-w-0 flex-1 gap-0.5">
                <Text className="text-sm font-semibold text-foreground">
                  Take a photo
                </Text>
                <Text className="text-xs text-muted-foreground">
                  Use your camera to capture and insert immediately
                </Text>
              </View>
            </Pressable>
          </View>
        </DialogContent>
      </Dialog>
    </View>
  );
}
