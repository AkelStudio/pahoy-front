import { type FormEvent, useState } from "react";
import { AlertTriangle, ChevronLeft, Copy01, Shield01, ShieldTick } from "@untitledui/icons";
import { motion } from "motion/react";
import { useNavigate } from "react-router";

import { Button } from "@/components/base/buttons/button";
import { Input } from "@/components/base/input/input";
import { PinInput } from "@/components/base/input/pin-input";
import { QRCode } from "@/components/shared-assets/qr-code";
import { type TotpSetup, useTotp } from "@/hooks/use-totp";

const CODE_LENGTH = 6;

type View = "overview" | "setup" | "codes" | "disable" | "regenerate";

function downloadCodes(codes: string[]): void {
    const blob = new Blob(
        [`Pa·Hoy — códigos de recuperación\n\n${codes.join("\n")}\n`],
        { type: "text/plain" },
    );
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "pahoy-recovery-codes.txt";
    anchor.click();
    URL.revokeObjectURL(url);
}

export function TotpSettings() {
    const navigate = useNavigate();
    const { isBusy, error, clearError, totpEnabled, setup, confirm, disable, regenerateRecovery } =
        useTotp();

    const [view, setView] = useState<View>("overview");
    const [setupData, setSetupData] = useState<TotpSetup | null>(null);
    const [codes, setCodes] = useState<string[]>([]);
    const [code, setCode] = useState("");
    const [password, setPassword] = useState("");
    const [saved, setSaved] = useState(false);
    const [copied, setCopied] = useState(false);

    const goBack = () => {
        clearError();
        if (view === "overview") {
            navigate("/profile");
        } else {
            setCode("");
            setPassword("");
            setView("overview");
        }
    };

    const copyText = async (text: string) => {
        try {
            await navigator.clipboard.writeText(text);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
        } catch {
            // Clipboard unavailable; the value stays visible for manual copy.
        }
    };

    const startSetup = async () => {
        clearError();
        setCode("");
        setSetupData(null);
        setView("setup");
        const data = await setup();
        if (data) setSetupData(data);
    };

    const submitConfirm = async (e: FormEvent) => {
        e.preventDefault();
        if (code.length !== CODE_LENGTH) return;
        const list = await confirm(code);
        if (list) {
            setCodes(list);
            setSaved(false);
            setView("codes");
        }
    };

    const submitDisable = async (e: FormEvent) => {
        e.preventDefault();
        if (!password || code.length !== CODE_LENGTH) return;
        const ok = await disable(password, code);
        if (ok) {
            setPassword("");
            setCode("");
            setView("overview");
        }
    };

    const submitRegenerate = async (e: FormEvent) => {
        e.preventDefault();
        if (!password) return;
        const list = await regenerateRecovery(password);
        if (list) {
            setCodes(list);
            setSaved(false);
            setPassword("");
            setView("codes");
        }
    };

    return (
        <div className="flex min-h-dvh flex-col bg-white">
            <header className="flex items-center justify-between px-4 pt-4 pb-2">
                <button
                    onClick={goBack}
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
                        Protege tu cuenta con tu app autenticadora
                    </p>
                </div>

                {error && (
                    <div className="mt-6 flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3">
                        <AlertTriangle className="mt-0.5 size-5 shrink-0 text-red-500" />
                        <p className="text-sm text-red-600">{error}</p>
                    </div>
                )}

                {view === "overview" && (
                    <div className="mt-8 flex flex-1 flex-col gap-4">
                        <div className="flex items-center gap-3 rounded-xl border border-neutral-200 px-4 py-3">
                            {totpEnabled ? (
                                <ShieldTick className="size-6 text-success-primary" />
                            ) : (
                                <Shield01 className="size-6 text-neutral-500" />
                            )}
                            <div className="flex-1">
                                <p className="text-sm font-medium text-primary">
                                    {totpEnabled ? "Activada" : "Desactivada"}
                                </p>
                                <p className="text-xs text-tertiary">
                                    {totpEnabled
                                        ? "Tu cuenta está protegida con 2FA"
                                        : "Añade una capa extra de seguridad"}
                                </p>
                            </div>
                        </div>

                        <div className="flex-1" />

                        <div className="flex flex-col gap-3 pb-8">
                            {totpEnabled ? (
                                <>
                                    <Button
                                        color="secondary"
                                        size="xl"
                                        className="w-full"
                                        onClick={() => {
                                            clearError();
                                            setPassword("");
                                            setView("regenerate");
                                        }}
                                    >
                                        Regenerar códigos de recuperación
                                    </Button>
                                    <Button
                                        color="primary-destructive"
                                        size="xl"
                                        className="w-full"
                                        onClick={() => {
                                            clearError();
                                            setPassword("");
                                            setCode("");
                                            setView("disable");
                                        }}
                                    >
                                        Desactivar
                                    </Button>
                                </>
                            ) : (
                                <Button
                                    color="primary"
                                    size="xl"
                                    className="w-full"
                                    onClick={startSetup}
                                    isLoading={isBusy}
                                    showTextWhileLoading
                                >
                                    Configurar
                                </Button>
                            )}
                        </div>
                    </div>
                )}

                {view === "setup" && (
                    <form className="mt-8 flex flex-1 flex-col gap-5" onSubmit={submitConfirm} noValidate>
                        {!setupData ? (
                            <p className="text-center text-sm text-tertiary">Generando código…</p>
                        ) : (
                            <>
                                <div className="flex flex-col items-center gap-3">
                                    <QRCode value={setupData.otpauthUrl} size="lg" />
                                    <p className="text-center text-xs text-tertiary">
                                        Escanea el código con Google Authenticator, Authy u otra app.
                                    </p>
                                </div>

                                <div className="flex items-center gap-2 rounded-xl bg-neutral-100 px-3 py-2">
                                    <code className="flex-1 truncate text-sm text-primary">
                                        {setupData.secret}
                                    </code>
                                    <button
                                        type="button"
                                        onClick={() => copyText(setupData.secret)}
                                        className="flex items-center gap-1 text-xs font-semibold text-brand-600"
                                    >
                                        <Copy01 className="size-4" />
                                        {copied ? "Copiado" : "Copiar"}
                                    </button>
                                </div>

                                <PinInput invalid={!!error}>
                                    <PinInput.Label>Código de la app</PinInput.Label>
                                    <PinInput.Group
                                        maxLength={CODE_LENGTH}
                                        value={code}
                                        onChange={(value: string) => {
                                            setCode(value);
                                            if (error) clearError();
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
                            </>
                        )}

                        <div className="flex-1" />

                        <div className="pb-8">
                            <Button
                                type="submit"
                                color="primary"
                                size="xl"
                                className="w-full"
                                isLoading={isBusy}
                                showTextWhileLoading
                                isDisabled={code.length !== CODE_LENGTH || !setupData}
                            >
                                {isBusy ? "Activando..." : "Activar 2FA"}
                            </Button>
                        </div>
                    </form>
                )}

                {view === "codes" && (
                    <div className="mt-8 flex flex-1 flex-col gap-4">
                        <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3">
                            <AlertTriangle className="mt-0.5 size-5 shrink-0 text-amber-500" />
                            <p className="text-sm text-amber-700">
                                Guarda estos códigos en un lugar seguro. No se volverán a mostrar.
                            </p>
                        </div>

                        <ul className="grid grid-cols-2 gap-2 rounded-xl border border-neutral-200 p-3">
                            {codes.map((recoveryCode) => (
                                <li key={recoveryCode} className="text-center font-mono text-sm text-primary">
                                    {recoveryCode}
                                </li>
                            ))}
                        </ul>

                        <div className="flex gap-3">
                            <Button
                                color="secondary"
                                size="md"
                                className="flex-1"
                                onClick={() => copyText(codes.join("\n"))}
                            >
                                {copied ? "Copiado" : "Copiar"}
                            </Button>
                            <Button
                                color="secondary"
                                size="md"
                                className="flex-1"
                                onClick={() => downloadCodes(codes)}
                            >
                                Descargar
                            </Button>
                        </div>

                        <div className="flex-1" />

                        <div className="pb-8">
                            <label className="mb-3 flex items-center gap-2 text-sm text-tertiary">
                                <input
                                    type="checkbox"
                                    checked={saved}
                                    onChange={(e) => setSaved(e.target.checked)}
                                    className="size-4 rounded border-neutral-300"
                                />
                                Guardé mis códigos en un lugar seguro
                            </label>
                            <Button
                                color="primary"
                                size="xl"
                                className="w-full"
                                isDisabled={!saved}
                                onClick={() => {
                                    setCodes([]);
                                    setView("overview");
                                }}
                            >
                                Listo
                            </Button>
                        </div>
                    </div>
                )}

                {view === "disable" && (
                    <form className="mt-8 flex flex-1 flex-col gap-5" onSubmit={submitDisable} noValidate>
                        <Input
                            label="Contraseña"
                            type="password"
                            value={password}
                            onChange={(value) => {
                                setPassword(value);
                                if (error) clearError();
                            }}
                            isRequired
                            isInvalid={!!error}
                        />
                        <PinInput invalid={!!error}>
                            <PinInput.Label>Código de la app</PinInput.Label>
                            <PinInput.Group
                                maxLength={CODE_LENGTH}
                                value={code}
                                onChange={(value: string) => {
                                    setCode(value);
                                    if (error) clearError();
                                }}
                            >
                                {Array.from({ length: CODE_LENGTH }, (_, index) => (
                                    <PinInput.Slot key={index} index={index} />
                                ))}
                            </PinInput.Group>
                        </PinInput>

                        <div className="flex-1" />

                        <div className="pb-8">
                            <Button
                                type="submit"
                                color="primary-destructive"
                                size="xl"
                                className="w-full"
                                isLoading={isBusy}
                                showTextWhileLoading
                                isDisabled={!password || code.length !== CODE_LENGTH}
                            >
                                {isBusy ? "Desactivando..." : "Desactivar 2FA"}
                            </Button>
                        </div>
                    </form>
                )}

                {view === "regenerate" && (
                    <form className="mt-8 flex flex-1 flex-col gap-5" onSubmit={submitRegenerate} noValidate>
                        <Input
                            label="Contraseña"
                            type="password"
                            value={password}
                            onChange={(value) => {
                                setPassword(value);
                                if (error) clearError();
                            }}
                            isRequired
                            isInvalid={!!error}
                            hint="Confirma tu contraseña para generar un nuevo set de códigos"
                        />

                        <div className="flex-1" />

                        <div className="pb-8">
                            <Button
                                type="submit"
                                color="primary"
                                size="xl"
                                className="w-full"
                                isLoading={isBusy}
                                showTextWhileLoading
                                isDisabled={!password}
                            >
                                {isBusy ? "Generando..." : "Regenerar códigos"}
                            </Button>
                        </div>
                    </form>
                )}
            </motion.div>
        </div>
    );
}
