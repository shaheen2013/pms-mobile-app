import { afterEach, beforeEach, describe, expect, jest, test } from "@jest/globals";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { Text } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import {
  AppErrorBoundary,
  RuntimeErrorBoundary,
} from "@/components/layout/app-error-boundary";
import {
  addBreadcrumb,
  captureException,
  clearCrashReports,
  clearCrashUser,
  getRecentCrashReports,
  registerCrashReporterAdapter,
  sanitizeCrashText,
  setCrashUser,
  type CrashReport,
} from "@/lib/monitoring/crash-reporter";
import { useAuthStore } from "@/store/use-auth-store";

const mockReplace = jest.fn();

jest.mock("expo-router", () => ({
  router: {
    replace: (...args: unknown[]) => mockReplace(...args),
  },
}));

const SAFE_AREA_METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 44, bottom: 34, left: 0, right: 0 },
};

function Boom({ shouldThrow }: { shouldThrow: boolean }) {
  if (shouldThrow) {
    throw new Error("Render crash with Bearer secretToken123");
  }
  return <Text>Recovered screen</Text>;
}

beforeEach(() => {
  clearCrashReports();
  clearCrashUser();
  registerCrashReporterAdapter(null);
  mockReplace.mockReset();
  useAuthStore.setState({ signedIn: false });
});

afterEach(() => {
  registerCrashReporterAdapter(null);
  jest.restoreAllMocks();
});

describe("crash-reporter sanitization & adapter", () => {
  test("redacts JWTs, Bearer tokens, URL query secrets, and emails", () => {
    const raw =
      "Failed for alice@example.com with Bearer abc.def_123 and wss://hr.mediusware.xyz/ws/?token=supersecret&x=1 eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.sigval";
    const cleaned = sanitizeCrashText(raw);
    expect(cleaned).not.toContain("alice@example.com");
    expect(cleaned).not.toContain("abc.def_123");
    expect(cleaned).not.toContain("supersecret");
    expect(cleaned).not.toContain("eyJhbGciOiJIUzI1NiJ9");
    expect(cleaned).toContain("[redacted-email]");
    expect(cleaned).toContain("Bearer [redacted]");
    expect(cleaned).toContain("token=[redacted]");
    expect(cleaned).toContain("[redacted-jwt]");
  });

  test("forwards sanitized report, non-PII user, and breadcrumbs to adapter", () => {
    const received: CrashReport[] = [];
    registerCrashReporterAdapter({
      captureException: (report) => received.push(report),
    });

    setCrashUser({ id: "42", workspaceId: "7", access: "staff" });
    addBreadcrumb("navigation", "Opened /vault?token=xyz");
    captureException(new Error("Boom for bob@example.com"), {
      source: "unit_test",
      context: { password: "secret", okField: "safe" },
    });

    expect(received).toHaveLength(1);
    expect(received[0]?.message).toBe("Boom for [redacted-email]");
    expect(received[0]?.user).toEqual({
      id: "42",
      workspaceId: "7",
      access: "staff",
    });
    expect(received[0]?.breadcrumbs[0]?.message).toContain("token=[redacted]");
    expect(received[0]?.context).toEqual({
      password: "[redacted]",
      okField: "safe",
    });
  });

  test("caps stored crash reports ring buffer at 20 entries", () => {
    for (let i = 0; i < 25; i += 1) {
      captureException(new Error(`err-${i}`));
    }
    const stored = getRecentCrashReports();
    expect(stored).toHaveLength(20);
    expect(stored[0]?.message).toBe("err-5");
    expect(stored[19]?.message).toBe("err-24");
  });
});

describe("AppErrorBoundary & RuntimeErrorBoundary", () => {
  test("renders recovery UI, reports once, retries, and routes safely", async () => {
    const retry = jest.fn(async () => undefined);
    const error = new Error("Exploded with token=topsecret");

    await render(
      <SafeAreaProvider initialMetrics={SAFE_AREA_METRICS}>
        <AppErrorBoundary error={error} retry={retry} />
      </SafeAreaProvider>,
    );

    expect(screen.getByText("Something went wrong")).toBeTruthy();
    expect(getRecentCrashReports()).toHaveLength(1);
    expect(getRecentCrashReports()[0]?.message).toBe(
      "Exploded with token=[redacted]",
    );

    await fireEvent.press(screen.getByRole("button", { name: "Try again" }));
    expect(retry).toHaveBeenCalledTimes(1);

    await fireEvent.press(
      screen.getByRole("button", { name: "Back to Sign In" }),
    );
    expect(mockReplace).toHaveBeenCalledWith("/sign-in");
  });

  test("RuntimeErrorBoundary catches render crash and recovers on retry", async () => {
    jest.spyOn(console, "error").mockImplementation(() => undefined);
    const { rerender } = await render(
      <SafeAreaProvider initialMetrics={SAFE_AREA_METRICS}>
        <RuntimeErrorBoundary>
          <Boom shouldThrow />
        </RuntimeErrorBoundary>
      </SafeAreaProvider>,
    );

    expect(screen.getByText("Something went wrong")).toBeTruthy();
    const reports = getRecentCrashReports();
    expect(reports).toHaveLength(1);
    expect(reports[0]?.source).toBe("root_runtime_boundary");
    expect(reports[0]?.level).toBe("fatal");
    expect(reports[0]?.message).not.toContain("secretToken123");

    await rerender(
      <SafeAreaProvider initialMetrics={SAFE_AREA_METRICS}>
        <RuntimeErrorBoundary>
          <Boom shouldThrow={false} />
        </RuntimeErrorBoundary>
      </SafeAreaProvider>,
    );

    await fireEvent.press(screen.getByRole("button", { name: "Try again" }));
    expect(screen.getByText("Recovered screen")).toBeTruthy();
  });
});
