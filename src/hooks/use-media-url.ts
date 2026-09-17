import { useEffect, useState } from "react";

import { fetchMediaBlobUrl, isPrivateMedia, mediaUrl } from "@/utils/media";

/**
 * Resolves a stored media `key` to a usable URL.
 *
 * - `profile`/`gig` keys (and absolute/object URLs) resolve synchronously to the
 *   API route `${API_BASE}/v1/media/<key>`, which 302s to a presigned GET.
 * - `message` attachments are private: they are fetched with the access token
 *   and exposed as a blob object URL (revoked on change/unmount).
 */
export function useMediaUrl(key: string | null | undefined): string | undefined {
    const [resolved, setResolved] = useState<string | undefined>(() => mediaUrl(key));

    useEffect(() => {
        if (!key) {
            setResolved(undefined);
            return;
        }

        if (!isPrivateMedia(key)) {
            setResolved(mediaUrl(key));
            return;
        }

        let cancelled = false;
        let objectUrl: string | undefined;

        fetchMediaBlobUrl(key)
            .then((url) => {
                if (cancelled) {
                    URL.revokeObjectURL(url);
                } else {
                    objectUrl = url;
                    setResolved(url);
                }
            })
            .catch(() => {
                if (!cancelled) setResolved(undefined);
            });

        return () => {
            cancelled = true;
            if (objectUrl) URL.revokeObjectURL(objectUrl);
        };
    }, [key]);

    return resolved;
}
