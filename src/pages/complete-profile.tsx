import { type FormEvent, useEffect, useRef, useState } from "react";
import { CameraPlus, CheckCircle, Loading02, MarkerPin01, User01 } from "@untitledui/icons";
import { motion } from "motion/react";
import { useNavigate } from "react-router";

import { Button } from "@/components/base/buttons/button";
import { Input } from "@/components/base/input/input";
import { InputBase } from "@/components/base/input/input";
import { HintText } from "@/components/base/input/hint-text";
import { Label } from "@/components/base/input/label";
import { ImageCropper } from "@/components/application/image-cropper/image-cropper";
import type { Profile } from "@/types/profile";
import { api, ApiError } from "@/utils/api";
import { PROFILE_IMAGE_CROP } from "@/utils/image";
import { uploadFile } from "@/utils/media";
import { updateProfile } from "@/utils/profile";
import { updateUserLocation } from "@/utils/user-location";

interface ProfileFormErrors {
    firstName?: string;
    lastName?: string;
    birthDate?: string;
    documentId?: string;
    phoneNumber?: string;
    bio?: string;
    profilePic?: string;
}

export function CompleteProfile() {
    const navigate = useNavigate();
    const fileInputRef = useRef<HTMLInputElement>(null);

    // Profile picture state
    const [profilePicBlob, setProfilePicBlob] = useState<Blob | null>(null);
    const [profilePicPreview, setProfilePicPreview] = useState<string | null>(
        null,
    );
    const [cropperImageSrc, setCropperImageSrc] = useState<string | null>(null);
    const [showCropper, setShowCropper] = useState(false);

    // Form field state
    const [firstName, setFirstName] = useState("");
    const [lastName, setLastName] = useState("");
    const [birthDate, setBirthDate] = useState("");
    const [documentType, setDocumentType] = useState<
        "CV" | "CE" | "PASS" | "OTHER"
    >("CV");
    const [documentNumber, setDocumentNumber] = useState("");
    const [phoneNumber, setPhoneNumber] = useState("");
    const [bio, setBio] = useState("");

    // Form errors state
    const [errors, setErrors] = useState<ProfileFormErrors>({});

    // Location detection state
    const [isDetectingLocation, setIsDetectingLocation] = useState(false);
    const [locationDetected, setLocationDetected] = useState(false);
    const [locationError, setLocationError] = useState<string | null>(null);

    // Submission state
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [showSuccess, setShowSuccess] = useState(false);

    useEffect(() => {
        api<Profile>("/profile/retrieve").then((profile) => {
            if (profile.onboardingComplete) {
                navigate("/home", { replace: true });
            }
        });
    }, [navigate]);

    // Clean up object URLs on unmount
    useEffect(() => {
        return () => {
            if (profilePicPreview) {
                URL.revokeObjectURL(profilePicPreview);
            }
            if (cropperImageSrc) {
                URL.revokeObjectURL(cropperImageSrc);
            }
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const handleAvatarClick = () => {
        fileInputRef.current?.click();
    };

    const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        const objectUrl = URL.createObjectURL(file);
        setCropperImageSrc(objectUrl);
        setShowCropper(true);

        // Reset file input so re-selecting the same file triggers change
        e.target.value = "";
    };

    const handleCropComplete = (blob: Blob) => {
        // Revoke old preview if exists
        if (profilePicPreview) {
            URL.revokeObjectURL(profilePicPreview);
        }

        const previewUrl = URL.createObjectURL(blob);
        setProfilePicBlob(blob);
        setProfilePicPreview(previewUrl);

        // Revoke cropper source and close
        if (cropperImageSrc) {
            URL.revokeObjectURL(cropperImageSrc);
            setCropperImageSrc(null);
        }
        setShowCropper(false);
    };

    const handleCropCancel = () => {
        // Revoke cropper source and close
        if (cropperImageSrc) {
            URL.revokeObjectURL(cropperImageSrc);
            setCropperImageSrc(null);
        }
        setShowCropper(false);
    };

    const handleDetectLocation = async () => {
        setIsDetectingLocation(true);
        setLocationError(null);

        try {
            const position = await new Promise<GeolocationPosition>(
                (resolve, reject) =>
                    navigator.geolocation.getCurrentPosition(resolve, reject, {
                        enableHighAccuracy: true,
                        timeout: 10000,
                    }),
            );

            await updateUserLocation({
                latitude: position.coords.latitude,
                longitude: position.coords.longitude,
            });

            setLocationDetected(true);
        } catch (err) {
            if (err instanceof GeolocationPositionError || (err && typeof err === "object" && "code" in err)) {
                const geoErr = err as GeolocationPositionError;
                if (geoErr.code === 1) {
                    setLocationError("Permiso de ubicación denegado. Puedes continuar sin ella.");
                } else if (geoErr.code === 2) {
                    setLocationError("No pudimos detectar tu ubicación. Puedes continuar sin ella.");
                } else {
                    setLocationError("Tiempo agotado al detectar ubicación. Puedes continuar sin ella.");
                }
            } else {
                setLocationError("No pudimos detectar tu ubicación. Puedes continuar sin ella.");
            }
        } finally {
            setIsDetectingLocation(false);
        }
    };

    const validateForm = (): boolean => {
        const newErrors: ProfileFormErrors = {};
        if (!firstName.trim()) newErrors.firstName = "El nombre es requerido";
        if (!lastName.trim()) newErrors.lastName = "El apellido es requerido";
        if (!birthDate) newErrors.birthDate = "La fecha de nacimiento es requerida";
        if (!documentNumber.trim()) newErrors.documentId = "El documento es requerido";
        setErrors(newErrors);
        return Object.keys(newErrors).length === 0;
    };

    const handleSubmit = async (e: FormEvent) => {
        e.preventDefault();
        if (!validateForm()) return;

        setIsSubmitting(true);

        try {
            // Presign -> PUT the avatar -> send the storage key in the payload.
            const profilePicKey = profilePicBlob
                ? await uploadFile(profilePicBlob, "profile")
                : undefined;

            await updateProfile({
                firstName: firstName.trim(),
                lastName: lastName.trim(),
                birthDate,
                documentId: `${documentType}-${documentNumber.trim()}`,
                ...(phoneNumber.trim() ? { phoneNumber: phoneNumber.trim() } : {}),
                ...(bio.trim() ? { bio: bio.trim() } : {}),
                ...(profilePicKey ? { profilePic: profilePicKey } : {}),
            });

            setShowSuccess(true);
            setTimeout(() => navigate("/home", { replace: true }), 2000);
        } catch (err) {
            if (err instanceof ApiError) {
                const fe = err.fieldErrors;
                const newErrors: ProfileFormErrors = {};
                if (fe.firstName) newErrors.firstName = fe.firstName[0];
                if (fe.lastName) newErrors.lastName = fe.lastName[0];
                if (fe.birthDate) newErrors.birthDate = fe.birthDate[0];
                if (fe.documentId) newErrors.documentId = fe.documentId[0];
                if (fe.phoneNumber) newErrors.phoneNumber = fe.phoneNumber[0];
                if (fe.bio) newErrors.bio = fe.bio[0];
                if (fe.profilePic) newErrors.profilePic = fe.profilePic[0];
                setErrors(newErrors);
            }
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <div className="flex min-h-dvh flex-col bg-white">
            {/* Header */}
            <header className="flex items-center justify-between px-4 pt-4 pb-2">
                {/* Left spacer (no back button — onboarding cannot be skipped) */}
                <div className="size-10" />
                <img src="/thunderface.png" alt="Pa·Hoy" className="h-8" />
                {/* Right spacer to balance the layout */}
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
                    <h1 className="text-display-xs font-bold text-primary">
                        Completa tu perfil
                    </h1>
                    <p className="mt-1 text-sm text-tertiary">
                        Cuéntanos un poco sobre ti
                    </p>
                </div>

                {/* Form */}
                <form className="mt-8 flex flex-1 flex-col gap-5" onSubmit={handleSubmit} noValidate>
                    {/* Profile picture upload */}
                    <div className="flex flex-col items-center">
                        <button
                            type="button"
                            onClick={handleAvatarClick}
                            className="relative flex size-28 items-center justify-center rounded-full bg-neutral-100 ring-2 ring-neutral-200 transition-shadow hover:ring-brand-300 focus:outline-none focus:ring-brand-500"
                            aria-label="Subir foto de perfil"
                        >
                            <div className="flex size-full items-center justify-center overflow-hidden rounded-full">
                                {profilePicPreview ? (
                                    <img
                                        src={profilePicPreview}
                                        alt="Foto de perfil"
                                        className="size-full object-cover"
                                    />
                                ) : (
                                    <User01 className="size-12 text-neutral-400" />
                                )}
                            </div>

                            {/* Camera overlay badge */}
                            <span className="absolute right-0 bottom-0 flex size-8 items-center justify-center rounded-full bg-brand-600 text-white shadow-sm">
                                <CameraPlus className="size-4" />
                            </span>
                        </button>

                        <p className="mt-2 text-xs text-tertiary">
                            Toca para agregar foto
                        </p>

                        {/* Hidden file input */}
                        <input
                            ref={fileInputRef}
                            type="file"
                            accept="image/jpeg,image/png,image/webp"
                            onChange={handleFileSelect}
                            className="hidden"
                            aria-hidden="true"
                        />
                    </div>

                    {/* Form fields */}
                    <Input
                        label="Nombre"
                        placeholder="Ej: Ramón"
                        value={firstName}
                        onChange={(value) => {
                            setFirstName(value);
                            if (errors.firstName)
                                setErrors((prev) => ({
                                    ...prev,
                                    firstName: undefined,
                                }));
                        }}
                        isRequired
                        isInvalid={!!errors.firstName}
                        hint={errors.firstName}
                    />

                    <Input
                        label="Apellido"
                        placeholder="Ej: Pérez"
                        value={lastName}
                        onChange={(value) => {
                            setLastName(value);
                            if (errors.lastName)
                                setErrors((prev) => ({
                                    ...prev,
                                    lastName: undefined,
                                }));
                        }}
                        isRequired
                        isInvalid={!!errors.lastName}
                        hint={errors.lastName}
                    />

                    <Input
                        label="Fecha de nacimiento"
                        type="date"
                        value={birthDate}
                        onChange={(value) => {
                            setBirthDate(value);
                            if (errors.birthDate)
                                setErrors((prev) => ({
                                    ...prev,
                                    birthDate: undefined,
                                }));
                        }}
                        isRequired
                        isInvalid={!!errors.birthDate}
                        hint={errors.birthDate}
                    />

                    {/* Document ID composite input */}
                    <div className="flex flex-col gap-1.5">
                        <Label isRequired>Documento de identidad</Label>
                        <div className="flex gap-2">
                            <select
                                value={documentType}
                                onChange={(e) => {
                                    setDocumentType(
                                        e.target.value as
                                            | "CV"
                                            | "CE"
                                            | "PASS"
                                            | "OTHER",
                                    );
                                    if (errors.documentId)
                                        setErrors((prev) => ({
                                            ...prev,
                                            documentId: undefined,
                                        }));
                                }}
                                className="rounded-lg bg-primary px-3 py-2 text-sm ring-1 ring-primary ring-inset"
                            >
                                <option value="CV">CV</option>
                                <option value="CE">CE</option>
                                <option value="PASS">PASS</option>
                                <option value="OTHER">OTHER</option>
                            </select>
                            <InputBase
                                placeholder="1234567890"
                                value={documentNumber}
                                onChange={(e) => {
                                    setDocumentNumber(e.target.value);
                                    if (errors.documentId)
                                        setErrors((prev) => ({
                                            ...prev,
                                            documentId: undefined,
                                        }));
                                }}
                                inputMode="numeric"
                                isInvalid={!!errors.documentId}
                            />
                        </div>
                        {errors.documentId && (
                            <HintText isInvalid>
                                {errors.documentId}
                            </HintText>
                        )}
                    </div>

                    <Input
                        label="Teléfono"
                        placeholder="+58..."
                        type="tel"
                        value={phoneNumber}
                        onChange={(value) => {
                            setPhoneNumber(value);
                            if (errors.phoneNumber)
                                setErrors((prev) => ({
                                    ...prev,
                                    phoneNumber: undefined,
                                }));
                        }}
                        isInvalid={!!errors.phoneNumber}
                        hint={errors.phoneNumber}
                    />

                    <Input
                        label="Sobre ti"
                        placeholder="Cuéntanos sobre ti..."
                        value={bio}
                        onChange={(value) => {
                            setBio(value);
                            if (errors.bio)
                                setErrors((prev) => ({
                                    ...prev,
                                    bio: undefined,
                                }));
                        }}
                        isInvalid={!!errors.bio}
                        hint={errors.bio}
                    />

                    {/* Location detection */}
                    <div className="flex flex-col gap-2">
                        <button
                            type="button"
                            onClick={handleDetectLocation}
                            disabled={isDetectingLocation}
                            className="flex w-full items-center justify-center gap-2 rounded-lg bg-secondary px-4 py-2.5 text-sm font-medium text-secondary transition hover:bg-tertiary"
                        >
                            {isDetectingLocation ? (
                                <Loading02 className="size-4 animate-spin" />
                            ) : locationDetected ? (
                                <CheckCircle className="size-4 text-success-primary" />
                            ) : (
                                <MarkerPin01 className="size-4" />
                            )}
                            {locationDetected
                                ? "Ubicación detectada"
                                : "Detectar ubicación"}
                        </button>
                        {locationError && (
                            <p className="text-center text-xs text-tertiary">
                                {locationError}
                            </p>
                        )}
                    </div>

                    {/* Spacer to push button to bottom */}
                    <div className="flex-1" />

                    {/* Submit area */}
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
                                ? "Guardando tu perfil..."
                                : "Completar perfil"}
                        </Button>
                    </div>
                </form>
            </motion.div>

            {/* Image Cropper Modal */}
            {showCropper && cropperImageSrc && (
                <ImageCropper
                    imageSrc={cropperImageSrc}
                    {...PROFILE_IMAGE_CROP}
                    onCropComplete={handleCropComplete}
                    onCancel={handleCropCancel}
                />
            )}

            {/* Success Screen */}
            {showSuccess && (
                <motion.div
                    className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-white"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ duration: 0.3 }}
                >
                    <motion.div
                        initial={{ scale: 0 }}
                        animate={{ scale: 1 }}
                        transition={{ type: "spring", delay: 0.1 }}
                    >
                        <CheckCircle className="size-16 text-success-primary" />
                    </motion.div>
                    <h2 className="mt-4 text-display-xs font-bold text-primary">
                        ¡Perfil completado!
                    </h2>
                    <p className="mt-2 text-sm text-tertiary">
                        Te estamos llevando a tu comunidad...
                    </p>
                </motion.div>
            )}
        </div>
    );
}
