import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { CurrencySelector } from "@/components/application/currency-selector/CurrencySelector";

function selectElement() {
    return screen.getByRole("combobox", { name: "Moneda" }) as HTMLSelectElement;
}

describe("CurrencySelector", () => {
    it("renders a dropdown with every currency and the selected value", () => {
        render(<CurrencySelector value="USD" onChange={vi.fn()} />);

        expect(selectElement()).toHaveValue("USD");
        expect(Array.from(selectElement().options).map((option) => option.value)).toEqual([
            "USD",
            "VES",
            "PEN",
        ]);
    });

    it("shows the currency symbol as the option text", () => {
        render(<CurrencySelector value="VES" onChange={vi.fn()} />);

        expect(Array.from(selectElement().options).map((option) => option.text)).toEqual([
            "$",
            "Bs",
            "S/",
        ]);
    });

    it("calls onChange with the selected currency", () => {
        const onChange = vi.fn();
        render(<CurrencySelector value="USD" onChange={onChange} />);

        fireEvent.change(selectElement(), { target: { value: "VES" } });

        expect(onChange).toHaveBeenCalledWith("VES");
    });

    it("is disabled when disabled", () => {
        render(<CurrencySelector value="USD" onChange={vi.fn()} disabled />);

        expect(selectElement()).toBeDisabled();
    });
});
