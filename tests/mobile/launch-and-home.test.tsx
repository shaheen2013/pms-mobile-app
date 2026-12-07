import { afterEach, beforeEach, describe, expect, jest, test } from "@jest/globals";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, render } from "@testing-library/react-native";
import { router } from "expo-router";
import type { PropsWithChildren } from "react";
import DashboardScreen from "@/app/(app)/home";
import SplashScreen from "@/app/index";
import { resolveUserProfile } from "@/lib/user-profile";
import { useAuthStore } from "@/store/use-auth-store";

jest.mock("expo-router", () => ({
  router: {
    replace: jest.fn(),
    push: jest.fn(),
  },
}));

const mockDashboard = {
  total_active_projects: 4,
  total_projects: 6,
  total_active_unit_members: 18,
  total_running_sprints: 2,
  total_sprints: 5,
  tasks: {
    in_progress: 7,
    total: 24,
    done: 12,
    closed: 0,
    overdue: 1,
    completion_rate: 50,
    not_started: 5,
    by_priority: { urgent: 2 },
  },
  time: { logged_hours: 12.5, estimated_hours: 40 },
  recent_projects: [],
};

jest.mock("@/lib/api/hooks/use-business-units", () => ({
  useBusinessUnitDashboard: () => ({
    data: mockDashboard,
    isLoading: false,
    isError: false,
    isRefetching: false,
    refetch: jest.fn(),
  }),
  useBusinessUnitProjects: () => ({
    data: [],
    isLoading: false,
    isRefetching: false,
    refetch: jest.fn(),
  }),
  useCurrentEmployee: () => ({
    data: {
      full_name: "Md Solyman Hossen",
      designation: "Senior Engineer",
      email: "solyman@mediusware.test",
    },
  }),
}));

jest.mock("@/lib/api/hooks/use-boards-blockers", () => ({
  useBoards: () => ({
    data: [],
    isLoading: false,
    isRefetching: false,
    refetch: jest.fn(),
  }),
  useBoardsOverviewStats: () => ({
    data: { open_tasks: 9, overdue_tasks: 1 },
    isRefetching: false,
    refetch: jest.fn(),
  }),
}));

jest.mock("@/features/dashboard/components/workspace-switcher", () => ({
  WorkspaceSwitcher: () => null,
}));

function Wrapper({ children }: PropsWithChildren) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

describe("SplashScreen and Home user identity", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  afterEach(async () => {
    jest.useRealTimers();
    await cleanup();
  });

  test("SplashScreen renders animated brand experience and navigates after session hydration", async () => {
    jest.useFakeTimers();
    useAuthStore.setState({
      hydrateSession: jest.fn(async () => {
        useAuthStore.setState({
          isHydrated: true,
          signedIn: true,
          hasSelectedWorkspace: true,
        });
      }),
      isHydrated: false,
      signedIn: false,
      hasSelectedWorkspace: false,
      hasSeenOnboarding: true,
    });

    const screen = await render(<SplashScreen />);
    expect(screen.getByText("Mediusware PMS")).toBeTruthy();
    expect(screen.getByText("Plan · Collaborate · Deliver")).toBeTruthy();
    expect(screen.getByText("Workspace Companion")).toBeTruthy();
    expect(screen.getByLabelText("Checking your session")).toBeTruthy();

    await act(async () => {
      jest.advanceTimersByTime(1000);
    });

    expect(router.replace).toHaveBeenCalledWith("/home");
  });

  test("Home displays user full name cleanly without time-of-day greeting", async () => {
    useAuthStore.setState({
      selectedWorkspace: { id: "1", name: "Engineering SBU", initials: "ES" },
      email: "solyman@mediusware.test",
      access: "staff",
      user: { full_name: "Md Solyman Hossen" },
    });

    const screen = await render(<DashboardScreen />, { wrapper: Wrapper });

    expect(screen.getByText("Md Solyman Hossen")).toBeTruthy();
    expect(screen.getByText("Senior Engineer · Engineering SBU")).toBeTruthy();
    expect(screen.queryByText(/Good (morning|afternoon|evening)/i)).toBeNull();
  });

  test("resolveUserProfile falls back cleanly across profile shapes", () => {
    expect(
      resolveUserProfile(
        { full_name: "Ada Lovelace", designation: "Lead" },
        "staff",
        "ada@test",
      ),
    ).toMatchObject({
      displayName: "Ada Lovelace",
      initials: "AL",
      roleLabel: "Lead",
    });

    expect(resolveUserProfile(null, "client", "")).toMatchObject({
      displayName: "Client account",
      initials: "CA",
      roleLabel: "Client access",
    });
  });
});
