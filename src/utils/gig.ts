import type { Gig, GigCreatePayload, GigUpdatePayload } from "@/types/gig";
import { api, ApiError } from "@/utils/api";

/**
 * Gig writes (`POST /v1/gigs/create`, `PATCH /v1/gigs/update/:gigId`).
 *
 * Updates are OCC-guarded: `If-Match` with the gig's `version` (428 when missing,
 * 412 when stale). Versions are cached per gig id from reads/creates; a 412/428
 * refreshes the version and retries once.
 */

const versions = new Map<string, number>();

export function getGigVersion(gigId: string): number | null {
    return versions.get(gigId) ?? null;
}

export function setGigVersion(gigId: string, version: number): void {
    versions.set(gigId, version);
}

export function clearGigVersions(): void {
    versions.clear();
}

async function fetchVersion(gigId: string): Promise<number> {
    const gig = await api<Gig>(`/gigs/retrieve/${gigId}`);
    versions.set(gigId, gig.version);
    return gig.version;
}

/** Cached gig version, fetching the gig when unknown. */
export async function ensureGigVersion(gigId: string): Promise<number> {
    const cached = versions.get(gigId);
    if (cached !== undefined) return cached;
    return fetchVersion(gigId);
}

/** Create a gig and record its version. */
export async function createGig(payload: GigCreatePayload): Promise<Gig> {
    const gig = await api<Gig>("/gigs/create", { method: "POST", body: payload });
    versions.set(gig.id, gig.version);
    return gig;
}

/** Update a gig with OCC; refreshes the version and retries once on 412/428. */
export async function updateGig(gigId: string, payload: GigUpdatePayload): Promise<Gig> {
    const version = await ensureGigVersion(gigId);

    try {
        const gig = await api<Gig>(`/gigs/update/${gigId}`, {
            method: "PATCH",
            ifMatch: version,
            body: payload,
        });
        versions.set(gigId, gig.version);
        return gig;
    } catch (err) {
        if (err instanceof ApiError && (err.status === 412 || err.status === 428)) {
            const fresh = err.currentVersion ?? (await fetchVersion(gigId));
            versions.set(gigId, fresh);
            const gig = await api<Gig>(`/gigs/update/${gigId}`, {
                method: "PATCH",
                ifMatch: fresh,
                body: payload,
            });
            versions.set(gigId, gig.version);
            return gig;
        }
        throw err;
    }
}
