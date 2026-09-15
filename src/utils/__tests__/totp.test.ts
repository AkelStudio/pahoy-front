import { beforeEach, describe, expect, it, vi, type Mock } from "vitest";

vi.mock("@/utils/api", async (importOriginal) => {
    const actual = await importOriginal<typeof import("@/utils/api")>();
    return { ...actual, api: vi.fn() };
});

import { api } from "@/utils/api";
import {
    clearPendingTotpToken,
    getPendingTotpToken,
    setPendingTotpToken,
    verifyTotp,
} from "@/utils/totp";

const apiMock = api as unknown as Mock;
const session = { accessToken: "access", refreshToken: "refresh", user: { id: "u1" } };

describe("totp login interrupt", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        localStorage.clear();
        clearPendingTotpToken();
        apiMock.mockResolvedValue(session);
    });

    it("keeps the temp token in memory only", () => {
        expect(getPendingTotpToken()).toBeNull();
        setPendingTotpToken("temp-123");
        expect(getPendingTotpToken()).toBe("temp-123");
        // No persistence: a fresh module load would see null (nothing written to storage).
        expect(localStorage.length).toBe(0);
        clearPendingTotpToken();
        expect(getPendingTotpToken()).toBeNull();
    });

    it("verifies with a 6-digit code", async () => {
        const result = await verifyTotp("temp-123", { code: "123456" });

        expect(result).toEqual(session);
        expect(apiMock).toHaveBeenCalledWith("/auth/totp/verify", {
            method: "POST",
            auth: false,
            body: { tempToken: "temp-123", code: "123456" },
        });
    });

    it("verifies with a recovery code and omits the numeric code", async () => {
        await verifyTotp("temp-123", { recoveryCode: "AAAA-BBBB" });

        const [, options] = apiMock.mock.calls[0] as [string, { body: Record<string, unknown> }];
        expect(options.body).toEqual({ tempToken: "temp-123", recoveryCode: "AAAA-BBBB" });
        expect(options.body).not.toHaveProperty("code");
    });
});
