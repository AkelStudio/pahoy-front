import { beforeEach, describe, expect, it, vi, type Mock } from "vitest";

vi.mock("@/utils/api", async (importOriginal) => {
    const actual = await importOriginal<typeof import("@/utils/api")>();
    return { ...actual, api: vi.fn() };
});

import { api, ApiError } from "@/utils/api";
import { clearProfileVersion, getProfileVersion, setProfileVersion, updateProfile } from "@/utils/profile";

const apiMock = api as unknown as Mock;
const payload = { bio: "hola" };

describe("updateProfile (OCC)", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        clearProfileVersion();
    });

    it("fetches the version when unknown, PATCHes with If-Match, and stores the new version", async () => {
        apiMock.mockResolvedValueOnce({ version: 5 }).mockResolvedValueOnce({ version: 6 });

        await updateProfile(payload);

        expect(apiMock).toHaveBeenNthCalledWith(1, "/profile/retrieve");
        expect(apiMock).toHaveBeenNthCalledWith(2, "/profile/update", {
            method: "PATCH",
            ifMatch: 5,
            body: payload,
        });
        expect(getProfileVersion()).toBe(6);
    });

    it("retries once using currentVersion on 412", async () => {
        setProfileVersion(3);
        apiMock
            .mockRejectedValueOnce(new ApiError({ status: 412, code: "PRECONDITION_FAILED", currentVersion: 9 }))
            .mockResolvedValueOnce({ version: 10 });

        await updateProfile(payload);

        expect(apiMock).toHaveBeenNthCalledWith(2, "/profile/update", {
            method: "PATCH",
            ifMatch: 9,
            body: payload,
        });
        expect(getProfileVersion()).toBe(10);
    });

    it("re-fetches /profile/retrieve on 428 without a currentVersion, then retries", async () => {
        setProfileVersion(2);
        apiMock
            .mockRejectedValueOnce(new ApiError({ status: 428, code: "PRECONDITION_REQUIRED" }))
            .mockResolvedValueOnce({ version: 7 })
            .mockResolvedValueOnce({ version: 8 });

        await updateProfile(payload);

        expect(apiMock).toHaveBeenNthCalledWith(2, "/profile/retrieve");
        expect(apiMock).toHaveBeenNthCalledWith(3, "/profile/update", {
            method: "PATCH",
            ifMatch: 7,
            body: payload,
        });
        expect(getProfileVersion()).toBe(8);
    });

    it("propagates non-OCC errors", async () => {
        setProfileVersion(2);
        apiMock.mockRejectedValueOnce(new ApiError({ status: 422, code: "VALIDATION_ERROR" }));

        await expect(updateProfile(payload)).rejects.toBeInstanceOf(ApiError);
        expect(apiMock).toHaveBeenCalledTimes(1);
    });
});
