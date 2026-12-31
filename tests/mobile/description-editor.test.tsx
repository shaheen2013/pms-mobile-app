import {
  afterEach,
  beforeEach,
  describe,
  expect,
  jest,
  test,
} from "@jest/globals";
import { PortalHost } from "@rn-primitives/portal";
import {
  cleanup,
  fireEvent,
  render,
  waitFor,
} from "@testing-library/react-native";
import { requireOptionalNativeModule } from "expo";
import * as DocumentPicker from "expo-document-picker";
import * as ImagePicker from "expo-image-picker";
import { type PropsWithChildren, useState } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";

import {
  DescriptionEditor,
  pickDescriptionImage,
} from "@/components/ui/description-editor";
import {
  buildEditedDescription,
  createImageBlockItem,
  extractRichTextMedia,
  MAX_INLINE_IMAGE_BYTES,
  type RichMediaBlockItem,
} from "@/lib/rich-text";

let mockNativeImagePickerPresent = true;
const mockFileBytes = jest.fn(async () => new Uint8Array([1, 2, 3]));

jest.mock("expo", () => ({
  ...jest.requireActual<typeof import("expo")>("expo"),
  requireOptionalNativeModule: jest.fn((name: string) =>
    name === "ExponentImagePicker" && mockNativeImagePickerPresent ? {} : null,
  ),
}));

jest.mock("expo-document-picker", () => ({
  getDocumentAsync: jest.fn(),
}));

jest.mock("expo-file-system", () => ({
  File: jest.fn().mockImplementation(() => ({
    bytes: () => mockFileBytes(),
  })),
}));

jest.mock("expo-image-picker", () => ({
  requestCameraPermissionsAsync: jest.fn(),
  requestMediaLibraryPermissionsAsync: jest.fn(),
  launchCameraAsync: jest.fn(),
  launchImageLibraryAsync: jest.fn(),
}));

const mockedPicker = jest.mocked(ImagePicker);
const mockedDocPicker = jest.mocked(DocumentPicker);
const mockedOptionalNative = jest.mocked(requireOptionalNativeModule);

function Wrapper({ children }: PropsWithChildren) {
  return (
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 390, height: 844 },
        insets: { top: 0, right: 0, bottom: 0, left: 0 },
      }}
    >
      {children}
      <PortalHost />
    </SafeAreaProvider>
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  mockNativeImagePickerPresent = true;
  mockedOptionalNative.mockImplementation(((name: string) =>
    name === "ExponentImagePicker" && mockNativeImagePickerPresent ? {} : null) as typeof requireOptionalNativeModule);
  mockFileBytes.mockResolvedValue(new Uint8Array([1, 2, 3]));
});

afterEach(async () => {
  await cleanup();
});

describe("buildEditedDescription (BlockNote Web ↔ Mobile sync)", () => {
  const webJson = JSON.stringify([
    {
      id: "h1",
      type: "heading",
      content: [{ type: "text", text: "Steps", styles: { bold: true } }],
    },
    {
      id: "img1",
      type: "image",
      props: {
        url: "data:image/png;base64,iVBORw0KGgo=",
        name: "web.png",
        caption: "",
      },
    },
  ]);

  test("returns original BlockNote JSON untouched when text and media are unchanged", () => {
    const existingMedia = extractRichTextMedia(webJson);
    expect(buildEditedDescription("Steps", existingMedia, webJson)).toBe(
      webJson,
    );
  });

  test("preserves existing Web image blocks when mobile user edits text", () => {
    const existingMedia = extractRichTextMedia(webJson);
    const saved = buildEditedDescription(
      "Updated steps",
      existingMedia,
      webJson,
    );
    const parsed = JSON.parse(saved) as {
      type: string;
      props?: { url?: string; name?: string };
      content?: { text?: string }[];
    }[];
    expect(parsed[0]).toMatchObject({
      type: "paragraph",
      content: [{ type: "text", text: "Updated steps" }],
    });
    expect(parsed[1]).toMatchObject({
      type: "image",
      props: { url: "data:image/png;base64,iVBORw0KGgo=", name: "web.png" },
    });
  });

  test("preserves Web rich text formatting when appending a new mobile image", () => {
    const existingMedia = extractRichTextMedia(webJson);
    const added = createImageBlockItem(
      "data:image/jpeg;base64,/9j/4AAQ=",
      "photo.jpg",
    );
    const saved = buildEditedDescription(
      "Steps",
      [...existingMedia, added],
      webJson,
    );
    const parsed = JSON.parse(saved) as { type: string }[];
    expect(parsed.map((b) => b.type)).toEqual(["heading", "image", "image"]);
  });

  test("returns plain text when all media blocks are removed", () => {
    expect(buildEditedDescription("Plain note", [], webJson)).toBe(
      "Plain note",
    );
  });
});

describe("pickDescriptionImage validation", () => {
  test("rejects denied camera permission", async () => {
    mockedPicker.requestCameraPermissionsAsync.mockResolvedValue({
      granted: false,
      status: "denied" as ImagePicker.PermissionStatus,
      expires: "never",
      canAskAgain: true,
    });
    await expect(pickDescriptionImage("camera")).rejects.toThrow(
      /Camera permission/,
    );
  });

  test("rejects images larger than 5 MB", async () => {
    mockedPicker.requestMediaLibraryPermissionsAsync.mockResolvedValue({
      granted: true,
      status: "granted" as ImagePicker.PermissionStatus,
      expires: "never",
      canAskAgain: true,
    });
    mockedPicker.launchImageLibraryAsync.mockResolvedValue({
      canceled: false,
      assets: [
        {
          uri: "file:///big.jpg",
          fileName: "big.jpg",
          mimeType: "image/jpeg",
          fileSize: MAX_INLINE_IMAGE_BYTES + 1,
          base64: "abc",
          width: 4000,
          height: 3000,
        },
      ],
    });
    await expect(pickDescriptionImage("gallery")).rejects.toThrow(/5 MB/);
  });

  test("rejects SVG images", async () => {
    mockedPicker.requestMediaLibraryPermissionsAsync.mockResolvedValue({
      granted: true,
      status: "granted" as ImagePicker.PermissionStatus,
      expires: "never",
      canAskAgain: true,
    });
    mockedPicker.launchImageLibraryAsync.mockResolvedValue({
      canceled: false,
      assets: [
        {
          uri: "file:///icon.svg",
          fileName: "icon.svg",
          mimeType: "image/svg+xml",
          base64: "PHN2Zz4=",
          width: 100,
          height: 100,
        },
      ],
    });
    await expect(pickDescriptionImage("gallery")).rejects.toThrow(/Only JPG/);
  });

  test("falls back to DocumentPicker for gallery and warns for camera when ExponentImagePicker is absent", async () => {
    mockNativeImagePickerPresent = false;
    mockedOptionalNative.mockReturnValue(null);
    mockedDocPicker.getDocumentAsync.mockResolvedValue({
      canceled: false,
      assets: [
        {
          uri: "file:///fallback.png",
          name: "fallback.png",
          mimeType: "image/png",
          size: 3,
          lastModified: 0,
        },
      ],
    });

    await expect(pickDescriptionImage("camera")).rejects.toThrow(
      /updated app build/,
    );
    const picked = await pickDescriptionImage("gallery");
    expect(picked).toMatchObject({
      type: "image",
      name: "fallback.png",
      url: "data:image/png;base64,AQID",
    });
    expect(mockedPicker.launchImageLibraryAsync).not.toHaveBeenCalled();
  });
});

describe("DescriptionEditor UI", () => {
  function Harness({
    onMedia,
  }: {
    onMedia?: (items: RichMediaBlockItem[]) => void;
  }) {
    const [text, setText] = useState("");
    const [media, setMedia] = useState<RichMediaBlockItem[]>([]);
    return (
      <DescriptionEditor
        accessibilityLabel="Task description"
        value={text}
        onChangeText={setText}
        media={media}
        onChangeMedia={(next) => {
          setMedia(next);
          onMedia?.(next);
        }}
      />
    );
  }

  test("inserts a gallery image, previews it, and removes it cleanly", async () => {
    mockedPicker.requestMediaLibraryPermissionsAsync.mockResolvedValue({
      granted: true,
      status: "granted" as ImagePicker.PermissionStatus,
      expires: "never",
      canAskAgain: true,
    });
    mockedPicker.launchImageLibraryAsync.mockResolvedValue({
      canceled: false,
      assets: [
        {
          uri: "file:///shot.jpg",
          fileName: "shot.jpg",
          mimeType: "image/jpeg",
          fileSize: 2048,
          base64: "/9j/4AAQ",
          width: 800,
          height: 600,
        },
      ],
    });

    const onMedia = jest.fn<(items: RichMediaBlockItem[]) => void>();
    const screen = await render(<Harness onMedia={onMedia} />, {
      wrapper: Wrapper,
    });

    await fireEvent.press(screen.getByLabelText("Insert image"));
    expect(await screen.findByText("Choose from gallery")).toBeTruthy();
    expect(screen.getByText("Take a photo")).toBeTruthy();

    await fireEvent.press(screen.getByLabelText("Choose image from gallery"));
    await waitFor(() => expect(onMedia).toHaveBeenCalledTimes(1));
    expect(onMedia.mock.calls[0]![0]![0]).toMatchObject({
      type: "image",
      name: "shot.jpg",
      url: "data:image/jpeg;base64,/9j/4AAQ",
    });

    expect(await screen.findByText("1 attachment")).toBeTruthy();
    await fireEvent.press(screen.getByLabelText("Remove shot.jpg"));
    expect(onMedia.mock.calls[1]![0]).toEqual([]);
  });

  test("captures a camera photo cleanly", async () => {
    mockedPicker.requestCameraPermissionsAsync.mockResolvedValue({
      granted: true,
      status: "granted" as ImagePicker.PermissionStatus,
      expires: "never",
      canAskAgain: true,
    });
    mockedPicker.launchCameraAsync.mockResolvedValue({
      canceled: false,
      assets: [
        {
          uri: "file:///cam.png",
          fileName: "cam.png",
          mimeType: "image/png",
          fileSize: 1024,
          base64: "iVBORw0KGgo=",
          width: 640,
          height: 480,
        },
      ],
    });

    const onMedia = jest.fn<(items: RichMediaBlockItem[]) => void>();
    const screen = await render(<Harness onMedia={onMedia} />, {
      wrapper: Wrapper,
    });

    await fireEvent.press(screen.getByLabelText("Insert image"));
    await fireEvent.press(await screen.findByLabelText("Capture image with camera"));
    await waitFor(() => expect(onMedia).toHaveBeenCalledTimes(1));
    expect(onMedia.mock.calls[0]![0]![0]).toMatchObject({
      type: "image",
      name: "cam.png",
      url: "data:image/png;base64,iVBORw0KGgo=",
    });
  });
});
