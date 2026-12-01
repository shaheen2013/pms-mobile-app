import { createApiClient, type ApiFetch } from "./client";
import { getApiBaseUrl } from "./config";

export type AuthSessionBinding = {
  getAccessToken: () => string | undefined;
  refreshAccessToken: () => Promise<string | null | undefined>;
  onUnauthorized: () => void;
};

let binding: AuthSessionBinding | null = null;

export function bindApiClientAuth(next: AuthSessionBinding): void {
  binding = next;
}

export function createAuthenticatedApiClient(options?: {
  baseUrl?: string;
  fetch?: ApiFetch;
}) {
  return createApiClient({
    baseUrl: options?.baseUrl ?? getApiBaseUrl(),
    fetch: options?.fetch,
    getAccessToken: () => binding?.getAccessToken(),
    refreshAccessToken: () =>
      binding ? binding.refreshAccessToken() : Promise.resolve(null),
    onUnauthorized: () => binding?.onUnauthorized(),
  });
}

export const apiClient = createAuthenticatedApiClient();
