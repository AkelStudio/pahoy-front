import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi, type Mock } from "vitest";

vi.mock("@/utils/api", () => ({ api: vi.fn() }));

import { CurrencySelector } from "@/components/application/currency-selector/CurrencySelector";
import { api } from "@/utils/api";
import { __resetCurrencyCacheForTests, loadCurrencies } from "@/utils/currency";

const apiMock = api as unknown as Mock;

const CATALOG = [
    { code: "USD", label: "Dólar", symbol: "$", inlineName: "dólares" },
    { code: "VES", label: "Bolívar", symbol: "Bs", inlineName: "bolívares" },
    { code: "PEN", label: "Sol", symbol: "S/", inlineName: "soles" },
];

function selectElement() {
    return screen.getByRole("combobox", { name: "Moneda" }) as HTMLSelectElement;
}

beforeEach(async () => {
    vi.clearAllMocks();
    __resetCurrencyCacheForTests();
    apiMock.mockResolvedValue({ data: CATALOG });
    await loadCurrencies(true);
});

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
