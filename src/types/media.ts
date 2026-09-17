/** Presigned media upload types — `POST /v1/media/presign`. */

export type MediaUploadScope = "profile" | "gig" | "message";

export interface MediaPresignRequest {
    contentType: string;
    scope: MediaUploadScope;
    /** Exact byte size of the object to store (enables the server-side ceiling). */
    size: number;
}

export interface MediaPresignResponse {
    url: string;
    key: string;
    headers: Record<string, string>;
}
