import { beforeEach, describe, expect, it, vi, type Mock } from "vitest";

vi.mock("@/utils/api", async (importOriginal) => {
    const actual = await importOriginal<typeof import("@/utils/api")>();
    return { ...actual, api: vi.fn() };
});

import { api, ApiError } from "@/utils/api";
import {
    clearUserVersion,
    getUserVersion,
    setUserVersion,
    updateUserLocation,
} from "@/utils/user-location";

const apiMock = api as unknown as Mock;
const coords = { latitude: 19.4326, longitude: -99.1332 };

describe("updateUserLocation (OCC)", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        clearUserVersion();
    });

    it("fetches the version when unknown, PATCHes with If-Match, and stores the new version", async () => {
        apiMock.mockResolvedValueOnce({ version: 5 }).mockResolvedValueOnce({ version: 6 });

        await updateUserLocation(coords);

        expect(apiMock).toHaveBeenNthCalledWith(1, "/auth/user");
        expect(apiMock).toHaveBeenNthCalledWith(2, "/auth/update-location", {
            method: "PATCH",
            ifMatch: 5,
            body: coords,
        });
        expect(getUserVersion()).toBe(6);
    });

    it("uses the cached version without refetching", async () => {
        setUserVersion(3);
        apiMock.mockResolvedValueOnce({ version: 4 });

        await updateUserLocation(coords);

        expect(apiMock).toHaveBeenCalledTimes(1);
        expect(apiMock).toHaveBeenCalledWith("/auth/update-location", {
            method: "PATCH",
            ifMatch: 3,
            body: coords,
        });
        expect(getUserVersion()).toBe(4);
    });

    it("retries once using currentVersion on 412", async () => {
        setUserVersion(3);
        apiMock
            .mockRejectedValueOnce(new ApiError({ status: 412, code: "PRECONDITION_FAILED", currentVersion: 9 }))
            .mockResolvedValueOnce({ version: 10 });

        await updateUserLocation(coords);

        expect(apiMock).toHaveBeenNthCalledWith(2, "/auth/update-location", {
            method: "PATCH",
            ifMatch: 9,
            body: coords,
        });
        expect(getUserVersion()).toBe(10);
    });

    it("re-fetches /auth/user on 428 without a currentVersion, then retries", async () => {
        setUserVersion(2);
        apiMock
            .mockRejectedValueOnce(new ApiError({ status: 428, code: "PRECONDITION_REQUIRED" }))
            .mockResolvedValueOnce({ version: 7 })
            .mockResolvedValueOnce({ version: 8 });

        await updateUserLocation(coords);

        expect(apiMock).toHaveBeenNthCalledWith(2, "/auth/user");
        expect(apiMock).toHaveBeenNthCalledWith(3, "/auth/update-location", {
            method: "PATCH",
            ifMatch: 7,
            body: coords,
        });
        expect(getUserVersion()).toBe(8);
    });

    it("propagates non-OCC errors", async () => {
        setUserVersion(2);
        apiMock.mockRejectedValueOnce(new ApiError({ status: 400, code: "BAD_REQUEST" }));

        await expect(updateUserLocation(coords)).rejects.toBeInstanceOf(ApiError);
        expect(apiMock).toHaveBeenCalledTimes(1);
    });
});
