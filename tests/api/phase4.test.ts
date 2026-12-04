import { describe, expect, jest, test } from "@jest/globals";
import { createApiClient, type ApiFetch } from "@/lib/api/client";
import { addChannelMember, createChannel, fetchChannelMembers, fetchChannels, fetchMessages, messageText, removeChannelMember } from "@/lib/api/communication";
import { bulkUpdateNotificationPreferences, fetchNotificationsPage, fetchUnseenCount, markAllNotificationsRead, markNotificationRead, notificationDestination, updateNotificationPreference } from "@/lib/api/notifications";
import { requestAll } from "@/lib/api/pages";
import { createSlackApi } from "@/lib/api/slack";
import type { Notification } from "@/lib/api/types/notifications";
import { appendUpload } from "@/lib/api/uploads";
import { createSprintTaskComment, uploadTaskAttachments } from "@/lib/api/tasks";
import { collectPages } from "@/lib/api/pagination";

const json = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status, headers: { "content-type": "application/json" } });
const setup = (reply: unknown) => {
  const fetch = jest.fn<ApiFetch>(async () => json(reply));
  return { fetch, client: createApiClient({ baseUrl: "https://api.example.test", getAccessToken: () => "test-token", fetch }) };
};

describe("Phase 4 notifications and communication REST parity", () => {
  test("keeps unread filter and opaque cursor on the original authenticated endpoint", async () => {
    const { client, fetch } = setup({ results: [{ id: 1 }], next: null });
    await fetchNotificationsPage("https://untrusted.invalid/pms/notifications/?cursor=a%2Bb%3D&is_read=false", true, undefined, client);
    const url = new URL(fetch.mock.calls[0][0]);
    expect(url.origin).toBe("https://api.example.test");
    expect(url.pathname).toBe("/pms/notifications/");
    expect(url.searchParams.get("cursor")).toBe("a+b=");
    expect(url.searchParams.get("is_read")).toBe("false");
    expect(fetch.mock.calls[0][1]?.headers).toHaveProperty("Authorization", "Bearer test-token");
  });
  test("notifications use server unread count and exact mark-read routes", async () => {
    const { client, fetch } = setup({ unseen_count: 7 });
    expect(await fetchUnseenCount(undefined, client)).toBe(7);
    await markNotificationRead(42, client); await markAllNotificationsRead(client);
    expect(fetch.mock.calls.map(([url]) => new URL(url).pathname)).toEqual(["/pms/notifications/unseen_count/", "/pms/notifications/42/mark_read/", "/pms/notifications/mark_all_read/"]);
    expect(fetch.mock.calls[1][1]?.method).toBe("POST");
  });
  test("preference changes retain client identity and exact bulk payload", async () => {
    const { client, fetch } = setup({});
    await updateNotificationPreference(6, false, "client_user", client);
    await bulkUpdateNotificationPreferences([6, 7], true, "onboard_client", client);
    expect(new URL(fetch.mock.calls[0][0]).searchParams.get("user_type")).toBe("client_user");
    expect(JSON.parse(String(fetch.mock.calls[1][1]?.body))).toEqual({ ids: [6, 7], is_enabled: true });
    expect(new URL(fetch.mock.calls[1][0]).searchParams.get("user_type")).toBe("onboard_client");
  });
  test("deep links use object_id and require a complete, positive task scope", () => {
    const row = { object_id: 99, content_object_summary: { id: 3, type: "task", business_unit_id: 1, project_id: 2, milestone_id: 4, sprint_id: 5 } } as Notification;
    expect(notificationDestination(row)).toEqual({ pathname: "/tasks/[taskId]", params: { taskId: "99", unitId: "1", projectId: "2", milestoneId: "4", sprintId: "5" } });
    expect(notificationDestination({ ...row, content_object_summary: { ...row.content_object_summary!, sprint_id: undefined } })).toBeNull();
    expect(notificationDestination({ ...row, object_id: -1 })).toBeNull();
    expect(notificationDestination({ ...row, content_object_summary: { ...row.content_object_summary!, type: "boardtask", board_id: 17 } })).toEqual({ pathname: "/boards/[boardId]", params: { boardId: "17", unitId: "1" } });
  });
  test("maps channel_type and normalizes managed private channel unread count", async () => {
    const { client, fetch } = setup([{ id: 12, name: "private", channel_type: "private", unread_count: null }]);
    expect((await fetchChannels(8, undefined, client))[0]).toMatchObject({ visibility: "private", unread_count: 0 });
    fetch.mockResolvedValueOnce(json({ id: 13, name: "release", channel_type: "private" }, 201));
    await createChannel(8, { name: "release", description: "Ship", visibility: "private", member_ids: [21] }, client);
    expect(JSON.parse(String(fetch.mock.calls[1][1]?.body))).toEqual({ name: "release", description: "Ship", channel_type: "private", member_ids: [21] });
  });
  test("member add uses user id; remove uses the membership row id", async () => {
    const { client, fetch } = setup([{ id: 7, user_id: 30, employee_id: 44, full_name: "Ada", image: null }]);
    const members = await fetchChannelMembers(2, 3, undefined, client);
    expect(members[0]).toMatchObject({ id: 30, membership_id: 7, employee_id: 44 });
    await addChannelMember(2, 3, members[0].id, client);
    await removeChannelMember(2, 3, members[0].membership_id!, client);
    expect(JSON.parse(String(fetch.mock.calls[1][1]?.body))).toEqual({ user_id: 30 });
    expect(fetch.mock.calls[2][0]).toBe("https://api.example.test/communications/projects/2/channels/3/members/7/");
  });
  test("loads older messages and thread replies with cursor pagination", async () => {
    const { client, fetch } = setup({ results: [], next: null });
    await fetchMessages(3, "/communications/channels/3/messages/?cursor=older", undefined, undefined, client);
    await fetchMessages(3, null, 51, undefined, client);
    expect(new URL(fetch.mock.calls[0][0]).searchParams.get("cursor")).toBe("older");
    expect(new URL(fetch.mock.calls[1][0]).pathname).toBe("/communications/channels/3/messages/children/51/");
  });
  test("renders web block JSON, inline mentions, nested blocks and legacy text", () => {
    expect(messageText("Hello team")).toBe("Hello team");
    expect(messageText(JSON.stringify([{ type: "paragraph", content: [{ type: "text", text: "Hello " }, { type: "mention", props: { id: 4, name: "Ada" } }], children: [{ type: "paragraph", content: "Nested" }] }]))).toContain("@Ada");
    expect(messageText(JSON.stringify([{ type: "paragraph", content: "Root", children: [{ type: "paragraph", content: "Nested" }] }]))).toContain("Nested");
  });
  test("propagates DRF field errors and does not send pre-cancelled reads", async () => {
    const { client, fetch } = setup({}); fetch.mockResolvedValueOnce(json({ name: ["Already exists"] }, 400));
    await expect(createChannel(1, { name: "duplicate", description: "", visibility: "public", member_ids: [] }, client)).rejects.toMatchObject({ status: 400, fieldErrors: { name: ["Already exists"] } });
    const controller = new AbortController(); controller.abort();
    await expect(fetchChannels(1, controller.signal, client)).rejects.toMatchObject({ kind: "cancelled" });
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});

describe("Phase 0-3 pagination and native upload closure", () => {
  test("lookup page-number pagination sends page instead of reinterpreting it as offset", async () => {
    const { client, fetch } = setup({});
    fetch.mockResolvedValueOnce(json({ results: [{ id: 1 }], next: "/items/?page=2&page_size=20" })).mockResolvedValueOnce(json({ results: [{ id: 2 }], next: null }));
    expect(await collectPages(client, { method: "GET", path: "/items/" })).toEqual([{ id: 1 }, { id: 2 }]);
    const next = new URL(fetch.mock.calls[1][0]); expect(next.searchParams.get("page")).toBe("2"); expect(next.searchParams.has("offset")).toBe(false);
  });
  test("rejects malformed lists and pagination loops instead of silently showing partial work", async () => {
    const { client, fetch } = setup({ detail: "bad shape" });
    await expect(requestAll({ method: "GET", path: "/items/" }, {}, client)).rejects.toMatchObject({ kind: "response" });
    fetch.mockImplementation(async () => json({ results: [{ id: 1 }], next: "/items/?cursor=same" }));
    await expect(requestAll({ method: "GET", path: "/items/" }, {}, client)).rejects.toMatchObject({ kind: "response" });
  });
  test("native upload preserves Unicode names, content URI and mime type", () => {
    const append = jest.fn();
    appendUpload({ append } as unknown as FormData, "attachments", { uri: "content://files/ঢাকা spec.pdf", name: "ঢাকা spec.pdf", mimeType: "application/pdf" });
    expect(append).toHaveBeenCalledWith("attachments", { uri: "content://files/ঢাকা spec.pdf", name: "ঢাকা spec.pdf", type: "application/pdf" });
  });
  test("task attachments use indexed items and leave multipart boundaries to fetch", async () => {
    const request = jest.fn(async () => []);
    await uploadTaskAttachments({ unitId: 1, projectId: 2, milestoneId: 3, sprintId: 4, taskId: 5 }, [{ uri: "file:///spec.pdf", name: "spec.pdf" }], { request });
    const [operation, options] = request.mock.calls[0] as unknown as [{ path: string }, { body: FormData; timeoutMs: number }];
    expect(operation.path).toContain("/attachments/");
    expect(options.body).toBeInstanceOf(FormData);
    expect(options.body.getAll("items[0][index]")).toEqual(["0"]);
    expect(options.body.getAll("items[0][label]")).toEqual(["spec.pdf"]);
    expect(options.timeoutMs).toBe(120000);
  });
  test("task comment mention ids are repeated multipart parts", async () => {
    const request = jest.fn(async () => ({ id: 1 }));
    await createSprintTaskComment({ unitId: 1, projectId: 2, milestoneId: 3, sprintId: 4, taskId: 5 }, { body: "@[Ada](membership:7)", mentioned_ids: [7, 8], mention_everyone: false }, { request });
    const [, options] = request.mock.calls[0] as unknown as [unknown, { body: FormData }];
    expect(options.body.getAll("mentioned_ids")).toEqual(["7", "8"]);
    expect(options.body.getAll("mention_everyone")).toEqual(["false"]);
  });
});

describe("Slack contract parity", () => {
  test("invited channel scope and invite replacement use the frontend contract", async () => {
    const { client, fetch } = setup({ results: [], next: null });
    const api = createSlackApi(client);
    await api.channels(2, "mine");
    const url = new URL(fetch.mock.calls[0][0]); expect(url.searchParams.get("mine")).toBe("true"); expect(url.searchParams.get("connected")).toBe("true");
    fetch.mockResolvedValueOnce(json({ users: [] })); await api.saveInvitees(3, ["7", "8"]);
    expect(fetch.mock.calls[1][1]?.method).toBe("PUT"); expect(JSON.parse(String(fetch.mock.calls[1][1]?.body))).toEqual({ user_refs: ["7", "8"] });
  });
  test("Slack send keeps an explicit idempotency key across retries and encodes thread/mentions", async () => {
    const { client, fetch } = setup([]); const api = createSlackApi(client);
    const input = { conversationId: 9, replyTo: 17, text: "Hi @Ada", files: [], mentions: [{ text: "@Ada", handle: "ada" }], clientKey: "same-draft" };
    await api.send(input); await api.send(input);
    for (const [, init] of fetch.mock.calls) {
      const form = init?.body as FormData;
      expect(form.getAll("conversation_ids")).toEqual(["9"]); expect(form.getAll("reply_to")).toEqual(["17"]); expect(form.getAll("idempotency_key")).toEqual(["same-draft"]);
      expect(JSON.parse(form.getAll("mentions")[0] as string)).toEqual(input.mentions);
      expect(init?.headers).not.toHaveProperty("Content-Type");
    }
  });
  test("threads, account authorization and delivery actions preserve exact URLs and payloads", async () => {
    const { client, fetch } = setup({ results: [], next: null }); const api = createSlackApi(client);
    await api.messages(9, null, 17); await api.linkAccount(2); await api.runOutbox(4); await api.retryEvent(8);
    expect(new URL(fetch.mock.calls[0][0]).searchParams.get("thread_of")).toBe("17"); expect(new URL(fetch.mock.calls[0][0]).searchParams.has("conversation")).toBe(false);
    expect(new URL(fetch.mock.calls[1][0]).pathname).toBe("/group-messaging/connections/2/slack-account/");
    expect(JSON.parse(String(fetch.mock.calls[2][1]?.body))).toEqual({ project_id: 4 });
    expect(new URL(fetch.mock.calls[3][0]).pathname).toBe("/group-messaging/outbox/8/retry/");
  });
});
