import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi, type Mock } from "vitest";

vi.mock("@/utils/api", async (importOriginal) => {
    const actual = await importOriginal<typeof import("@/utils/api")>();
    return { ...actual, api: vi.fn() };
});

vi.mock("@/utils/gig", () => ({
    updateGig: vi.fn(),
    setGigVersion: vi.fn(),
}));

import { ChambasScreen } from "@/pages/chambas-screen";
import { api } from "@/utils/api";
import { setGigVersion, updateGig } from "@/utils/gig";

const apiMock = api as unknown as Mock;
const updateGigMock = updateGig as unknown as Mock;
const setGigVersionMock = setGigVersion as unknown as Mock;

const gig = {
    id: "g1",
    name: "Reparación de aires",
    description: "d",
    gigFrontImg: null,
    gigSecondImg: null,
    gigThirdImg: null,
    price: "100",
    priceType: "Fixed" as const,
    isActive: true,
    tags: null,
    createdAt: "2025-01-01T00:00:00Z",
    updatedAt: "2025-01-01T00:00:00Z",
    version: 3,
};

function renderScreen() {
    return render(
        <MemoryRouter>
            <ChambasScreen />
        </MemoryRouter>
    );
}

describe("ChambasScreen gig active toggle (OCC)", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        apiMock.mockImplementation((path: string) => {
            if (path.startsWith("/gigs/retrieve/")) {
                return Promise.resolve({ ...gig, isActive: true, version: 9 });
            }
            return Promise.resolve({ data: [gig], meta: {} });
        });
    });

    it("records each gig version from the my-gigs read", async () => {
        renderScreen();

        await waitFor(() =>
            expect(setGigVersionMock).toHaveBeenCalledWith("g1", 3)
        );
    });

    it("toggles through updateGig with the new active state", async () => {
        updateGigMock.mockResolvedValue({ ...gig, isActive: false });
        renderScreen();

        const toggle = await screen.findByRole("switch");
        fireEvent.click(toggle);

        await waitFor(() =>
            expect(updateGigMock).toHaveBeenCalledWith("g1", {
                isActive: false,
            })
        );
    });

    it("refetches the row and stores the fresh version when the update fails", async () => {
        updateGigMock.mockRejectedValue(new Error("boom"));
        renderScreen();

        const toggle = await screen.findByRole("switch");
        fireEvent.click(toggle);

        await waitFor(() =>
            expect(apiMock).toHaveBeenCalledWith("/gigs/retrieve/g1")
        );
        await waitFor(() =>
            expect(setGigVersionMock).toHaveBeenCalledWith("g1", 9)
        );
    });
});
