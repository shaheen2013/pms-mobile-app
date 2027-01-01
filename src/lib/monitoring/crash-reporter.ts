export type CrashLevel = "fatal" | "error" | "warning" | "info";

export type CrashUserContext = {
  id?: string;
  workspaceId?: string;
  access?: string;
};

export type CrashBreadcrumb = {
  category: string;
  message: string;
  level?: CrashLevel;
  timestamp: number;
};

export type CrashReport = {
  name: string;
  message: string;
  stack?: string;
  level: CrashLevel;
  source: string;
  timestamp: number;
  context?: Record<string, unknown>;
  user: CrashUserContext | null;
  breadcrumbs: CrashBreadcrumb[];
};

export type CrashReporterAdapter = {
  captureException: (report: CrashReport) => void;
  captureMessage?: (
    message: string,
    level: CrashLevel,
    context?: Record<string, unknown>,
  ) => void;
  setUser?: (user: CrashUserContext | null) => void;
  addBreadcrumb?: (breadcrumb: CrashBreadcrumb) => void;
};

type ErrorUtilsLike = {
  getGlobalHandler?: () => ((error: Error, isFatal?: boolean) => void) | undefined;
  setGlobalHandler?: (handler: (error: Error, isFatal?: boolean) => void) => void;
};

const MAX_REPORTS = 20;
const MAX_BREADCRUMBS = 25;
const MAX_MESSAGE_LENGTH = 500;
const MAX_STACK_LENGTH = 2_000;
const MAX_CONTEXT_DEPTH = 3;
const SENSITIVE_KEY_PATTERN =
  /token|secret|password|authorization|cookie|otp|email|credential|api[-_]?key/i;

let adapter: CrashReporterAdapter | null = null;
let currentUser: CrashUserContext | null = null;
let reports: CrashReport[] = [];
let breadcrumbs: CrashBreadcrumb[] = [];
let installed = false;
let uninstallGlobalHandlers: (() => void) | null = null;

function truncate(value: string, maxLength: number): string {
  if (value.length <= maxLength) return value;
  return `${value.slice(0, maxLength)}...[truncated]`;
}

/**
 * Strips tokens, credentials, emails, and query secrets before error data is
 * buffered or forwarded to an external crash-reporting adapter (e.g. Sentry).
 */
export function sanitizeCrashText(raw: string, maxLength = MAX_MESSAGE_LENGTH): string {
  const sanitized = raw
    .replace(
      /eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]*/g,
      "[redacted-jwt]",
    )
    .replace(/\bBearer\s+[A-Za-z0-9._~+/=-]+/gi, "Bearer [redacted]")
    .replace(
      /([?&](?:token|access_token|refresh_token|code|otp|password|key|secret)=)[^&\s#]+/gi,
      "$1[redacted]",
    )
    .replace(
      /(\b(?:token|access_token|refresh_token|otp|password|secret|api[-_]?key)=)[^&\s#,;]+/gi,
      "$1[redacted]",
    )
    .replace(
      /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g,
      "[redacted-email]",
    );
  return truncate(sanitized, maxLength);
}

function sanitizeValue(value: unknown, depth: number): unknown {
  if (value === null || value === undefined) return value;
  if (typeof value === "string") return sanitizeCrashText(value);
  if (typeof value === "number" || typeof value === "boolean") return value;
  if (depth >= MAX_CONTEXT_DEPTH) return "[truncated-depth]";
  if (Array.isArray(value)) {
    return value.slice(0, 10).map((item) => sanitizeValue(item, depth + 1));
  }
  if (typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [key, entry] of Object.entries(value).slice(0, 20)) {
      if (SENSITIVE_KEY_PATTERN.test(key)) {
        out[key] = "[redacted]";
      } else {
        out[key] = sanitizeValue(entry, depth + 1);
      }
    }
    return out;
  }
  return String(value);
}

function normalizeError(error: unknown): {
  name: string;
  message: string;
  stack?: string;
} {
  if (error instanceof Error) {
    return {
      name: sanitizeCrashText(error.name || "Error", 80),
      message: sanitizeCrashText(error.message || "Unexpected application error"),
      stack: error.stack ? sanitizeCrashText(error.stack, MAX_STACK_LENGTH) : undefined,
    };
  }
  if (typeof error === "string") {
    return {
      name: "Error",
      message: sanitizeCrashText(error || "Unexpected application error"),
    };
  }
  return {
    name: "Error",
    message: "Unexpected non-Error exception",
  };
}

function pushReport(report: CrashReport) {
  reports.push(report);
  if (reports.length > MAX_REPORTS) {
    reports = reports.slice(reports.length - MAX_REPORTS);
  }
}

export function isRemoteCrashReportingConfigured(): boolean {
  const dsn = process.env.EXPO_PUBLIC_SENTRY_DSN?.trim();
  return Boolean(dsn && adapter);
}

/**
 * Registers an external crash reporter (e.g. `@sentry/react-native` or
 * Crashlytics) without coupling screens or stores to a specific vendor SDK.
 */
export function registerCrashReporterAdapter(
  nextAdapter: CrashReporterAdapter | null,
): void {
  adapter = nextAdapter;
  if (adapter && currentUser) {
    adapter.setUser?.(currentUser);
  }
}

export function setCrashUser(user: CrashUserContext | null): void {
  if (!user) {
    currentUser = null;
    adapter?.setUser?.(null);
    return;
  }
  const safeUser: CrashUserContext = {
    ...(user.id ? { id: sanitizeCrashText(user.id, 80) } : {}),
    ...(user.workspaceId
      ? { workspaceId: sanitizeCrashText(user.workspaceId, 80) }
      : {}),
    ...(user.access ? { access: sanitizeCrashText(user.access, 40) } : {}),
  };
  currentUser = safeUser;
  adapter?.setUser?.(safeUser);
}

export function clearCrashUser(): void {
  setCrashUser(null);
}

export function addBreadcrumb(
  category: string,
  message: string,
  level: CrashLevel = "info",
): void {
  const crumb: CrashBreadcrumb = {
    category: sanitizeCrashText(category, 60),
    message: sanitizeCrashText(message, 240),
    level,
    timestamp: Date.now(),
  };
  breadcrumbs.push(crumb);
  if (breadcrumbs.length > MAX_BREADCRUMBS) {
    breadcrumbs = breadcrumbs.slice(breadcrumbs.length - MAX_BREADCRUMBS);
  }
  adapter?.addBreadcrumb?.(crumb);
}

export function captureException(
  error: unknown,
  options: {
    source?: string;
    level?: CrashLevel;
    context?: Record<string, unknown>;
  } = {},
): CrashReport {
  const normalized = normalizeError(error);
  const report: CrashReport = {
    ...normalized,
    level: options.level ?? "error",
    source: sanitizeCrashText(options.source ?? "app", 80),
    timestamp: Date.now(),
    ...(options.context
      ? {
          context: sanitizeValue(options.context, 0) as Record<string, unknown>,
        }
      : {}),
    user: currentUser ? { ...currentUser } : null,
    breadcrumbs: [...breadcrumbs],
  };

  pushReport(report);
  try {
    adapter?.captureException(report);
  } catch {
    // Never let a reporting adapter crash the app during error handling.
  }
  return report;
}

export function captureMessage(
  message: string,
  level: CrashLevel = "warning",
  context?: Record<string, unknown>,
): void {
  const safeMessage = sanitizeCrashText(message);
  const safeContext = context
    ? (sanitizeValue(context, 0) as Record<string, unknown>)
    : undefined;
  try {
    adapter?.captureMessage?.(safeMessage, level, safeContext);
  } catch {
    // Never let a reporting adapter crash the app.
  }
}

export function getRecentCrashReports(): CrashReport[] {
  return [...reports];
}

export function clearCrashReports(): void {
  reports = [];
  breadcrumbs = [];
}

/**
 * Installs global unhandled error hooks once on native (`ErrorUtils`) and web
 * (`error` / `unhandledrejection`), chaining to any previous handler.
 */
export function initCrashReporting(): () => void {
  if (installed && uninstallGlobalHandlers) {
    return uninstallGlobalHandlers;
  }

  const cleanups: (() => void)[] = [];

  const errorUtils = (globalThis as { ErrorUtils?: ErrorUtilsLike }).ErrorUtils;
  if (errorUtils?.getGlobalHandler && errorUtils?.setGlobalHandler) {
    const previousHandler = errorUtils.getGlobalHandler();
    const wrappedHandler = (error: Error, isFatal?: boolean) => {
      captureException(error, {
        source: "global_error_utils",
        level: isFatal ? "fatal" : "error",
        context: { isFatal: Boolean(isFatal) },
      });
      previousHandler?.(error, isFatal);
    };
    errorUtils.setGlobalHandler(wrappedHandler);
    cleanups.push(() => {
      if (previousHandler) {
        errorUtils.setGlobalHandler?.(previousHandler);
      }
    });
  }

  if (
    typeof window !== "undefined" &&
    typeof window.addEventListener === "function"
  ) {
    const onWindowError = (event: ErrorEvent) => {
      captureException(event.error ?? event.message, {
        source: "window_error",
        level: "error",
      });
    };
    const onUnhandledRejection = (event: PromiseRejectionEvent) => {
      captureException(event.reason, {
        source: "unhandled_rejection",
        level: "error",
      });
    };
    window.addEventListener("error", onWindowError);
    window.addEventListener("unhandledrejection", onUnhandledRejection);
    cleanups.push(() => {
      window.removeEventListener("error", onWindowError);
      window.removeEventListener("unhandledrejection", onUnhandledRejection);
    });
  }

  installed = true;
  uninstallGlobalHandlers = () => {
    while (cleanups.length > 0) {
      cleanups.pop()?.();
    }
    installed = false;
    uninstallGlobalHandlers = null;
  };
  return uninstallGlobalHandlers;
}
