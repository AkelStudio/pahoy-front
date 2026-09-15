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

export type ContractStatus =
    | "Proposal"
    | "Active"
    | "Concluded"
    | "Confirmed"
    | "Dispute"
    | "Canceled";
