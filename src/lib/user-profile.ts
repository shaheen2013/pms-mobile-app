import { resolveMediaUrl } from "@/lib/api/config";
import type { AuthAccess } from "@/store/use-auth-store";

type NestedProfileRecord = {
  full_name?: unknown;
  name?: unknown;
  email?: unknown;
  image?: unknown;
  avatar?: unknown;
} | null;

export type ProfileLike = {
  full_name?: unknown;
  name?: unknown;
  email?: unknown;
  designation?: unknown;
  image?: unknown;
  avatar?: unknown;
  user?: NestedProfileRecord;
  client_user?: NestedProfileRecord;
  onboard_client?: NestedProfileRecord;
} | null;

function firstNonEmptyString(...values: unknown[]): string {
  for (const value of values) {
    if (typeof value === "string" && value.trim()) {
      return value.trim();
    }
  }
  return "";
}

/**
 * Resolves display name, initials, role, email, and avatar URI consistently
 * across Home and Account screens.
 */
export function resolveUserProfile(
  profile: ProfileLike | undefined,
  access: AuthAccess,
  fallbackEmail = "",
) {
  const displayEmail =
    firstNonEmptyString(
      profile?.email,
      profile?.user?.email,
      profile?.client_user?.email,
      profile?.onboard_client?.email,
    ) || fallbackEmail;

  const fallbackName =
    access === "client"
      ? "Client account"
      : displayEmail.split("@")[0] || "Team member";

  const displayName =
    firstNonEmptyString(
      profile?.full_name,
      profile?.name,
      profile?.user?.full_name,
      profile?.user?.name,
      profile?.client_user?.full_name,
      profile?.client_user?.name,
      profile?.onboard_client?.full_name,
      profile?.onboard_client?.name,
    ) || fallbackName;

  const initials =
    displayName
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? "")
      .join("") || "PM";

  const roleLabel =
    firstNonEmptyString(profile?.designation) ||
    (access === "client" ? "Client access" : "Team member");

  const avatarUri =
    resolveMediaUrl(profile?.image) ??
    resolveMediaUrl(profile?.avatar) ??
    resolveMediaUrl(profile?.user?.image) ??
    resolveMediaUrl(profile?.user?.avatar) ??
    resolveMediaUrl(profile?.client_user?.image) ??
    resolveMediaUrl(profile?.onboard_client?.image);

  return {
    displayName,
    displayEmail,
    initials,
    roleLabel,
    avatarUri,
  };
}
