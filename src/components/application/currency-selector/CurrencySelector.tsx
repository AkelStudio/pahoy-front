import type { Currency } from "@/types/common";
import { CURRENCIES, CURRENCY_SYMBOLS } from "@/utils/currency";

interface CurrencySelectorProps {
    value: Currency;
    onChange: (value: Currency) => void;
    disabled?: boolean;
    /** Accessible label, default "Moneda". */
    label?: string;
}

/**
 * Compact currency dropdown shown as the leading addon of the price input.
 * The visible text is the symbol; the option list carries the currency names.
 */
export function CurrencySelector({
    value,
    onChange,
    disabled = false,
    label = "Moneda",
}: CurrencySelectorProps) {
    return (
        <select
            aria-label={label}
            disabled={disabled}
            value={value}
            onChange={(event) => onChange(event.target.value as Currency)}
            className="h-8 shrink-0 cursor-pointer rounded-md bg-transparent pl-1 text-sm font-semibold text-secondary outline-none disabled:cursor-not-allowed disabled:opacity-50"
        >
            {CURRENCIES.map((option) => (
                <option key={option} value={option}>
                    {CURRENCY_SYMBOLS[option]}
                </option>
            ))}
        </select>
    );
}
