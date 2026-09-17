import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { CurrencySelector } from "@/components/application/currency-selector/CurrencySelector";

describe("CurrencySelector", () => {
    it("renders every currency and marks the selected one", () => {
        render(<CurrencySelector value="USD" onChange={vi.fn()} />);

        expect(screen.getByRole("button", { name: "Dólar ($)" })).toHaveAttribute(
            "aria-pressed",
            "true",
        );
        expect(screen.getByRole("button", { name: "Bolívar (Bs)" })).toHaveAttribute(
            "aria-pressed",
            "false",
        );
        expect(screen.getByRole("button", { name: "Sol (S/)" })).toBeInTheDocument();
    });

    it("calls onChange with the clicked currency", () => {
        const onChange = vi.fn();
        render(<CurrencySelector value="USD" onChange={onChange} />);

        fireEvent.click(screen.getByRole("button", { name: "Bolívar (Bs)" }));

        expect(onChange).toHaveBeenCalledWith("VES");
    });

    it("disables all options when disabled", () => {
        render(<CurrencySelector value="USD" onChange={vi.fn()} disabled />);

        expect(screen.getByRole("button", { name: "Dólar ($)" })).toBeDisabled();
        expect(screen.getByRole("button", { name: "Sol (S/)" })).toBeDisabled();
    });

    it("shows an error message", () => {
        render(<CurrencySelector value="USD" onChange={vi.fn()} error="Moneda inválida" />);

        expect(screen.getByText("Moneda inválida")).toBeInTheDocument();
    });
});
