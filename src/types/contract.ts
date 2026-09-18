import type { ContractStatus, Currency, PriceType } from "@/types/common";

/** `ContractResponse` — plain contract (no counterparty fields). */
export interface Contract {
    id: string;
    gigId: string;
    clientId: string | null;
    status: ContractStatus;
    price: string | null;
    priceType: PriceType;
    currency: Currency;
    createdAt: string;
    updatedAt: string;
    version: number;
}

/** Enriched `GET /v1/contracts/list` item. */
export interface ContractListItem extends Contract {
    gigName: string;
    gigFrontImage: string | null;
    counterpartyName: string | null;
    counterpartyVerified: boolean | null;
    counterpartyProfilePic: string | null;
}

/** Client profile attached to `GET /v1/contracts/retrieve/:id`. */
export interface ContractClientInfo {
    firstName: string | null;
    lastName: string | null;
    profilePic: string | null;
    kycVerified: boolean;
}

/** Detailed contract (retrieve) — includes the assigned client, if any. */
export interface ContractDetail extends Contract {
    client: ContractClientInfo | null;
}

export interface CreateContractPayload {
    gig: string;
    price?: string;
    priceType?: PriceType;
    currency?: Currency;
}

export interface ContractUpdatePayload {
    status?: ContractStatus;
    price?: string;
    priceType?: PriceType;
}
