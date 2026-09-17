import type { Currency, PriceType } from "@/types/common";

/** `GigResponse` — `/v1/gigs/list|create|update`. `price` is a decimal string. */
export interface Gig {
    id: string;
    talentId: string;
    name: string;
    description: string;
    gigFrontImg: string | null;
    gigSecondImg: string | null;
    gigThirdImg: string | null;
    price: string;
    priceType: PriceType;
    currency: Currency;
    isActive: boolean;
    tags: string[] | null;
    createdAt: string;
    updatedAt: string;
    version: number;
}

/** `talentInfo` on `GigRetrieveResponse` (no rating/isVerified in `/v1`). */
export interface GigTalentInfo {
    firstName: string | null;
    lastName: string | null;
    bio: string | null;
    profilePic: string | null;
    location: [number, number] | null;
}

export interface GigRetrieve extends Gig {
    talentInfo: GigTalentInfo;
}

export interface GigCreatePayload {
    name: string;
    description: string;
    gigFrontImg?: string;
    gigSecondImg?: string;
    gigThirdImg?: string;
    price: string;
    priceType: PriceType;
    currency?: Currency;
    tags?: string[];
    isActive?: boolean;
}

export type GigUpdatePayload = Partial<GigCreatePayload>;
