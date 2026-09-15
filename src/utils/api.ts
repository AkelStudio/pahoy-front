import { getAccessToken, getRefreshToken, refreshAccess } from "@/utils/auth";
import { API_BASE, API_ORIGIN } from "@/utils/config";

/**
 * Transport layer for the `/v1` API.
 *
 * Speaks the new contract: `Bearer` access tokens, JSON bodies, `{data,meta}`
 * envelopes, `204` empty responses, `ETag`/`If-Match` optimistic concurrency,
 * `Idempotency-Key` retry safety, and the `{error:{...}}` error envelope with a
 * single-flight `401` refresh-and-retry.
 */

export type ApiErrorCode =
    | "BAD_REQUEST"
    | "UNAUTHORIZED"
    | "FORBIDDEN"
    | "NOT_FOUND"
    | "CONFLICT"
    | "PRECONDITION_FAILED"
    | "VALIDATION_ERROR"
    | "PRECONDITION_REQUIRED"
    | "RATE_LIMITED"
    | "INTERNAL_ERROR"
    | (string & {});

export type ApiErrorDetails = Record<string, string[] | string>;

export interface ApiErrorOptions {
    status: number;
    code?: ApiErrorCode;
    message?: string;
    details?: ApiErrorDetails;
    currentVersion?: number;
    requestId?: string;
}

/** Map a status code to the contract's default error code. */
export function codeForStatus(status: number): ApiErrorCode {
    switch (status) {
        case 400:
            return "BAD_REQUEST";
        case 401:
            return "UNAUTHORIZED";
        case 403:
            return "FORBIDDEN";
        case 404:
            return "NOT_FOUND";
        case 409:
            return "CONFLICT";
        case 412:
            return "PRECONDITION_FAILED";
        case 422:
            return "VALIDATION_ERROR";
        case 428:
            return "PRECONDITION_REQUIRED";
        case 429:
            return "RATE_LIMITED";
        default:
            return status >= 500 ? "INTERNAL_ERROR" : "BAD_REQUEST";
    }
}

/**
 * Typed transport error. Supports both the new options-object constructor and
 * the legacy positional `(status, fieldErrors, message)` form used by older
 * call sites/tests (removed in T22).
 */
export class ApiError extends Error {
    status: number;
    code: ApiErrorCode;
    details?: ApiErrorDetails;
    currentVersion?: number;
    requestId?: string;

    constructor(options: ApiErrorOptions);
    /** @deprecated Legacy positional form. */
    constructor(status: number, fieldErrors?: ApiErrorDetails, message?: string);
    constructor(
        first: ApiErrorOptions | number,
        second?: ApiErrorDetails,
        legacyMessage?: string,
    ) {
        if (typeof first === "number") {
            super(legacyMessage || "Request failed");
            this.name = "ApiError";
            this.status = first;
            this.code = codeForStatus(first);
            this.details = second;
            return;
        }

        super(first.message || "Request failed");
        this.name = "ApiError";
        this.status = first.status;
        this.code = first.code ?? codeForStatus(first.status);
        this.details = first.details;
        this.currentVersion = first.currentVersion;
        this.requestId = first.requestId;
    }

    /** `details` normalized to `{ field: string[] }`; falls back to `_general`. */
    get fieldErrors(): Record<string, string[]> {
        const result: Record<string, string[]> = {};
        if (this.details) {
            for (const [field, value] of Object.entries(this.details)) {
                result[field] = Array.isArray(value) ? value : [value];
            }
        }
        if (Object.keys(result).length === 0) {
            result._general = [this.message];
        }
        return result;
    }
}

export interface PageMeta {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
}

export interface Page<T> {
    data: T[];
    meta: PageMeta;
}

export interface CursorPage<T> {
    data: T[];
    meta: { nextCursor: string | null };
}

export interface RequestOptions {
    method?: "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
    body?: unknown;
    /** OCC header: a number, `v3`, or a quoted ETag. */
    ifMatch?: number | string;
    /** Idempotency-Key for retryable mutations. */
    idempotencyKey?: string;
    /** Set `false` for unauthenticated endpoints (auth flows). Defaults to true. */
    auth?: boolean;
    signal?: AbortSignal;
}

function buildUrl(path: string): string {
    const withLeading = path.startsWith("/") ? path : `/${path}`;
    const withoutTrailing = withLeading.length > 1 ? withLeading.replace(/\/+$/, "") : withLeading;
    return `${API_BASE}${withoutTrailing}`;
}

async function parseError(res: Response): Promise<ApiError> {
    let code = codeForStatus(res.status);
    let message = res.statusText || "Request failed";
    let details: ApiErrorDetails | undefined;
    let currentVersion: number | undefined;
    let requestId: string | undefined;

    try {
        const data: unknown = await res.json();
        const envelope =
            data && typeof data === "object" && "error" in data
                ? (data as { error: unknown }).error
                : data;

        if (envelope && typeof envelope === "object") {
            const err = envelope as Record<string, unknown>;
            if (typeof err.code === "string") code = err.code;
            if (typeof err.message === "string") message = err.message;
            if (err.details && typeof err.details === "object") {
                details = err.details as ApiErrorDetails;
            }
            if (typeof err.currentVersion === "number") currentVersion = err.currentVersion;
            if (typeof err.requestId === "string") requestId = err.requestId;
            if (typeof err.detail === "string") message = err.detail;
        }
    } catch {
        // Non-JSON error body: keep the status-derived defaults.
    }

    return new ApiError({ status: res.status, code, message, details, currentVersion, requestId });
}

async function request<T>(path: string, options: RequestOptions, retried: boolean): Promise<T> {
    const { method = "GET", body, ifMatch, idempotencyKey, auth = true, signal } = options;

    const headers: Record<string, string> = { Accept: "application/json" };
    if (body !== undefined) headers["Content-Type"] = "application/json";

    if (auth) {
        const token = getAccessToken();
        if (token) headers.Authorization = `Bearer ${token}`;
    }
    if (ifMatch !== undefined) headers["If-Match"] = String(ifMatch);
    if (idempotencyKey) headers["Idempotency-Key"] = idempotencyKey;

    const res = await fetch(buildUrl(path), {
        method,
        headers,
        body: body !== undefined ? JSON.stringify(body) : undefined,
        signal,
    });

    if (res.ok) {
        // 204 No Content, or an empty body.
        if (res.status === 204) return undefined as T;
        const text = await res.text();
        if (!text) return undefined as T;
        return JSON.parse(text) as T;
    }

    const error = await parseError(res);

    // Refresh once on 401, then retry the original request exactly once.
    // `auth:false` calls (auth flows) and already-retried requests must not recurse.
    if (res.status === 401 && auth && !retried && getRefreshToken()) {
        try {
            await refreshAccess();
        } catch {
            // refreshAccess has already cleared the session and notified listeners.
            throw error;
        }
        return request<T>(path, options, true);
    }

    throw error;
}

/** Perform a `/v1` request and parse the JSON response as `T`. */
export function api<T>(path: string, options: RequestOptions = {}): Promise<T> {
    return request<T>(path, options, false);
}

// --- Temporary migration shims (removed in T22) ---------------------------
// These still speak the legacy contract so unmigrated call sites fail loudly
// against `/api/*` instead of silently half-working against `/v1`.

/**
 * @deprecated Legacy multipart upload. Use {@link uploadFile} from `@/utils/media`.
 * Kept only so unmigrated pages compile; it targets the legacy `/api/*` paths.
 */
export async function apiMultipart<T>(
    path: string,
    { method = "PATCH", body }: { method?: string; body: FormData },
): Promise<T> {
    const headers: Record<string, string> = {};
    const authToken = getAccessToken();
    if (authToken) headers.Authorization = `Token ${authToken}`;

    const res = await fetch(`${API_ORIGIN}${path}`, { method, headers, body });

    if (res.ok) {
        if (res.status === 204) return undefined as T;
        const text = await res.text();
        if (!text) return undefined as T;
        return JSON.parse(text) as T;
    }

    throw await parseError(res);
}

/** @deprecated Migrated by T04 to the Bearer session. */
export async function validateToken(): Promise<boolean> {
    const token = getAccessToken();
    if (!token) return false;
    try {
        await api("/api/auth/user/");
        return true;
    } catch {
        return false;
    }
}
