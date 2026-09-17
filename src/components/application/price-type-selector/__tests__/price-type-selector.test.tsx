import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { PriceTypeSelector } from "@/components/application/price-type-selector/PriceTypeSelector";

describe("PriceTypeSelector", () => {
    it("renders both options and marks the selected one", () => {
        render(<PriceTypeSelector value="Fixed" onChange={vi.fn()} />);

        expect(screen.getByRole("button", { name: "Por servicio" })).toHaveAttribute(
            "aria-pressed",
            "true",
        );
        expect(screen.getByRole("button", { name: "Por hora" })).toHaveAttribute(
            "aria-pressed",
            "false",
        );
    });

    it("calls onChange with the clicked value", () => {
        const onChange = vi.fn();
        render(<PriceTypeSelector value="Fixed" onChange={onChange} />);

        fireEvent.click(screen.getByRole("button", { name: "Por hora" }));

        expect(onChange).toHaveBeenCalledWith("Hourly");
    });

    it("disables both options when disabled", () => {
        render(<PriceTypeSelector value="Hourly" onChange={vi.fn()} disabled />);

        expect(screen.getByRole("button", { name: "Por hora" })).toBeDisabled();
        expect(screen.getByRole("button", { name: "Por servicio" })).toBeDisabled();
    });

    it("shows an error message", () => {
        render(
            <PriceTypeSelector value="Fixed" onChange={vi.fn()} error="Tipo de precio inválido" />,
        );

        expect(screen.getByText("Tipo de precio inválido")).toBeInTheDocument();
    });
});
