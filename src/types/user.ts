/** `UserResponse` — `GET /v1/auth/user`. */
export interface User {
    id: string;
    username: string;
    email: string;
    /** `[longitude, latitude]` or `null`. Not exposed on most user payloads. */
    location: [number, number] | null;
    isStaff: boolean;
    isActive: boolean;
    createdAt: string;
    /** OCC version (used by `/auth/update-location`). */
    version: number;
}
