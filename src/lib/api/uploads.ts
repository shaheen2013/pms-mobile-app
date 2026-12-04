import { Platform } from "react-native";

export type UploadFile = {
  uri: string;
  name: string;
  mimeType?: string;
  file?: File;
};

export function appendUpload(
  form: FormData,
  key: string,
  file: UploadFile,
): void {
  if (Platform.OS === "web") {
    if (!file.file) throw new Error("Please select the file again.");
    form.append(key, file.file, file.name);
  } else {
    form.append(key, {
      uri: file.uri,
      name: file.name,
      type: file.mimeType ?? "application/octet-stream",
    } as unknown as Blob);
  }
}

export async function pickFiles(): Promise<UploadFile[]> {
  const { getDocumentAsync } = await import("expo-document-picker");
  const result = await getDocumentAsync({
    multiple: true,
    copyToCacheDirectory: true,
  });
  return result.canceled ? [] : result.assets;
}
