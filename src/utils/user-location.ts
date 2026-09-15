import { api, ApiError } from "@/utils/api";
import { type Coordinates, toLocationPayload } from "@/utils/coordinates";

/**
 * OCC-aware location updates for `PATCH /v1/auth/update-location`.
 *
 * The endpoint requires an `If-Match` header (428 when missing) and rejects a
 * stale version (412). The response returns the updated user with an incremented
 * `version`; it does **not** echo `location` (PostGIS is not exposed on
 * `/auth/user`), so callers use the submitted coordinates for UI state.
 */

let userVersion: number | null = null;

export function getUserVersion(): number | null {
    return userVersion;
}

export function setUserVersion(version: number): void {
    userVersion = version;
}

export function clearUserVersion(): void {
    userVersion = null;
}

async function fetchVersion(): Promise<number> {
    const user = await api<{ version: number }>("/auth/user");
    userVersion = user.version;
    return user.version;
}

/** Cached `User.version`, fetching `/auth/user` when unknown. */
export async function ensureUserVersion(): Promise<number> {
    if (userVersion !== null) return userVersion;
    return fetchVersion();
}

/** Update the signed-in user's location, refreshing the OCC version. */
export async function updateUserLocation(coords: Coordinates): Promise<void> {
    const body = toLocationPayload(coords);
    const version = await ensureUserVersion();

    try {
        const user = await api<{ version: number }>("/auth/update-location", {
            method: "PATCH",
            ifMatch: version,
            body,
        });
        userVersion = user.version;
    } catch (err) {
        // 428 = no/again-required version, 412 = stale version: refresh and retry once.
        if (err instanceof ApiError && (err.status === 412 || err.status === 428)) {
            const fresh = err.currentVersion ?? (await fetchVersion());
            userVersion = fresh;
            const user = await api<{ version: number }>("/auth/update-location", {
                method: "PATCH",
                ifMatch: fresh,
                body,
            });
            userVersion = user.version;
            return;
        }
        throw err;
    }
}
