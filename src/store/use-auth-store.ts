import { create } from "zustand";

import { type Workspace } from "@/features/workspace/data";
import {
  createAuthApi,
  type BusinessUnitApiItem,
  type UserProfileResponse,
  type UserType,
} from "@/lib/api/auth";
import { ApiError } from "@/lib/api/client";
import {
  bindApiClientAuth,
  cancelAuthenticatedRequests,
} from "@/lib/api/authenticated-client";
import { getApiErrorMessage } from "@/lib/api/config";
import { queryClient } from "@/lib/api/query-client";
import {
  clearPersistedAuth,
  loadPersistedAuth,
  savePersistedAuth,
} from "@/lib/storage/auth-storage";
import { useChatStore } from "./use-chat-store";
import { useWorkStore } from "./use-work-store";

export type AuthAccess = "staff" | "client";

export type AuthState = {
  accessToken: string | null;
  refreshToken: string | null;
  expiresAt: number | null;
  userType: UserType;
  access: AuthAccess;
  pendingUserId: number | null;
  pendingResetOtp: string | null;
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
  fieldErrors: Record<string, string[]> | null;

  hydrateSession: () => Promise<void>;
  checkSessionExpiry: () => Promise<boolean>;
  markOnboardingSeen: () => void;
  setEmail: (email: string) => void;
  clearError: () => void;
  loginWithEmail: (
    email: string,
    password?: string,
    userType?: string,
  ) => Promise<boolean>;
  verifyEmailOtp: (otp: string) => Promise<boolean>;
  resendEmailOtp: () => Promise<boolean>;
  loginWithClientCode: (code: string) => Promise<boolean>;
  requestPasswordReset: (email: string) => Promise<boolean>;
  verifyPasswordResetOtp: (email: string, otp: string) => Promise<boolean>;
  confirmPasswordReset: (
    email: string,
    newPassword: string,
    otp?: string,
  ) => Promise<boolean>;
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

export function parseExpiresAt(raw?: number | string | null): number | null {
  if (raw === undefined || raw === null || raw === "") return null;
  if (typeof raw === "number") {
    if (!Number.isFinite(raw)) return null;
    // Normalize Unix seconds to epoch milliseconds.
    return raw < 1e12 ? raw * 1000 : raw;
  }
  const parsed = Date.parse(raw);
  return Number.isNaN(parsed) ? null : parsed;
}

let authRevision = 0;

let inFlightStoreRefresh: Promise<string | null> | null = null;

export async function refreshSessionToken(): Promise<string | null> {
  if (inFlightStoreRefresh) return inFlightStoreRefresh;
  const revision = authRevision;
  const refresh = useAuthStore.getState().refreshToken;
  if (!refresh) return null;

  const flight: Promise<string | null> = authApiFactory({
    getAccessToken: () => useAuthStore.getState().accessToken ?? undefined,
  })
    .refreshAccessToken(refresh)
    .then((refreshed) => {
      if (
        revision !== authRevision ||
        useAuthStore.getState().refreshToken !== refresh
      )
        return null;
      const nextRefresh = refreshed.refresh ?? refresh;
      useAuthStore.setState({
        accessToken: refreshed.access,
        refreshToken: nextRefresh,
      });
      persistFromState(useAuthStore.getState());
      return refreshed.access;
    })
    .finally(() => {
      if (inFlightStoreRefresh === flight) inFlightStoreRefresh = null;
    });
  inFlightStoreRefresh = flight;
  return flight;
}

bindApiClientAuth({
  getAccessToken: () => useAuthStore.getState().accessToken ?? undefined,
  refreshAccessToken: refreshSessionToken,
  onUnauthorized: () => {
    void useAuthStore.getState().signOut();
  },
});

function getClient() {
  return authApiFactory({
    getAccessToken: () => useAuthStore.getState().accessToken ?? undefined,
    refreshAccessToken: refreshSessionToken,
    onUnauthorized: () => {
      void useAuthStore.getState().signOut();
    },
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
      lastUsed:
        Boolean(item.is_favorite && item.is_favorite !== "false") || idx === 0,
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
    selectedWorkspaceId: state.hasSelectedWorkspace
      ? state.selectedWorkspace.id
      : null,
    hasSeenOnboarding: state.hasSeenOnboarding,
  });
}

export const EMPTY_WORKSPACE: Workspace = {
  id: "",
  name: "No workspace",
  initials: "",
  tone: "blue",
};

const INITIAL_DATA = {
  accessToken: null as string | null,
  refreshToken: null as string | null,
  expiresAt: null as number | null,
  userType: "user" as UserType,
  access: "staff" as AuthAccess,
  pendingUserId: null as number | null,
  pendingResetOtp: null as string | null,
  email: "",
  user: null as UserProfileResponse | null,
  workspaces: [] as Workspace[],
  selectedWorkspace: EMPTY_WORKSPACE,
  hasSelectedWorkspace: false,
  signedIn: false,
  hasSeenOnboarding: false,
  isHydrated: false,
  isLoading: false,
  error: null as string | null,
  fieldErrors: null as Record<string, string[]> | null,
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

    const normalizedExpiresAt = parseExpiresAt(saved.expiresAt);
    if (normalizedExpiresAt && Date.now() >= normalizedExpiresAt) {
      await clearPersistedAuth();
      set({
        ...INITIAL_DATA,
        hasSeenOnboarding: saved.hasSeenOnboarding,
        isHydrated: true,
      });
      return;
    }

    const access: AuthAccess =
      saved.userType === "client_user" || saved.userType === "onboard_client"
        ? "client"
        : "staff";

    set({
      accessToken: saved.accessToken,
      refreshToken: saved.refreshToken,
      expiresAt: normalizedExpiresAt,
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
        ? (units.find((w) => w.id === saved.selectedWorkspaceId) ?? units[0])
        : units[0];
      set({
        user: profile,
        email: profile.email ?? saved.email,
        selectedWorkspace: matched ?? EMPTY_WORKSPACE,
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
          const refreshed = await api.refreshAccessToken(
            saved.refreshToken,
            signal,
          );
          if (signal.aborted) return;
          set({
            accessToken: refreshed.access,
            refreshToken: refreshed.refresh ?? saved.refreshToken,
          });
          const profile = await getClient().getMe(signal);
          const units = await get().fetchWorkspaces();
          const matched = saved.selectedWorkspaceId
            ? (units.find((w) => w.id === saved.selectedWorkspaceId) ??
              units[0])
            : units[0];
          set({
            user: profile,
            email: profile.email ?? saved.email,
            selectedWorkspace: matched ?? EMPTY_WORKSPACE,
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
          ? (get().workspaces.find((w) => w.id === saved.selectedWorkspaceId) ??
            EMPTY_WORKSPACE)
          : EMPTY_WORKSPACE;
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

  checkSessionExpiry: async () => {
    const { signedIn, expiresAt } = get();
    if (signedIn && expiresAt && Date.now() >= expiresAt) {
      await get().signOut();
      return true;
    }
    return false;
  },

  markOnboardingSeen: () => {
    set({ hasSeenOnboarding: true });
    persistFromState(get());
  },

  setEmail: (email) => {
    set({ email: email.trim().toLowerCase() });
  },

  clearError: () => set({ error: null, fieldErrors: null }),

  loginWithEmail: async (email, password, userType) => {
    authRevision += 1;
    inFlightStoreRefresh = null;
    cancelAuthenticatedRequests();
    queryClient.clear();
    const normalized = email.trim().toLowerCase();
    const signal = beginRequest();
    set({ isLoading: true, error: null, fieldErrors: null, email: normalized });
    try {
      const res = await getClient().loginUser(
        {
          email: normalized,
          password: password || undefined,
          ...(userType ? { user_type: userType } : {}),
        },
        signal,
      );
      if (signal.aborted) return false;

      const directAccess = res.access ?? res.access_token;
      const directRefresh = res.refresh ?? res.refresh_token;
      const resolvedUserType: UserType =
        res.user_type ??
        (res.is_client || userType === "client" ? "client_user" : "user");
      const access: AuthAccess =
        resolvedUserType === "client_user" ||
        resolvedUserType === "onboard_client"
          ? "client"
          : "staff";

      if (directAccess && directRefresh) {
        set({
          accessToken: directAccess,
          refreshToken: directRefresh,
          expiresAt: parseExpiresAt(res.expires_at),
          userType: resolvedUserType,
          access,
          signedIn: true,
          pendingUserId: null,
        });
        try {
          const profile = await getClient().getMe(signal);
          if (!signal.aborted) {
            set({ user: profile, email: profile.email ?? normalized });
          }
        } catch {
          // Profile fetch is non-fatal after token issuance.
        }
        await get().fetchWorkspaces();
        if (signal.aborted) return false;
        persistFromState(get());
        set({ isLoading: false });
        return true;
      }

      set({
        pendingUserId: res.user_id,
        email: normalized,
        userType: resolvedUserType,
        access,
        isLoading: false,
      });
      return true;
    } catch (error) {
      if (error instanceof ApiError && error.kind === "cancelled") return false;
      set({
        isLoading: false,
        fieldErrors: error instanceof ApiError ? error.fieldErrors : null,
        error: getApiErrorMessage(
          error,
          "Unable to sign in. Please check your credentials.",
        ),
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
      const res = await getClient().verifyOtp(
        userId,
        otp,
        get().userType,
        signal,
      );
      if (signal.aborted) return false;
      const accessToken = res.access ?? res.access_token;
      const refreshToken = res.refresh ?? res.refresh_token;
      if (!accessToken || !refreshToken) {
        set({
          isLoading: false,
          error: "Verification succeeded but session tokens were missing.",
        });
        return false;
      }
      const resolvedUserType: UserType = res.is_client
        ? "client_user"
        : get().userType;
      const access: AuthAccess =
        resolvedUserType === "client_user" ||
        resolvedUserType === "onboard_client"
          ? "client"
          : "staff";
      set({
        accessToken,
        refreshToken,
        expiresAt: parseExpiresAt(res.expires_at),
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
      if (signal.aborted) return false;
      persistFromState(get());
      set({ isLoading: false });
      return true;
    } catch (error) {
      if (error instanceof ApiError && error.kind === "cancelled") return false;
      set({
        isLoading: false,
        error: getApiErrorMessage(
          error,
          "Invalid or expired verification code.",
        ),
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
    authRevision += 1;
    inFlightStoreRefresh = null;
    cancelAuthenticatedRequests();
    queryClient.clear();
    const signal = beginRequest();
    set({ isLoading: true, error: null });
    try {
      const res = await getClient().loginOnboardClient(code, signal);
      if (signal.aborted) return false;
      set({
        accessToken: res.access_token,
        refreshToken: res.refresh_token,
        expiresAt: parseExpiresAt(res.expires_at),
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
      if (signal.aborted) return false;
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
        error: getApiErrorMessage(
          error,
          "Unable to send password reset email.",
        ),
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
      set({ pendingResetOtp: otp, isLoading: false });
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

  confirmPasswordReset: async (email, newPassword, otp) => {
    const signal = beginRequest();
    const resolvedOtp = otp ?? get().pendingResetOtp ?? undefined;
    set({ isLoading: true, error: null });
    try {
      await getClient().resetPassword(email, newPassword, resolvedOtp, signal);
      if (signal.aborted) return false;
      set({ pendingResetOtp: null, isLoading: false });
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
    const revision = authRevision;
    try {
      const items = await getClient().listBusinessUnits();
      if (revision !== authRevision) return [];
      {
        const mapped = mapBusinessUnits(items);
        set((state) => ({
          workspaces: mapped,
          selectedWorkspace:
            mapped.find((w) => w.id === state.selectedWorkspace.id) ??
            mapped[0] ??
            EMPTY_WORKSPACE,
        }));
        return mapped;
      }
    } catch (error) {
      if (revision !== authRevision) return [];
      set({ error: getApiErrorMessage(error, "Unable to load workspaces.") });
      return [];
    }
  },

  selectWorkspace: (id) => {
    const workspace = get().workspaces.find((item) => item.id === id);
    if (!workspace) return;
    const changed = workspace.id !== get().selectedWorkspace.id;
    set({ selectedWorkspace: workspace, hasSelectedWorkspace: true });
    persistFromState(get());
    if (changed) {
      useChatStore.getState().reset();
      cancelAuthenticatedRequests();
      queryClient.clear();
    }
  },

  signIn: (access = "staff") => {
    if (!get().accessToken) return;
    set({
      access,
      userType: access === "client" ? "client_user" : "user",
      signedIn: true,
    });
  },

  signOut: async () => {
    authRevision += 1;
    inFlightStoreRefresh = null;
    useChatStore.getState().reset();
    cancelAuthenticatedRequests();
    activeAbortController?.abort();
    activeAbortController = null;
    const hasSeenOnboarding = get().hasSeenOnboarding;
    queryClient.clear();
    useWorkStore.getState().resetTasks();
    set({
      ...INITIAL_DATA,
      hasSeenOnboarding,
      isHydrated: true,
    });
    await clearPersistedAuth();
  },
}));
