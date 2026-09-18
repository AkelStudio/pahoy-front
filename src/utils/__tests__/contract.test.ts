import { beforeEach, describe, expect, it, vi, type Mock } from "vitest";

vi.mock("@/utils/api", async (importOriginal) => {
    const actual = await importOriginal<typeof import("@/utils/api")>();
    return { ...actual, api: vi.fn() };
});

import { api } from "@/utils/api";
import { acceptContract, createContract, updateContract } from "@/utils/contract";

const apiMock = api as unknown as Mock;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

describe("contract writes", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        apiMock.mockResolvedValue({ id: "c1", version: 1 });
    });

    it("createContract POSTs the payload with the given idempotency key", async () => {
        await createContract({ gig: "g1", price: "150", priceType: "Fixed" }, "key-1");

        expect(apiMock).toHaveBeenCalledWith("/contracts/create", {
            method: "POST",
            body: { gig: "g1", price: "150", priceType: "Fixed" },
            idempotencyKey: "key-1",
        });
    });

    it("createContract generates a fresh key when none is supplied", async () => {
        await createContract({ gig: "g1" });

        const options = apiMock.mock.calls[0][1];
        expect(options.idempotencyKey).toMatch(UUID);
    });

    it("acceptContract PATCHes with If-Match and the idempotency key", async () => {
        await acceptContract("c1", 4, "key-2");

        expect(apiMock).toHaveBeenCalledWith("/contracts/accept/c1", {
            method: "PATCH",
            ifMatch: 4,
            idempotencyKey: "key-2",
        });
    });

    it("updateContract PATCHes price/type with the version as If-Match", async () => {
        await updateContract("c1", 3, { price: "200", priceType: "Hourly" });

        expect(apiMock).toHaveBeenCalledWith("/contracts/update/c1", {
            method: "PATCH",
            body: { price: "200", priceType: "Hourly" },
            ifMatch: 3,
        });
    });
});
