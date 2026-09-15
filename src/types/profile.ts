/** `ProfileResponse` — `GET /v1/profile/retrieve`, `PATCH /v1/profile/update`. */
export interface Profile {
    id: string;
    userId: string;
    firstName: string | null;
    lastName: string | null;
    /** `YYYY-MM-DD`. */
    birthDate: string | null;
    bio: string | null;
    documentId: string | null;
    phoneNumber?: string | null;
    profilePic: string | null;
    kycVerified: boolean;
    kycVerifiedDate?: string | null;
    onboardingComplete: boolean;
    gigCount: number;
    createdAt: string;
    updatedAt: string;
    version: number;
}

/**
 * `PATCH /v1/profile/update` body. The first update (onboarding) must include
 * `firstName`, `lastName`, `birthDate`, and `documentId`.
 */
export interface ProfileUpdatePayload {
    firstName?: string;
    lastName?: string;
    birthDate?: string;
    bio?: string;
    documentId?: string;
    phoneNumber?: string;
    /** Storage key returned by `uploadFile(..., "profile")`. */
    profilePic?: string;
}
