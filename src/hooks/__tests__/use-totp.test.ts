import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from "vitest";

vi.mock("@/utils/api", async (importOriginal) => {
    const actual = await importOriginal<typeof import("@/utils/api")>();
    return { ...actual, api: vi.fn() };
});

import { api, ApiError } from "@/utils/api";
import { totpErrorMessage, useTotp } from "@/hooks/use-totp";

const apiMock = api as unknown as Mock;

describe("useTotp", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        localStorage.clear();
    });

    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it("returns setup data from /auth/totp/setup", async () => {
        apiMock.mockResolvedValue({ secret: "ABC", otpauthUrl: "otpauth://totp/x" });
        const { result } = renderHook(() => useTotp());

        let data;
        await act(async () => {
            data = await result.current.setup();
        });

        expect(data).toEqual({ secret: "ABC", otpauthUrl: "otpauth://totp/x" });
        expect(apiMock).toHaveBeenCalledWith("/auth/totp/setup", { method: "POST" });
    });

    it("confirm returns recovery codes and flips the enabled hint", async () => {
        apiMock.mockResolvedValue({ recoveryCodes: ["a", "b", "c"] });
        const { result } = renderHook(() => useTotp());
        expect(result.current.totpEnabled).toBe(false);

        let codes;
        await act(async () => {
            codes = await result.current.confirm("123456");
        });

        expect(codes).toEqual(["a", "b", "c"]);
        expect(apiMock).toHaveBeenCalledWith("/auth/totp/confirm", {
            method: "POST",
            body: { code: "123456" },
        });
        expect(localStorage.getItem("pahoy_totp_enabled")).toBe("true");
        expect(result.current.totpEnabled).toBe(true);
    });

    it("disable returns true and clears the enabled hint", async () => {
        localStorage.setItem("pahoy_totp_enabled", "true");
        apiMock.mockResolvedValue(undefined);
        const { result } = renderHook(() => useTotp());

        let ok;
        await act(async () => {
            ok = await result.current.disable("password1", "123456");
        });

        expect(ok).toBe(true);
        expect(apiMock).toHaveBeenCalledWith("/auth/totp/disable", {
            method: "POST",
            body: { password: "password1", code: "123456" },
        });
        expect(localStorage.getItem("pahoy_totp_enabled")).toBeNull();
        expect(result.current.totpEnabled).toBe(false);
    });

    it("regenerateRecovery posts the password and returns new codes", async () => {
        apiMock.mockResolvedValue({ recoveryCodes: ["x"] });
        const { result } = renderHook(() => useTotp());

        let codes;
        await act(async () => {
            codes = await result.current.regenerateRecovery("password1");
        });

        expect(codes).toEqual(["x"]);
        expect(apiMock).toHaveBeenCalledWith("/auth/totp/recovery", {
            method: "POST",
            body: { password: "password1" },
        });
    });

    it("surfaces a 429 message and returns undefined", async () => {
        apiMock.mockRejectedValue(
            new ApiError({ status: 429, code: "RATE_LIMITED", message: "too many" }),
        );
        const { result } = renderHook(() => useTotp());

        let codes;
        await act(async () => {
            codes = await result.current.confirm("123456");
        });

        expect(codes).toBeUndefined();
        expect(result.current.error).toMatch(/Demasiados intentos/);
    });

    it("maps messages for ApiError field details and unknown errors", () => {
        expect(
            totpErrorMessage(new ApiError({ status: 422, code: "VALIDATION_ERROR", message: "x" })),
        ).toBe("x");
        expect(
            totpErrorMessage(
                new ApiError({ status: 400, code: "BAD_REQUEST", message: "bad", details: { _general: "Contraseña incorrecta" } }),
            ),
        ).toBe("Contraseña incorrecta");
        expect(totpErrorMessage(new Error("boom"))).toBe("Algo salió mal. Intenta de nuevo.");
    });
});
