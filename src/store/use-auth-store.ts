import { create } from "zustand";

import { WORKSPACES, type Workspace } from "@/features/workspace/data";
import {
  createAuthApi,
  type BusinessUnitApiItem,
  type UserProfileResponse,
  type UserType,
} from "@/lib/api/auth";
import { ApiError } from "@/lib/api/client";
import { getApiErrorMessage } from "@/lib/api/config";
import {
  clearPersistedAuth,
  loadPersistedAuth,
  savePersistedAuth,
} from "@/lib/storage/auth-storage";
import { useWorkStore } from "./use-work-store";

export type AuthAccess = "staff" | "client";

export type AuthState = {
  accessToken: string | null;
  refreshToken: string | null;
  expiresAt: number | null;
  userType: UserType;
  access: AuthAccess;
  pendingUserId: number | null;
  email: string;
  user: UserProfileResponse | null;
  workspaces: Workspace[];
  selectedWorkspace: Workspace;
  hasSelectedWorkspace: boolean;
  signedIn: boolean;
  hasSeenOnboarding: boolean;
  isHydrated: boolean;
  isLoading: boolean;
  error: string | null;

  hydrateSession: () => Promise<void>;
  markOnboardingSeen: () => void;
  setEmail: (email: string) => void;
  clearError: () => void;
  loginWithEmail: (email: string, password?: string) => Promise<boolean>;
  verifyEmailOtp: (otp: string) => Promise<boolean>;
  resendEmailOtp: () => Promise<boolean>;
  loginWithClientCode: (code: string) => Promise<boolean>;
  requestPasswordReset: (email: string) => Promise<boolean>;
  verifyPasswordResetOtp: (email: string, otp: string) => Promise<boolean>;
  confirmPasswordReset: (email: string, newPassword: string) => Promise<boolean>;
  fetchWorkspaces: () => Promise<Workspace[]>;
  selectWorkspace: (id: string) => void;
  signIn: (access?: AuthAccess) => void;
  signOut: () => Promise<void>;
};

let activeAbortController: AbortController | null = null;
let authApiFactory = createAuthApi;

export function setAuthApiFactoryForTest(factory: typeof createAuthApi) {
  authApiFactory = factory;
}

function getClient() {
  return authApiFactory({
    getAccessToken: () => useAuthStore.getState().accessToken ?? undefined,
  });
}

function beginRequest(): AbortSignal {
  activeAbortController?.abort();
  activeAbortController = new AbortController();
  return activeAbortController.signal;
}

function mapBusinessUnits(items: BusinessUnitApiItem[]): Workspace[] {
  const tones: Workspace["tone"][] = ["blue", "green", "warning"];
  return items.map((item, idx) => {
    const trimmed = item.name.trim();
    return {
      id: String(item.id),
      name: trimmed,
      initials: (trimmed[0] ?? "W").toUpperCase(),
      lastUsed: Boolean(item.is_favorite && item.is_favorite !== "false") || idx === 0,
      tone: tones[idx % tones.length],
    };
  });
}

function persistFromState(state: AuthState) {
  void savePersistedAuth({
    accessToken: state.accessToken,
    refreshToken: state.refreshToken,
    expiresAt: state.expiresAt,
    userType: state.userType,
    email: state.email,
    selectedWorkspaceId: state.hasSelectedWorkspace ? state.selectedWorkspace.id : null,
    hasSeenOnboarding: state.hasSeenOnboarding,
  });
}

const INITIAL_DATA = {
  accessToken: null as string | null,
  refreshToken: null as string | null,
  expiresAt: null as number | null,
  userType: "user" as UserType,
  access: "staff" as AuthAccess,
  pendingUserId: null as number | null,
  email: "",
  user: null as UserProfileResponse | null,
  workspaces: [...WORKSPACES],
  selectedWorkspace: WORKSPACES[0],
  hasSelectedWorkspace: false,
  signedIn: false,
  hasSeenOnboarding: false,
  isHydrated: false,
  isLoading: false,
  error: null as string | null,
};

export const useAuthStore = create<AuthState>((set, get) => ({
  ...INITIAL_DATA,

  hydrateSession: async () => {
    if (get().isHydrated) return;
    const saved = await loadPersistedAuth();
    if (!saved) {
      set({ isHydrated: true });
      return;
    }

    const access: AuthAccess =
      saved.userType === "client_user" || saved.userType === "onboard_client"
        ? "client"
        : "staff";

    set({
      accessToken: saved.accessToken,
      refreshToken: saved.refreshToken,
      expiresAt: saved.expiresAt,
      userType: saved.userType,
      access,
      email: saved.email,
      hasSeenOnboarding: saved.hasSeenOnboarding,
      hasSelectedWorkspace: Boolean(saved.selectedWorkspaceId),
    });

    if (!saved.accessToken) {
      set({ isHydrated: true, signedIn: false });
      return;
    }

    const signal = beginRequest();
    const api = getClient();
    try {
      const profile = await api.getMe(signal);
      if (signal.aborted) return;
      const units = await get().fetchWorkspaces();
      const matched = saved.selectedWorkspaceId
        ? units.find((w) => w.id === saved.selectedWorkspaceId) ?? units[0]
        : units[0];
      set({
        user: profile,
        email: profile.email ?? saved.email,
        selectedWorkspace: matched ?? WORKSPACES[0],
        signedIn: true,
        isHydrated: true,
      });
    } catch (error) {
      if (
        error instanceof ApiError &&
        error.status === 401 &&
        saved.refreshToken
      ) {
        try {
          const refreshed = await api.refreshAccessToken(saved.refreshToken, signal);
          if (signal.aborted) return;
          set({
            accessToken: refreshed.access,
            refreshToken: refreshed.refresh ?? saved.refreshToken,
          });
          const profile = await getClient().getMe(signal);
          const units = await get().fetchWorkspaces();
          const matched = saved.selectedWorkspaceId
            ? units.find((w) => w.id === saved.selectedWorkspaceId) ?? units[0]
            : units[0];
          set({
            user: profile,
            email: profile.email ?? saved.email,
            selectedWorkspace: matched ?? WORKSPACES[0],
            signedIn: true,
            isHydrated: true,
          });
          persistFromState(get());
          return;
        } catch {
          // Refresh failed; clear tokens below.
        }
      }

      if (error instanceof ApiError && error.kind === "network") {
        // Offline with cached token: keep session usable with cached workspace.
        const matched = saved.selectedWorkspaceId
          ? get().workspaces.find((w) => w.id === saved.selectedWorkspaceId) ?? WORKSPACES[0]
          : WORKSPACES[0];
        set({
          selectedWorkspace: matched,
          signedIn: true,
          isHydrated: true,
        });
        return;
      }

      await clearPersistedAuth();
      set({
        ...INITIAL_DATA,
        hasSeenOnboarding: saved.hasSeenOnboarding,
        isHydrated: true,
      });
    }
  },

  markOnboardingSeen: () => {
    set({ hasSeenOnboarding: true });
    persistFromState(get());
  },

  setEmail: (email) => {
    set({ email: email.trim().toLowerCase() });
  },

  clearError: () => set({ error: null }),

  loginWithEmail: async (email, password) => {
    const normalized = email.trim().toLowerCase();
    const signal = beginRequest();
    set({ isLoading: true, error: null, email: normalized });
    try {
      const res = await getClient().loginUser(
        { email: normalized, password: password || undefined },
        signal,
      );
      if (signal.aborted) return false;
      set({
        pendingUserId: res.user_id,
        email: normalized,
        userType: "user",
        access: "staff",
        isLoading: false,
      });
      return true;
    } catch (error) {
      if (error instanceof ApiError && error.kind === "cancelled") return false;
      set({
        isLoading: false,
        error: getApiErrorMessage(error, "Unable to sign in. Please check your credentials."),
      });
      return false;
    }
  },

  verifyEmailOtp: async (otp) => {
    const userId = get().pendingUserId;
    if (!userId) {
      set({ error: "Verification session expired. Please sign in again." });
      return false;
    }
    const signal = beginRequest();
    set({ isLoading: true, error: null });
    try {
      const res = await getClient().verifyOtp(userId, otp, get().userType, signal);
      if (signal.aborted) return false;
      const resolvedUserType: UserType = res.is_client ? "client_user" : "user";
      const access: AuthAccess = res.is_client ? "client" : "staff";
      set({
        accessToken: res.access,
        refreshToken: res.refresh,
        expiresAt: res.expires_at ?? null,
        userType: resolvedUserType,
        access,
        signedIn: true,
        pendingUserId: null,
      });
      try {
        const profile = await getClient().getMe(signal);
        if (!signal.aborted) {
          set({ user: profile, email: profile.email ?? get().email });
        }
      } catch {
        // Profile fetch is non-fatal after token issuance.
      }
      await get().fetchWorkspaces();
      persistFromState(get());
      set({ isLoading: false });
      return true;
    } catch (error) {
      if (error instanceof ApiError && error.kind === "cancelled") return false;
      set({
        isLoading: false,
        error: getApiErrorMessage(error, "Invalid or expired verification code."),
      });
      return false;
    }
  },

  resendEmailOtp: async () => {
    const email = get().email;
    if (!email) {
      set({ error: "Email address is missing. Please sign in again." });
      return false;
    }
    const signal = beginRequest();
    set({ isLoading: true, error: null });
    try {
      const res = await getClient().resendOtp(email, signal);
      if (signal.aborted) return false;
      set({ pendingUserId: res.user_id, isLoading: false });
      return true;
    } catch (error) {
      if (error instanceof ApiError && error.kind === "cancelled") return false;
      set({
        isLoading: false,
        error: getApiErrorMessage(error, "Unable to resend verification code."),
      });
      return false;
    }
  },

  loginWithClientCode: async (code) => {
    const signal = beginRequest();
    set({ isLoading: true, error: null });
    try {
      const res = await getClient().loginOnboardClient(code, signal);
      if (signal.aborted) return false;
      set({
        accessToken: res.access_token,
        refreshToken: res.refresh_token,
        userType: res.user_type,
        access: "client",
        email: res.email ?? get().email,
        signedIn: true,
      });
      try {
        const profile = await getClient().getMe(signal);
        if (!signal.aborted) {
          set({ user: profile });
        }
      } catch {
        // Profile fetch is non-fatal.
      }
      await get().fetchWorkspaces();
      persistFromState(get());
      set({ isLoading: false });
      return true;
    } catch (error) {
      if (error instanceof ApiError && error.kind === "cancelled") return false;
      set({
        isLoading: false,
        error: getApiErrorMessage(error, "Invalid client access code."),
      });
      return false;
    }
  },

  requestPasswordReset: async (email) => {
    const normalized = email.trim().toLowerCase();
    const signal = beginRequest();
    set({ isLoading: true, error: null, email: normalized });
    try {
      await getClient().forgotPassword(normalized, signal);
      if (signal.aborted) return false;
      set({ isLoading: false });
      return true;
    } catch (error) {
      if (error instanceof ApiError && error.kind === "cancelled") return false;
      set({
        isLoading: false,
        error: getApiErrorMessage(error, "Unable to send password reset email."),
      });
      return false;
    }
  },

  verifyPasswordResetOtp: async (email, otp) => {
    const signal = beginRequest();
    set({ isLoading: true, error: null });
    try {
      await getClient().verifyPasswordResetOtp(email, otp, signal);
      if (signal.aborted) return false;
      set({ isLoading: false });
      return true;
    } catch (error) {
      if (error instanceof ApiError && error.kind === "cancelled") return false;
      set({
        isLoading: false,
        error: getApiErrorMessage(error, "Invalid or expired reset code."),
      });
      return false;
    }
  },

  confirmPasswordReset: async (email, newPassword) => {
    const signal = beginRequest();
    set({ isLoading: true, error: null });
    try {
      await getClient().resetPassword(email, newPassword, signal);
      if (signal.aborted) return false;
      set({ isLoading: false });
      return true;
    } catch (error) {
      if (error instanceof ApiError && error.kind === "cancelled") return false;
      set({
        isLoading: false,
        error: getApiErrorMessage(error, "Unable to reset password."),
      });
      return false;
    }
  },

  fetchWorkspaces: async () => {
    try {
      const items = await getClient().listBusinessUnits();
      if (items.length > 0) {
        const mapped = mapBusinessUnits(items);
        set((state) => ({
          workspaces: mapped,
          selectedWorkspace:
            mapped.find((w) => w.id === state.selectedWorkspace.id) ?? mapped[0],
        }));
        return mapped;
      }
    } catch {
      // Keep existing/default workspaces if endpoint is unavailable.
    }
    return get().workspaces;
  },

  selectWorkspace: (id) => {
    const workspace = get().workspaces.find((item) => item.id === id);
    if (!workspace) return;
    set({ selectedWorkspace: workspace, hasSelectedWorkspace: true });
    persistFromState(get());
  },

  signIn: (access = "staff") => {
    set({
      access,
      userType: access === "client" ? "client_user" : "user",
      signedIn: true,
    });
  },

  signOut: async () => {
    activeAbortController?.abort();
    activeAbortController = null;
    const hasSeenOnboarding = get().hasSeenOnboarding;
    await clearPersistedAuth();
    useWorkStore.getState().resetTasks();
    set({
      ...INITIAL_DATA,
      hasSeenOnboarding,
      isHydrated: true,
    });
  },
}));
