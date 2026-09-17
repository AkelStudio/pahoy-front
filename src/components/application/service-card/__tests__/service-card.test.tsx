import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi, type Mock } from "vitest";

vi.mock("@/utils/api", () => ({ api: vi.fn() }));

import { ServiceCard } from "@/components/application/service-card/service-card";
import { api } from "@/utils/api";
import { __resetCurrencyCacheForTests, loadCurrencies } from "@/utils/currency";

const CATALOG = [
    { code: "USD", label: "Dólar", symbol: "$", inlineName: "dólares" },
    { code: "VES", label: "Bolívar", symbol: "Bs", inlineName: "bolívares" },
    { code: "PEN", label: "Sol", symbol: "S/", inlineName: "soles" },
];

beforeEach(async () => {
    vi.clearAllMocks();
    __resetCurrencyCacheForTests();
    (api as unknown as Mock).mockResolvedValue({ data: CATALOG });
    await loadCurrencies(true);
});

describe("ServiceCard currency", () => {
    it("renders the price with the gig's currency symbol", () => {
        render(
            <MemoryRouter>
                <ServiceCard
                    name="Aire acondicionado"
                    providerName="Ana"
                    price="1500"
                    priceType="Fixed"
                    currency="VES"
                />
            </MemoryRouter>,
        );

        expect(screen.getAllByText("Bs 1,500").length).toBeGreaterThan(0);
    });

    it("defaults to USD when no currency is given", () => {
        render(
            <MemoryRouter>
                <ServiceCard name="Aire acondicionado" providerName="Ana" price="1500" priceType="Fixed" />
            </MemoryRouter>,
        );

        expect(screen.getAllByText("$1,500").length).toBeGreaterThan(0);
    });
});
