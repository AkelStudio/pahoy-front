import type { PriceType } from "@/types/common";
import { PRICE_TYPE_LABELS } from "@/utils/enums";

interface PriceTypeSelectorProps {
    value: PriceType;
    onChange: (value: PriceType) => void;
    disabled?: boolean;
    error?: string;
    label?: string;
}

const OPTIONS: readonly PriceType[] = ["Fixed", "Hourly"];

/**
 * Controlled Fixed/Hourly selector shared by the gig create/edit screens and the
 * contract proposal modal. Labels come from `PRICE_TYPE_LABELS` so wording stays
 * consistent app-wide.
 */
export function PriceTypeSelector({
    value,
    onChange,
    disabled = false,
    error,
    label = "Tipo de precio",
}: PriceTypeSelectorProps) {
    return (
        <div className="flex flex-col gap-1.5">
            <span className="text-sm font-medium text-secondary">{label}</span>
            <div
                className="flex gap-2"
                role="group"
                aria-label={label}
                aria-invalid={error ? true : undefined}
            >
                {OPTIONS.map((option) => {
                    const isSelected = value === option;
                    return (
                        <button
                            key={option}
                            type="button"
                            disabled={disabled}
                            aria-pressed={isSelected}
                            onClick={() => onChange(option)}
                            className={`flex-1 rounded-lg px-4 py-2.5 text-sm font-semibold transition-colors ${
                                isSelected
                                    ? "bg-brand-solid text-white shadow-xs"
                                    : "bg-primary text-secondary ring-1 ring-primary ring-inset hover:bg-primary_hover"
                            } disabled:cursor-not-allowed disabled:opacity-50`}
                        >
                            {PRICE_TYPE_LABELS[option]}
                        </button>
                    );
                })}
            </div>
            {error && <span className="text-sm text-error-primary">{error}</span>}
        </div>
    );
}
