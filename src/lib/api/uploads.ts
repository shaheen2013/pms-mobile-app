import * as DocumentPicker from "expo-document-picker";
import { File as ExpoFile } from "expo-file-system";
import { Platform } from "react-native";

export const UPLOAD_TIMEOUT_MS = 60_000;

export type UploadFile = {
  uri: string;
  name: string;
  mimeType?: string;
  size?: number;
  file?: File;
};

const EXTENSION_MIME_MAP: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
  heic: "image/heic",
  heif: "image/heif",
  bmp: "image/bmp",
  avif: "image/avif",
  svg: "image/svg+xml",
  pdf: "application/pdf",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xls: "application/vnd.ms-excel",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  csv: "text/csv",
  txt: "text/plain",
  zip: "application/zip",
  mp4: "video/mp4",
  mov: "video/quicktime",
};

const IMAGE_EXTENSIONS = new Set([
  "jpg",
  "jpeg",
  "png",
  "webp",
  "gif",
  "heic",
  "heif",
  "bmp",
  "avif",
]);

function extractExtension(nameOrUrl: string): string {
  const clean = (nameOrUrl.split("?")[0] ?? nameOrUrl).split("#")[0] ?? "";
  const segment = clean.split("/").pop() ?? clean;
  const dot = segment.lastIndexOf(".");
  if (dot <= 0 || dot === segment.length - 1) return "";
  return segment.slice(dot + 1).toLowerCase();
}

export function inferMimeType(name: string, mimeType?: string): string {
  const trimmed = mimeType?.trim().toLowerCase();
  if (
    trimmed &&
    trimmed !== "*/*" &&
    trimmed !== "application/octet-stream" &&
    !trimmed.endsWith("/*")
  ) {
    return trimmed;
  }
  const ext = extractExtension(name);
  return EXTENSION_MIME_MAP[ext] ?? (trimmed && trimmed !== "*/*" ? trimmed : "application/octet-stream");
}

export function isImageFile(nameOrUrl: string, mimeType?: string): boolean {
  const trimmedMime = mimeType?.trim().toLowerCase();
  if (trimmedMime?.startsWith("image/") && trimmedMime !== "image/svg+xml") {
    return true;
  }
  const trimmedName = nameOrUrl.trim();
  if (/^data:image\/(?!svg\+xml)/i.test(trimmedName)) return true;
  return IMAGE_EXTENSIONS.has(extractExtension(trimmedName));
}

export function fileExtensionLabel(nameOrUrl: string): string {
  const ext = extractExtension(nameOrUrl);
  return ext ? ext.slice(0, 4).toUpperCase() : "FILE";
}

function normalizedUploadName(file: UploadFile): string {
  const raw = file.name?.trim();
  if (raw) return raw;
  const fromUri = file.uri.split("?")[0]?.split("/").pop()?.trim();
  if (fromUri) return fromUri;
  const ext = file.mimeType?.startsWith("image/")
    ? file.mimeType.split("/")[1]?.replace("jpeg", "jpg") || "jpg"
    : "bin";
  return `upload-${Date.now()}.${ext}`;
}

export function appendUpload(
  form: FormData,
  key: string,
  file: UploadFile,
): void {
  const name = normalizedUploadName(file);
  if (Platform.OS === "web") {
    if (!file.file) throw new Error("Please select the file again.");
    form.append(key, file.file, name);
  } else {
    const part = {
      uri: file.uri,
      name,
      type: inferMimeType(name, file.mimeType),
    };
    // Expo 58's WinterCG fetch (`convertFormDataAsync`) serializes native
    // FormData parts via `entry.bytes()` rather than React Native's legacy
    // `{ uri }` XHR shortcut. Defining `bytes` non-enumerably preserves
    // `{ uri, name, type }` compatibility while making `expo/fetch` uploads work.
    Object.defineProperty(part, "bytes", {
      enumerable: false,
      configurable: true,
      value: () => new ExpoFile(file.uri).bytes(),
    });
    form.append(key, part as unknown as Blob);
  }
}

export async function pickFiles(): Promise<UploadFile[]> {
  const result = await DocumentPicker.getDocumentAsync({
    multiple: true,
    copyToCacheDirectory: true,
  });
  return result.canceled ? [] : result.assets;
}

export async function pickImages(): Promise<UploadFile[]> {
  const result = await DocumentPicker.getDocumentAsync({
    type: ["image/*"],
    multiple: true,
    copyToCacheDirectory: true,
  });
  return result.canceled ? [] : result.assets;
}
