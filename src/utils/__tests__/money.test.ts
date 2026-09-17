import { beforeEach, describe, expect, it, vi, type Mock } from "vitest";

vi.mock("@/utils/api", () => ({ api: vi.fn() }));

import { api } from "@/utils/api";
import { __resetCurrencyCacheForTests, loadCurrencies } from "@/utils/currency";
import { formatMoney } from "@/utils/money";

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

describe("formatMoney", () => {
    it("groups thousands and prefixes the currency", () => {
        expect(formatMoney("1500")).toBe("$1,500");
        expect(formatMoney("1000000")).toBe("$1,000,000");
        expect(formatMoney("0")).toBe("$0");
    });

    it("keeps two decimals only when there is a non-zero fraction", () => {
        expect(formatMoney("1500.5")).toBe("$1,500.50");
        expect(formatMoney("1500.25")).toBe("$1,500.25");
        expect(formatMoney("1500.10")).toBe("$1,500.10");
        expect(formatMoney("1500.00")).toBe("$1,500");
    });

    it("handles negatives and per-currency symbols", () => {
        expect(formatMoney("-2500")).toBe("-$2,500");
        expect(formatMoney("1500", "USD")).toBe("$1,500");
        expect(formatMoney("1500", "VES")).toBe("Bs 1,500");
        expect(formatMoney("1500", "PEN")).toBe("S/ 1,500");
    });

    it("falls back to USD for an unknown currency", () => {
        expect(formatMoney("1500", "EUR")).toBe("$1,500");
    });

    it("returns empty for missing values and passes through non-numeric input", () => {
        expect(formatMoney(null)).toBe("");
        expect(formatMoney(undefined)).toBe("");
        expect(formatMoney("")).toBe("");
        expect(formatMoney("  ")).toBe("");
        expect(formatMoney("por acordar")).toBe("por acordar");
    });

    it("does not use floating point arithmetic (very large decimal strings survive)", () => {
        expect(formatMoney("123456789012")).toBe("$123,456,789,012");
    });
});
