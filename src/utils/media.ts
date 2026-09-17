import type { MediaPresignResponse, MediaUploadScope } from "@/types/media";
import { api } from "@/utils/api";
import { getAccessToken, getRefreshToken, refreshAccess } from "@/utils/auth";
import { API_BASE } from "@/utils/config";

/**
 * Presigned media uploads: `POST /v1/media/presign` → `PUT` bytes to the
 * returned `url` with exactly the returned `headers` (and **no** Authorization)
 * → send the returned `key` in the resource payload.
 */

export type UploadScope = MediaUploadScope;

export type { MediaPresignResponse };

/** Mirrors the backend allow-list; validated early for UX. */
export const ALLOWED_UPLOAD_TYPES = [
    "image/jpeg",
    "image/png",
    "image/webp",
    "image/gif",
    "application/pdf",
    "video/mp4",
    "text/plain",
] as const;

/** Matches the backend `X-Presigned-Size-Limit` (10 MiB). */
export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

/**
 * Upload `file` and return the storage `key` to send in the resource payload.
 * Throws a descriptive `Error` for disallowed types, oversized files, or a
 * failed direct `PUT`.
 */
export async function uploadFile(file: Blob, scope: UploadScope): Promise<string> {
    if (file.type && !(ALLOWED_UPLOAD_TYPES as readonly string[]).includes(file.type)) {
        throw new Error(`Unsupported file type: ${file.type}`);
    }
    if (file.size > MAX_UPLOAD_BYTES) {
        throw new Error("File is too large (max 10 MB)");
    }

    const presign = await api<MediaPresignResponse>("/media/presign", {
        method: "POST",
        body: { contentType: file.type, scope, size: file.size },
    });

    const put = await fetch(presign.url, {
        method: "PUT",
        headers: presign.headers,
        body: file,
    });

    if (!put.ok) {
        throw new Error(`Upload failed (${put.status})`);
    }

    return presign.key;
}

// --- Media reads (ADR 0011) ----------------------------------------------
// Stored media values are S3 object keys (`<userId>/<scope>/<file>`), never
// URLs. The API resolves them: GET /v1/media/<key> → 302 presigned GET.

function mediaApiUrl(key: string): string {
    return `${API_BASE}/media/${key.replace(/^\/+/, "")}`;
}

/**
 * Resolves a stored media `key` to a fetchable URL.
 *
 * Absolute URLs (`http:`, `blob:`, `data:`) are returned unchanged so callers
 * can pass either a key or an already-resolved URL (e.g. a fresh object URL).
 */
export function mediaUrl(key: string | null | undefined): string | undefined {
    if (!key) return undefined;
    if (/^[a-z][a-z0-9+.-]*:/i.test(key)) return key;
    return mediaApiUrl(key);
}

/** `message` attachments are private (Bearer required); `profile`/`gig` are public. */
export function isPrivateMedia(key: string): boolean {
    return key.split("/")[1] === "message";
}

/**
 * Fetches a private media object with the current access token (refreshing once
 * on 401) and returns a blob object URL. Callers must revoke it when done.
 */
export async function fetchMediaBlobUrl(key: string): Promise<string> {
    const url = mediaApiUrl(key);
    const send = (token: string | null) =>
        fetch(url, { headers: token ? { Authorization: `Bearer ${token}` } : {} });

    let res = await send(getAccessToken());
    if (res.status === 401 && getRefreshToken()) {
        await refreshAccess();
        res = await send(getAccessToken());
    }
    if (!res.ok) {
        throw new Error(`Media fetch failed (${res.status})`);
    }
    return URL.createObjectURL(await res.blob());
}
