import { Platform } from "react-native";

const BASE64_CHARS =
  "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

function decodeBase64(input: string): Uint8Array {
  const clean = input.replace(/[\r\n\s=]+/g, "");
  const outLength = Math.floor((clean.length * 3) / 4);
  const bytes = new Uint8Array(outLength);
  let byteIdx = 0;

  for (let i = 0; i < clean.length; i += 4) {
    const c1 = BASE64_CHARS.indexOf(clean[i] ?? "");
    const c2 = BASE64_CHARS.indexOf(clean[i + 1] ?? "");
    const c3 = i + 2 < clean.length ? BASE64_CHARS.indexOf(clean[i + 2]) : -1;
    const c4 = i + 3 < clean.length ? BASE64_CHARS.indexOf(clean[i + 3]) : -1;
    if (c1 < 0 || c2 < 0) break;

    bytes[byteIdx++] = (c1 << 2) | (c2 >> 4);
    if (c3 >= 0 && byteIdx < outLength) {
      bytes[byteIdx++] = ((c2 & 0x0f) << 4) | (c3 >> 2);
    }
    if (c4 >= 0 && byteIdx < outLength) {
      bytes[byteIdx++] = ((c3 & 0x03) << 6) | c4;
    }
  }
  return byteIdx === bytes.length ? bytes : bytes.subarray(0, byteIdx);
}

async function toBytes(data: Blob | string): Promise<Uint8Array> {
  if (typeof data === "string") {
    if (typeof TextEncoder !== "undefined") {
      return new TextEncoder().encode(data);
    }
    const bytes = new Uint8Array(data.length);
    for (let i = 0; i < data.length; i += 1) {
      bytes[i] = data.charCodeAt(i) & 0xff;
    }
    return bytes;
  }

  if (typeof data.arrayBuffer === "function") {
    return new Uint8Array(await data.arrayBuffer());
  }

  // Pure-JS base64 fallback for Hermes runtimes without Blob.prototype.arrayBuffer or globalThis.atob.
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Unable to read downloaded file."));
    reader.onload = () =>
      typeof reader.result === "string"
        ? resolve(reader.result)
        : reject(new Error("Unable to decode downloaded file."));
    reader.readAsDataURL(data);
  });
  const base64 = dataUrl.includes(",")
    ? dataUrl.slice(dataUrl.indexOf(",") + 1)
    : dataUrl;
  return decodeBase64(base64);
}

export async function shareDownloadedFile(
  data: Blob | string,
  filename: string,
  mimeType = "application/octet-stream",
) {
  if (Platform.OS === "web") {
    const blob =
      typeof data === "string" ? new Blob([data], { type: mimeType }) : data;
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return;
  }
  const [{ File, Paths }, Sharing] = await Promise.all([
    import("expo-file-system"),
    import("expo-sharing"),
  ]);
  if (!(await Sharing.isAvailableAsync()))
    throw new Error("File sharing is unavailable on this device.");
  const safeName = filename.replace(/[\\/]/g, "_");
  const file = new File(Paths.cache, `${Date.now()}-${safeName}`);
  try {
    await file.write(await toBytes(data));
    await Sharing.shareAsync(file.uri);
  } finally {
    if (file.exists) file.delete();
  }
}
