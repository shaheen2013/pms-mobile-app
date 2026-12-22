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
import { SafeAreaProvider } from "react-native-safe-area-context";
import InboxScreen from "@/app/(app)/inbox";
import { AppTabBar } from "@/components/navigation/app-tab-bar";
import { ChatTimeline } from "@/features/communication/chat-timeline";
import { NotificationList } from "@/features/notifications/notification-list";
import { SlackChat } from "@/features/slack/slack-chat";
import { apiClient } from "@/lib/api/authenticated-client";
import { resolveChannelFileUrl } from "@/lib/api/communication";
import { notificationDestination } from "@/lib/api/notifications";
import type { Notification } from "@/lib/api/types/notifications";
import {
  bindCommunicationClient,
  type CommunicationClient,
} from "@/lib/ws/communication-client";
import { applyMessageEvent } from "@/lib/ws/live-connections";
import { useAuthStore } from "@/store/use-auth-store";
import { useChatStore } from "@/store/use-chat-store";

jest.mock("@/lib/api/authenticated-client", () => ({
  apiClient: { request: jest.fn() },
  bindApiClientAuth: jest.fn(),
}));

jest.mock("expo-web-browser", () => ({
  openBrowserAsync: jest.fn(async () => ({ type: "opened" })),
}));

jest.mock("expo-router", () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn() },
}));

const request = apiClient.request as jest.MockedFunction<
  typeof apiClient.request
>;

const SAMPLE_DATA_IMAGE =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";

let qc: QueryClient;

function Wrapper({ children }: { children: ReactNode }) {
  return (
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 390, height: 844 },
        insets: { top: 0, left: 0, right: 0, bottom: 0 },
      }}
    >
      <QueryClientProvider client={qc}>
        {children}
        <PortalHost />
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}

describe("Inbox UX upgrades", () => {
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
    bindCommunicationClient(null);
    useChatStore.getState().reset();
    qc.clear();
  });

  test("resolveChannelFileUrl normalizes bare relative media paths and keeps full URLs", () => {
    expect(resolveChannelFileUrl("communications/shot.png")).toBe(
      "https://hr.mediusware.xyz/media/communications/shot.png",
    );
    expect(resolveChannelFileUrl("/media/communications/shot.png")).toBe(
      "https://hr.mediusware.xyz/media/communications/shot.png",
    );
    expect(resolveChannelFileUrl("https://cdn.example.test/a.jpg")).toBe(
      "https://cdn.example.test/a.jpg",
    );
    expect(resolveChannelFileUrl(SAMPLE_DATA_IMAGE)).toBe(SAMPLE_DATA_IMAGE);
  });

  test("notificationDestination deep-links directly to board tasks, meetings, channels, and Slack", () => {
    const base = {
      id: 1,
      recipient: 1,
      recipient_detail: { id: 1, name: "Ada", email: "ada@test", image: null },
      title: "Update",
      message: "Updated",
      display_message: "Updated",
      channels: ["websocket"],
      status: "sent" as const,
      read_at: null,
      content_type: 1,
      assignee_detail: null,
      is_unread: true,
      created_at: "2026-12-15T06:00:00Z",
      updated_at: "2026-12-15T06:00:00Z",
    };

    expect(
      notificationDestination({
        ...base,
        notification_type: "comment_added",
        object_id: 99,
        payload: {},
        content_object_summary: {
          id: 1,
          type: "boardtask",
          title: "Fix header",
          business_unit_id: 2,
          board_id: 4,
          column_id: 7,
        },
      } as Notification),
    ).toEqual({
      pathname: "/boards/[boardId]/tasks/[taskId]",
      params: { boardId: "4", taskId: "99", columnId: "7", unitId: "2" },
    });

    expect(
      notificationDestination({
        ...base,
        notification_type: "meeting_scheduled",
        object_id: 45,
        payload: { meeting: { id: 45, project_id: 12 } },
        content_object_summary: null,
      } as Notification),
    ).toEqual({
      pathname: "/meetings/[meetingId]",
      params: { meetingId: "45", projectId: "12" },
    });

    expect(
      notificationDestination({
        ...base,
        notification_type: "custom",
        object_id: 10,
        payload: { channel_id: 10, project_id: 3, business_unit_id: 1 },
        content_object_summary: { id: 10, type: "channel", title: "general" },
      } as Notification),
    ).toEqual({
      pathname: "/channels/[channelId]",
      params: { channelId: "10", projectId: "3", unitId: "1" },
    });

    expect(
      notificationDestination({
        ...base,
        notification_type: "custom",
        object_id: 22,
        payload: { conversation_id: 22, connection_id: 5, project_id: 3 },
        content_object_summary: { id: 22, type: "slack", title: "alerts" },
      } as Notification),
    ).toEqual({
      pathname: "/slack/[conversationId]",
      params: { conversationId: "22", connectionId: "5", projectId: "3" },
    });
  });

  test("ChatTimeline renders Web inline images, file image previews, Attach image button, and message search", async () => {
    request.mockImplementation(async (op, options) => {
      if (op.path.includes("/me/")) {
        return { id: 7, email: "ada@example.test", full_name: "Ada Lovelace" };
      }
      if (op.path.includes("/messages/") && options?.query?.search) {
        return {
          next: null,
          results: [
            {
              id: 501,
              parent_id: null,
              sender: { id: 7, full_name: "Ada Lovelace", image: null },
              body: JSON.stringify([
                {
                  id: "p1",
                  type: "paragraph",
                  content: [{ type: "text", text: "Deploy checklist ready" }],
                },
              ]),
              edited: false,
              created_at: "2026-12-15T06:00:00Z",
              files: [],
            },
          ],
        };
      }
      if (op.path.includes("/messages/")) {
        return {
          next: null,
          results: [
            {
              id: 501,
              parent_id: null,
              sender: { id: 7, full_name: "Ada Lovelace", image: null },
              body: JSON.stringify([
                {
                  id: "p1",
                  type: "paragraph",
                  content: [{ type: "text", text: "Deploy checklist ready" }],
                },
                {
                  id: "img1",
                  type: "image",
                  props: { url: SAMPLE_DATA_IMAGE, name: "web-chat-pic.png" },
                },
              ]),
              edited: false,
              created_at: "2026-12-15T06:00:00Z",
              files: [
                {
                  id: 11,
                  file: "communications/mobile-upload.png",
                  filename: "mobile-upload.png",
                },
              ],
            },
          ],
        };
      }
      return [];
    });

    const screen = await render(
      <ChatTimeline channelId={3} searchOpen onCloseSearch={jest.fn()} />,
      { wrapper: Wrapper },
    );

    expect(await screen.findByText("Deploy checklist ready")).toBeTruthy();
    expect(screen.getByLabelText("Preview image web-chat-pic.png")).toBeTruthy();
    expect(
      screen.getByLabelText("Preview image mobile-upload.png"),
    ).toBeTruthy();
    expect(screen.getByLabelText("Your message")).toBeTruthy();

    await fireEvent.press(screen.getByLabelText("Open attachments"));
    expect(screen.getByLabelText("Attach image")).toBeTruthy();
    expect(screen.getByLabelText("Attach document")).toBeTruthy();
    expect(screen.getByLabelText("Attach file")).toBeTruthy();

    const searchInput = screen.getByLabelText("Search channel messages");
    await fireEvent.changeText(searchInput, "checklist");
    await waitFor(() =>
      expect(
        request.mock.calls.some(
          ([op, opts]) =>
            op.path.includes("/messages/") &&
            opts?.query?.search === "checklist",
        ),
      ).toBe(true),
    );
  });

  test("NotificationList category filters narrow notifications and deduplicate pages", async () => {
    request.mockImplementation(async (op) => {
      if (op.path.includes("unseen_count")) return { unseen_count: 2 };
      if (op.path.includes("/notifications/")) {
        return {
          count: 3,
          next: null,
          previous: null,
          results: [
            {
              id: 1,
              recipient: 7,
              recipient_detail: { id: 7, name: "Ada", email: "ada@test", image: null },
              notification_type: "comment_added",
              title: "New comment on Login",
              message: "@Ada check this",
              display_message: "@Ada check this",
              channels: ["websocket"],
              status: "sent",
              read_at: null,
              content_type: 1,
              object_id: 10,
              content_object_summary: { id: 10, type: "task", title: "Login" },
              payload: {},
              assignee_detail: null,
              is_unread: true,
              created_at: "2026-12-15T06:00:00Z",
              updated_at: "2026-12-15T06:00:00Z",
            },
            {
              id: 1,
              recipient: 7,
              recipient_detail: { id: 7, name: "Ada", email: "ada@test", image: null },
              notification_type: "comment_added",
              title: "New comment on Login",
              message: "@Ada check this",
              display_message: "@Ada check this",
              channels: ["websocket"],
              status: "sent",
              read_at: null,
              content_type: 1,
              object_id: 10,
              content_object_summary: { id: 10, type: "task", title: "Login" },
              payload: {},
              assignee_detail: null,
              is_unread: true,
              created_at: "2026-12-15T06:00:00Z",
              updated_at: "2026-12-15T06:00:00Z",
            },
            {
              id: 2,
              recipient: 7,
              recipient_detail: { id: 7, name: "Ada", email: "ada@test", image: null },
              notification_type: "meeting_scheduled",
              title: "Sprint Planning",
              message: "Scheduled for 3 PM",
              display_message: "Scheduled for 3 PM",
              channels: ["websocket"],
              status: "sent",
              read_at: null,
              content_type: 2,
              object_id: 20,
              content_object_summary: null,
              payload: { meeting: { id: 20, project_id: 5 } },
              assignee_detail: null,
              is_unread: false,
              created_at: "2026-12-15T05:00:00Z",
              updated_at: "2026-12-15T05:00:00Z",
            },
          ],
        };
      }
      return [];
    });

    const screen = await render(<NotificationList embedded />, {
      wrapper: Wrapper,
    });

    expect(await screen.findAllByText("New comment on Login")).toHaveLength(1);
    expect(screen.getByText("Sprint Planning")).toBeTruthy();

    await fireEvent.press(screen.getByRole("button", { name: "Meetings" }));
    expect(screen.queryByText("New comment on Login")).toBeNull();
    expect(screen.getByText("Sprint Planning")).toBeTruthy();

    await fireEvent.press(screen.getByRole("button", { name: "Comments" }));
    expect(screen.getByText("New comment on Login")).toBeTruthy();
    expect(screen.queryByText("Sprint Planning")).toBeNull();
  });

  test("Inbox Slack tab surfaces invited Slack channels directly for 1-tap open", async () => {
    request.mockImplementation(async (op) => {
      if (op.path.includes("unseen_count")) return { unseen_count: 0 };
      if (op.path.includes("/notifications/")) {
        return { count: 0, next: null, previous: null, results: [] };
      }
      if (op.path.endsWith("/group-messaging/projects/")) {
        return {
          projects: [
            {
              id: "12",
              name: "PMS Core",
              can_manage: true,
              workspace_count: 1,
              invited_channel_count: 1,
            },
          ],
        };
      }
      if (op.path.endsWith("/group-messaging/connections/")) {
        return [
          {
            id: 44,
            provider: "slack",
            project_ref: "12",
            external_account_id: "T1",
            display_name: "Mediusware Slack",
            status: "active",
            scopes: [],
            missing_scopes: [],
            last_error: "",
            created_at: "2026-12-01T00:00:00Z",
            can_manage: true,
          },
        ];
      }
      if (op.path.includes("/connections/44/channels/")) {
        return [
          {
            id: 901,
            connection: 44,
            connection_name: "Mediusware Slack",
            external_id: "C1",
            name: "release-ops",
            kind: "public",
            is_member: true,
            is_archived: false,
            is_connected: true,
            needs_invite: false,
            is_invited: true,
            invited_count: 4,
          },
        ];
      }
      return [];
    });

    const screen = await render(<InboxScreen />, { wrapper: Wrapper });

    expect(screen.queryByText("Updates")).toBeNull();
    expect(screen.getByText("Channels")).toBeTruthy();
    await fireEvent.press(await screen.findByText("Slack"));
    expect(
      await screen.findByLabelText("Open Slack channel release-ops"),
    ).toBeTruthy();
    expect(screen.getByLabelText("Manage Slack workspaces")).toBeTruthy();
  });

  test("AppTabBar renders primary tabs without milestones and triggers tab navigation", async () => {
    const navigateToTab = jest.fn();
    const routes = [
      { key: "home", name: "home" },
      { key: "boards", name: "boards" },
      { key: "milestones", name: "milestones" },
      { key: "inbox", name: "inbox" },
      { key: "my-work", name: "my-work" },
      { key: "account", name: "account" },
    ];
    const descriptors = Object.fromEntries(
      routes.map((r) => [
        r.key,
        { options: { title: r.name === "inbox" ? "Inbox" : r.name } },
      ]),
    );
    const props = {
      state: { index: 0, routes },
      descriptors,
      emitter: { emit: jest.fn(() => ({ defaultPrevented: false })) },
      navigateToTab,
    } as unknown as React.ComponentProps<typeof AppTabBar>;

    const screen = await render(<AppTabBar {...props} />);
    const navList = screen.getByLabelText("Main navigation");
    fireEvent(navList, "layout", {
      nativeEvent: { layout: { width: 360, height: 44 } },
    });

    expect(await screen.findByTestId("nav-inbox")).toBeTruthy();
    expect(screen.queryByTestId("nav-milestones")).toBeNull();
  });

  test("ChatTimeline shows optimistic message immediately, keeps input editable for keyboard, and supports Retry on failure", async () => {
    let resolveFirst!: () => void;
    let rejectSecond!: (err: Error) => void;
    const sendMock = jest
      .fn<CommunicationClient["send"]>()
      .mockImplementationOnce(
        () =>
          new Promise<void>((resolve) => {
            resolveFirst = resolve;
          }),
      )
      .mockImplementationOnce(
        () =>
          new Promise<void>((_resolve, reject) => {
            rejectSecond = reject;
          }),
      );

    bindCommunicationClient({
      subscribe: () => () => undefined,
      getStatus: () => "open",
      frame: jest.fn(() => true),
      send: sendMock,
      stop: jest.fn(),
    });
    useChatStore.setState({ connected: true });

    request.mockImplementation(async (op) => {
      if (op.path.includes("/me/")) {
        return { id: 7, email: "ada@example.test", full_name: "Ada Lovelace" };
      }
      if (op.path.includes("/messages/")) {
        return { next: null, results: [] };
      }
      return [];
    });

    const screen = await render(<ChatTimeline channelId={9} />, {
      wrapper: Wrapper,
    });

    const input = await screen.findByLabelText("Message");
    await fireEvent.changeText(input, "First instant message");
    await fireEvent.press(screen.getByLabelText("Send"));

    // Appears immediately before the server resolves, composer clears and stays editable (keyboard stays open)
    expect(await screen.findByText("First instant message")).toBeTruthy();
    expect(screen.getByText("Sending...")).toBeTruthy();
    expect(screen.getByLabelText("Message").props.value).toBe("");
    expect(screen.getByLabelText("Message").props.editable).not.toBe(false);

    // User can immediately type and send a second message while first is still sending
    await fireEvent.changeText(
      screen.getByLabelText("Message"),
      "Second message",
    );
    await fireEvent.press(screen.getByLabelText("Send"));
    expect(await screen.findByText("Second message")).toBeTruthy();

    resolveFirst();
    rejectSecond(new Error("Network lost"));

    expect(await screen.findByText("Network lost")).toBeTruthy();
    expect(screen.getByText("Retry")).toBeTruthy();
    expect(screen.getByLabelText("Message").props.editable).not.toBe(false);

    // applyMessageEvent inserts live thread replies directly into the thread cache
    const threadState = {
      pages: [{ results: [], next: null }],
      pageParams: [null],
    };
    const nextThread = applyMessageEvent(
      threadState,
      {
        type: "message.created",
        channel_id: 9,
        message: {
          id: 88,
          parent_id: 50,
          sender: { id: 7, full_name: "Ada", image: null },
          body: "Live reply",
          edited: false,
          created_at: "2026-12-15T07:00:00Z",
        },
      },
      7,
      50,
    );
    expect(nextThread.pages[0].results.map((m) => m.id)).toEqual([88]);
  });

  test("ChatTimeline toggles message Like optimistically in main & thread caches and rolls back on disconnect", async () => {
    const frameMock = jest.fn<CommunicationClient["frame"]>(() => true);
    bindCommunicationClient({
      subscribe: () => () => undefined,
      getStatus: () => "open",
      frame: frameMock,
      send: jest.fn(async () => undefined),
      stop: jest.fn(),
    });
    useChatStore.setState({ connected: true });

    request.mockImplementation(async (op) => {
      if (op.path.includes("/me/")) {
        return { id: 7, email: "ada@example.test", full_name: "Ada Lovelace" };
      }
      if (op.path.includes("/messages/")) {
        return {
          next: null,
          results: [
            {
              id: 701,
              parent_id: null,
              sender: { id: 8, full_name: "Grace Hopper", image: null },
              body: "Optimistic like test",
              edited: false,
              created_at: "2026-12-15T06:00:00Z",
              liked_by: [],
              liked_by_me: false,
              files: [],
            },
          ],
        };
      }
      return [];
    });

    const screen = await render(<ChatTimeline channelId={12} />, {
      wrapper: Wrapper,
    });

    const msgBubble = await screen.findByText("Optimistic like test");
    await fireEvent.press(msgBubble);

    const likeBtn = await screen.findByLabelText("Like message 701");
    await fireEvent.press(likeBtn);

    // Updates immediately without waiting for server WS echo
    expect(await screen.findByText("1")).toBeTruthy();
    expect(frameMock).toHaveBeenCalledWith({
      action: "like",
      channel_id: 12,
      message_id: 701,
    });

    // Re-open floating bar to unlike
    await fireEvent.press(screen.getByText("Optimistic like test"));
    await fireEvent.press(await screen.findByLabelText("Unlike message 701"));
    expect(frameMock).toHaveBeenLastCalledWith({
      action: "like_remove",
      channel_id: 12,
      message_id: 701,
    });

    // Failure rolls back optimistic like cleanly
    frameMock.mockReturnValueOnce(false);
    await fireEvent.press(screen.getByText("Optimistic like test"));
    await fireEvent.press(await screen.findByLabelText("Like message 701"));
    expect(
      await screen.findByText("Not connected. Please try again."),
    ).toBeTruthy();
  });

  test("ChatTimeline replaces @ button with modern Emoji picker tray and still supports typing @ mentions", async () => {
    bindCommunicationClient({
      subscribe: () => () => undefined,
      getStatus: () => "open",
      frame: jest.fn(() => true),
      send: jest.fn(async () => undefined),
      stop: jest.fn(),
    });
    useChatStore.setState({ connected: true });

    request.mockImplementation(async (op) => {
      if (op.path.includes("/me/")) {
        return { id: 7, email: "ada@example.test", full_name: "Ada Lovelace" };
      }
      if (op.path.includes("/messages/")) {
        return { next: null, results: [] };
      }
      return [];
    });

    const screen = await render(
      <ChatTimeline
        channelId={15}
        members={[
          {
            id: 55,
            membership_id: 1,
            name: "Grace Hopper",
            avatar_url: null,
            is_me: false,
          },
        ]}
      />,
      { wrapper: Wrapper },
    );

    const input = await screen.findByLabelText("Message");
    // Standalone @ mention button is gone; Emoji picker button is present
    expect(screen.queryByLabelText("Mention teammate")).toBeNull();
    const emojiBtn = screen.getByLabelText("Open emoji picker");
    await fireEvent.press(emojiBtn);

    expect(await screen.findByTestId("emoji-picker-tray")).toBeTruthy();
    await fireEvent.press(screen.getByLabelText("Insert emoji 🔥"));
    expect(screen.getByLabelText("Message").props.value).toBe("🔥");

    // Switch emoji category and insert another emoji
    await fireEvent.press(
      screen.getByRole("button", { name: "Emoji category Work" }),
    );
    await fireEvent.press(screen.getByLabelText("Insert emoji 💡"));
    expect(screen.getByLabelText("Message").props.value).toBe("🔥💡");

    // Typing @ still triggers live mention tray and replaces emoji tray cleanly
    await fireEvent.changeText(input, "🔥💡 @gra");
    expect(await screen.findByLabelText("Mention Grace Hopper")).toBeTruthy();
    expect(screen.queryByTestId("emoji-picker-tray")).toBeNull();

    await fireEvent.press(screen.getByLabelText("Mention Grace Hopper"));
    expect(screen.getByLabelText("Message").props.value).toBe(
      "🔥💡 @Grace Hopper ",
    );
  });

  test("ChatTimeline uses bottom-anchored inverted FlatList newest-first and Latest jump pill", async () => {
    bindCommunicationClient({
      subscribe: () => () => undefined,
      getStatus: () => "open",
      frame: jest.fn(() => true),
      send: jest.fn(async () => undefined),
      stop: jest.fn(),
    });
    useChatStore.setState({ connected: true });

    request.mockImplementation(async (op) => {
      if (op.path.includes("/me/")) {
        return { id: 7, email: "ada@example.test", full_name: "Ada Lovelace" };
      }
      if (op.path.includes("/messages/")) {
        return {
          count: 2,
          next: null,
          results: [
            {
              id: 701,
              parent_id: null,
              sender: { id: 22, full_name: "Ada Lovelace", image: null },
              body: "Older message",
              edited: false,
              created_at: "2026-12-15T06:00:00Z",
              liked_by: [],
              liked_by_me: false,
              files: [],
            },
            {
              id: 702,
              parent_id: null,
              sender: { id: 10, full_name: "Grace Hopper", image: null },
              body: "Newest image caption",
              edited: false,
              created_at: "2026-12-15T06:05:00Z",
              liked_by: [],
              liked_by_me: false,
              files: [
                {
                  id: 99,
                  file: "communications/tall-shot.png",
                  file_name: "tall-shot.png",
                  file_type: "image/png",
                },
              ],
            },
          ],
        };
      }
      return [];
    });

    const screen = await render(<ChatTimeline channelId={12} />, {
      wrapper: Wrapper,
    });

    await screen.findByText("Newest image caption");
    const flatList = screen.getByTestId("chat-timeline-list");
    expect(flatList.props.inverted).toBe(true);
    expect(flatList.props.maintainVisibleContentPosition).toBeUndefined();
    expect(flatList.props.data.map((m: { id: number }) => m.id)).toEqual([
      702, 701,
    ]);
    expect(screen.queryByLabelText("Jump to latest messages")).toBeNull();

    fireEvent.scroll(flatList, {
      nativeEvent: {
        contentOffset: { x: 0, y: 320 },
        contentSize: { width: 390, height: 1200 },
        layoutMeasurement: { width: 390, height: 700 },
      },
    });

    await waitFor(() => {
      expect(
        screen.getByTestId("chat-timeline-list").props
          .maintainVisibleContentPosition,
      ).toEqual({
        minIndexForVisible: 0,
        autoscrollToTopThreshold: 300,
      });
    });

    // Sending a new message releases scroll anchor and puts the new message at index 0 (visual bottom)
    await fireEvent.changeText(screen.getByLabelText("Message"), "Fresh reply");
    await fireEvent.press(screen.getByLabelText("Send"));
    await screen.findByText("Fresh reply");
    expect(
      screen.getByTestId("chat-timeline-list").props
        .maintainVisibleContentPosition,
    ).toBeUndefined();
    expect(
      screen.getByTestId("chat-timeline-list").props.data[0].body,
    ).toBe("Fresh reply");
    expect(screen.queryByLabelText("Jump to latest messages")).toBeNull();

    // Scroll up again and test Latest jump pill
    fireEvent.scroll(screen.getByTestId("chat-timeline-list"), {
      nativeEvent: {
        contentOffset: { x: 0, y: 320 },
        contentSize: { width: 390, height: 1200 },
        layoutMeasurement: { width: 390, height: 700 },
      },
    });

    const jumpBtn = await screen.findByLabelText("Jump to latest messages");
    await fireEvent.press(jumpBtn);
    await waitFor(() => {
      expect(screen.queryByLabelText("Jump to latest messages")).toBeNull();
    });
  });

  test("Inbox Channels filters, unread badges, and Slack empty connect hero match redesigned UX", async () => {
    useAuthStore.setState({
      selectedWorkspace: { id: "1", name: "Test SBU", initials: "TS" },
    });
    request.mockImplementation(async (op) => {
      if (op.path === "/business-unit/{unitId}/projects/") {
        return [{ id: 10, title: "PG - Internal", active: true }];
      }
      if (op.path === "/communications/projects/{projectId}/channels/") {
        return [
          {
            id: 1,
            name: "general",
            description: "",
            channel_type: "public",
            is_default: true,
            member_count: 4,
            unread_count: 0,
            can_manage: true,
            created_at: "2026-12-01T00:00:00Z",
          },
          {
            id: 2,
            name: "Test",
            description: "",
            channel_type: "public",
            is_default: false,
            member_count: 4,
            unread_count: 1,
            can_manage: true,
            created_at: "2026-12-02T00:00:00Z",
          },
          {
            id: 3,
            name: "ffj",
            description: "",
            channel_type: "private",
            is_default: false,
            member_count: 3,
            unread_count: 0,
            can_manage: true,
            created_at: "2026-12-03T00:00:00Z",
          },
        ];
      }
      if (op.path === "/pms/favorites/") {
        return {
          results: [
            {
              id: 99,
              content_type: "communication.channel",
              target_id: 2,
              name: "Test",
            },
          ],
          next: null,
        };
      }
      if (op.path.endsWith("/group-messaging/projects/")) {
        return { projects: [] };
      }
      return [];
    });

    const screen = await render(<InboxScreen />, { wrapper: Wrapper });
    await screen.findByText("general");
    expect(screen.getByText("PG - Internal")).toBeTruthy();
    expect(screen.getByText("Test")).toBeTruthy();
    expect(screen.getByText("ffj")).toBeTruthy();

    // Filter to Saved
    await fireEvent.press(screen.getByRole("button", { name: /^Saved/ }));
    expect(screen.getByText("Test")).toBeTruthy();
    expect(screen.queryByText("general")).toBeNull();
    expect(screen.queryByText("ffj")).toBeNull();

    // Filter to Public
    await fireEvent.press(screen.getByRole("button", { name: /^Public/ }));
    expect(screen.getByText("general")).toBeTruthy();
    expect(screen.getByText("Test")).toBeTruthy();
    expect(screen.queryByText("ffj")).toBeNull();

    // Filter to Private
    await fireEvent.press(screen.getByRole("button", { name: /^Private/ }));
    expect(screen.getByText("ffj")).toBeTruthy();
    expect(screen.queryByText("Test")).toBeNull();
    expect(screen.queryByText("general")).toBeNull();

    // Switch to Slack tab and verify Connect hero
    await fireEvent.press(screen.getByText("Slack"));
    expect(
      await screen.findByText("Connect your Slack workspace"),
    ).toBeTruthy();
    expect(screen.getByText("Connect Slack workspace")).toBeTruthy();
    expect(screen.getByText("I have an invite link")).toBeTruthy();
  });

  test("ChatTimeline shows unread divider and channel-specific placeholder", async () => {
    request.mockImplementation(async (op) => {
      if (op.path.includes("/me/")) {
        return { id: 7, email: "ada@example.test", full_name: "Ada Lovelace" };
      }
      if (op.path.includes("/messages/")) {
        return {
          next: null,
          results: [
            {
              id: 801,
              parent_id: null,
              sender: { id: 8, full_name: "Md Solyman Hossen", image: null },
              body: "Hi",
              edited: false,
              created_at: "2026-12-17T11:58:00Z",
              files: [],
            },
            {
              id: 800,
              parent_id: null,
              sender: { id: 7, full_name: "Ada Lovelace", image: null },
              body: "Got it, thanks",
              edited: false,
              created_at: "2026-12-16T15:04:00Z",
              files: [],
            },
          ],
        };
      }
      return [];
    });

    const screen = await render(
      <ChatTimeline
        channelId={1}
        channelName="general"
        initialUnreadCount={1}
      />,
      { wrapper: Wrapper },
    );

    expect(await screen.findByText("1 new message")).toBeTruthy();
    expect(screen.getByPlaceholderText("Message #general")).toBeTruthy();
  });

  test("SlackChat only shows Edit and Delete for messages authored by the signed-in user", async () => {
    useAuthStore.setState({
      email: "solyman@example.test",
      user: { id: 7, email: "solyman@example.test", full_name: "Md Solyman Hossen" },
    });

    request.mockImplementation(async (op) => {
      if (op.path.includes("/me/")) {
        return {
          id: 7,
          email: "solyman@example.test",
          full_name: "Md Solyman Hossen",
        };
      }
      if (op.path.includes("/messages/")) {
        return {
          count: 3,
          next: null,
          previous: null,
          results: [
            {
              id: 301,
              conversation: 55,
              direction: "out",
              text: "hello in thread",
              mentions: [],
              sender: null,
              sender_name: "Rashedul Islam",
              sender_avatar_url: "",
              author: {
                id: 99,
                name: "Rashedul Islam",
                email: "rashedul@example.test",
                avatar_url: "",
              },
              parent: null,
              reply_count: 0,
              status: "sent",
              error_detail: "",
              version: 1,
              created_at: "2026-12-17T08:58:00Z",
              edited_at: null,
              deleted_at: null,
              attachments: [],
            },
            {
              id: 302,
              conversation: 55,
              direction: "in",
              text: "ei chilo amader feature",
              mentions: [],
              sender: {
                id: 10,
                external_id: "U_OTHER",
                display_name: "Fazal - Tester Client",
                real_name: "Fazal",
                avatar_url: "",
                erp_user: null,
              },
              sender_name: "Fazal - Tester Client",
              sender_avatar_url: "",
              author: null,
              parent: null,
              reply_count: 4,
              status: "received",
              error_detail: "",
              version: 1,
              created_at: "2026-12-17T08:58:00Z",
              edited_at: null,
              deleted_at: null,
              attachments: [],
            },
            {
              id: 303,
              conversation: 55,
              direction: "out",
              text: "My own slack message",
              mentions: [],
              sender: null,
              sender_name: "Md Solyman Hossen",
              sender_avatar_url: "",
              author: {
                id: 7,
                name: "Md Solyman Hossen",
                email: "solyman@example.test",
                avatar_url: "",
              },
              parent: null,
              reply_count: 0,
              status: "sent",
              error_detail: "",
              version: 1,
              created_at: "2026-12-17T09:00:00Z",
              edited_at: null,
              deleted_at: null,
              attachments: [],
            },
          ],
        };
      }
      return [];
    });

    const screen = await render(
      <SlackChat
        conversationId={55}
        channelName="development"
        canSend
        slackUserId="U_ME"
        slackUserEmail="solyman@example.test"
        openThread={jest.fn()}
      />,
      { wrapper: Wrapper },
    );

    // Other outbound user's message: NO Edit, NO Delete, NO "You"
    const otherMsg = await screen.findByText("hello in thread");
    expect(screen.queryByText("You")).toBeNull();
    await fireEvent.press(otherMsg);
    expect(screen.queryByLabelText("Edit Slack message 301")).toBeNull();
    expect(screen.queryByLabelText("Delete Slack message 301")).toBeNull();
    expect(screen.getByLabelText("Reply to Slack message 301")).toBeTruthy();

    // Inbound user's message: NO Edit, NO Delete
    await fireEvent.press(screen.getByText("ei chilo amader feature"));
    expect(screen.queryByLabelText("Edit Slack message 302")).toBeNull();
    expect(screen.queryByLabelText("Delete Slack message 302")).toBeNull();

    // Current user's own outbound message: DOES show Edit & Delete
    await fireEvent.press(screen.getByText("My own slack message"));
    expect(await screen.findByLabelText("Edit Slack message 303")).toBeTruthy();
    expect(screen.getByLabelText("Delete Slack message 303")).toBeTruthy();
  });
});
