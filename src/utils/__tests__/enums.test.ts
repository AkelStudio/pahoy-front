import { describe, expect, it } from "vitest";
import {
    CONTRACT_STATUS_LABELS,
    CONTRACT_TIMELINE_STEPS,
    PRICE_TYPE_LABELS,
    PRICE_TYPE_UNITS,
    contractStatusLabel,
    priceTypeLabel,
    priceTypeUnit,
} from "@/utils/enums";

describe("enum labels", () => {
    it("maps price types to Spanish", () => {
        expect(PRICE_TYPE_LABELS).toEqual({ Fixed: "Por servicio", Hourly: "Por hora" });
        expect(priceTypeLabel("Fixed")).toBe("Por servicio");
        expect(priceTypeLabel("Hourly")).toBe("Por hora");
    });

    it("maps price-type units for inline use", () => {
        expect(PRICE_TYPE_UNITS).toEqual({ Fixed: "servicio", Hourly: "hora" });
        expect(priceTypeUnit("Fixed")).toBe("servicio");
        expect(priceTypeUnit("Hourly")).toBe("hora");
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
        expect(priceTypeUnit("Weird")).toBe("Weird");
        expect(priceTypeUnit(undefined)).toBe("");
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
});