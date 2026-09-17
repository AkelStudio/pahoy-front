import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi, type Mock } from "vitest";

vi.mock("@/utils/api", async (importOriginal) => {
    const actual = await importOriginal<typeof import("@/utils/api")>();
    return { ...actual, api: vi.fn() };
});

import { useContractsList } from "@/hooks/use-contracts-list";
import type { Page } from "@/types/common";
import type { ContractListItem } from "@/types/contract";
import { api } from "@/utils/api";

const apiMock = api as unknown as Mock;

function item(id: string, updatedAt: string): ContractListItem {
    return {
        id,
        gigId: `gig-${id}`,
        clientId: "client-1",
        status: "Active",
        price: "100",
        priceType: "Fixed",
        currency: "USD",
        createdAt: "2024-01-01T00:00:00Z",
        updatedAt,
        version: 1,
        gigName: `Gig ${id}`,
        gigFrontImage: null,
        counterpartyName: "Ana",
        counterpartyVerified: true,
        counterpartyProfilePic: null,
    };
}

function page(data: ContractListItem[], pageNumber = 1, totalPages = 1): Page<ContractListItem> {
    return {
        data,
        meta: { page: pageNumber, pageSize: 20, total: data.length, totalPages },
    };
}

describe("useContractsList (/v1 envelope)", () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it("fetches each status and merges sorted by updatedAt desc", async () => {
        apiMock.mockImplementation((path: string) => {
            if (path.includes("status=Active")) {
                return Promise.resolve(page([item("a1", "2024-01-02T00:00:00Z")], 1, 2));
            }
            return Promise.resolve(page([item("c1", "2024-01-03T00:00:00Z")], 1, 1));
        });

        const { result } = renderHook(() => useContractsList(["Active", "Confirmed"]));

        await waitFor(() => expect(result.current.isLoading).toBe(false));

        expect(apiMock).toHaveBeenCalledWith("/contracts/list?status=Active", expect.anything());
        expect(apiMock).toHaveBeenCalledWith("/contracts/list?status=Confirmed", expect.anything());
        expect(result.current.contracts.map((c) => c.id)).toEqual(["c1", "a1"]);
        expect(result.current.hasMore).toBe(true);
    });

    it("loads the next page for statuses that have more", async () => {
        apiMock.mockImplementation((path: string) => {
            if (path.includes("status=Active&page=2")) {
                return Promise.resolve(page([item("a0", "2023-12-01T00:00:00Z")], 2, 2));
            }
            if (path.includes("status=Active")) {
                return Promise.resolve(page([item("a1", "2024-01-02T00:00:00Z")], 1, 2));
            }
            return Promise.resolve(page([item("c1", "2024-01-03T00:00:00Z")], 1, 1));
        });

        const { result } = renderHook(() => useContractsList(["Active", "Confirmed"]));
        await waitFor(() => expect(result.current.isLoading).toBe(false));

        act(() => result.current.loadMore());

        await waitFor(() => expect(result.current.contracts).toHaveLength(3));
        expect(apiMock).toHaveBeenCalledWith(
            "/contracts/list?status=Active&page=2",
        );
        expect(result.current.hasMore).toBe(false);
    });

    it("surfaces a connection error", async () => {
        apiMock.mockRejectedValue(new Error("offline"));

        const { result } = renderHook(() => useContractsList(["Active"]));

        await waitFor(() => expect(result.current.isLoading).toBe(false));
        expect(result.current.error).toBe("Error de conexión");
    });
});
