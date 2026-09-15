import { api } from "@/utils/api";

/**
 * Presigned media uploads: `POST /v1/media/presign` → `PUT` bytes to the
 * returned `url` with exactly the returned `headers` (and **no** Authorization)
 * → send the returned `key` in the resource payload.
 */

export type UploadScope = "profile" | "gig" | "message";

export interface MediaPresignResponse {
    url: string;
    key: string;
    headers: Record<string, string>;
}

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
        body: { contentType: file.type, scope },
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
