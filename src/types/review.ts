/** `ReviewResponse`. Author names are not exposed; sides are written by their owner. */
export interface Review {
    id: string;
    contractId: string;
    clientReview: string | null;
    clientSatisfaction: number | null;
    talentReview: string | null;
    talentSatisfaction: number | null;
    createdAt: string;
    updatedAt: string;
    version: number;
}

/** `PATCH /v1/reviews/update/:reviewId` body — only your own side. */
export interface ReviewUpdatePayload {
    clientReview?: string;
    clientSatisfaction?: number;
    talentReview?: string;
    talentSatisfaction?: number;
}
