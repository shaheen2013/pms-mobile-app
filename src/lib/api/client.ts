export type ApiParameter = {
  name: string;
  in: string;
  required?: boolean;
  collectionFormat?: string;
};

export type ApiOperation = {
  method: string;
  path: string;
  parameters?: readonly ApiParameter[];
  consumes?: readonly string[];
  skipAuthRefresh?: boolean;
};

export type ApiFetch = (url: string, init?: RequestInit) => Promise<Response>;
export type DrfFieldErrors = Record<string, string[]>;

type Scalar = string | number | boolean;
type QueryValue = Scalar | readonly Scalar[] | null | undefined;
export type RequestOptions = {
  path?: Record<string, Scalar>;
  query?: Record<string, QueryValue>;
  body?: unknown;
  signal?: AbortSignal;
  timeoutMs?: number;
  accept?: string;
  onResponseHeaders?: (headers: Headers) => void;
};

function parseFieldErrors(details: unknown): DrfFieldErrors | null {
  const isRecord = (v: unknown): v is Record<string, unknown> =>
    Boolean(v) && typeof v === 'object' && !Array.isArray(v);
  const target = Array.isArray(details)
    ? details.find((item) => isRecord(item) && Object.keys(item).length > 0)
    : details;
  if (!isRecord(target)) return null;

  const out: DrfFieldErrors = {};
  for (const [key, val] of Object.entries(target)) {
    if (Array.isArray(val) && val.length > 0) {
      out[key] = val.map(String);
    }
  }
  return Object.keys(out).length > 0 ? out : null;
}

type ErrorKind = 'configuration' | 'http' | 'network' | 'timeout' | 'cancelled' | 'response';
export class ApiError extends Error {
  public readonly fieldErrors: DrfFieldErrors | null;

  constructor(
    public readonly kind: ErrorKind,
    public readonly status?: number,
    public readonly details?: unknown,
  ) {
    // Never put request URLs, credentials or server text in loggable messages.
    super(status ? `API request failed (${status}).` : `API request failed: ${kind}.`);
    this.name = 'ApiError';
    this.fieldErrors = parseFieldErrors(details);
  }
}

function scalar(value: Scalar) {
  if (typeof value === 'number' && !Number.isFinite(value)) throw new ApiError('configuration');
  if (!['string', 'number', 'boolean'].includes(typeof value)) throw new ApiError('configuration');
  return String(value);
}

export function createApiClient({
  baseUrl,
  getAccessToken = () => undefined,
  refreshAccessToken,
  onUnauthorized,
  fetch: fetcher = globalThis.fetch,
  timeoutMs = 15000,
}: {
  baseUrl: string;
  getAccessToken?: () => string | undefined;
  refreshAccessToken?: () => Promise<string | null | undefined>;
  onUnauthorized?: () => void;
  fetch?: ApiFetch;
  timeoutMs?: number;
}) {
  const base = new URL(baseUrl);
  if (!['https:', 'http:'].includes(base.protocol) || base.username || base.password || base.search || base.hash || !Number.isFinite(timeoutMs) || timeoutMs <= 0) {
    throw new ApiError('configuration');
  }
  const prefix = base.toString().replace(/\/$/, '');
  let inFlightRefresh: Promise<string | null | undefined> | null = null;

  async function runSingleFlightRefresh(): Promise<string | null | undefined> {
    if (!refreshAccessToken) return null;
    if (!inFlightRefresh) {
      inFlightRefresh = refreshAccessToken().finally(() => {
        inFlightRefresh = null;
      });
    }
    return inFlightRefresh;
  }

  async function executeRequest(
    operation: ApiOperation,
    options: RequestOptions,
    hasRetried: boolean,
  ): Promise<unknown> {
      if (options.signal?.aborted) throw new ApiError('cancelled');
      if (!/^\/(?!\/)/.test(operation.path) || /[?#\\]/.test(operation.path) || !/^(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)$/.test(operation.method)) {
        throw new ApiError('configuration');
      }
      const path = operation.path.replace(/\{([^}]+)\}/g, (_, name: string) => {
        const value = options.path?.[name];
        if (value === undefined || value === null || value === '' || value === '.' || value === '..') throw new ApiError('configuration');
        return encodeURIComponent(scalar(value));
      });
      const parameters = operation.parameters ?? [];
      for (const p of parameters.filter(p => p.required)) {
        const value = p.in === 'query' ? options.query?.[p.name]
          : p.in === 'body' ? options.body
          : p.in === 'formData' && options.body instanceof FormData ? options.body.getAll(p.name)[0]
          : p.in === 'formData' && options.body && typeof options.body === 'object' ? (options.body as Record<string, unknown>)[p.name]
          : p.in === 'path' ? options.path?.[p.name] : true;
        if (value === undefined || value === null || value === '') throw new ApiError('configuration');
      }
      if (['GET', 'HEAD'].includes(operation.method) && options.body !== undefined) throw new ApiError('configuration');
      const query = new URLSearchParams();
      for (const [name, value] of Object.entries(options.query ?? {})) {
        if (value === undefined || value === null) continue;
        if (Array.isArray(value)) {
          const format = parameters.find(p => p.in === 'query' && p.name === name)?.collectionFormat ?? 'csv';
          if (format === 'multi') value.forEach(v => query.append(name, scalar(v)));
          else query.set(name, value.map(scalar).join(({ csv: ',', ssv: ' ', tsv: '\t', pipes: '|' })[format] ?? ','));
        } else query.set(name, scalar(value as Scalar));
      }
      const headers: Record<string, string> = {
        Accept: options.accept ?? 'application/json',
      };
      const token = getAccessToken();
      if (token) {
        if (/[\r\n]/.test(token)) throw new ApiError('configuration');
        headers.Authorization = `Bearer ${token}`;
      }
      let body: BodyInit | undefined;
      if (options.body instanceof FormData) body = options.body;
      else if (options.body !== undefined) {
        if (operation.consumes?.includes('multipart/form-data')) {
          const form = new FormData();
          for (const [name, value] of Object.entries(options.body as Record<string, unknown>)) {
            if (value !== undefined && value !== null) form.append(name, value as string | Blob);
          }
          body = form;
        } else if (operation.consumes?.includes('application/x-www-form-urlencoded')) {
          headers['Content-Type'] = 'application/x-www-form-urlencoded';
          body = new URLSearchParams(Object.entries(options.body as Record<string, Scalar>).map(([k, v]) => [k, scalar(v)])).toString();
        } else {
          headers['Content-Type'] = 'application/json';
          body = JSON.stringify(options.body);
        }
      }
      const controller = new AbortController();
      const requestTimeoutMs = options.timeoutMs ?? timeoutMs;
      if (!Number.isFinite(requestTimeoutMs) || requestTimeoutMs <= 0) throw new ApiError('configuration');
      let timedOut = false;
      const cancel = () => controller.abort();
      options.signal?.addEventListener('abort', cancel, { once: true });
      if (options.signal?.aborted) controller.abort();
      const timer = setTimeout(() => { timedOut = true; controller.abort(); }, requestTimeoutMs);
      try {
        const response = await fetcher(`${prefix}${path}${query.size ? `?${query}` : ''}`, {
          method: operation.method, headers, body, signal: controller.signal,
        });
        const contentType = response.headers.get('content-type') ?? '';
        options.onResponseHeaders?.(response.headers);
        let result: unknown;
        if (response.status !== 204 && operation.method !== 'HEAD') {
          if (/\bjson\b/.test(contentType)) {
            const text = await response.text();
            if (text) {
              try { result = JSON.parse(text); }
              catch { if (response.ok) throw new ApiError('response', response.status); }
            }
          } else if (contentType.startsWith('text/')) result = await response.text();
          else result = await response.blob();
        }
        if (timedOut) throw new ApiError('timeout');
        if (options.signal?.aborted) throw new ApiError('cancelled');
        if (
          response.status === 401 &&
          !hasRetried &&
          !operation.skipAuthRefresh &&
          refreshAccessToken
        ) {
          clearTimeout(timer);
          let nextToken: string | null | undefined;
          try {
            nextToken = await runSingleFlightRefresh();
          } catch {
            if (options.signal?.aborted) throw new ApiError('cancelled');
            onUnauthorized?.();
            throw new ApiError('http', response.status, result);
          }
          if (options.signal?.aborted) throw new ApiError('cancelled');
          if (!nextToken) {
            onUnauthorized?.();
            throw new ApiError('http', response.status, result);
          }
          return executeRequest(operation, options, true);
        }
        if (response.status === 401 && hasRetried && !operation.skipAuthRefresh) onUnauthorized?.();
        if (!response.ok) throw new ApiError('http', response.status, result);
        return result;
      } catch (error) {
        if (timedOut) throw new ApiError('timeout');
        if (options.signal?.aborted) throw new ApiError('cancelled');
        if (error instanceof ApiError) throw error;
        throw new ApiError('network');
      } finally {
        clearTimeout(timer);
        options.signal?.removeEventListener('abort', cancel);
      }
  }

  return {
    async request(operation: ApiOperation, options: RequestOptions = {}): Promise<unknown> {
      return executeRequest(operation, options, false);
    },
  };
}
