import { beforeEach, describe, expect, it, vi, type Mock } from "vitest";

vi.mock("@/utils/api", async (importOriginal) => {
    const actual = await importOriginal<typeof import("@/utils/api")>();
    return { ...actual, api: vi.fn() };
});

import { api, ApiError } from "@/utils/api";
import {
    clearGigVersions,
    createGig,
    getGigVersion,
    setGigVersion,
    updateGig,
} from "@/utils/gig";

const apiMock = api as unknown as Mock;
const payload = { isActive: false };

describe("gig writes (OCC)", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        clearGigVersions();
    });

    it("createGig POSTs the payload and records the returned version", async () => {
        apiMock.mockResolvedValueOnce({ id: "g1", version: 1 });

        const gig = await createGig({
            name: "G",
            description: "D",
            price: "100",
            priceType: "Fixed",
        });

        expect(gig.id).toBe("g1");
        expect(apiMock).toHaveBeenCalledWith("/gigs/create", {
            method: "POST",
            body: { name: "G", description: "D", price: "100", priceType: "Fixed" },
        });
        expect(getGigVersion("g1")).toBe(1);
    });

    it("updateGig fetches the version when unknown and PATCHes with If-Match", async () => {
        apiMock.mockResolvedValueOnce({ version: 5 }).mockResolvedValueOnce({ version: 6 });

        await updateGig("g1", payload);

        expect(apiMock).toHaveBeenNthCalledWith(1, "/gigs/retrieve/g1");
        expect(apiMock).toHaveBeenNthCalledWith(2, "/gigs/update/g1", {
            method: "PATCH",
            ifMatch: 5,
            body: payload,
        });
        expect(getGigVersion("g1")).toBe(6);
    });

    it("retries once using currentVersion on 412", async () => {
        setGigVersion("g1", 3);
        apiMock
            .mockRejectedValueOnce(new ApiError({ status: 412, code: "PRECONDITION_FAILED", currentVersion: 9 }))
            .mockResolvedValueOnce({ version: 10 });

        await updateGig("g1", payload);

        expect(apiMock).toHaveBeenNthCalledWith(2, "/gigs/update/g1", {
            method: "PATCH",
            ifMatch: 9,
            body: payload,
        });
        expect(getGigVersion("g1")).toBe(10);
    });

    it("propagates non-OCC errors", async () => {
        setGigVersion("g1", 1);
        apiMock.mockRejectedValueOnce(new ApiError({ status: 422, code: "VALIDATION_ERROR" }));

        await expect(updateGig("g1", payload)).rejects.toBeInstanceOf(ApiError);
        expect(apiMock).toHaveBeenCalledTimes(1);
    });
});
