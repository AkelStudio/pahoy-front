import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from "vitest";

vi.mock("@/utils/auth", () => ({
    getAccessToken: vi.fn(),
    getRefreshToken: vi.fn(),
    refreshAccess: vi.fn(),
}));

import { ApiError, api } from "@/utils/api";
import * as auth from "@/utils/auth";

const getAccessToken = auth.getAccessToken as unknown as Mock;
const getRefreshToken = auth.getRefreshToken as unknown as Mock;
const refreshAccess = auth.refreshAccess as unknown as Mock;

/** Minimal Response stand-in; avoids depending on the runtime `Response`. */
function makeRes(status: number, body?: unknown): Response {
    return {
        ok: status >= 200 && status < 300,
        status,
        statusText: "",
        json: async () => body,
        text: async () => (body === undefined ? "" : JSON.stringify(body)),
    } as unknown as Response;
}

function fetchMockFor(...responses: Response[]): Mock {
    const mock = vi.fn();
    for (const response of responses) mock.mockResolvedValueOnce(response);
    vi.stubGlobal("fetch", mock);
    return mock;
}

async function lastCall(mock: Mock): Promise<[string, RequestInit]> {
    return mock.mock.calls[mock.mock.calls.length - 1] as [string, RequestInit];
}

/** Await a request that must reject and return the thrown error as `ApiError`. */
async function caught(promise: Promise<unknown>): Promise<ApiError> {
    return promise.then(
        () => {
            throw new Error("Expected request to reject");
        },
        (error: unknown) => error as ApiError,
    );
}

describe("api transport", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        getAccessToken.mockReturnValue("access-token");
        getRefreshToken.mockReturnValue(null);
        refreshAccess.mockResolvedValue(undefined);
    });

    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it("parses a {data,meta} envelope and targets the /v1 base", async () => {
        const page = { data: [{ id: "g1" }], meta: { page: 1, pageSize: 20, total: 1, totalPages: 1 } };
        const fetchMock = fetchMockFor(makeRes(200, page));

        const result = await api<typeof page>("/gigs/my-gigs");

        expect(result).toEqual(page);
        const [url] = await lastCall(fetchMock);
        expect(url).toMatch(/\/v1\/gigs\/my-gigs$/);
    });

    it("normalizes missing leading and trailing slashes", async () => {
        const fetchMock = fetchMockFor(makeRes(200, { data: [] }));
        await api("gigs/my-gigs/");
        const [url] = await lastCall(fetchMock);
        expect(url).toMatch(/\/v1\/gigs\/my-gigs$/);
    });

    it("returns undefined for 204 and for an empty body", async () => {
        fetchMockFor(makeRes(204));
        await expect(api("/auth/logout", { method: "POST" })).resolves.toBeUndefined();

        fetchMockFor(makeRes(200));
        await expect(api("/gigs/retrieve/123")).resolves.toBeUndefined();
    });

    it("sends Bearer auth by default and omits it for auth:false", async () => {
        const authed = fetchMockFor(makeRes(200, {}));
        await api("/profile/retrieve");
        const [, authedInit] = await lastCall(authed);
        expect((authedInit.headers as Record<string, string>).Authorization).toBe("Bearer access-token");

        const anon = fetchMockFor(makeRes(200, {}));
        await api("/auth/login", { method: "POST", auth: false, body: {} });
        const [, anonInit] = await lastCall(anon);
        expect((anonInit.headers as Record<string, string>).Authorization).toBeUndefined();
        expect((anonInit.headers as Record<string, string>)["Content-Type"]).toBe("application/json");
    });

    it("passes If-Match and Idempotency-Key through", async () => {
        const fetchMock = fetchMockFor(makeRes(200, {}));
        await api("/gigs/update/g1", {
            method: "PATCH",
            body: { isActive: false },
            ifMatch: 4,
            idempotencyKey: "idem-123",
        });
        const [, init] = await lastCall(fetchMock);
        const headers = init.headers as Record<string, string>;
        expect(headers["If-Match"]).toBe("4");
        expect(headers["Idempotency-Key"]).toBe("idem-123");
    });

    it("maps the {error} envelope and exposes fieldErrors", async () => {
        fetchMockFor(
            makeRes(422, {
                error: {
                    code: "VALIDATION_ERROR",
                    message: "Invalid payload",
                    details: { email: ["must be a valid email"], name: "is required" },
                    currentVersion: 7,
                    requestId: "req-1",
                },
            }),
        );

        const error = await caught(api("/profile/update", { method: "PATCH" }));

        expect(error).toBeInstanceOf(ApiError);
        expect(error.status).toBe(422);
        expect(error.code).toBe("VALIDATION_ERROR");
        expect(error.message).toBe("Invalid payload");
        expect(error.currentVersion).toBe(7);
        expect(error.requestId).toBe("req-1");
        expect(error.fieldErrors).toEqual({
            email: ["must be a valid email"],
            name: ["is required"],
        });
    });

    it("surfaces 412 with currentVersion and 428 by status", async () => {
        fetchMockFor(makeRes(412, { error: { code: "PRECONDITION_FAILED", message: "stale", currentVersion: 9 } }));
        const stale = await caught(api("/gigs/update/g1", { method: "PATCH" }));
        expect(stale.code).toBe("PRECONDITION_FAILED");
        expect(stale.currentVersion).toBe(9);

        fetchMockFor(makeRes(428, { error: { code: "PRECONDITION_REQUIRED", message: "If-Match required" } }));
        const missing = await caught(api("/gigs/update/g1", { method: "PATCH" }));
        expect(missing.code).toBe("PRECONDITION_REQUIRED");
    });

    it("falls back to a status-derived code when the envelope is absent", async () => {
        fetchMockFor(makeRes(500, undefined));
        const error = await caught(api("/gigs/search"));
        expect(error.code).toBe("INTERNAL_ERROR");
        expect(error.fieldErrors._general).toEqual([error.message]);
    });

    it("refreshes once on 401 and retries with the new access token", async () => {
        getAccessToken.mockReset().mockReturnValueOnce("old-access").mockReturnValue("new-access");
        getRefreshToken.mockReturnValue("refresh-1");
        const fetchMock = fetchMockFor(
            makeRes(401, { error: { code: "UNAUTHORIZED", message: "expired" } }),
            makeRes(200, { data: [] }),
        );

        await expect(api("/gigs/search")).resolves.toEqual({ data: [] });

        expect(refreshAccess).toHaveBeenCalledTimes(1);
        expect(fetchMock).toHaveBeenCalledTimes(2);
        const [, retryInit] = await lastCall(fetchMock);
        expect((retryInit.headers as Record<string, string>).Authorization).toBe("Bearer new-access");
    });

    it("does not retry when the refresh fails", async () => {
        getRefreshToken.mockReturnValue("refresh-1");
        refreshAccess.mockRejectedValue(new Error("Session ended"));
        const fetchMock = fetchMockFor(makeRes(401, { error: { code: "UNAUTHORIZED", message: "expired" } }));

        const error = await caught(api("/gigs/search"));

        expect(error.status).toBe(401);
        expect(refreshAccess).toHaveBeenCalledTimes(1);
        expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it("does not refresh for auth:false 401 responses", async () => {
        getRefreshToken.mockReturnValue("refresh-1");
        const fetchMock = fetchMockFor(makeRes(401, { error: { code: "UNAUTHORIZED", message: "bad creds" } }));

        await api("/auth/login", { method: "POST", auth: false, body: {} }).catch(() => undefined);

        expect(refreshAccess).not.toHaveBeenCalled();
        expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it("supports the deprecated positional ApiError constructor", () => {
        const error = new ApiError(400, { id: ["Invalid UUID"] }, "Bad Request");
        expect(error.status).toBe(400);
        expect(error.code).toBe("BAD_REQUEST");
        expect(error.fieldErrors).toEqual({ id: ["Invalid UUID"] });
    });
});
