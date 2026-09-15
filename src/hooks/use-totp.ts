import { useCallback, useState } from "react";
import { api, ApiError } from "@/utils/api";

/**
 * TOTP settings: setup / confirm / disable / regenerate recovery codes.
 *
 * There is no API to read whether 2FA is currently enabled (`UserResponse` has
 * no `totpEnabled` — OQ-F9), so a local hint is persisted after `confirm` /
 * `disable`. It drives copy only; the authoritative gate remains the login
 * interrupt.
 */

const TOTP_HINT_KEY = "pahoy_totp_enabled";

export interface TotpSetup {
    secret: string;
    otpauthUrl: string;
}

function readHint(): boolean {
    return localStorage.getItem(TOTP_HINT_KEY) === "true";
}

function writeHint(enabled: boolean): void {
    if (enabled) {
        localStorage.setItem(TOTP_HINT_KEY, "true");
    } else {
        localStorage.removeItem(TOTP_HINT_KEY);
    }
}

/** Human-readable message for a TOTP settings failure. */
export function totpErrorMessage(error: unknown): string {
    if (error instanceof ApiError) {
        if (error.code === "RATE_LIMITED") {
            return "Demasiados intentos. Espera un momento e intenta de nuevo.";
        }
        return error.fieldErrors._general?.[0] ?? error.message;
    }
    return "Algo salió mal. Intenta de nuevo.";
}

export interface UseTotp {
    isBusy: boolean;
    error: string | null;
    clearError: () => void;
    totpEnabled: boolean;
    setup: () => Promise<TotpSetup | undefined>;
    confirm: (code: string) => Promise<string[] | undefined>;
    disable: (password: string, code: string) => Promise<boolean | undefined>;
    regenerateRecovery: (password: string) => Promise<string[] | undefined>;
}

export function useTotp(): UseTotp {
    const [isBusy, setIsBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [totpEnabled, setTotpEnabled] = useState(readHint);

    const run = useCallback(async <T,>(fn: () => Promise<T>): Promise<T | undefined> => {
        setIsBusy(true);
        setError(null);
        try {
            return await fn();
        } catch (err) {
            setError(totpErrorMessage(err));
            return undefined;
        } finally {
            setIsBusy(false);
        }
    }, []);

    const setup = useCallback(
        () => run(() => api<TotpSetup>("/auth/totp/setup", { method: "POST" })),
        [run],
    );

    const confirm = useCallback(
        (code: string) =>
            run(async () => {
                const result = await api<{ recoveryCodes: string[] }>("/auth/totp/confirm", {
                    method: "POST",
                    body: { code },
                });
                writeHint(true);
                setTotpEnabled(true);
                return result.recoveryCodes;
            }),
        [run],
    );

    const disable = useCallback(
        (password: string, code: string) =>
            run(async () => {
                await api("/auth/totp/disable", { method: "POST", body: { password, code } });
                writeHint(false);
                setTotpEnabled(false);
                return true;
            }),
        [run],
    );

    const regenerateRecovery = useCallback(
        (password: string) =>
            run(async () => {
                const result = await api<{ recoveryCodes: string[] }>("/auth/totp/recovery", {
                    method: "POST",
                    body: { password },
                });
                return result.recoveryCodes;
            }),
        [run],
    );

    return {
        isBusy,
        error,
        clearError: () => setError(null),
        totpEnabled,
        setup,
        confirm,
        disable,
        regenerateRecovery,
    };
}
