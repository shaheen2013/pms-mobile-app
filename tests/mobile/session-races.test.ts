import { beforeEach, describe, expect, jest, test } from "@jest/globals";
import { createAuthenticatedApiClient } from "@/lib/api/authenticated-client";
import { createAuthApi } from "@/lib/api/auth";
import { loadPersistedAuth } from "@/lib/storage/auth-storage";
import { queryClient } from "@/lib/api/query-client";
import { setAuthApiFactoryForTest, useAuthStore, EMPTY_WORKSPACE } from "@/store/use-auth-store";
import { useChatStore } from "@/store/use-chat-store";

jest.mock("expo-secure-store", () => {
  const values = new Map<string, string>();
  return { getItemAsync: jest.fn(async (key: string) => values.get(key) ?? null), setItemAsync: jest.fn(async (key: string, value: string) => { values.set(key, value); }), deleteItemAsync: jest.fn(async (key: string) => { values.delete(key); }) };
});

const json = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status, headers: { "content-type": "application/json" } });
const units = [{ id: "1", name: "First unit", initials: "F" }, { id: "2", name: "Second unit", initials: "S" }];
beforeEach(async () => {
  setAuthApiFactoryForTest(createAuthApi);
  await useAuthStore.getState().signOut();
  useAuthStore.setState({ accessToken: "old-token", refreshToken: "old-refresh", signedIn: true, workspaces: units, selectedWorkspace: units[0] });
});

describe("Session and tenant race regression", () => {
  test("workspace switch cancels in-flight reads and writes and clears private drafts/cache", async () => {
    const fetch = jest.fn(async (_url: string, init?: RequestInit) => new Promise<Response>((_resolve, reject) => { init?.signal?.addEventListener("abort", () => reject(new Error("aborted"))); }));
    const client = createAuthenticatedApiClient({ baseUrl: "https://api.example.test", fetch });
    queryClient.setQueryData(["private", 1], { title: "First unit private data" });
    useChatStore.getState().patchDraft("3:channel", { body: "Private draft" });
    const read = expect(client.request({ method: "GET", path: "/business-unit/1/projects/" })).rejects.toMatchObject({ kind: "cancelled" });
    const write = expect(client.request({ method: "POST", path: "/business-unit/1/items/" }, { body: { title: "New" } })).rejects.toMatchObject({ kind: "cancelled" });
    useAuthStore.getState().selectWorkspace("2");
    await Promise.all([read, write]);
    expect(queryClient.getQueryData(["private", 1])).toBeUndefined();
    expect(useChatStore.getState().drafts).toEqual({});
    expect(useAuthStore.getState().selectedWorkspace.id).toBe("2");
  });
  test("a refresh that finishes after sign-out cannot restore session tokens", async () => {
    let resolveRefresh!: (response: Response) => void;
    let started!: () => void;
    const refreshStarted = new Promise<void>((resolve) => { started = resolve; });
    const refreshReply = new Promise<Response>((resolve) => { resolveRefresh = resolve; });
    setAuthApiFactoryForTest((options) => createAuthApi({ ...options, baseUrl: "https://api.example.test", fetch: async () => { started(); return refreshReply; } }));
    const client = createAuthenticatedApiClient({ baseUrl: "https://api.example.test", fetch: async () => json({ detail: "Expired" }, 401) });
    const pending = expect(client.request({ method: "GET", path: "/protected/" })).rejects.toMatchObject({ kind: "cancelled" });
    await refreshStarted;
    await useAuthStore.getState().signOut();
    resolveRefresh(json({ access: "must-not-return", refresh: "must-not-persist" }));
    await pending;
    expect(useAuthStore.getState()).toMatchObject({ signedIn: false, accessToken: null, refreshToken: null });
    expect(await loadPersistedAuth()).toBeNull();
  });
  test("empty business-unit response produces an empty workspace state", async () => {
    setAuthApiFactoryForTest((options) => createAuthApi({ ...options, baseUrl: "https://api.example.test", fetch: async () => json([]) }));
    expect(await useAuthStore.getState().fetchWorkspaces()).toEqual([]);
    expect(useAuthStore.getState().workspaces).toEqual([]);
    expect(useAuthStore.getState().selectedWorkspace).toEqual(EMPTY_WORKSPACE);
  });
  test("a late workspace response cannot replace a newer identity's workspace", async () => {
    let resolve!: (value: Response) => void;
    const response = new Promise<Response>((done) => { resolve = done; });
    setAuthApiFactoryForTest((options) => createAuthApi({ ...options, baseUrl: "https://api.example.test", fetch: async () => response }));
    const pending = useAuthStore.getState().fetchWorkspaces();
    await useAuthStore.getState().signOut();
    useAuthStore.setState({ email: "new@example.test", workspaces: [units[1]], selectedWorkspace: units[1] });
    resolve(json([{ id: 99, name: "Old tenant" }]));
    await pending;
    expect(useAuthStore.getState().selectedWorkspace.id).toBe("2");
    expect(useAuthStore.getState().email).toBe("new@example.test");
  });
  test("workspace demo sign-in cannot create a session without issued tokens", async () => {
    await useAuthStore.getState().signOut();
    useAuthStore.getState().signIn("client");
    expect(useAuthStore.getState().signedIn).toBe(false);
  });
});
