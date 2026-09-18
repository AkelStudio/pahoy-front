import { type FormEvent, useState } from "react";
import { AlertTriangle, ChevronLeft } from "@untitledui/icons";
import { motion } from "motion/react";
import { Navigate, useNavigate } from "react-router";

import { Button } from "@/components/base/buttons/button";
import { Input } from "@/components/base/input/input";
import { PinInput } from "@/components/base/input/pin-input";
import { ApiError } from "@/utils/api";
import { setSession } from "@/utils/auth";
import { clearPendingTotpToken, getPendingTotpToken, verifyTotp } from "@/utils/totp";

const CODE_LENGTH = 6;

export function TotpVerify() {
    const navigate = useNavigate();
    // Capture the token once. Clearing the module-level token on success must
    // not re-render this screen into the "no token" redirect, which would
    // override the post-verification navigation back to /login.
    const [tempToken] = useState(() => getPendingTotpToken());
    const [code, setCode] = useState("");
    const [recoveryCode, setRecoveryCode] = useState("");
    const [useRecovery, setUseRecovery] = useState(false);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [error, setError] = useState("");

    // The temp token lives in memory only; a reload sends the user back to login.
    if (!tempToken) {
        return <Navigate to="/login" replace />;
    }

    const canSubmit = useRecovery ? recoveryCode.trim().length > 0 : code.length === CODE_LENGTH;

    const handleSubmit = async (e: FormEvent) => {
        e.preventDefault();
        setError("");
        if (!canSubmit) return;

        setIsSubmitting(true);
        try {
            const session = await verifyTotp(
                tempToken,
                useRecovery ? { recoveryCode: recoveryCode.trim() } : { code },
            );
            clearPendingTotpToken();
            setSession(session.accessToken, session.refreshToken);
            navigate("/home");
        } catch (err) {
            if (err instanceof ApiError && err.code === "RATE_LIMITED") {
                setError("Demasiados intentos. Espera un momento e intenta de nuevo.");
            } else {
                setError(
                    useRecovery
                        ? "Código de recuperación inválido. Intenta de nuevo."
                        : "Código incorrecto. Intenta de nuevo.",
                );
            }
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <div className="flex min-h-dvh flex-col bg-white">
            <header className="flex items-center justify-between px-4 pt-4 pb-2">
                <button
                    onClick={() => {
                        clearPendingTotpToken();
                        navigate("/login");
                    }}
                    className="flex size-10 items-center justify-center rounded-lg text-neutral-500"
                    aria-label="Volver"
                >
                    <ChevronLeft className="size-6" />
                </button>
                <img src="/thunderface.png" alt="Pa·Hoy" className="h-8" />
                <div className="size-10" />
            </header>

            <motion.div
                className="flex flex-1 flex-col px-4 pt-6"
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.35, ease: "easeOut" }}
            >
                <div className="text-center">
                    <h1 className="text-display-xs font-bold text-primary">
                        Verificación en dos pasos
                    </h1>
                    <p className="mt-1 text-sm text-tertiary">
                        {useRecovery
                            ? "Ingresa uno de tus códigos de recuperación"
                            : "Ingresa el código de 6 dígitos de tu app autenticadora"}
                    </p>
                </div>

                {error && (
                    <div className="mt-6 flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3">
                        <AlertTriangle className="mt-0.5 size-5 shrink-0 text-red-500" />
                        <p className="text-sm text-red-600">{error}</p>
                    </div>
                )}

                <form className="mt-8 flex flex-1 flex-col gap-5" onSubmit={handleSubmit} noValidate>
                    {useRecovery ? (
                        <Input
                            label="Código de recuperación"
                            placeholder="AAAA-BBBB-CCCC"
                            value={recoveryCode}
                            onChange={(value) => {
                                setRecoveryCode(value);
                                if (error) setError("");
                            }}
                            isRequired
                            isInvalid={!!error}
                        />
                    ) : (
                        <PinInput invalid={!!error}>
                            <PinInput.Label>Código de verificación</PinInput.Label>
                            <PinInput.Group
                                maxLength={CODE_LENGTH}
                                value={code}
                                onChange={(value: string) => {
                                    setCode(value);
                                    if (error) setError("");
                                }}
                            >
                                {Array.from({ length: CODE_LENGTH }, (_, index) => (
                                    <PinInput.Slot key={index} index={index} />
                                ))}
                            </PinInput.Group>
                            <PinInput.Description>
                                {error || "Código de 6 dígitos"}
                            </PinInput.Description>
                        </PinInput>
                    )}

                    <div className="flex-1" />

                    <div className="flex flex-col gap-4 pb-8">
                        <Button
                            type="submit"
                            color="primary"
                            size="xl"
                            className="w-full"
                            isLoading={isSubmitting}
                            showTextWhileLoading
                            isDisabled={!canSubmit}
                        >
                            {isSubmitting ? "Verificando..." : "Verificar"}
                        </Button>

                        <button
                            type="button"
                            onClick={() => {
                                setUseRecovery((prev) => !prev);
                                setError("");
                            }}
                            className="text-center text-sm font-semibold text-brand-600"
                        >
                            {useRecovery
                                ? "Usar código de la app"
                                : "Usar un código de recuperación"}
                        </button>
                    </div>
                </form>
            </motion.div>
        </div>
    );
}
