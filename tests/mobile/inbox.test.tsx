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
import { apiClient } from "@/lib/api/authenticated-client";
import { resolveChannelFileUrl } from "@/lib/api/communication";
import { notificationDestination } from "@/lib/api/notifications";
import type { Notification } from "@/lib/api/types/notifications";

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
    expect(screen.getByLabelText("Attach image")).toBeTruthy();
    expect(screen.getByText("You")).toBeTruthy();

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

  test("AppTabBar renders unread count badge on Inbox tab with 99+ cap", async () => {
    const routes = [
      { key: "home", name: "home" },
      { key: "boards", name: "boards" },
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
      navigateToTab: jest.fn(),
    } as unknown as React.ComponentProps<typeof AppTabBar>;

    const screen = await render(<AppTabBar {...props} inboxUnreadCount={5} />);
    expect(screen.getByLabelText("Inbox, 5 unread")).toBeTruthy();
    expect(screen.getByText("5")).toBeTruthy();

    await screen.rerender(<AppTabBar {...props} inboxUnreadCount={128} />);
    expect(screen.getByLabelText("Inbox, 128 unread")).toBeTruthy();
    expect(screen.getByText("99+")).toBeTruthy();
  });
});
