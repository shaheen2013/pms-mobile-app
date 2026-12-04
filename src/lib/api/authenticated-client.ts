import {
  createApiClient,
  type ApiFetch,
  type ApiOperation,
  type RequestOptions,
} from "./client";
import { getApiBaseUrl } from "./config";

export type AuthSessionBinding = {
  getAccessToken: () => string | undefined;
  refreshAccessToken: () => Promise<string | null | undefined>;
  onUnauthorized: () => void;
};

let binding: AuthSessionBinding | null = null;
let sessionController = new AbortController();

export function cancelAuthenticatedRequests(): void {
  sessionController.abort();
  sessionController = new AbortController();
}

export function bindApiClientAuth(next: AuthSessionBinding): void {
  binding = next;
}

export function createAuthenticatedApiClient(options?: {
  baseUrl?: string;
  fetch?: ApiFetch;
}) {
  const client = createApiClient({
    baseUrl: options?.baseUrl ?? getApiBaseUrl(),
    fetch: options?.fetch,
    getAccessToken: () => binding?.getAccessToken(),
    refreshAccessToken: () =>
      binding ? binding.refreshAccessToken() : Promise.resolve(null),
    onUnauthorized: () => binding?.onUnauthorized(),
  });
  return {
    async request(operation: ApiOperation, options: RequestOptions = {}) {
      const sessionSignal = sessionController.signal;
      const controller = new AbortController();
      const cancel = () => controller.abort();
      sessionSignal.addEventListener("abort", cancel, { once: true });
      options.signal?.addEventListener("abort", cancel, { once: true });
      if (sessionSignal.aborted || options.signal?.aborted) cancel();
      try {
        return await client.request(operation, {
          ...options,
          signal: controller.signal,
        });
      } finally {
        sessionSignal.removeEventListener("abort", cancel);
        options.signal?.removeEventListener("abort", cancel);
      }
    },
  };
}

export const apiClient = createAuthenticatedApiClient();
