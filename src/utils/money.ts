/**
 * Money formatting for the `/v1` contract, where prices cross the wire as
 * decimal **strings** (`"1500"`, `"1500.50"`). Formatting is done on the string
 * itself — never via `parseFloat`/`Number` arithmetic (ADR 0006).
 */

/**
 * Formats a decimal money string for display.
 *
 * - `"1500"` → `"$1,500"`, `"1500.5"` → `"$1,500.50"`, `"1000000"` → `"$1,000,000"`.
 * - `"1500.00"` → `"$1,500"` (no zero-padding, matching the API's own semantics).
 * - Non-numeric input is returned unchanged; `null`/`undefined`/`""` → `""`.
 */
export function formatMoney(value: string | null | undefined, currencySymbol = "$"): string {
    if (value === null || value === undefined) return "";
    const raw = String(value).trim();
    if (!raw) return "";
    if (!/^-?\d+(\.\d+)?$/.test(raw)) return raw;

    const negative = raw.startsWith("-");
    const unsigned = negative ? raw.slice(1) : raw;
    const [integerPart, decimalPart] = unsigned.split(".");

    const grouped = integerPart.replace(/\B(?=(\d{3})+(?!\d))/g, ",");

    // Keep 2 decimals only when there is a non-zero fraction.
    const hasFraction = decimalPart !== undefined && /[1-9]/.test(decimalPart);
    const decimals = hasFraction ? `.${decimalPart.replace(/0+$/, "").padEnd(2, "0").slice(0, 2)}` : "";

    return `${negative ? "-" : ""}${currencySymbol}${grouped}${decimals}`;
}