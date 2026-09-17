import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { ContractCard } from "../contract-card";
import * as api from "@/utils/api";
import type { Contract } from "@/types/contract";

// Mock the api module
vi.mock("@/utils/api", () => ({
  api: vi.fn(),
}));

const mockContract: Contract = {
  id: "contract-123",
  gigId: "gig-123",
  clientId: "client-uuid",
  status: "Active",
  price: "18",
  priceType: "Hourly",
  currency: "USD",
  createdAt: "2024-01-01T00:00:00Z",
  updatedAt: "2024-01-02T00:00:00Z",
  version: 1,
};

function renderCard(props: {
  isOwnMessage: boolean;
  isClient: boolean;
  gigName?: string;
  contractId?: string;
}) {
  return render(
    <MemoryRouter>
      <ContractCard
        contractId={props.contractId ?? "contract-123"}
        isOwnMessage={props.isOwnMessage}
        isClient={props.isClient}
        timestamp="2024-01-15T14:30:00Z"
        gigName={props.gigName}
      />
    </MemoryRouter>,
  );
}

describe("ContractCard", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders 'Contrato enviado' when talent sent it (isOwnMessage && !isClient)", () => {
    renderCard({ isOwnMessage: true, isClient: false });

    expect(screen.getByText("Contrato enviado")).toBeInTheDocument();
    expect(screen.getByText("Contrato enviado")).toHaveClass("text-brand-red");
  });

  it("displays timestamp when talent sent contract", () => {
    renderCard({ isOwnMessage: true, isClient: false });

    // Should show formatted timestamp
    const timestamps = screen.getAllByText(/\d{2}\/\d{2}\/\d{4}|Hace|Ahora/);
    expect(timestamps.length).toBeGreaterThan(0);
  });

  it("shows loading state when client is viewing and contract is loading", () => {
    (api.api as any).mockImplementation(
      () => new Promise(() => {
        /* Never resolves */
      }),
    );

    renderCard({ isOwnMessage: false, isClient: true });

    // Should show skeleton loaders
    const skeletons = screen.getAllByRole("generic").filter((el) =>
      el.className.includes("animate-pulse"),
    );
    expect(skeletons.length).toBeGreaterThan(0);
  });

  it("fetches and displays contract details for client", async () => {
    (api.api as any).mockResolvedValueOnce(mockContract);

    renderCard({
      isOwnMessage: false,
      isClient: true,
      gigName: "Reparación de aires y neveras",
    });

    // Wait for contract to load
    await waitFor(() => {
      expect(screen.getByText("Contrato")).toBeInTheDocument();
    });

    // Check contract details are displayed
    expect(
      screen.getByText("Reparación de aires y neveras"),
    ).toBeInTheDocument();
    expect(screen.getByText("$18")).toBeInTheDocument();
    expect(screen.getByText("por hora")).toBeInTheDocument();
    expect(screen.getByText("Activo")).toBeInTheDocument();
  });

  it("shows error message when contract fetch fails", async () => {
    (api.api as any).mockRejectedValueOnce(new Error("API Error"));

    renderCard({ isOwnMessage: false, isClient: true });

    // Wait for error message
    await waitFor(() => {
      expect(
        screen.getByText("Detalles del contrato no disponibles"),
      ).toBeInTheDocument();
    });
  });

  it("calls api with the /v1 retrieve endpoint", async () => {
    (api.api as any).mockResolvedValueOnce(mockContract);

    renderCard({ isOwnMessage: false, isClient: true });

    await waitFor(() => {
      expect(api.api).toHaveBeenCalledWith(
        "/contracts/retrieve/contract-123",
      );
    });
  });

  it("does not fetch contract when talent sent it", () => {
    (api.api as any).mockResolvedValueOnce(mockContract);

    renderCard({ isOwnMessage: true, isClient: false });

    // Should NOT call api
    expect(api.api).not.toHaveBeenCalled();
  });

  it("displays 'Ver contrato' button", async () => {
    (api.api as any).mockResolvedValueOnce(mockContract);

    renderCard({ isOwnMessage: false, isClient: true });

    await waitFor(() => {
      expect(screen.getByText("Ver contrato")).toBeInTheDocument();
    });
  });

  it("displays correct status label for different statuses", async () => {
    const cases: Array<[Contract["status"], string]> = [
      ["Active", "Activo"],
      ["Confirmed", "Confirmado"],
      ["Proposal", "Propuesta"],
    ];

    for (const [status, label] of cases) {
      vi.clearAllMocks();
      const contract: Contract = { ...mockContract, status };
      (api.api as any).mockResolvedValue(Promise.resolve(contract));

      const { unmount } = renderCard({
        isOwnMessage: false,
        isClient: true,
        contractId: `contract-${status}`,
      });

      await waitFor(() => {
        expect(screen.getByText(label)).toBeInTheDocument();
      });

      unmount();
    }
  });

  it("displays price type correctly for fixed prices", async () => {
    const contractWithFixedPrice: Contract = {
      ...mockContract,
      priceType: "Fixed",
    };
    (api.api as any).mockResolvedValue(Promise.resolve(contractWithFixedPrice));

    renderCard({ isOwnMessage: false, isClient: true });

    await waitFor(() => {
      const priceTypeText = screen.getByText("por servicio");
      expect(priceTypeText).toBeInTheDocument();
    });
  });
});
