import type { Contract, ContractUpdatePayload, CreateContractPayload } from "@/types/contract";
import { api } from "@/utils/api";
import { newIdempotencyKey } from "@/utils/ids";

/**
 * Contract writes (`POST /v1/contracts/create`, `PATCH /v1/contracts/accept/:contractId`).
 *
 * Both are idempotent: pass the same `idempotencyKey` when retrying a failed
 * action and the backend replays the original response instead of duplicating
 * (same key + different body ⇒ 409). Accept is additionally OCC-guarded via
 * `If-Match`.
 */

/** Create a contract; pass the same `idempotencyKey` when retrying. */
export async function createContract(
    payload: CreateContractPayload,
    idempotencyKey: string = newIdempotencyKey(),
): Promise<Contract> {
    return api<Contract>("/contracts/create", {
        method: "POST",
        body: payload,
        idempotencyKey,
    });
}

/** Accept a contract with OCC; pass the same `idempotencyKey` when retrying. */
export async function acceptContract(
    contractId: string,
    version: number,
    idempotencyKey: string = newIdempotencyKey(),
): Promise<Contract> {
    return api<Contract>(`/contracts/accept/${contractId}`, {
        method: "PATCH",
        ifMatch: version,
        idempotencyKey,
    });
}

/**
 * Update a proposal's price/type (OCC). Pass the contract's current `version`
 * so a stale edit returns 412 instead of overwriting someone else's change.
 */
export async function updateContract(
    contractId: string,
    version: number,
    payload: ContractUpdatePayload,
): Promise<Contract> {
    return api<Contract>(`/contracts/update/${contractId}`, {
        method: "PATCH",
        body: payload,
        ifMatch: version,
    });
}
