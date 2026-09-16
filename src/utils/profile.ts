import type { Profile, ProfileUpdatePayload } from "@/types/profile";
import { api, ApiError } from "@/utils/api";

/**
 * OCC-aware profile writes for `PATCH /v1/profile/update`.
 *
 * Like `/auth/update-location`, the endpoint requires `If-Match` (428 when
 * missing) and rejects a stale version (412). The response returns the updated
 * profile with an incremented `version`.
 *
 * Onboarding is derived server-side: the first update must include
 * `firstName`, `lastName`, `birthDate`, and `documentId`; the client must **not**
 * send `onboardingComplete`.
 */

let profileVersion: number | null = null;

export function getProfileVersion(): number | null {
    return profileVersion;
}

export function setProfileVersion(version: number): void {
    profileVersion = version;
}

export function clearProfileVersion(): void {
    profileVersion = null;
}

async function fetchVersion(): Promise<number> {
    const profile = await api<Profile>("/profile/retrieve");
    profileVersion = profile.version;
    return profile.version;
}

/** Cached `Profile.version`, fetching `/profile/retrieve` when unknown. */
export async function ensureProfileVersion(): Promise<number> {
    if (profileVersion !== null) return profileVersion;
    return fetchVersion();
}

/** Update the profile, refreshing the OCC version; retries once on 412/428. */
export async function updateProfile(payload: ProfileUpdatePayload): Promise<Profile> {
    const version = await ensureProfileVersion();

    try {
        const profile = await api<Profile>("/profile/update", {
            method: "PATCH",
            ifMatch: version,
            body: payload,
        });
        profileVersion = profile.version;
        return profile;
    } catch (err) {
        if (err instanceof ApiError && (err.status === 412 || err.status === 428)) {
            const fresh = err.currentVersion ?? (await fetchVersion());
            profileVersion = fresh;
            const profile = await api<Profile>("/profile/update", {
                method: "PATCH",
                ifMatch: fresh,
                body: payload,
            });
            profileVersion = profile.version;
            return profile;
        }
        throw err;
    }
}
