import { type FormEvent, useState } from "react";
import { CheckCircle, ChevronLeft, Lock01 } from "@untitledui/icons";
import { motion } from "motion/react";
import { useNavigate } from "react-router";

import { Button } from "@/components/base/buttons/button";
import { Input } from "@/components/base/input/input";
import { api, ApiError } from "@/utils/api";
import { clearSession } from "@/utils/auth";

export function ChangePassword() {
    const navigate = useNavigate();
    const [currentPassword, setCurrentPassword] = useState("");
    const [newPassword, setNewPassword] = useState("");
    const [confirmPassword, setConfirmPassword] = useState("");
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [showSuccess, setShowSuccess] = useState(false);
    const [errors, setErrors] = useState<{
        currentPassword?: string;
        newPassword?: string;
        newPasswordConfirm?: string;
    }>({});

    const handleSubmit = async (e: FormEvent) => {
        e.preventDefault();

        // Client-side validation
        const newErrors: typeof errors = {};

        if (!currentPassword.trim()) {
            newErrors.currentPassword =
                "La contraseña actual es requerida";
        }
        if (newPassword.length < 8) {
            newErrors.newPassword =
                "La nueva contraseña debe tener al menos 8 caracteres";
        }
        if (newPassword !== confirmPassword) {
            newErrors.newPasswordConfirm = "Las contraseñas no coinciden";
        }

        if (Object.keys(newErrors).length > 0) {
            setErrors(newErrors);
            return;
        }

        // API call
        setIsSubmitting(true);
        try {
            await api("/auth/change-password", {
                method: "POST",
                body: {
                    currentPassword: currentPassword,
                    newPassword: newPassword,
                    newPasswordConfirm: confirmPassword,
                },
            });
            // Changing the password revokes every session (including this one).
            setShowSuccess(true);
            setTimeout(() => {
                clearSession();
                navigate("/login", { replace: true });
            }, 1500);
        } catch (err) {
            if (err instanceof ApiError) {
                const mapped: typeof errors = {};
                if (err.fieldErrors.currentPassword) {
                    mapped.currentPassword =
                        err.fieldErrors.currentPassword[0];
                }
                if (err.fieldErrors.newPassword) {
                    mapped.newPassword = err.fieldErrors.newPassword[0];
                }
                if (err.fieldErrors.newPasswordConfirm) {
                    mapped.newPasswordConfirm =
                        err.fieldErrors.newPasswordConfirm[0];
                }
                setErrors(mapped);
            }
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <div className="flex min-h-dvh flex-col bg-white pb-20">
            {/* Header */}
            <header className="flex items-center justify-between px-4 pt-4 pb-2">
                <button
                    onClick={() => navigate("/profile")}
                    className="flex size-10 items-center justify-center rounded-lg text-neutral-500"
                    aria-label="Volver"
                >
                    <ChevronLeft className="size-6" />
                </button>
                <img src="/thunderface.png" alt="Pa·Hoy" className="h-8" />
                <div className="size-10" />
            </header>

            {/* Content */}
            <motion.div
                className="flex flex-1 flex-col px-4 pt-6"
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.35, ease: "easeOut" }}
            >
                {/* Title section */}
                <div className="text-center">
                    <h1 className="text-display-xs font-bold text-primary text-center">
                        Cambiar contraseña
                    </h1>
                    <p className="mt-1 text-sm text-tertiary text-center">
                        Actualiza tu contraseña de acceso
                    </p>
                </div>

                {/* Form */}
                <form
                    className="mt-8 flex flex-1 flex-col gap-5"
                    onSubmit={handleSubmit}
                    noValidate
                >
                    <Input
                        label="Contraseña actual"
                        placeholder="••••••••••"
                        type="password"
                        icon={Lock01}
                        value={currentPassword}
                        onChange={(value) => {
                            setCurrentPassword(value);
                            if (errors.currentPassword)
                                setErrors((prev) => ({
                                    ...prev,
                                    currentPassword: undefined,
                                }));
                        }}
                        isRequired
                        isInvalid={!!errors.currentPassword}
                        hint={errors.currentPassword}
                    />

                    <Input
                        label="Nueva contraseña"
                        placeholder="••••••••••"
                        type="password"
                        icon={Lock01}
                        value={newPassword}
                        onChange={(value) => {
                            setNewPassword(value);
                            if (errors.newPassword)
                                setErrors((prev) => ({
                                    ...prev,
                                    newPassword: undefined,
                                }));
                        }}
                        isRequired
                        isInvalid={!!errors.newPassword}
                        hint={errors.newPassword}
                    />

                    <Input
                        label="Confirmar nueva contraseña"
                        placeholder="••••••••••"
                        type="password"
                        icon={Lock01}
                        value={confirmPassword}
                        onChange={(value) => {
                            setConfirmPassword(value);
                            if (errors.newPasswordConfirm)
                                setErrors((prev) => ({
                                    ...prev,
                                    newPasswordConfirm: undefined,
                                }));
                        }}
                        isRequired
                        isInvalid={!!errors.newPasswordConfirm}
                        hint={errors.newPasswordConfirm}
                    />

                    {/* Success message */}
                    {showSuccess && (
                        <div className="flex items-center gap-2 rounded-lg bg-success-50 px-4 py-3">
                            <CheckCircle className="size-5 text-success-600" />
                            <p className="text-sm font-medium text-success-700">
                                Contraseña actualizada correctamente
                            </p>
                        </div>
                    )}

                    {/* Spacer to push button to bottom */}
                    <div className="flex-1" />

                    {/* Submit button */}
                    <div className="pb-8">
                        <Button
                            type="submit"
                            color="primary"
                            size="xl"
                            className="w-full"
                            isLoading={isSubmitting}
                            showTextWhileLoading
                        >
                            {isSubmitting
                                ? "Cambiando..."
                                : "Cambiar contraseña"}
                        </Button>
                    </div>
                </form>
            </motion.div>
        </div>
    );
}
