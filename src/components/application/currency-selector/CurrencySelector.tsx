import { useEffect, useState } from "react";

import type { Currency } from "@/types/common";
import { getCurrencies, loadCurrencies, type CurrencyInfo } from "@/utils/currency";

interface CurrencySelectorProps {
    value: Currency;
    onChange: (value: Currency) => void;
    disabled?: boolean;
    /** Accessible label, default "Moneda". */
    label?: string;
}

/**
 * Compact currency dropdown shown as the leading addon of the price input.
 * Options come from the cached backend catalog; the visible text is the symbol.
 */
export function CurrencySelector({
    value,
    onChange,
    disabled = false,
    label = "Moneda",
}: CurrencySelectorProps) {
    const [currencies, setCurrencies] = useState<CurrencyInfo[]>(() => getCurrencies());

    useEffect(() => {
        let active = true;
        loadCurrencies().then((list) => {
            if (active) setCurrencies(list);
        });
        return () => {
            active = false;
        };
    }, []);

    return (
        <select
            aria-label={label}
            disabled={disabled}
            value={value}
            onChange={(event) => onChange(event.target.value as Currency)}
            className="h-8 shrink-0 cursor-pointer rounded-md bg-transparent pl-1 text-sm font-semibold text-secondary outline-none disabled:cursor-not-allowed disabled:opacity-50"
        >
            {currencies.map((option) => (
                <option key={option.code} value={option.code}>
                    {option.symbol}
                </option>
            ))}
        </select>
    );
}
