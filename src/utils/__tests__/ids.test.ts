import { describe, expect, it } from "vitest";
import { newIdempotencyKey, newMessageId } from "@/utils/ids";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

describe("id helpers", () => {
    it("returns UUIDv4 idempotency keys", () => {
        const key = newIdempotencyKey();
        expect(key).toMatch(UUID_RE);
    });

    it("returns UUIDv4 message ids", () => {
        expect(newMessageId()).toMatch(UUID_RE);
    });

    it("returns a fresh value on every call", () => {
        const ids = new Set(Array.from({ length: 50 }, () => newIdempotencyKey()));
        expect(ids.size).toBe(50);
    });
});
