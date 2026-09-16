import { API_BASE } from "@/utils/config";

/**
 * Session store for the `/v1` auth model: a short-lived **access token** plus a
 * **rotating refresh token**. Both are persisted in `localStorage` so a reload
 * (or Capacitor WebView restart) keeps the session.
 *
 * `refreshAccess()` is single-flight: concurrent callers share one in-flight
 * request and the newest rotated refresh token is always persisted.
 */

const ACCESS_TOKEN_KEY = "pahoy_access_token";
const REFRESH_TOKEN_KEY = "pahoy_refresh_token";
const API_CACHE_NAME = "v1-api-cache";

let initialized = false;
let accessToken: string | null = null;
let refreshToken: string | null = null;
let refreshing: Promise<void> | null = null;

type SessionEndedListener = () => void;
const sessionEndedListeners = new Set<SessionEndedListener>();

type SessionClearedListener = () => void;
const sessionClearedListeners = new Set<SessionClearedListener>();

function ensureInitialized(): void {
    if (initialized) return;
    initialized = true;
    accessToken = localStorage.getItem(ACCESS_TOKEN_KEY);
    refreshToken = localStorage.getItem(REFRESH_TOKEN_KEY);
}

/** Register a listener fired when the session is irrecoverably ended. */
export function onSessionEnded(listener: SessionEndedListener): () => void {
    sessionEndedListeners.add(listener);
    return () => sessionEndedListeners.delete(listener);
}

function emitSessionEnded(): void {
    for (const listener of sessionEndedListeners) {
        try {
            listener();
        } catch {
            // A broken listener must not prevent the others from running.
        }
    }
}

/**
 * Register a listener fired whenever the session is cleared — explicit logout
 * as well as a failed refresh. Used by the realtime client to drop its socket.
 */
export function onSessionCleared(listener: SessionClearedListener): () => void {
    sessionClearedListeners.add(listener);
    return () => sessionClearedListeners.delete(listener);
}

function emitSessionCleared(): void {
    for (const listener of sessionClearedListeners) {
        try {
            listener();
        } catch {
            // A broken listener must not prevent the others from running.
        }
    }
}

/** Current access token (Bearer), or `null` when unauthenticated. */
export function getAccessToken(): string | null {
    ensureInitialized();
    return accessToken;
}

/** Current refresh token, or `null` when unauthenticated. */
export function getRefreshToken(): string | null {
    ensureInitialized();
    return refreshToken;
}

/** Persist a fresh token pair. */
export function setSession(access: string, refresh: string): void {
    initialized = true;
    accessToken = access;
    refreshToken = refresh;
    localStorage.setItem(ACCESS_TOKEN_KEY, access);
    localStorage.setItem(REFRESH_TOKEN_KEY, refresh);
}

/** Remove both tokens, clear cached `/v1` reads, and notify clear listeners. */
export function clearSession(): void {
    initialized = true;
    accessToken = null;
    refreshToken = null;
    localStorage.removeItem(ACCESS_TOKEN_KEY);
    localStorage.removeItem(REFRESH_TOKEN_KEY);
    void clearApiCache();
    emitSessionCleared();
}

/**
 * Clear the session and notify listeners that it ended (refresh failure /
 * revoked family). This is what the transport layer calls when a refresh fails.
 */
export function endSession(): void {
    clearSession();
    emitSessionEnded();
}

/**
 * Exchange the refresh token for a new pair (rotation). Concurrent callers share
 * a single in-flight request. On failure the session is cleared and
 * `onSessionEnded` listeners fire.
 */
export function refreshAccess(): Promise<void> {
    ensureInitialized();
    if (!refreshToken) {
        return Promise.reject(new Error("No refresh token"));
    }
    if (refreshing) return refreshing;

    const currentRefreshToken = refreshToken;
    refreshing = (async () => {
        const res = await fetch(`${API_BASE}/auth/refresh`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            // No Authorization header: this call must bypass the 401 retry path.
            body: JSON.stringify({ refreshToken: currentRefreshToken }),
        });

        if (!res.ok) {
            endSession();
            throw new Error("Session ended");
        }

        const data = (await res.json()) as {
            accessToken: string;
            refreshToken: string;
        };
        // Rotation: always persist the newly returned refresh token.
        setSession(data.accessToken, data.refreshToken);
    })().finally(() => {
        refreshing = null;
    });

    return refreshing;
}

/** Delete the `/v1` read cache. Safe when the Cache API is unavailable. */
export async function clearApiCache(): Promise<void> {
    if ("caches" in window) {
        await caches.delete(API_CACHE_NAME);
    }
}

// --- Temporary migration aliases (removed in T22) -------------------------
// Kept so call sites not yet migrated to `getAccessToken`/`setSession`/`clearSession`
// still compile.

/** @deprecated Use {@link getAccessToken}. */
export function getToken(): string | null {
    return getAccessToken();
}

/** @deprecated Use {@link setSession}. Sets only the access token. */
export function setToken(token: string): void {
    ensureInitialized();
    accessToken = token;
    localStorage.setItem(ACCESS_TOKEN_KEY, token);
}

/** @deprecated Use {@link clearSession}. */
export function clearToken(): void {
    clearSession();
}
