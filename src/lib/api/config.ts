import { ApiError } from "./client";

const DEFAULT_API_BASE_URL = "https://hr.mediusware.xyz";

export function getApiBaseUrl(): string {
  const configured = process.env.EXPO_PUBLIC_API_URL?.trim();
  if (!configured) return DEFAULT_API_BASE_URL;
  try {
    const parsed = new URL(configured);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.toString().replace(/\/$/, "");
    }
  } catch {
    // Fall back to default base URL if env value is invalid.
  }
  return DEFAULT_API_BASE_URL;
}

export function isRemoteHttpUrl(raw: unknown): boolean {
  return typeof raw === "string" && /^https?:\/\//i.test(raw.trim());
}

export function resolveMediaUrl(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (/^(?:javascript|vbscript):/i.test(trimmed)) return null;
  if (/^data:text\/html/i.test(trimmed)) return null;
  if (/^(?:https?:\/\/|data:|file:\/\/)/i.test(trimmed)) return trimmed;
  if (trimmed.startsWith("//")) return `https:${trimmed}`;
  const base = getApiBaseUrl();
  return `${base}${trimmed.startsWith("/") ? "" : "/"}${trimmed}`;
}

export function getApiErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof ApiError) {
    if (error.kind === "timeout") {
      return "Request timed out. Please check your connection and try again.";
    }
    if (error.kind === "network") {
      return "Unable to reach the server. Please check your internet connection.";
    }
    if (error.kind === "cancelled") {
      return "Request was cancelled.";
    }
    if (error.details && typeof error.details === "object") {
      const target = Array.isArray(error.details)
        ? error.details.find(
            (item) =>
              (typeof item === "string" && item.trim().length > 0) ||
              (Boolean(item) &&
                typeof item === "object" &&
                !Array.isArray(item) &&
                Object.keys(item as Record<string, unknown>).length > 0),
          )
        : error.details;
      if (typeof target === "string" && target.trim()) {
        return target.trim();
      }
      if (target && typeof target === "object" && !Array.isArray(target)) {
        const details = target as Record<string, unknown>;
        for (const key of ["error", "detail", "message"]) {
          const val = details[key];
          if (typeof val === "string" && val.trim()) {
            return val.trim();
          }
        }
        for (const val of Object.values(details)) {
          if (typeof val === "string" && val.trim()) {
            return val.trim();
          }
          if (
            Array.isArray(val) &&
            typeof val[0] === "string" &&
            val[0].trim()
          ) {
            return val[0].trim();
          }
        }
      }
    }
    if (error.status === 401) {
      return "Your session has expired. Please sign in again.";
    }
    if (error.status === 429) {
      return "Too many attempts. Please try again later.";
    }
  }
  if (error instanceof Error && error.message.trim()) {
    return error.message;
  }
  return fallback;
}
