import { api } from "@/utils/api";

/**
 * Login 2FA interrupt support.
 *
 * The short-lived `tempToken` returned by `/v1/auth/login` is held **in memory
 * only** — never persisted and never used as a `Bearer` token. A page reload
 * drops it, which is why the verify screen redirects back to login when absent.
 */

export interface AuthSession {
    accessToken: string;
    refreshToken: string;
    user: unknown;
}

let pendingTempToken: string | null = null;

export function setPendingTotpToken(token: string): void {
    pendingTempToken = token;
}

export function getPendingTotpToken(): string | null {
    return pendingTempToken;
}

export function clearPendingTotpToken(): void {
    pendingTempToken = null;
}

/** Exchange the `tempToken` plus a 6-8 digit code or a recovery code for a session. */
export function verifyTotp(
    tempToken: string,
    credentials: { code?: string; recoveryCode?: string },
): Promise<AuthSession> {
    const body = credentials.recoveryCode
        ? { tempToken, recoveryCode: credentials.recoveryCode }
        : { tempToken, code: credentials.code };

    return api<AuthSession>("/auth/totp/verify", {
        method: "POST",
        auth: false,
        body,
    });
}
