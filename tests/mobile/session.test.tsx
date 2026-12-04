import { act, renderHook } from "@testing-library/react-native";
import { beforeEach, expect, test } from "@jest/globals";
import {
  WorkspaceProvider,
  useSession,
  useWork,
} from "@/features/workspace/provider";
import { WORKSPACES } from "@/features/workspace/data";
import { EMPTY_WORKSPACE, useAuthStore } from "@/store/use-auth-store";
beforeEach(() => {
  useAuthStore.setState({
    accessToken: "session-test-token",
    workspaces: [...WORKSPACES],
    selectedWorkspace: WORKSPACES[0],
  });
});

test("sign-out removes identity, workspace selection and created tasks", async () => {
  const { result } = await renderHook(
    () => ({ ...useSession(), ...useWork() }),
    { wrapper: WorkspaceProvider },
  );
  const initial = result.current.tasks;
  await act(() => {
    result.current.setEmail("  PERSON@EXAMPLE.COM  ");
    result.current.signIn("client");
    result.current.selectWorkspace(WORKSPACES[1].id);
    result.current.addTask("  Private session task  ");
  });
  expect(result.current.session).toMatchObject({
    email: "person@example.com",
    signedIn: true,
    access: "client",
    workspace: WORKSPACES[1],
  });
  expect(result.current.tasks[0].title).toBe("Private session task");
  await act(() => result.current.signOut());
  expect(result.current.session).toMatchObject({
    email: "",
    signedIn: false,
    access: "staff",
    workspace: EMPTY_WORKSPACE,
  });
  expect(result.current.tasks).toEqual(initial);
});

test("batched task updates retain both changes and never mutate earlier state", async () => {
  const { result } = await renderHook(useWork, { wrapper: WorkspaceProvider });
  const initial = result.current.tasks;
  const id = initial[0].id;
  const completed = initial[0].completed;
  await act(() => {
    result.current.addTask("First concurrent edit");
    result.current.addTask("Second concurrent edit");
    result.current.toggleTask(id);
  });
  expect(result.current.tasks).toHaveLength(initial.length + 2);
  expect(new Set(result.current.tasks.map((t) => t.id)).size).toBe(
    initial.length + 2,
  );
  expect(result.current.tasks.find((t) => t.id === id)?.completed).toBe(
    !completed,
  );
  expect(initial[0].completed).toBe(completed);
});

test("empty tasks and unknown workspace IDs preserve valid state", async () => {
  const { result } = await renderHook(
    () => ({ ...useWork(), ...useSession() }),
    { wrapper: WorkspaceProvider },
  );
  const initialTasks = result.current.tasks;
  const initialWorkspace = result.current.session.workspace;
  await act(() => {
    result.current.addTask(" \n\t ");
    result.current.selectWorkspace("../another-tenant");
  });
  expect(result.current.tasks).toBe(initialTasks);
  expect(result.current.session.workspace).toBe(initialWorkspace);
});
