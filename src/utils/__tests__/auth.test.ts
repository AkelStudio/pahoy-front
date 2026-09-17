import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const ACCESS_KEY = "pahoy_access_token";
const REFRESH_KEY = "pahoy_refresh_token";

type AuthModule = typeof import("@/utils/auth");

/** Re-import a fresh module so module-level token state does not leak between tests. */
async function loadAuth(): Promise<AuthModule> {
    vi.resetModules();
    return import("@/utils/auth");
}

describe("auth session store", () => {
    beforeEach(() => {
        localStorage.clear();
        vi.restoreAllMocks();
    });

    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it("persists both tokens via setSession and exposes them", async () => {
        const auth = await loadAuth();

        auth.setSession("access-1", "refresh-1");

        expect(auth.getAccessToken()).toBe("access-1");
        expect(auth.getRefreshToken()).toBe("refresh-1");
        expect(localStorage.getItem(ACCESS_KEY)).toBe("access-1");
        expect(localStorage.getItem(REFRESH_KEY)).toBe("refresh-1");
    });

    it("hydrates tokens already in localStorage", async () => {
        localStorage.setItem(ACCESS_KEY, "stored-access");
        localStorage.setItem(REFRESH_KEY, "stored-refresh");

        const auth = await loadAuth();

        expect(auth.getAccessToken()).toBe("stored-access");
        expect(auth.getRefreshToken()).toBe("stored-refresh");
    });

    it("rotates and persists the new refresh token on refreshAccess", async () => {
        const auth = await loadAuth();
        auth.setSession("old-access", "old-refresh");

        const fetchMock = vi.fn().mockResolvedValue({
            ok: true,
            json: async () => ({ accessToken: "new-access", refreshToken: "new-refresh" }),
        });
        vi.stubGlobal("fetch", fetchMock);

        await auth.refreshAccess();

        expect(fetchMock).toHaveBeenCalledTimes(1);
        const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
        expect(url).toMatch(/\/v1\/auth\/refresh$/);
        expect(init.method).toBe("POST");
        expect(JSON.parse(init.body as string)).toEqual({ refreshToken: "old-refresh" });
        expect(new Headers(init.headers).get("Authorization")).toBeNull();
        expect(auth.getAccessToken()).toBe("new-access");
        expect(auth.getRefreshToken()).toBe("new-refresh");
        expect(localStorage.getItem(REFRESH_KEY)).toBe("new-refresh");
    });

    it("de-duplicates concurrent refreshes into a single request", async () => {
        const auth = await loadAuth();
        auth.setSession("access", "refresh");

        let resolveFetch!: (value: unknown) => void;
        const fetchMock = vi.fn().mockReturnValue(
            new Promise((resolve) => {
                resolveFetch = resolve;
            }),
        );
        vi.stubGlobal("fetch", fetchMock);

        const first = auth.refreshAccess();
        const second = auth.refreshAccess();
        expect(fetchMock).toHaveBeenCalledTimes(1);

        resolveFetch({
            ok: true,
            json: async () => ({ accessToken: "access-2", refreshToken: "refresh-2" }),
        });
        await Promise.all([first, second]);

        expect(fetchMock).toHaveBeenCalledTimes(1);
        expect(auth.getRefreshToken()).toBe("refresh-2");

        // A later refresh starts a new request rather than reusing the settled one.
        const nextFetch = vi.fn().mockResolvedValue({
            ok: true,
            json: async () => ({ accessToken: "access-3", refreshToken: "refresh-3" }),
        });
        vi.stubGlobal("fetch", nextFetch);
        await auth.refreshAccess();
        expect(nextFetch).toHaveBeenCalledTimes(1);
    });

    it("clears the session and emits session-ended when refresh fails", async () => {
        const auth = await loadAuth();
        auth.setSession("access", "refresh");
        const listener = vi.fn();
        auth.onSessionEnded(listener);

        vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 401 }));

        await expect(auth.refreshAccess()).rejects.toThrow("Session ended");

        expect(auth.getAccessToken()).toBeNull();
        expect(auth.getRefreshToken()).toBeNull();
        expect(localStorage.getItem(ACCESS_KEY)).toBeNull();
        expect(localStorage.getItem(REFRESH_KEY)).toBeNull();
        expect(listener).toHaveBeenCalledTimes(1);
    });

    it("rejects refresh without a refresh token", async () => {
        const auth = await loadAuth();

        await expect(auth.refreshAccess()).rejects.toThrow("No refresh token");
    });

    it("separates quiet clearSession from notifying endSession", async () => {
        const auth = await loadAuth();
        const listener = vi.fn();
        auth.onSessionEnded(listener);

        auth.setSession("access", "refresh");
        auth.clearSession();
        expect(listener).not.toHaveBeenCalled();
        expect(auth.getAccessToken()).toBeNull();

        auth.setSession("access", "refresh");
        auth.endSession();
        expect(listener).toHaveBeenCalledTimes(1);
    });

    it("unsubscribes session-ended listeners", async () => {
        const auth = await loadAuth();
        const listener = vi.fn();
        const unsubscribe = auth.onSessionEnded(listener);

        unsubscribe();
        auth.endSession();

        expect(listener).not.toHaveBeenCalled();
    });

    it("notifies session-cleared listeners on logout", async () => {
        const auth = await loadAuth();
        const listener = vi.fn();
        const unsubscribe = auth.onSessionCleared(listener);

        auth.setSession("access-1", "refresh-1");
        auth.clearSession();

        expect(listener).toHaveBeenCalledTimes(1);
        expect(auth.getAccessToken()).toBeNull();
        expect(localStorage.getItem(ACCESS_KEY)).toBeNull();

        unsubscribe();
        auth.clearSession();
        expect(listener).toHaveBeenCalledTimes(1);
    });
});
