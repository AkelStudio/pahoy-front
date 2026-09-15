/** Presigned media upload types — `POST /v1/media/presign`. */

export type MediaUploadScope = "profile" | "gig" | "message";

export interface MediaPresignRequest {
    contentType: string;
    scope: MediaUploadScope;
}

export interface MediaPresignResponse {
    url: string;
    key: string;
    headers: Record<string, string>;
}
