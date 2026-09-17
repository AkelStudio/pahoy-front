import type { Currency } from "@/types/common";
import { CURRENCIES, CURRENCY_LABELS, CURRENCY_SYMBOLS } from "@/utils/currency";

interface CurrencySelectorProps {
    value: Currency;
    onChange: (value: Currency) => void;
    disabled?: boolean;
    error?: string;
    label?: string;
}

/**
 * Controlled currency selector shared by the gig create/edit screens.
 * Options and labels come from `utils/currency` so the list stays in one place.
 */
export function CurrencySelector({
    value,
    onChange,
    disabled = false,
    error,
    label = "Moneda",
}: CurrencySelectorProps) {
    return (
        <div className="flex flex-col gap-1.5">
            <span className="text-sm font-medium text-secondary">{label}</span>
            <div
                className="flex flex-wrap gap-2"
                role="group"
                aria-label={label}
                aria-invalid={error ? true : undefined}
            >
                {CURRENCIES.map((option) => {
                    const isSelected = value === option;
                    return (
                        <button
                            key={option}
                            type="button"
                            disabled={disabled}
                            aria-pressed={isSelected}
                            onClick={() => onChange(option)}
                            className={`min-w-[30%] flex-1 rounded-lg px-3 py-2.5 text-sm font-semibold transition-colors ${
                                isSelected
                                    ? "bg-brand-solid text-white shadow-xs"
                                    : "bg-primary text-secondary ring-1 ring-primary ring-inset hover:bg-primary_hover"
                            } disabled:cursor-not-allowed disabled:opacity-50`}
                        >
                            {CURRENCY_LABELS[option]} ({CURRENCY_SYMBOLS[option]})
                        </button>
                    );
                })}
            </div>
            {error && <span className="text-sm text-error-primary">{error}</span>}
        </div>
    );
}
