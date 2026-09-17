import type { Currency } from "@/types/common";

/** Currencies offered in the UI, in display order. */
export const CURRENCIES: readonly Currency[] = ["USD", "VES", "PEN"];

export const CURRENCY_LABELS: Record<Currency, string> = {
    USD: "Dólar",
    VES: "Bolívar",
    PEN: "Sol",
};

export const CURRENCY_SYMBOLS: Record<Currency, string> = {
    USD: "$",
    VES: "Bs",
    PEN: "S/",
};

/** Lowercase plural used in hints ("En dólares, por servicio"). */
export const CURRENCY_INLINE_NAMES: Record<Currency, string> = {
    USD: "dólares",
    VES: "bolívares",
    PEN: "soles",
};

function isCurrency(value: unknown): value is Currency {
    return typeof value === "string" && (CURRENCIES as readonly string[]).includes(value);
}

/** Symbol for a code, falling back to USD for unknown/legacy values. */
export function currencySymbol(value: Currency | string | null | undefined): string {
    return isCurrency(value) ? CURRENCY_SYMBOLS[value] : CURRENCY_SYMBOLS.USD;
}

/** Label for a code, falling back to USD for unknown/legacy values. */
export function currencyLabel(value: Currency | string | null | undefined): string {
    return isCurrency(value) ? CURRENCY_LABELS[value] : CURRENCY_LABELS.USD;
}

/** Inline (plural, lowercase) name for a code, falling back to USD. */
export function currencyInlineName(value: Currency | string | null | undefined): string {
    return isCurrency(value) ? CURRENCY_INLINE_NAMES[value] : CURRENCY_INLINE_NAMES.USD;
}
