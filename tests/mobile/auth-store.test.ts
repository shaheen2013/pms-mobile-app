import { beforeEach, describe, expect, jest, test } from "@jest/globals";

jest.mock("expo-secure-store", () => {
  const store = new Map<string, string>();
  return {
    getItemAsync: jest.fn(async (key: string) => store.get(key) ?? null),
    setItemAsync: jest.fn(async (key: string, value: string) => {
      store.set(key, value);
    }),
    deleteItemAsync: jest.fn(async (key: string) => {
      store.delete(key);
    }),
  };
});

import { createAuthApi } from "@/lib/api/auth";
import { ApiError } from "@/lib/api/client";
import { clearPersistedAuth, savePersistedAuth } from "@/lib/storage/auth-storage";
import {
  setAuthApiFactoryForTest,
  useAuthStore,
} from "@/store/use-auth-store";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

describe("auth API + Zustand store", () => {
  beforeEach(async () => {
    await clearPersistedAuth();
    await useAuthStore.getState().signOut();
    useAuthStore.setState({ isHydrated: false, hasSeenOnboarding: false });
  });

  test("email login -> OTP verify -> fetches profile and workspaces", async () => {
    const fetchMock = jest.fn(async (url: string, init?: RequestInit) => {
      if (url.endsWith("/authentication/users/login/")) {
        expect(JSON.parse(String(init?.body))).toEqual({
          email: "md.solyman@mediusware.com",
          password: "secret-password",
        });
        return jsonResponse({ message: "OTP sent successfully", user_id: 123 });
      }
      if (url.endsWith("/authentication/users/123/verify-otp/")) {
        expect(JSON.parse(String(init?.body))).toEqual({
          otp: "583927",
          user_type: "user",
        });
        return jsonResponse({
          message: "OTP verified successfully",
          access: "access-jwt-token",
          refresh: "refresh-jwt-token",
          expires_at: 1735689600,
          token: "MTIz",
          is_client: false,
        });
      }
      if (url.endsWith("/business-unit/me/")) {
        expect((init?.headers as Record<string, string>).Authorization).toBe(
          "Bearer access-jwt-token",
        );
        return jsonResponse({
          user_type: "user",
          email: "md.solyman@mediusware.com",
          full_name: "Md Solyman",
        });
      }
      if (url.endsWith("/business-unit/")) {
        return jsonResponse([
          { id: 1, name: "Mediusware", is_favorite: true },
          { id: 2, name: "Test SBU", is_favorite: false },
          { id: 3, name: "Client Projects", is_favorite: false },
        ]);
      }
      throw new Error(`Unexpected URL: ${url}`);
    });

    setAuthApiFactoryForTest((opts) =>
      createAuthApi({
        ...opts,
        baseUrl: "https://api.example.test",
        fetch: fetchMock,
      }),
    );

    const loginOk = await useAuthStore
      .getState()
      .loginWithEmail("  MD.SOLYMAN@MEDIUSWARE.COM  ", "secret-password");
    expect(loginOk).toBe(true);
    expect(useAuthStore.getState().pendingUserId).toBe(123);

    const verifyOk = await useAuthStore.getState().verifyEmailOtp("583927");
    expect(verifyOk).toBe(true);

    const state = useAuthStore.getState();
    expect(state.signedIn).toBe(true);
    expect(state.accessToken).toBe("access-jwt-token");
    expect(state.refreshToken).toBe("refresh-jwt-token");
    expect(state.workspaces).toHaveLength(3);
    expect(state.workspaces[0]).toMatchObject({
      id: "1",
      name: "Mediusware",
      initials: "M",
    });

    state.selectWorkspace("2");
    expect(useAuthStore.getState().selectedWorkspace.name).toBe("Test SBU");
  });

  test("client access code login signs in without OTP", async () => {
    const fetchMock = jest.fn(async (url: string, init?: RequestInit) => {
      if (url.endsWith("/authentication/onboard-client/login/")) {
        expect(JSON.parse(String(init?.body))).toEqual({
          user_token: "AB23CD",
        });
        return jsonResponse({
          access_token: "client-access-jwt",
          refresh_token: "client-refresh-jwt",
          user_id: 12,
          client_id: 10,
          project_id: 5,
          user_type: "onboard_client",
          email: "client@mediusware.com",
        });
      }
      if (url.endsWith("/business-unit/me/")) {
        return jsonResponse({ user_type: "onboard_client" });
      }
      if (url.endsWith("/business-unit/")) {
        return jsonResponse([{ id: 3, name: "Client Projects" }]);
      }
      throw new Error(`Unexpected URL: ${url}`);
    });

    setAuthApiFactoryForTest((opts) =>
      createAuthApi({
        ...opts,
        baseUrl: "https://api.example.test",
        fetch: fetchMock,
      }),
    );

    const ok = await useAuthStore.getState().loginWithClientCode("ab23cd");
    expect(ok).toBe(true);
    expect(useAuthStore.getState()).toMatchObject({
      signedIn: true,
      access: "client",
      userType: "onboard_client",
      email: "client@mediusware.com",
      accessToken: "client-access-jwt",
    });
  });

  test("invalid OTP surfaces backend error and keeps user signed out", async () => {
    const fetchMock = jest.fn(async (url: string) => {
      if (url.endsWith("/authentication/users/login/")) {
        return jsonResponse({ message: "OTP sent", user_id: 55 });
      }
      if (url.endsWith("/authentication/users/55/verify-otp/")) {
        return jsonResponse({ error: "Invalid OTP" }, 400);
      }
      throw new Error(`Unexpected URL: ${url}`);
    });

    setAuthApiFactoryForTest((opts) =>
      createAuthApi({
        ...opts,
        baseUrl: "https://api.example.test",
        fetch: fetchMock,
      }),
    );

    await useAuthStore.getState().loginWithEmail("user@mediusware.com");
    const ok = await useAuthStore.getState().verifyEmailOtp("000000");

    expect(ok).toBe(false);
    expect(useAuthStore.getState().signedIn).toBe(false);
    expect(useAuthStore.getState().error).toBe("Invalid OTP");
  });

  test("forgot password OTP verify and reset password call expected endpoints", async () => {
    const fetchMock = jest.fn(async (url: string, init?: RequestInit) => {
      if (url.endsWith("/authentication/users/forgot-password/")) {
        return jsonResponse({
          message: "OTP sent successfully for password reset",
        });
      }
      if (url.endsWith("/authentication/users/verify-password-reset-otp/")) {
        expect(JSON.parse(String(init?.body))).toEqual({
          email: "md.solyman@mediusware.com",
          otp: "583927",
        });
        return jsonResponse({
          message: "OTP verified successfully for password reset",
        });
      }
      if (url.endsWith("/authentication/users/reset-password/")) {
        expect(JSON.parse(String(init?.body))).toEqual({
          email: "md.solyman@mediusware.com",
          new_password: "NewSecurePassword123",
        });
        return jsonResponse({ message: "Password reset successfully" });
      }
      if (url.endsWith("/authentication/users/resend-otp/")) {
        return jsonResponse({ message: "OTP resent successfully", user_id: 88 });
      }
      throw new Error(`Unexpected URL: ${url}`);
    });

    setAuthApiFactoryForTest((opts) =>
      createAuthApi({
        ...opts,
        baseUrl: "https://api.example.test",
        fetch: fetchMock,
      }),
    );

    const resetOk = await useAuthStore
      .getState()
      .requestPasswordReset("md.solyman@mediusware.com");
    expect(resetOk).toBe(true);

    const verifyResetOk = await useAuthStore
      .getState()
      .verifyPasswordResetOtp("md.solyman@mediusware.com", "583927");
    expect(verifyResetOk).toBe(true);

    const confirmResetOk = await useAuthStore
      .getState()
      .confirmPasswordReset("md.solyman@mediusware.com", "NewSecurePassword123");
    expect(confirmResetOk).toBe(true);

    const resendOk = await useAuthStore.getState().resendEmailOtp();
    expect(resendOk).toBe(true);
    expect(useAuthStore.getState().pendingUserId).toBe(88);
  });

  test("hydrateSession refreshes expired access token using refresh token", async () => {
    await savePersistedAuth({
      accessToken: "expired-token",
      refreshToken: "valid-refresh-token",
      expiresAt: null,
      userType: "user",
      email: "md.solyman@mediusware.com",
      selectedWorkspaceId: "2",
      hasSeenOnboarding: true,
    });

    let meCalls = 0;
    const fetchMock = jest.fn(async (url: string) => {
      if (url.endsWith("/business-unit/me/")) {
        meCalls += 1;
        if (meCalls === 1) {
          return jsonResponse({ detail: "Token expired" }, 401);
        }
        return jsonResponse({
          user_type: "user",
          email: "md.solyman@mediusware.com",
        });
      }
      if (url.endsWith("/authentication/token/refresh/")) {
        return jsonResponse({ access: "fresh-access-token" }, 201);
      }
      if (url.endsWith("/business-unit/")) {
        return jsonResponse([
          { id: 1, name: "Mediusware" },
          { id: 2, name: "Test SBU" },
        ]);
      }
      throw new Error(`Unexpected URL: ${url}`);
    });

    setAuthApiFactoryForTest((opts) =>
      createAuthApi({
        ...opts,
        baseUrl: "https://api.example.test",
        fetch: fetchMock,
      }),
    );

    await useAuthStore.getState().hydrateSession();
    const state = useAuthStore.getState();
    expect(state.isHydrated).toBe(true);
    expect(state.signedIn).toBe(true);
    expect(state.accessToken).toBe("fresh-access-token");
    expect(state.selectedWorkspace.id).toBe("2");
    expect(ApiError).toBeDefined();
  });
});
