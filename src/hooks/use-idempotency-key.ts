import { useCallback, useRef } from "react";

import { newIdempotencyKey } from "@/utils/ids";

/**
 * Stable `Idempotency-Key` for one logical mutation.
 *
 * `key()` returns the same value on every call, so automatic and user-initiated
 * retries of the same action reuse it (the backend replays the original
 * response instead of duplicating). Call `reset()` after a success so the next
 * logical action gets a fresh key.
 */
export function useIdempotencyKey(): { key: () => string; reset: () => void } {
    const ref = useRef<string | null>(null);

    const key = useCallback(() => {
        if (ref.current === null) {
            ref.current = newIdempotencyKey();
        }
        return ref.current;
    }, []);

    const reset = useCallback(() => {
        ref.current = null;
    }, []);

    return { key, reset };
}
