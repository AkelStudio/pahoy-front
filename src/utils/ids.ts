/**
 * Client-generated identifiers for retry-safe mutations.
 *
 * - `newIdempotencyKey()` for the `Idempotency-Key` header on creates/accepts.
 * - `newMessageId()` for the chat `messageId` body field (at-least-once sends).
 *
 * Generate one per logical user action and reuse it only when retrying.
 */

function randomUuid(): string {
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
        return crypto.randomUUID();
    }
    // Fallback for environments without crypto.randomUUID (older WebViews).
    return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (char) => {
        const rand = (Math.random() * 16) | 0;
        const value = char === "x" ? rand : (rand & 0x3) | 0x8;
        return value.toString(16);
    });
}

/** Fresh idempotency key for one logical mutation; reuse it on retry. */
export function newIdempotencyKey(): string {
    return randomUuid();
}

/** Fresh chat message id for at-least-once sends without duplicates. */
export function newMessageId(): string {
    return randomUuid();
}
