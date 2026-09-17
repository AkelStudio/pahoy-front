import { beforeEach, describe, expect, it, vi, type Mock } from "vitest";

vi.mock("@/utils/api", () => ({ api: vi.fn() }));

import { api } from "@/utils/api";
import {
    __resetCurrencyCacheForTests,
    currencyInlineName,
    currencyLabel,
    currencySymbol,
    getCurrencies,
    loadCurrencies,
} from "@/utils/currency";

const apiMock = api as unknown as Mock;

const CATALOG = [
    { code: "USD", label: "Dólar", symbol: "$", inlineName: "dólares" },
    { code: "VES", label: "Bolívar", symbol: "Bs", inlineName: "bolívares" },
    { code: "PEN", label: "Sol", symbol: "S/", inlineName: "soles" },
];

beforeEach(() => {
    vi.clearAllMocks();
    __resetCurrencyCacheForTests();
});

describe("currency catalog cache", () => {
    it("falls back to USD before the catalog is loaded", () => {
        expect(getCurrencies().map((entry) => entry.code)).toEqual(["USD"]);
        expect(currencySymbol("VES")).toBe("$");
        expect(currencyLabel("PEN")).toBe("Dólar");
        expect(currencyInlineName("VES")).toBe("dólares");
    });

    it("loads, exposes, and caches the catalog", async () => {
        apiMock.mockResolvedValue({ data: CATALOG });

        const list = await loadCurrencies();

        expect(list).toEqual(CATALOG);
        expect(getCurrencies()).toEqual(CATALOG);
        expect(currencySymbol("VES")).toBe("Bs");
        expect(currencyLabel("PEN")).toBe("Sol");
        expect(currencyInlineName("VES")).toBe("bolívares");

        // Later calls resolve from the cache (no extra request).
        await loadCurrencies();
        expect(apiMock).toHaveBeenCalledTimes(1);
    });

    it("shares the in-flight request between concurrent callers", async () => {
        apiMock.mockResolvedValue({ data: CATALOG });

        await Promise.all([loadCurrencies(), loadCurrencies()]);

        expect(apiMock).toHaveBeenCalledTimes(1);
    });

    it("falls back to USD when the request fails", async () => {
        apiMock.mockRejectedValue(new Error("offline"));

        const list = await loadCurrencies();

        expect(list.map((entry) => entry.code)).toEqual(["USD"]);
        expect(currencySymbol("VES")).toBe("$");
    });

    it("ignores a malformed response and keeps the fallback", async () => {
        apiMock.mockResolvedValue({} as never);

        const list = await loadCurrencies();

        expect(list.map((entry) => entry.code)).toEqual(["USD"]);
    });

    it("refetches when forced", async () => {
        apiMock.mockResolvedValue({ data: CATALOG });

        await loadCurrencies();
        await loadCurrencies(true);

        expect(apiMock).toHaveBeenCalledTimes(2);
    });
});
