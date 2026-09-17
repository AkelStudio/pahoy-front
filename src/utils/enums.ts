import type { ContractStatus, PriceType } from "@/types/common";

/** English `/v1` enum values → existing Spanish UI copy. */

export const PRICE_TYPE_LABELS: Record<PriceType, string> = {
    Fixed: "Por servicio",
    Hourly: "Por hora",
};

/** Compact unit used inline after an amount ("100 / hora", "100 por servicio"). */
export const PRICE_TYPE_UNITS: Record<PriceType, string> = {
    Fixed: "servicio",
    Hourly: "hora",
};

export const CONTRACT_STATUS_LABELS: Record<ContractStatus, string> = {
    Proposal: "Propuesta",
    Active: "Activo",
    Concluded: "Concluido",
    Confirmed: "Confirmado",
    Dispute: "Disputa",
    Canceled: "Cancelado",
};

/** Contract progress timeline (English keys, Spanish labels). */
export const CONTRACT_TIMELINE_STEPS = [
    { key: "Proposal", label: "Propuesta enviada" },
    { key: "Active", label: "Contrato activo" },
    { key: "Confirmed", label: "Trabajo confirmado" },
    { key: "Concluded", label: "Concluido" },
] as const satisfies ReadonlyArray<{ key: ContractStatus; label: string }>;

export function priceTypeLabel(value: PriceType | string | null | undefined): string {
    return value ? (PRICE_TYPE_LABELS[value as PriceType] ?? value) : "";
}

export function priceTypeUnit(value: PriceType | string | null | undefined): string {
    return value ? (PRICE_TYPE_UNITS[value as PriceType] ?? value) : "";
}

export function contractStatusLabel(value: ContractStatus | string | null | undefined): string {
    return value ? (CONTRACT_STATUS_LABELS[value as ContractStatus] ?? value) : "";
}
