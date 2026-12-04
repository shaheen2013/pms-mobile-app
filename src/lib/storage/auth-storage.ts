import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";

import type { UserType } from "@/lib/api/auth";

const STORAGE_KEY = "mediusware_pms_auth_v1";

export type PersistedAuthState = {
  accessToken: string | null;
  refreshToken: string | null;
  expiresAt: number | null;
  userType: UserType;
  email: string;
  selectedWorkspaceId: string | null;
  hasSeenOnboarding: boolean;
};

const memoryFallback = new Map<string, string>();
let pendingWrite: Promise<void> = Promise.resolve();

async function readRaw(key: string): Promise<string | null> {
  if (Platform.OS === "web") {
    try {
      if (typeof window !== "undefined" && window.localStorage) {
        return window.localStorage.getItem(key);
      }
    } catch {
      return memoryFallback.get(key) ?? null;
    }
    return memoryFallback.get(key) ?? null;
  }

  try {
    return await SecureStore.getItemAsync(key);
  } catch {
    return memoryFallback.get(key) ?? null;
  }
}

async function writeRaw(key: string, value: string): Promise<void> {
  if (Platform.OS === "web") {
    try {
      if (typeof window !== "undefined" && window.localStorage) {
        window.localStorage.setItem(key, value);
        return;
      }
    } catch {
      memoryFallback.set(key, value);
      return;
    }
    memoryFallback.set(key, value);
    return;
  }

  try {
    await SecureStore.setItemAsync(key, value);
  } catch {
    memoryFallback.set(key, value);
  }
}

async function deleteRaw(key: string): Promise<void> {
  if (Platform.OS === "web") {
    try {
      if (typeof window !== "undefined" && window.localStorage) {
        window.localStorage.removeItem(key);
        return;
      }
    } catch {
      memoryFallback.delete(key);
      return;
    }
    memoryFallback.delete(key);
    return;
  }

  try {
    await SecureStore.deleteItemAsync(key);
  } catch {
    memoryFallback.delete(key);
  }
}

export async function loadPersistedAuth(): Promise<PersistedAuthState | null> {
  await pendingWrite;
  const raw = await readRaw(STORAGE_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<PersistedAuthState>;
    return {
      accessToken: typeof parsed.accessToken === "string" ? parsed.accessToken : null,
      refreshToken: typeof parsed.refreshToken === "string" ? parsed.refreshToken : null,
      expiresAt: typeof parsed.expiresAt === "number" ? parsed.expiresAt : null,
      userType:
        parsed.userType === "client_user" ||
        parsed.userType === "onboard_client" ||
        parsed.userType === "user"
          ? parsed.userType
          : "user",
      email: typeof parsed.email === "string" ? parsed.email : "",
      selectedWorkspaceId:
        typeof parsed.selectedWorkspaceId === "string"
          ? parsed.selectedWorkspaceId
          : null,
      hasSeenOnboarding: Boolean(parsed.hasSeenOnboarding),
    };
  } catch {
    return null;
  }
}

export async function savePersistedAuth(state: PersistedAuthState): Promise<void> {
  const serialized = JSON.stringify(state);
  pendingWrite = pendingWrite.catch(() => {}).then(() => writeRaw(STORAGE_KEY, serialized));
  await pendingWrite;
}

export async function clearPersistedAuth(): Promise<void> {
  pendingWrite = pendingWrite.catch(() => {}).then(() => deleteRaw(STORAGE_KEY));
  await pendingWrite;
}
