import type { Currency } from "@/types/common";
import { api } from "@/utils/api";

export interface CurrencyInfo {
    code: Currency;
    label: string;
    symbol: string;
    inlineName: string;
}

/**
 * Minimal fallback so amounts never render broken before the catalog loads or
 * if the request fails. The backend catalog is the source of truth.
 */
const USD_FALLBACK: CurrencyInfo = {
    code: "USD",
    label: "Dólar",
    symbol: "$",
    inlineName: "dólares",
};

let catalog: CurrencyInfo[] | null = null;
let inFlight: Promise<CurrencyInfo[]> | null = null;

/**
 * Fetches `/v1/currencies` once and caches it. Concurrent callers share the
 * in-flight request; later calls resolve from the cache (pass `force` to refetch).
 */
export function loadCurrencies(force = false): Promise<CurrencyInfo[]> {
    if (catalog && !force) return Promise.resolve(catalog);
    if (inFlight && !force) return inFlight;

    inFlight = api<{ data: CurrencyInfo[] }>("/currencies")
        .then((res) => {
            if (Array.isArray(res.data)) catalog = res.data;
            return catalog ?? [USD_FALLBACK];
        })
        .catch(() => catalog ?? [USD_FALLBACK])
        .finally(() => {
            inFlight = null;
        });

    return inFlight;
}

/** Cached catalog (USD-only until the first load completes). */
export function getCurrencies(): CurrencyInfo[] {
    return catalog ?? [USD_FALLBACK];
}

function find(value: Currency | string | null | undefined): CurrencyInfo | undefined {
    if (!value || !catalog) return undefined;
    return catalog.find((entry) => entry.code === value);
}

/** Symbol for a code, falling back to USD for unknown/legacy values. */
export function currencySymbol(value: Currency | string | null | undefined): string {
    return find(value)?.symbol ?? USD_FALLBACK.symbol;
}

/** Label for a code, falling back to USD for unknown/legacy values. */
export function currencyLabel(value: Currency | string | null | undefined): string {
    return find(value)?.label ?? USD_FALLBACK.label;
}

/** Inline (plural, lowercase) name for a code, falling back to USD. */
export function currencyInlineName(value: Currency | string | null | undefined): string {
    return find(value)?.inlineName ?? USD_FALLBACK.inlineName;
}

/** Test-only: clears the cached catalog and any in-flight request. */
export function __resetCurrencyCacheForTests(): void {
    catalog = null;
    inFlight = null;
}
