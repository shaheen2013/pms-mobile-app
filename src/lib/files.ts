import { Platform } from "react-native";

export async function shareDownloadedFile(blob: Blob, filename: string) {
  if (Platform.OS === "web") {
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
    await file.write(new Uint8Array(await blob.arrayBuffer()));
    await Sharing.shareAsync(file.uri);
  } finally {
    if (file.exists) file.delete();
  }
}
