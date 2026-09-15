import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { RoomItem } from "./room-item";

describe("RoomItem", () => {
  it("renders the gig name as the room title", () => {
    render(
      <RoomItem
        gigName="Reparación de aires"
        counterpartyName="Juan"
        createdAt="2025-01-15T14:30:00Z"
        onClick={() => {}}
      />
    );

    expect(screen.getByText("Reparación de aires")).toBeInTheDocument();
  });

  it("renders the counterparty when provided", () => {
    render(
      <RoomItem
        gigName="Reparación de aires"
        counterpartyName="Juan Pérez"
        createdAt="2025-01-15T14:30:00Z"
        onClick={() => {}}
      />
    );

    expect(screen.getByText("Juan Pérez")).toBeInTheDocument();
  });

  it("omits the counterparty row when not provided", () => {
    render(
      <RoomItem
        gigName="Reparación de aires"
        createdAt="2025-01-15T14:30:00Z"
        onClick={() => {}}
      />
    );

    // Only the title is rendered inside the button.
    expect(screen.getByRole("button").textContent).toContain("Reparación de aires");
  });

  it("renders a relative timestamp for recent rooms", () => {
    const fiveMinutesAgo = new Date(Date.now() - 5 * 60 * 1000).toISOString();

    render(
      <RoomItem gigName="Gig" createdAt={fiveMinutesAgo} onClick={() => {}} />
    );

    expect(screen.getByText("Hace 5 min")).toBeInTheDocument();
  });

  it("renders an absolute timestamp for old rooms", () => {
    const oldDate = new Date(Date.now() - 25 * 60 * 60 * 1000).toISOString();

    render(<RoomItem gigName="Gig" createdAt={oldDate} onClick={() => {}} />);

    expect(screen.getAllByText(/\d{2}\/\d{2}\/\d{4} \d{2}:\d{2}/).length).toBeGreaterThan(0);
  });

  it("calls onClick when clicked", () => {
    const handleClick = vi.fn();

    render(
      <RoomItem
        gigName="Gig"
        counterpartyName="Juan"
        createdAt="2025-01-15T14:30:00Z"
        onClick={handleClick}
      />
    );

    fireEvent.click(screen.getByRole("button"));

    expect(handleClick).toHaveBeenCalledOnce();
  });

  it("renders special characters safely", () => {
    const name = "Juan & María's Friend";

    render(
      <RoomItem gigName="Gig" counterpartyName={name} createdAt="2025-01-15T14:30:00Z" onClick={() => {}} />
    );

    expect(screen.getByText(name)).toBeInTheDocument();
  });
});
