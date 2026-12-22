import {
  afterEach,
  beforeEach,
  describe,
  expect,
  jest,
  test,
} from "@jest/globals";
import { PortalHost } from "@rn-primitives/portal";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, waitFor } from "@testing-library/react-native";
import type { ReactNode } from "react";
import {
  CommentRichText,
  formatCommentBody,
} from "@/components/ui/comment-ui";
import { BoardTaskComments } from "@/features/boards/task-comments";
import { TaskComments } from "@/features/tasks/task-comments";
import { apiClient } from "@/lib/api/authenticated-client";
import { isRemoteHttpUrl, resolveMediaUrl } from "@/lib/api/config";
import { isImageFile } from "@/lib/api/uploads";
import {
  buildEditedCommentBody,
  extractRichTextMedia,
  hasRichTextMedia,
} from "@/lib/rich-text";

jest.mock("@/lib/api/authenticated-client", () => ({
  apiClient: { request: jest.fn() },
}));

jest.mock("expo-web-browser", () => ({
  openBrowserAsync: jest.fn(async () => ({ type: "opened" })),
}));

jest.mock("@/hooks/use-infinite-scroll", () => ({
  useAttachInfiniteScroll: jest.fn(),
}));

const request = apiClient.request as jest.MockedFunction<
  typeof apiClient.request
>;

const SAMPLE_DATA_IMAGE =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";

let qc: QueryClient;

function Wrapper({ children }: { children: ReactNode }) {
  return (
    <QueryClientProvider client={qc}>
      {children}
      <PortalHost />
    </QueryClientProvider>
  );
}

describe("Comment media URLs and BlockNote rich text", () => {
  beforeEach(() => {
    qc = new QueryClient({
      defaultOptions: {
        queries: { retry: false, gcTime: Infinity },
        mutations: { retry: false },
      },
    });
    request.mockReset();
  });

  afterEach(async () => {
    await cleanup();
    qc.clear();
  });

  test("resolveMediaUrl and isImageFile preserve data:image URIs and reject unsafe schemes", () => {
    expect(resolveMediaUrl(SAMPLE_DATA_IMAGE)).toBe(SAMPLE_DATA_IMAGE);
    expect(resolveMediaUrl("/media/comments/pic.png")).toBe(
      "https://hr.mediusware.xyz/media/comments/pic.png",
    );
    expect(resolveMediaUrl("//cdn.example.test/a.png")).toBe(
      "https://cdn.example.test/a.png",
    );
    expect(resolveMediaUrl("javascript:alert(1)")).toBeNull();
    expect(resolveMediaUrl("data:text/html,<script>alert(1)</script>")).toBeNull();

    expect(isRemoteHttpUrl("https://hr.mediusware.xyz/a.png")).toBe(true);
    expect(isRemoteHttpUrl(SAMPLE_DATA_IMAGE)).toBe(false);

    expect(isImageFile(SAMPLE_DATA_IMAGE)).toBe(true);
    expect(isImageFile("data:image/svg+xml;base64,PHN2Zz4=")).toBe(false);
    expect(isImageFile("/media/shot.webp")).toBe(true);
  });

  test("CommentRichText renders Web BlockNote inline data:image blocks without (Attachment) fallback", async () => {
    const webImageOnlyComment = JSON.stringify([
      {
        id: "img-1",
        type: "image",
        props: {
          url: SAMPLE_DATA_IMAGE,
          name: "bug-screenshot.png",
          caption: "Login screen glitch",
        },
      },
    ]);

    expect(hasRichTextMedia(webImageOnlyComment)).toBe(true);
    expect(extractRichTextMedia(webImageOnlyComment)).toHaveLength(1);

    const screen = await render(<CommentRichText raw={webImageOnlyComment} />, {
      wrapper: Wrapper,
    });

    expect(screen.queryByText("(Attachment)")).toBeNull();
    expect(screen.getByText("Login screen glitch")).toBeTruthy();

    const previewButton = screen.getByLabelText(
      "Preview image Login screen glitch",
    );
    const image = screen.getByLabelText("Login screen glitch");
    expect(image.props.source).toEqual({ uri: SAMPLE_DATA_IMAGE });
    expect(
      screen.queryByLabelText("Open Login screen glitch in browser"),
    ).toBeNull();

    await fireEvent.press(previewButton);
    expect(
      await screen.findByLabelText("Full image Login screen glitch"),
    ).toBeTruthy();
    expect(screen.queryByText("Open original")).toBeNull();
  });

  test("CommentRichText renders rich formatting, mentions, lists, tables, and image error retry fallback", async () => {
    const richBody = JSON.stringify([
      {
        id: "h1",
        type: "heading",
        props: { level: 2 },
        content: [{ type: "text", text: "Release checklist", styles: {} }],
      },
      {
        id: "p1",
        type: "paragraph",
        content: [
          { type: "text", text: "Please review ", styles: {} },
          { type: "mention", props: { id: 55, name: "Ada Lovelace" } },
          { type: "text", text: " and ", styles: {} },
          { type: "mention", props: { id: -1, name: "everyone" } },
        ],
      },
      {
        id: "li1",
        type: "bulletListItem",
        content: [{ type: "text", text: "Verify screenshot", styles: {} }],
      },
      {
        id: "chk1",
        type: "checkListItem",
        props: { checked: true },
        content: [{ type: "text", text: "API ready", styles: {} }],
      },
      {
        id: "tbl1",
        type: "table",
        content: {
          type: "tableContent",
          headerRows: 1,
          rows: [
            { cells: ["Env", "Status"] },
            { cells: ["Prod", "Green"] },
          ],
        },
      },
      {
        id: "img2",
        type: "image",
        props: {
          url: "https://cdn.example.test/broken.png",
          name: "broken.png",
        },
      },
    ]);

    expect(formatCommentBody(richBody)).toContain("Release checklist\n");
    expect(formatCommentBody(richBody)).toContain("Verify screenshot");

    const screen = await render(<CommentRichText raw={richBody} />);

    expect(screen.getByText("Release checklist")).toBeTruthy();
    expect(screen.getByText("@Ada Lovelace")).toBeTruthy();
    expect(screen.getByText("@everyone")).toBeTruthy();
    expect(screen.getByText("Verify screenshot")).toBeTruthy();
    expect(screen.getByText("API ready")).toBeTruthy();
    expect(screen.getByText("Prod")).toBeTruthy();
    expect(screen.getByText("Green")).toBeTruthy();
    expect(screen.getByLabelText("Open broken.png in browser")).toBeTruthy();

    const img = screen.getByLabelText("broken.png");
    fireEvent(img, "error");
    expect(await screen.findByText("Unable to load image")).toBeTruthy();
    expect(screen.getByText("Retry")).toBeTruthy();
  });

  test("editing a Web image comment preserves its inline image block in BlockNote JSON", async () => {
    const webCommentBody = JSON.stringify([
      {
        id: "p1",
        type: "paragraph",
        content: [{ type: "text", text: "Initial caption", styles: {} }],
      },
      {
        id: "img-1",
        type: "image",
        props: {
          url: SAMPLE_DATA_IMAGE,
          name: "web-photo.png",
        },
      },
    ]);

    const rebuilt = buildEditedCommentBody(
      "Updated @Ada Lovelace",
      extractRichTextMedia(webCommentBody),
      [{ id: 55, label: "Ada Lovelace" }],
    );
    const parsedRebuilt = JSON.parse(rebuilt.body) as {
      type: string;
      props?: { url?: string };
    }[];
    expect(parsedRebuilt.some((b) => b.type === "image" && b.props?.url === SAMPLE_DATA_IMAGE)).toBe(true);
    expect(rebuilt.mentioned_ids).toEqual([55]);

    request.mockImplementation(async (op) => {
      if (op.path.includes("/me/")) {
        return { id: 7, email: "ada@example.test", full_name: "Ada Lovelace" };
      }
      if (op.path.endsWith("/mentionable-users/")) {
        return [{ id: 55, full_name: "Ada Lovelace", email: "ada@example.test" }];
      }
      if (op.method === "GET" && op.path.endsWith("/comments/")) {
        return {
          results: [
            {
              id: 77,
              task: 8,
              parent: null,
              is_reply: false,
              author: 7,
              author_detail: {
                id: 7,
                full_name: "Ada Lovelace",
                email: "ada@example.test",
              },
              body: webCommentBody,
              mentions: [],
              mentions_detail: [],
              reply_count: 0,
              replies: [],
              created_at: "2026-12-15T06:00:00Z",
              reactions: [],
            },
          ],
          next: null,
          previous: null,
        };
      }
      if (op.method === "PATCH") {
        return { id: 77 };
      }
      return [];
    });

    const screen = await render(
      <BoardTaskComments
        unitId={1}
        boardId={4}
        columnId={1}
        taskId={8}
        canEdit
        canManage
      />,
      { wrapper: Wrapper },
    );

    expect(await screen.findByText("Initial caption")).toBeTruthy();
    expect(screen.getByLabelText("Preview image web-photo.png")).toBeTruthy();

    await fireEvent.press(screen.getByLabelText("Edit comment 77"));
    const editInput = await screen.findByLabelText("Edit board comment");
    expect(editInput.props.value).toBe("Initial caption");
    expect(screen.getByLabelText("Remove inline web-photo.png")).toBeTruthy();

    await fireEvent.changeText(editInput, "Updated note");
    await fireEvent.press(screen.getByRole("button", { name: "Save comment" }));

    await waitFor(() =>
      expect(
        request.mock.calls.some(([op]) => op.method === "PATCH"),
      ).toBe(true),
    );
    const patchCall = request.mock.calls.find(([op]) => op.method === "PATCH")!;
    const rawBody = patchCall[1]?.body;
    const savedBody =
      rawBody instanceof FormData
        ? String(rawBody.get("body"))
        : String((rawBody as { body: string }).body);
    const savedBlocks = JSON.parse(savedBody) as {
      type: string;
      props?: { url?: string };
      content?: { text?: string }[];
    }[];
    expect(savedBlocks[0].content?.[0].text).toBe("Updated note");
    expect(savedBlocks[1].type).toBe("image");
    expect(savedBlocks[1].props?.url).toBe(SAMPLE_DATA_IMAGE);
  });

  test("Sprint TaskComments shows compact comments, attachment choices, and owner-only actions", async () => {
    request.mockImplementation(async (op) => {
      if (op.path.includes("/me/")) {
        return { id: 7, email: "ada@example.test", full_name: "Ada Lovelace" };
      }
      if (op.path.endsWith("/mentionable-users/")) {
        return [{ id: 55, name: "Ada Lovelace", email: "ada@example.test" }];
      }
      if (op.method === "GET" && op.path.endsWith("/comments/")) {
        return {
          results: [
            {
              id: 101,
              task: 5,
              parent: null,
              is_reply: false,
              author: 7,
              author_detail: {
                id: 7,
                name: "Ada Lovelace",
                email: "ada@example.test",
                image: null,
              },
              body: null,
              mentions: [],
              mentions_detail: [],
              reply_count: 0,
              replies: [],
              comment_attachments: [
                { id: 301, file: "/media/sprint-shot.png" },
              ],
              created_at: "2026-12-15T06:00:00Z",
            },
            {
              id: 102,
              task: 5,
              parent: null,
              is_reply: false,
              author: 8,
              author_detail: {
                id: 8,
                name: "Grace Hopper",
                email: "grace@example.test",
                image: null,
              },
              body: JSON.stringify([
                {
                  id: "img-sprint",
                  type: "image",
                  props: { url: SAMPLE_DATA_IMAGE, name: "sprint-web.png" },
                },
              ]),
              mentions: [],
              mentions_detail: [],
              reply_count: 0,
              replies: [],
              created_at: "2026-12-15T06:01:00Z",
            },
          ],
          next: null,
          previous: null,
        };
      }
      return [];
    });

    const screen = await render(
      <TaskComments
        scope={{ unitId: 1, projectId: 2, milestoneId: 3, sprintId: 4, taskId: 5 }}
        canAdd
        canChange
        canDelete
      />,
      { wrapper: Wrapper },
    );

    expect(
      await screen.findByLabelText("Preview image sprint-shot.png"),
    ).toBeTruthy();
    expect(
      screen.getByLabelText("Preview image sprint-web.png"),
    ).toBeTruthy();
    expect(screen.queryByText("(Attachment)")).toBeNull();
    expect(screen.getByLabelText("Choose an attachment")).toBeTruthy();
    expect(screen.getByLabelText("Comment actions 101")).toBeTruthy();
    expect(screen.queryByLabelText("Comment actions 102")).toBeNull();
    expect(screen.getByLabelText("Comment").props.multiline).toBe(false);
    expect(screen.getByLabelText("Send comment")).toBeTruthy();
    expect(screen.getByText("You")).toBeTruthy();

    await fireEvent.press(screen.getByLabelText("Open emoji picker"));
    expect(screen.getByTestId("emoji-picker-tray")).toBeTruthy();
    const firstEmojiButton = screen.getAllByLabelText(/^Insert emoji /)[0]!;
    await fireEvent.press(firstEmojiButton);
    expect(screen.getByLabelText("Comment").props.value.length).toBeGreaterThan(0);

    await fireEvent.press(screen.getByLabelText("Choose an attachment"));
    expect(screen.queryByTestId("emoji-picker-tray")).toBeNull();
    expect(screen.getByText("Image")).toBeTruthy();
    expect(screen.getByText("File")).toBeTruthy();

    await fireEvent.press(screen.getByLabelText("Comment actions 101"));
    expect(screen.getByText("Edit")).toBeTruthy();
    expect(screen.getByText("Delete")).toBeTruthy();
  });
});
