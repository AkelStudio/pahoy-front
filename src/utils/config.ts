/**
 * Runtime configuration for the `/v1` API and Socket.IO gateway.
 *
 * `VITE_API_URL` is an **origin** (scheme + host + optional port). Any trailing
 * slash and a trailing `/v1` are stripped so the prefix can be appended exactly
 * once. This keeps `.env` values forgiving: `http://localhost:4000`,
 * `http://localhost:4000/`, and `http://localhost:4000/v1` all normalize to the
 * same base.
 */

const DEFAULT_API_ORIGIN = "http://localhost:4000";
const DEFAULT_SOCKET_URL = "http://localhost:4001";
const DEFAULT_API_PREFIX = "/v1";

function normalizeOrigin(value: string | undefined, fallback: string): string {
    const raw = (value ?? "").trim() || fallback;
    return raw.replace(/\/+$/, "").replace(/\/v1$/, "");
}

function normalizePrefix(value: string | undefined): string {
    const raw = (value ?? "").trim().replace(/^\/+|\/+$/g, "");
    return `/${raw || DEFAULT_API_PREFIX.replace(/^\//, "")}`;
}

/** API origin with no trailing slash and no trailing `/v1`. */
export const API_ORIGIN = normalizeOrigin(import.meta.env.VITE_API_URL, DEFAULT_API_ORIGIN);

/** API path prefix, always leading-slash and no trailing slash (default `/v1`). */
export const API_PREFIX = normalizePrefix(import.meta.env.VITE_API_PREFIX);

/** Absolute base for every REST call, e.g. `http://localhost:4000/v1`. */
export const API_BASE = `${API_ORIGIN}${API_PREFIX}`;

/** Socket.IO gateway origin with no trailing slash. */
export const SOCKET_URL = ((import.meta.env.VITE_SOCKET_URL ?? "").trim() || DEFAULT_SOCKET_URL).replace(/\/+$/, "");
