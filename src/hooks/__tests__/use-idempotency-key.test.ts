import { renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { useIdempotencyKey } from "@/hooks/use-idempotency-key";

describe("useIdempotencyKey", () => {
    it("returns the same key across calls (retries reuse it)", () => {
        const { result } = renderHook(() => useIdempotencyKey());

        const first = result.current.key();
        expect(result.current.key()).toBe(first);
        expect(first).toBeTruthy();
    });

    it("issues a fresh key after reset (next action)", () => {
        const { result } = renderHook(() => useIdempotencyKey());

        const first = result.current.key();
        result.current.reset();
        const second = result.current.key();

        expect(second).not.toBe(first);
    });
});
