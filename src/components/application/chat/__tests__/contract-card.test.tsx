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

  it("renders the proposal details and an edit action for the sender", async () => {
    (api.api as any).mockResolvedValueOnce({ ...mockContract, status: "Proposal" });

    renderCard({ isOwnMessage: true, isClient: false });

    await waitFor(() => {
      expect(screen.getByText("Propuesta de contrato")).toBeInTheDocument();
    });
    expect(screen.getByText("$18")).toBeInTheDocument();
    expect(screen.getByText("Editar propuesta")).toBeInTheDocument();
    expect(screen.getByText("Ver contrato")).toBeInTheDocument();
  });

  it("hides the edit action for the sender once the proposal is not editable", async () => {
    (api.api as any).mockResolvedValueOnce(mockContract); // Active

    renderCard({ isOwnMessage: true, isClient: false });

    await waitFor(() => {
      expect(screen.getByText("$18")).toBeInTheDocument();
    });
    expect(screen.queryByText("Editar propuesta")).not.toBeInTheDocument();
  });

  it("shows the client name to the sender when the contract has a client", async () => {
    (api.api as any).mockResolvedValueOnce({
      ...mockContract,
      status: "Active",
      client: { firstName: "Ana", lastName: "Pérez", profilePic: null, kycVerified: false },
    });

    renderCard({ isOwnMessage: true, isClient: false });

    await waitFor(() => {
      expect(screen.getByText(/Ana Pérez/)).toBeInTheDocument();
    });
  });

  it("displays timestamp for the sender", async () => {
    (api.api as any).mockResolvedValueOnce(mockContract);

    renderCard({ isOwnMessage: true, isClient: false });

    await waitFor(() => {
      expect(screen.getByText("$18")).toBeInTheDocument();
    });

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

  it("fetches the contract when the sender views it", async () => {
    (api.api as any).mockResolvedValueOnce(mockContract);

    renderCard({ isOwnMessage: true, isClient: false });

    await waitFor(() => {
      expect(api.api).toHaveBeenCalledWith(
        "/contracts/retrieve/contract-123",
      );
    });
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
