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
import {
  cleanup,
  fireEvent,
  render,
  waitFor,
} from "@testing-library/react-native";
import { router } from "expo-router";
import type { PropsWithChildren } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";

import ExportCenterScreen from "@/app/export-center/index";
import WorkspaceSettingsScreen from "@/app/settings/index";
import { WorkspaceSwitcher } from "@/features/dashboard/components/workspace-switcher";
import { apiClient } from "@/lib/api/authenticated-client";
import { shareDownloadedFile } from "@/lib/files";
import { useAuthStore } from "@/store/use-auth-store";

jest.mock("expo-router", () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn() },
  useLocalSearchParams: () => ({}),
}));

jest.mock("@/lib/api/authenticated-client", () => ({
  apiClient: { request: jest.fn() },
  bindApiClientAuth: jest.fn(),
  cancelAuthenticatedRequests: jest.fn(),
}));

jest.mock("@/lib/files", () => ({
  shareDownloadedFile: jest.fn(async () => undefined),
}));

const request = jest.mocked(apiClient.request);
const shareFile = jest.mocked(shareDownloadedFile);

let client: QueryClient;

function Wrapper({ children }: PropsWithChildren) {
  return (
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 390, height: 844 },
        insets: { top: 0, left: 0, right: 0, bottom: 0 },
      }}
    >
      <QueryClientProvider client={client}>
        {children}
        <PortalHost />
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}

beforeEach(() => {
  client = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: Infinity },
      mutations: { retry: false },
    },
  });
  jest.clearAllMocks();
  useAuthStore.setState({
    workspaces: [
      { id: "1", name: "Test SBU", initials: "TS" },
      { id: "2", name: "Core Product", initials: "CP" },
    ],
    selectedWorkspace: { id: "1", name: "Test SBU", initials: "TS" },
    fetchWorkspaces: jest.fn(async () => [
      { id: "1", name: "Test SBU", initials: "TS" },
      { id: "2", name: "Core Product", initials: "CP" },
    ]),
  });
});

afterEach(async () => {
  await cleanup();
  client.clear();
});

describe("WorkspaceSwitcher modules & newly wired screens", () => {
  test("every workspace module routes to an existing screen with zero 404 routes", async () => {
    request.mockImplementation(async (op) => {
      if (op.path === "/business-unit/{unitId}/memberships/permission/") {
        return { is_active: true, is_superuser: true, role: null };
      }
      return [];
    });

    const expectedRoutes = [
      ["Billing", "/hours"],
      ["Boards", "/boards"],
      ["Products", "/projects"],
      ["Blockers", "/blockers"],
      ["Meetings", "/meetings"],
      ["Activity", "/activity"],
      ["Guidance", "/playbooks"],
      ["Credentials", "/vault"],
      ["Export Center", "/export-center"],
      ["Settings", "/settings"],
    ] as const;

    const screen = await render(<WorkspaceSwitcher memberCount={15} />, {
      wrapper: Wrapper,
    });

    for (const [label, expectedRoute] of expectedRoutes) {
      jest.mocked(router.push).mockClear();
      await fireEvent.press(screen.getByLabelText("Switch workspace"));
      await fireEvent.press(await screen.findByLabelText("Open Test SBU options"));
      const item = await screen.findByText(label);
      await fireEvent.press(item);
      expect(router.push).toHaveBeenCalledWith(expectedRoute);
    }
  });

  test("WorkspaceSwitcher hides permission-gated modules when access is denied", async () => {
    request.mockImplementation(async (op) => {
      if (op.path === "/business-unit/{unitId}/memberships/permission/") {
        return {
          is_active: true,
          is_superuser: false,
          role: { name: "Viewer", permissions: [] },
        };
      }
      return [];
    });

    const screen = await render(<WorkspaceSwitcher />, { wrapper: Wrapper });
    await fireEvent.press(screen.getByLabelText("Switch workspace"));
    await fireEvent.press(await screen.findByLabelText("Open Test SBU options"));

    await waitFor(() => {
      expect(screen.queryByText("Credentials")).toBeNull();
      expect(screen.queryByText("Activity")).toBeNull();
      expect(screen.queryByText("Meetings")).toBeNull();
      expect(screen.queryByText("Products")).toBeNull();
    });
    expect(screen.getByText("Billing")).toBeTruthy();
    expect(screen.getByText("Export Center")).toBeTruthy();
    expect(screen.getByText("Settings")).toBeTruthy();
  });

  test("ExportCenterScreen creates product export and regenerates history run", async () => {
    request.mockImplementation(async (op) => {
      if (op.path === "/business-unit/{unitId}/projects/") {
        return [{ id: 10, title: "PG - Internal", active: true }];
      }
      if (op.path === "/business-unit/{unitId}/projects/export/history/") {
        return {
          count: 1,
          next: null,
          results: [
            {
              id: 77,
              project: 10,
              project_title: "PG - Internal",
              exporter: { name: "Md Solyman Hossen" },
              export_format: "excel",
              selection: { milestone: ["name"], task: ["title"] },
              status: "completed",
              filename: "PG_Internal_Export.xlsx",
              file_size_bytes: 20480,
              duration_ms: 420,
              error_class: null,
              error_message: null,
              source_run: null,
              created_at: new Date().toISOString(),
            },
          ],
        };
      }
      if (op.path === "/business-unit/{unitId}/projects/export/") {
        return "col1,col2\n1,2";
      }
      if (
        op.path ===
        "/business-unit/{unitId}/projects/export/history/{runId}/regenerate/"
      ) {
        return "col1,col2\n3,4";
      }
      return [];
    });

    const screen = await render(<ExportCenterScreen />, { wrapper: Wrapper });
    await screen.findByText("PG - Internal");

    await fireEvent.press(screen.getByText("Export workbook"));

    await waitFor(() => {
      expect(request).toHaveBeenCalledWith(
        expect.objectContaining({
          method: "POST",
          path: "/business-unit/{unitId}/projects/export/",
        }),
        expect.objectContaining({
          path: { unitId: 1 },
          accept: "*/*",
          body: expect.objectContaining({
            project_id: 10,
            export_format: "excel",
            is_include_milestone: true,
            is_task_include: true,
          }),
        }),
      );
      expect(shareFile).toHaveBeenCalledWith(
        "col1,col2\n1,2",
        "PG_-_Internal_Export.xlsx",
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      );
    });

    await fireEvent.press(screen.getByText("History"));
    await screen.findByText(/PG_Internal_Export\.xlsx/);
    await fireEvent.press(screen.getByText("Regenerate"));

    await waitFor(() => {
      expect(request).toHaveBeenCalledWith(
        expect.objectContaining({
          method: "POST",
          path: "/business-unit/{unitId}/projects/export/history/{runId}/regenerate/",
        }),
        expect.objectContaining({
          path: { unitId: 1, runId: 77 },
        }),
      );
    });
  });

  test("WorkspaceSettingsScreen displays workspace overview and navigates to team roles", async () => {
    request.mockImplementation(async (op) => {
      if (op.path === "/business-unit/{unitId}/memberships/permission/") {
        return { is_active: true, is_superuser: true, role: { name: "SBU Head", permissions: [] } };
      }
      if (op.path === "/business-unit/{unitId}/dashboard/") {
        return {
          total_active_projects: 4,
          total_projects: 6,
          total_active_unit_members: 15,
          total_running_sprints: 3,
          total_sprints: 8,
        };
      }
      return [];
    });

    const screen = await render(<WorkspaceSettingsScreen />, {
      wrapper: Wrapper,
    });
    await screen.findByText("4 active products");
    expect(screen.getByText("15 members")).toBeTruthy();
    expect(screen.getByText("SBU Head")).toBeTruthy();

    await fireEvent.press(screen.getByText("Roles & Permissions"));
    expect(router.push).toHaveBeenCalledWith({
      pathname: "/team",
      params: { tab: "roles" },
    });

    await fireEvent.press(screen.getByText("Export Center"));
    expect(router.push).toHaveBeenCalledWith("/export-center");
  });
});
