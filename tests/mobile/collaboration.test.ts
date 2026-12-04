import { afterEach, beforeEach, describe, expect, jest, test } from "@jest/globals";
import { AppState, type AppStateStatus } from "react-native";
import { createCommunicationClient } from "@/lib/ws/communication-client";
import { applyMessageEvent } from "@/lib/ws/live-connections";
import type { ApiMessage } from "@/lib/api/communication";
import { canEditBoardTasks, canManageBoard, doneRuleProblem } from "@/features/boards/permissions";
import { grantedPermission } from "@/lib/api/hooks/use-permissions";
import { validTaskDates } from "@/features/tasks/task-fields";

class FakeSocket {
  static OPEN = 1;
  static sockets: FakeSocket[] = [];
  readyState = 1;
  onopen: (() => void) | null = null;
  onmessage: ((event: { data: string }) => void) | null = null;
  onclose: (() => void) | null = null;
  onerror: (() => void) | null = null;
  send = jest.fn(); close = jest.fn();
  constructor(public url: string) { FakeSocket.sockets.push(this); }
  message(event: unknown) { this.onmessage?.({ data: JSON.stringify(event) }); }
}
const message = (overrides: Partial<ApiMessage> = {}): ApiMessage => ({ id: 5, parent_id: null, sender: { id: 7, full_name: "Ada", image: null }, body: "Hello", created_at: "2026-12-04T10:00:00Z", edited: false, ...overrides });

describe("Communication socket lifecycle and confirmed sends", () => {
  let change: ((state: AppStateStatus) => void) | undefined;
  const previous = AppState.currentState;
  const clients: ReturnType<typeof createCommunicationClient>[] = [];
  beforeEach(() => {
    jest.useFakeTimers(); FakeSocket.sockets = [];
    Object.defineProperty(AppState, "currentState", { value: "active", configurable: true });
    jest.spyOn(AppState, "addEventListener").mockImplementation((_event, callback) => { change = callback; return { remove: jest.fn() }; });
  });
  afterEach(() => { clients.splice(0).forEach((client) => client.stop()); jest.restoreAllMocks(); jest.useRealTimers(); Object.defineProperty(AppState, "currentState", { value: previous, configurable: true }); });
  function setup() {
    let token = "first";
    const client = createCommunicationClient({ employeeId: 7, getAccessToken: () => token, baseUrl: "https://api.example.test", WebSocketImpl: FakeSocket as unknown as typeof WebSocket });
    clients.push(client); const socket = FakeSocket.sockets[0]; socket.onopen?.();
    return { client, socket, token: (next: string) => { token = next; } };
  }
  const draft = { channelId: 3, clientId: "draft-1", body: "Hello", parentId: null, fileIds: [] };
  test("only the matching channel and client id confirm a send", async () => {
    const { client, socket } = setup();
    const confirmed = jest.fn(); const sent = client.send(draft).then(confirmed);
    socket.message({ type: "ack", channel_id: 4, client_id: "draft-1" });
    socket.message({ type: "ack", channel_id: 3, client_id: "some-other-draft" });
    await Promise.resolve(); expect(confirmed).not.toHaveBeenCalled();
    socket.message({ type: "ack", channel_id: 3, client_id: "draft-1" });
    await sent; expect(confirmed).toHaveBeenCalledTimes(1);
    expect(JSON.parse(String(socket.send.mock.calls[0][0]))).toMatchObject({ action: "send", channel_id: 3, client_id: "draft-1", file_ids: [] });
  });
  test("another sender's identical text cannot acknowledge our draft", async () => {
    const { client, socket } = setup(); const confirmed = jest.fn(); const sent = client.send(draft).then(confirmed);
    socket.message({ type: "message.created", channel_id: 3, message: message({ sender: { id: 88, full_name: "Someone", image: null } }) });
    await Promise.resolve(); expect(confirmed).not.toHaveBeenCalled();
    socket.message({ type: "message.created", channel_id: 3, message: message() }); await sent; expect(confirmed).toHaveBeenCalledTimes(1);
  });
  test("an ack without a client id cannot complete two concurrent sends", async () => {
    const { client, socket } = setup(); const confirmed = jest.fn();
    const first = client.send(draft).then(confirmed).catch(() => undefined);
    const second = client.send({ ...draft, clientId: "draft-2", body: "Other" }).then(confirmed).catch(() => undefined);
    socket.message({ type: "ack", channel_id: 3 }); await Promise.resolve(); expect(confirmed).not.toHaveBeenCalled();
    client.stop(); await Promise.all([first, second]);
  });
  test("timeout preserves the client's message identity for an explicit retry", async () => {
    const { client, socket } = setup(); const pending = expect(client.send(draft)).rejects.toThrow("did not confirm");
    jest.advanceTimersByTime(10001); await pending;
    const retry = client.send(draft); socket.message({ type: "ack", channel_id: 3, client_id: "draft-1" }); await retry;
    expect(socket.send).toHaveBeenCalledTimes(2);
    expect(socket.send.mock.calls.map((call) => JSON.parse(String(call[0])).client_id)).toEqual(["draft-1", "draft-1"]);
  });
  test("background stops the socket, rejects unconfirmed work, and resume uses the fresh token", async () => {
    const { client, socket, token } = setup(); const pending = expect(client.send(draft)).rejects.toThrow("Connection interrupted");
    change?.("background"); await pending; expect(socket.close).toHaveBeenCalledTimes(1);
    token("second"); change?.("active"); expect(FakeSocket.sockets[1].url).toContain("token=second");
  });
  test("malformed frames are ignored and disconnected send fails without a timer leak", async () => {
    const { client, socket } = setup(); expect(() => socket.onmessage?.({ data: "not JSON" })).not.toThrow();
    socket.readyState = 3;
    await expect(client.send(draft)).rejects.toThrow("Not connected");
    expect(jest.getTimerCount()).toBe(0);
  });
});

describe("Live cache reconciliation", () => {
  test("deduplicates created messages without flattening pagination", () => {
    const state = { pages: [{ results: [message()], next: "older" }, { results: [message({ id: 1 })], next: null }], pageParams: [null, "older"] };
    const event = { type: "message.created", channel_id: 3, message: message() };
    expect(applyMessageEvent(state, event, 7)).toBe(state);
    const updated = applyMessageEvent(state, { ...event, message: message({ id: 6 }) }, 7);
    expect(updated.pages[0].results.map((m) => m.id)).toEqual([6, 5]); expect(updated.pages[1]).toBe(state.pages[1]);
  });
  test("message edits preserve likes and reply counts; deletes retain a readable tombstone", () => {
    const state = { pages: [{ results: [message({ liked_by_me: true, total_replies: 4 })], next: null }], pageParams: [null] };
    const edited = applyMessageEvent(state, { type: "message.updated", channel_id: 3, message: message({ body: "Edited", edited: true }) }, 7);
    expect(edited.pages[0].results[0]).toMatchObject({ body: "Edited", liked_by_me: true, total_replies: 4 });
    expect(applyMessageEvent(edited, { type: "message.deleted", message_id: 5 }, 7).pages[0].results[0]).toMatchObject({ is_deleted: true, body: "", files: [] });
  });
  test("repeated likes do not duplicate a person", () => {
    const state = { pages: [{ results: [message()], next: null }], pageParams: [null] };
    const event = { type: "message.liked", message_id: 5, sender: { id: 7, name: "Ada" } };
    const once = applyMessageEvent(state, event, 7); const twice = applyMessageEvent(once, event, 7);
    expect(twice.pages[0].results[0].liked_by).toHaveLength(1); expect(twice.pages[0].results[0].liked_by_me).toBe(true);
  });
});

describe("Frontend permission and form rules", () => {
  test("board viewer, editor and manager abilities match the web app", () => {
    expect(canManageBoard("viewer")).toBe(false); expect(canEditBoardTasks("viewer")).toBe(false);
    expect(canEditBoardTasks("editor")).toBe(true); expect(canManageBoard("editor")).toBe(false);
    expect(canManageBoard("owner")).toBe(true); expect(canManageBoard("admin")).toBe(true);
  });
  test("Done requires both a board membership assignee and tracked minutes", () => {
    expect(doneRuleProblem({ category: 2 }, { assignee_ids: [], tracked_time: 0 })).toContain("an assignee and tracked time");
    expect(doneRuleProblem({ category: 2 }, { assignee_ids: [12], tracked_time: "30" })).toBeNull();
    expect(doneRuleProblem({ category: 1 }, { assignee_ids: [], tracked_time: 0 })).toBeNull();
  });
  test("project role replaces unit grants, while unit heads and superusers pass", () => {
    const unit = { is_active: true, role: { permissions: [{ condition: "pms.change_task" }] } };
    expect(grantedPermission(unit, { id: 7, unit_role: { permissions: [] } }, "pms.change_task", true)).toBe(false);
    expect(grantedPermission(unit, undefined, "pms.change_task", false)).toBe(true);
    expect(grantedPermission({ ...unit, is_superuser: true }, undefined, "pms.delete_task", true)).toBe(true);
    expect(grantedPermission({ is_active: true, role: { permissions: [{ condition: "business_unit.business_unit_head" }] } }, undefined, "pms.delete_task", true)).toBe(true);
  });
  test("dates reject invalid calendar dates and reversed ranges", () => {
    expect(validTaskDates("2026-02-30", "")).toContain("valid date"); expect(validTaskDates("2026-12-10", "2026-12-01")).toContain("on or after"); expect(validTaskDates("", "2026-12-01")).toBeNull();
  });
});
