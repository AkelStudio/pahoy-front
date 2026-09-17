/** Shared `/v1` contract types. */

export interface PageMeta {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
}

export interface Page<T> {
    data: T[];
    meta: PageMeta;
}

export interface CursorPage<T> {
    data: T[];
    meta: { nextCursor: string | null };
}

/** `{ error: { … } }` envelope. */
export interface ApiErrorEnvelope {
    error: {
        code: string;
        message: string;
        details?: Record<string, string[] | string>;
        currentVersion?: number;
        requestId?: string;
    };
}

export type PriceType = "Fixed" | "Hourly";

/** Currencies available for pricing (ISO 4217 codes). */
export type Currency = "USD" | "VES" | "PEN";

export type ContractStatus =
    | "Proposal"
    | "Active"
    | "Concluded"
    | "Confirmed"
    | "Dispute"
    | "Canceled";
