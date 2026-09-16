import { describe, expect, it } from "vitest";
import {
    CONTRACT_STATUS_LABELS,
    CONTRACT_TIMELINE_STEPS,
    PRICE_TYPE_LABELS,
    contractStatusLabel,
    priceTypeLabel,
    toApiPriceType,
} from "@/utils/enums";

describe("enum labels", () => {
    it("maps price types to Spanish", () => {
        expect(PRICE_TYPE_LABELS).toEqual({ Fixed: "Fijo", Hourly: "Por hora" });
        expect(priceTypeLabel("Fixed")).toBe("Fijo");
        expect(priceTypeLabel("Hourly")).toBe("Por hora");
    });

    it("maps contract statuses to Spanish", () => {
        expect(contractStatusLabel("Proposal")).toBe("Propuesta");
        expect(contractStatusLabel("Active")).toBe("Activo");
        expect(contractStatusLabel("Concluded")).toBe("Concluido");
        expect(contractStatusLabel("Confirmed")).toBe("Confirmado");
        expect(contractStatusLabel("Dispute")).toBe("Disputa");
        expect(contractStatusLabel("Canceled")).toBe("Cancelado");
        expect(Object.keys(CONTRACT_STATUS_LABELS)).toHaveLength(6);
    });

    it("passes through unknown values and handles empty", () => {
        expect(priceTypeLabel("Weird")).toBe("Weird");
        expect(contractStatusLabel(undefined)).toBe("");
        expect(priceTypeLabel(null)).toBe("");
    });

    it("uses English keys for the timeline", () => {
        expect(CONTRACT_TIMELINE_STEPS.map((s) => s.key)).toEqual([
            "Proposal",
            "Active",
            "Confirmed",
            "Concluded",
        ]);
        expect(CONTRACT_TIMELINE_STEPS[0].label).toBe("Propuesta enviada");
    });

    it("maps legacy/Spanish price types to the API enum", () => {
        expect(toApiPriceType("Horas")).toBe("Hourly");
        expect(toApiPriceType("Fijo")).toBe("Fixed");
        expect(toApiPriceType("Hourly")).toBe("Hourly");
        expect(toApiPriceType(undefined)).toBe("Fixed");
    });
});