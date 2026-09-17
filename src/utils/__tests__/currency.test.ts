import { describe, expect, it } from "vitest";

import {
    CURRENCIES,
    CURRENCY_INLINE_NAMES,
    CURRENCY_LABELS,
    CURRENCY_SYMBOLS,
    currencyInlineName,
    currencyLabel,
    currencySymbol,
} from "@/utils/currency";

describe("currency model", () => {
    it("lists the available currencies in order", () => {
        expect(CURRENCIES).toEqual(["USD", "VES", "PEN"]);
    });

    it("maps codes to labels and symbols", () => {
        expect(CURRENCY_LABELS).toEqual({ USD: "Dólar", VES: "Bolívar", PEN: "Sol" });
        expect(CURRENCY_SYMBOLS).toEqual({ USD: "$", VES: "Bs", PEN: "S/" });
        expect(currencyLabel("VES")).toBe("Bolívar");
        expect(currencySymbol("PEN")).toBe("S/");
    });

    it("maps inline names for hints", () => {
        expect(CURRENCY_INLINE_NAMES.VES).toBe("bolívares");
        expect(currencyInlineName("PEN")).toBe("soles");
    });

    it("falls back to USD for unknown or missing values", () => {
        expect(currencySymbol("EUR")).toBe("$");
        expect(currencySymbol(null)).toBe("$");
        expect(currencyLabel(undefined)).toBe("Dólar");
        expect(currencyInlineName("EUR")).toBe("dólares");
    });
});
