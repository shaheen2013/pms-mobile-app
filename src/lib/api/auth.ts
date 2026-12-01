import { createApiClient, type ApiFetch, type ApiOperation } from "./client";
import { getApiBaseUrl } from "./config";

export type UserType = "user" | "client_user" | "onboard_client";

export const AUTH_OPERATIONS = {
  login: {
    method: "POST",
    path: "/authentication/users/login/",
    parameters: [{ name: "data", in: "body", required: true }],
    skipAuthRefresh: true,
  },
  verifyOtp: {
    method: "POST",
    path: "/authentication/users/{id}/verify-otp/",
    parameters: [
      { name: "id", in: "path", required: true },
      { name: "data", in: "body", required: true },
    ],
    skipAuthRefresh: true,
  },
  resendOtp: {
    method: "POST",
    path: "/authentication/users/resend-otp/",
    parameters: [{ name: "data", in: "body", required: true }],
    skipAuthRefresh: true,
  },
  onboardClientLogin: {
    method: "POST",
    path: "/authentication/onboard-client/login/",
    parameters: [{ name: "data", in: "body", required: true }],
    skipAuthRefresh: true,
  },
  forgotPassword: {
    method: "POST",
    path: "/authentication/users/forgot-password/",
    parameters: [{ name: "data", in: "body", required: true }],
    skipAuthRefresh: true,
  },
  verifyPasswordResetOtp: {
    method: "POST",
    path: "/authentication/users/verify-password-reset-otp/",
    parameters: [{ name: "data", in: "body", required: true }],
    skipAuthRefresh: true,
  },
  resetPassword: {
    method: "POST",
    path: "/authentication/users/reset-password/",
    parameters: [{ name: "data", in: "body", required: true }],
    skipAuthRefresh: true,
  },
  refreshToken: {
    method: "POST",
    path: "/authentication/token/refresh/",
    parameters: [{ name: "data", in: "body", required: true }],
    skipAuthRefresh: true,
  },
  me: {
    method: "GET",
    path: "/business-unit/me/",
  },
  businessUnits: {
    method: "GET",
    path: "/business-unit/",
  },
} as const satisfies Record<string, ApiOperation>;

export type LoginRequest = {
  email: string;
  password?: string;
  user_type?: string;
};

export type LoginResponse = {
  message?: string;
  user_id: number;
  user_type?: UserType;
  access?: string;
  refresh?: string;
  access_token?: string;
  refresh_token?: string;
  expires_at?: number | string;
  is_client?: boolean;
};

export type VerifyOtpResponse = {
  message?: string;
  refresh?: string;
  access?: string;
  access_token?: string;
  refresh_token?: string;
  expires_at?: number | string;
  token?: string;
  is_client?: boolean;
};

export type OnboardClientLoginResponse = {
  access_token: string;
  refresh_token: string;
  expires_at?: number | string;
  user_id?: number;
  client_id?: number;
  project_id?: number | null;
  user_type: UserType;
  email?: string;
};

export type RefreshTokenResponse = {
  access: string;
  refresh?: string;
};

export type UserProfileResponse = {
  user_type?: UserType;
  email?: string;
  name?: string;
  full_name?: string;
  user?: Record<string, unknown> | null;
  client_user?: Record<string, unknown> | null;
  onboard_client?: Record<string, unknown> | null;
  [key: string]: unknown;
};

export type BusinessUnitApiItem = {
  id: number;
  name: string;
  is_favorite?: boolean | string;
};

export type AuthApiClientOptions = {
  baseUrl?: string;
  getAccessToken?: () => string | undefined;
  refreshAccessToken?: () => Promise<string | null | undefined>;
  onUnauthorized?: () => void;
  fetch?: ApiFetch;
};

export function createAuthApi(options: AuthApiClientOptions = {}) {
  const client = createApiClient({
    baseUrl: options.baseUrl ?? getApiBaseUrl(),
    getAccessToken: options.getAccessToken,
    refreshAccessToken: options.refreshAccessToken,
    onUnauthorized: options.onUnauthorized,
    fetch: options.fetch,
  });

  return {
    async loginUser(payload: LoginRequest, signal?: AbortSignal): Promise<LoginResponse> {
      const body: LoginRequest = {
        email: payload.email.trim().toLowerCase(),
      };
      if (payload.password) body.password = payload.password;
      if (payload.user_type) body.user_type = payload.user_type;
      const res = await client.request(AUTH_OPERATIONS.login, { body, signal });
      return res as LoginResponse;
    },

    async verifyOtp(
      userId: number,
      otp: string,
      userType: UserType = "user",
      signal?: AbortSignal,
    ): Promise<VerifyOtpResponse> {
      const res = await client.request(AUTH_OPERATIONS.verifyOtp, {
        path: { id: userId },
        body: { otp, user_type: userType },
        signal,
      });
      return res as VerifyOtpResponse;
    },

    async resendOtp(email: string, signal?: AbortSignal): Promise<LoginResponse> {
      const res = await client.request(AUTH_OPERATIONS.resendOtp, {
        body: { email: email.trim().toLowerCase() },
        signal,
      });
      return res as LoginResponse;
    },

    async loginOnboardClient(
      userToken: string,
      signal?: AbortSignal,
    ): Promise<OnboardClientLoginResponse> {
      const trimmed = userToken.trim();
      const normalizedToken =
        trimmed.length <= 6 ? trimmed.toUpperCase() : trimmed;
      const res = await client.request(AUTH_OPERATIONS.onboardClientLogin, {
        body: { user_token: normalizedToken },
        signal,
      });
      return res as OnboardClientLoginResponse;
    },

    async forgotPassword(
      email: string,
      signal?: AbortSignal,
    ): Promise<{ message: string }> {
      const res = await client.request(AUTH_OPERATIONS.forgotPassword, {
        body: { email: email.trim().toLowerCase() },
        signal,
      });
      return res as { message: string };
    },

    async verifyPasswordResetOtp(
      email: string,
      otp: string,
      signal?: AbortSignal,
    ): Promise<{ message: string }> {
      const res = await client.request(AUTH_OPERATIONS.verifyPasswordResetOtp, {
        body: { email: email.trim().toLowerCase(), otp },
        signal,
      });
      return res as { message: string };
    },

    async resetPassword(
      email: string,
      newPassword: string,
      otpOrSignal?: string | AbortSignal,
      maybeSignal?: AbortSignal,
    ): Promise<{ message: string }> {
      const otp = typeof otpOrSignal === "string" ? otpOrSignal : undefined;
      const signal = typeof otpOrSignal === "string" ? maybeSignal : otpOrSignal;
      const body: Record<string, string> = {
        email: email.trim().toLowerCase(),
        new_password: newPassword,
      };
      if (otp) body.otp = otp;
      const res = await client.request(AUTH_OPERATIONS.resetPassword, {
        body,
        signal,
      });
      return res as { message: string };
    },

    async refreshAccessToken(
      refresh: string,
      signal?: AbortSignal,
    ): Promise<RefreshTokenResponse> {
      const res = await client.request(AUTH_OPERATIONS.refreshToken, {
        body: { refresh },
        signal,
      });
      return res as RefreshTokenResponse;
    },

    async getMe(signal?: AbortSignal): Promise<UserProfileResponse> {
      const res = await client.request(AUTH_OPERATIONS.me, { signal });
      return res as UserProfileResponse;
    },

    async listBusinessUnits(signal?: AbortSignal): Promise<BusinessUnitApiItem[]> {
      const res = await client.request(AUTH_OPERATIONS.businessUnits, { signal });
      if (Array.isArray(res)) return res as BusinessUnitApiItem[];
      if (
        res &&
        typeof res === "object" &&
        Array.isArray((res as { results?: unknown }).results)
      ) {
        return (res as { results: BusinessUnitApiItem[] }).results;
      }
      return [];
    },
  };
}
