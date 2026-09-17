import { type FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, Camera01, X } from "@untitledui/icons";
import { motion } from "motion/react";
import { useNavigate, useParams } from "react-router";

import { Button } from "@/components/base/buttons/button";
import { Input } from "@/components/base/input/input";
import { TextArea } from "@/components/base/textarea/textarea";
import { CurrencySelector } from "@/components/application/currency-selector/CurrencySelector";
import { ImageCropper } from "@/components/application/image-cropper/image-cropper";
import { PriceTypeSelector } from "@/components/application/price-type-selector/PriceTypeSelector";
import type { Currency, PriceType } from "@/types/common";
import type { GigRetrieve } from "@/types/gig";
import { api, ApiError } from "@/utils/api";
import { currencyInlineName } from "@/utils/currency";
import { priceTypeUnit } from "@/utils/enums";
import { setGigVersion, updateGig } from "@/utils/gig";
import { GIG_IMAGE_CROP } from "@/utils/image";
import { mediaUrl, uploadFile } from "@/utils/media";

// --- Types ---

// --- Image Upload Slot ---

interface ImageUploadSlotProps {
    label: string;
    previewUrl: string | null;
    error?: string;
    onClick: () => void;
    onRemove: () => void;
    hasImage: boolean;
}

function ImageUploadSlot({ label, previewUrl, error, onClick, onRemove, hasImage }: ImageUploadSlotProps) {
    return (
        <div className="relative min-w-0">
            <button
                type="button"
                onClick={onClick}
                className={`flex aspect-square w-full items-center justify-center rounded-lg border border-dashed bg-primary transition-colors hover:border-brand ${error ? "border-error-primary" : "border-secondary"}`}
                aria-label={`${hasImage ? "Reemplazar" : "Subir"} imagen ${label}`}
            >
                {previewUrl ? (
                    <>
                        <img src={mediaUrl(previewUrl)} alt={`Imagen ${label}`} className="size-full rounded-lg object-cover" />
                        <div className="absolute inset-0 flex items-center justify-center rounded-lg bg-black/40 opacity-0 transition-opacity hover:opacity-100">
                            <Camera01 className="size-6 text-white" />
                        </div>
                    </>
                ) : (
                    <Camera01 className="size-5 text-tertiary" />
                )}
            </button>

            {hasImage && (
                <button
                    type="button"
                    onClick={(e) => {
                        e.stopPropagation();
                        onRemove();
                    }}
                    className="absolute -top-2 -right-2 flex size-6 items-center justify-center rounded-full bg-error-primary text-white transition-colors hover:bg-error-subtle"
                    aria-label={`Eliminar imagen ${label}`}
                >
                    <X className="size-3" />
                </button>
            )}

            {error && <p className="mt-2 text-xs text-error-primary">{error}</p>}
        </div>
    );
}

// --- Main Component ---

export function EditChambaScreen() {
    const navigate = useNavigate();
    const { id } = useParams<{ id: string }>();

    const [isLoadingGig, setIsLoadingGig] = useState(true);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [isSubmitting, setIsSubmitting] = useState(false);

    // Form state
    const [name, setName] = useState("");
    const [description, setDescription] = useState("");
    const [price, setPrice] = useState("");
    const [priceType, setPriceType] = useState<PriceType>("Fixed");
    const [currency, setCurrency] = useState<Currency>("USD");
    const [isActive, setIsActive] = useState(true);
    const [tags] = useState("");
    const [errors, setErrors] = useState<{
        name?: string;
        description?: string;
        price?: string;
        priceType?: string;
        currency?: string;
        isActive?: string;
        tags?: string;
        _general?: string;
    }>({});

    // Image state — tracks both existing URLs and new blobs
    const [frontImage, setFrontImage] = useState<{ blob: Blob | null; previewUrl: string | null; existingUrl: string | null; error?: string }>({ blob: null, previewUrl: null, existingUrl: null });
    const [secondImage, setSecondImage] = useState<{ blob: Blob | null; previewUrl: string | null; existingUrl: string | null; error?: string }>({ blob: null, previewUrl: null, existingUrl: null });
    const [thirdImage, setThirdImage] = useState<{ blob: Blob | null; previewUrl: string | null; existingUrl: string | null; error?: string }>({ blob: null, previewUrl: null, existingUrl: null });

    // Track which existing images were removed (to send empty string in PATCH)
    const [removedImages, setRemovedImages] = useState<Set<"gigFrontImg" | "gigSecondImg" | "gigThirdImg">>(new Set());

    const [cropperImageSrc, setCropperImageSrc] = useState<string | null>(null);
    const [showCropper, setShowCropper] = useState(false);
    const [cropperTarget, setCropperTarget] = useState<"front" | "second" | "third" | null>(null);

    const fileInputRef = useRef<HTMLInputElement>(null);

    // Fetch existing gig data
    const fetchGig = useCallback(async () => {
        if (!id) return;
        setIsLoadingGig(true);
        setLoadError(null);
        try {
            const gig = await api<GigRetrieve>(`/gigs/retrieve/${id}`);
            setName(gig.name);
            setDescription(gig.description);
            setPrice(gig.price);
            setIsActive(gig.isActive);
            setPriceType(gig.priceType ?? "Fixed");
            setCurrency(gig.currency ?? "USD");
            setGigVersion(gig.id, gig.version);

            // Set existing image keys as previews
            setFrontImage({ blob: null, previewUrl: gig.gigFrontImg, existingUrl: gig.gigFrontImg, error: undefined });
            setSecondImage({ blob: null, previewUrl: gig.gigSecondImg, existingUrl: gig.gigSecondImg, error: undefined });
            setThirdImage({ blob: null, previewUrl: gig.gigThirdImg, existingUrl: gig.gigThirdImg, error: undefined });
        } catch (err) {
            if (err instanceof ApiError) {
                setLoadError(err.status === 404 ? "Chamba no encontrada" : "No pudimos cargar la chamba");
            } else {
                setLoadError("Error de conexión");
            }
        } finally {
            setIsLoadingGig(false);
        }
    }, [id]);

    useEffect(() => {
        fetchGig();
    }, [fetchGig]);

    // Clean up object URLs on unmount
    useEffect(() => {
        return () => {
            if (frontImage.blob && frontImage.previewUrl) URL.revokeObjectURL(frontImage.previewUrl);
            if (secondImage.blob && secondImage.previewUrl) URL.revokeObjectURL(secondImage.previewUrl);
            if (thirdImage.blob && thirdImage.previewUrl) URL.revokeObjectURL(thirdImage.previewUrl);
            if (cropperImageSrc) URL.revokeObjectURL(cropperImageSrc);
        };
    }, []);

    const handleImageSlotClick = (target: "front" | "second" | "third") => {
        setCropperTarget(target);
        fileInputRef.current?.click();
    };

    const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file || !cropperTarget) return;

        if (!file.type.startsWith("image/")) {
            updateImageError(cropperTarget, "El archivo debe ser una imagen");
            e.target.value = "";
            return;
        }

        // Any image opens the cropper; the cropped output is always accepted.
        updateImageError(cropperTarget, undefined);

        const objectUrl = URL.createObjectURL(file);
        setCropperImageSrc(objectUrl);
        setShowCropper(true);

        e.target.value = "";
    };

    const updateImageError = (target: "front" | "second" | "third", error?: string) => {
        const updateState = (setter: typeof setFrontImage) => {
            setter((prev) => ({ ...prev, error }));
        };

        switch (target) {
            case "front":
                updateState(setFrontImage);
                break;
            case "second":
                updateState(setSecondImage);
                break;
            case "third":
                updateState(setThirdImage);
                break;
        }
    };

    const handleCropComplete = (blob: Blob) => {
        if (!cropperTarget) return;

        const previewUrl = URL.createObjectURL(blob);

        switch (cropperTarget) {
            case "front":
                if (frontImage.blob && frontImage.previewUrl) URL.revokeObjectURL(frontImage.previewUrl);
                setFrontImage({ blob, previewUrl, existingUrl: null, error: undefined });
                setRemovedImages((prev) => { const s = new Set(prev); s.delete("gigFrontImg"); return s; });
                break;
            case "second":
                if (secondImage.blob && secondImage.previewUrl) URL.revokeObjectURL(secondImage.previewUrl);
                setSecondImage({ blob, previewUrl, existingUrl: null, error: undefined });
                setRemovedImages((prev) => { const s = new Set(prev); s.delete("gigSecondImg"); return s; });
                break;
            case "third":
                if (thirdImage.blob && thirdImage.previewUrl) URL.revokeObjectURL(thirdImage.previewUrl);
                setThirdImage({ blob, previewUrl, existingUrl: null, error: undefined });
                setRemovedImages((prev) => { const s = new Set(prev); s.delete("gigThirdImg"); return s; });
                break;
        }

        setShowCropper(false);
        setCropperImageSrc(null);
        if (cropperImageSrc) URL.revokeObjectURL(cropperImageSrc);
    };

    const handleCropCancel = () => {
        setShowCropper(false);
        setCropperImageSrc(null);
        if (cropperImageSrc) URL.revokeObjectURL(cropperImageSrc);
    };

    const handleRemoveImage = (target: "front" | "second" | "third") => {
        switch (target) {
            case "front":
                if (frontImage.blob && frontImage.previewUrl) URL.revokeObjectURL(frontImage.previewUrl);
                if (frontImage.existingUrl) setRemovedImages((prev) => new Set(prev).add("gigFrontImg"));
                setFrontImage({ blob: null, previewUrl: null, existingUrl: null, error: undefined });
                break;
            case "second":
                if (secondImage.blob && secondImage.previewUrl) URL.revokeObjectURL(secondImage.previewUrl);
                if (secondImage.existingUrl) setRemovedImages((prev) => new Set(prev).add("gigSecondImg"));
                setSecondImage({ blob: null, previewUrl: null, existingUrl: null, error: undefined });
                break;
            case "third":
                if (thirdImage.blob && thirdImage.previewUrl) URL.revokeObjectURL(thirdImage.previewUrl);
                if (thirdImage.existingUrl) setRemovedImages((prev) => new Set(prev).add("gigThirdImg"));
                setThirdImage({ blob: null, previewUrl: null, existingUrl: null, error: undefined });
                break;
        }
    };

    const validateForm = () => {
        const newErrors: typeof errors = {};

        if (!name.trim()) {
            newErrors.name = "El nombre es requerido";
        }

        if (!description.trim()) {
            newErrors.description = "La descripción es requerida";
        }

        const priceValue = parseFloat(price);
        if (price.trim() === "" || isNaN(priceValue) || priceValue <= 0) {
            newErrors.price = "El precio debe ser mayor a 0";
        }

        setErrors(newErrors);
        return Object.keys(newErrors).length === 0;
    };

    const buildPayload = async (): Promise<Parameters<typeof updateGig>[1]> => {
        const payload: Parameters<typeof updateGig>[1] = {
            name: name.trim(),
            description: description.trim(),
            price: price.trim(),
            priceType,
            currency,
            isActive,
        };
        const parsedTags = tags
            .split(",")
            .map((tag) => tag.trim())
            .filter(Boolean);
        if (parsedTags.length > 0) {
            payload.tags = parsedTags;
        }

        // Presign -> PUT each new image -> send storage keys.
        if (frontImage.blob) {
            payload.gigFrontImg = await uploadFile(frontImage.blob, "gig");
        }
        if (secondImage.blob) {
            payload.gigSecondImg = await uploadFile(secondImage.blob, "gig");
        }
        if (thirdImage.blob) {
            payload.gigThirdImg = await uploadFile(thirdImage.blob, "gig");
        }

        // Removed images: the update schema only accepts strings, so an empty
        // string is the clearing signal.
        for (const key of removedImages) {
            if (!(key in payload)) {
                payload[key] = "";
            }
        }

        return payload;
    };

    const handleSubmit = async (e: FormEvent) => {
        e.preventDefault();
        if (!validateForm()) return;
        if (!id) return;

        setIsSubmitting(true);
        try {
            const payload = await buildPayload();
            await updateGig(id, payload);
            navigate(`/gig/${id}`);
        } catch (err) {
            if (err instanceof ApiError) {
                const newErrors: typeof errors = {};
                const fe = err.fieldErrors;

                if (fe.name) newErrors.name = fe.name[0];
                if (fe.description) newErrors.description = fe.description[0];
                if (fe.price) newErrors.price = fe.price[0];
        if (fe.priceType) newErrors.priceType = fe.priceType[0];
        if (fe.currency) newErrors.currency = fe.currency[0];
        if (fe.isActive) newErrors.isActive = fe.isActive[0];
                if (fe.tags) newErrors.tags = fe.tags[0];
                if (fe._general) newErrors._general = fe._general[0];

                setErrors(newErrors);
            }
        } finally {
            setIsSubmitting(false);
        }
    };

    // --- Loading / Error states ---

    if (isLoadingGig) {
        return (
            <div className="flex min-h-dvh items-center justify-center bg-white">
                <div className="size-8 animate-spin rounded-full border-4 border-neutral-200 border-t-brand-600" />
            </div>
        );
    }

    if (loadError) {
        return (
            <div className="flex min-h-dvh flex-col items-center justify-center bg-white px-4">
                <p className="text-sm text-tertiary">{loadError}</p>
                <Button color="primary" size="md" className="mt-4" onClick={() => navigate(-1)}>
                    Volver
                </Button>
            </div>
        );
    }

    // --- Render ---

    return (
        <div className="flex min-h-dvh flex-col bg-white">
            {/* Header */}
            <header className="flex shrink-0 items-center justify-between border-b border-secondary px-4 pt-14 pb-2">
                <button
                    type="button"
                    onClick={() => navigate(-1)}
                    className="flex size-10 items-center justify-center rounded-lg text-neutral-500"
                    aria-label="Volver"
                >
                    <ChevronLeft className="size-6" />
                </button>
                <h1 className="pointer-events-none absolute inset-x-0 text-center text-md font-semibold text-primary">
                    Editar Chamba
                </h1>
            </header>

            {/* Content */}
            <motion.div
                className="flex min-h-0 flex-1 flex-col px-4 pt-4 pb-8"
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.35, ease: "easeOut" }}
            >
                <form className="flex min-h-0 flex-1 flex-col gap-7" onSubmit={handleSubmit} noValidate>
                    {errors._general && (
                        <div className="rounded-lg bg-error_subtle p-3">
                            <p className="text-sm text-error-primary">{errors._general}</p>
                        </div>
                    )}

                    <Input
                        label="¿Qué ofreces?"
                        placeholder="Ej: Reparación de aires"
                        size="lg"
                        value={name}
                        onChange={(value) => {
                            setName(value);
                            if (errors.name) setErrors((prev) => ({ ...prev, name: undefined }));
                        }}
                        isRequired
                        isInvalid={!!errors.name}
                        hint={errors.name || "Dilo como se lo dirías a un vecino"}
                        maxLength={255}
                    />

                    <TextArea
                        label="Cuéntalo con detalle"
                        placeholder="Qué haces, qué llevas contigo, cuánto tardas..."
                        value={description}
                        onChange={(value) => {
                            setDescription(value);
                            if (errors.description) setErrors((prev) => ({ ...prev, description: undefined }));
                        }}
                        isRequired
                        hideRequiredIndicator
                        isInvalid={!!errors.description}
                        textAreaClassName="h-[116px] resize-none"
                        hint={errors.description}
                        rows={4}
                    />

                    <div className="flex flex-col gap-3">
                        <p className="text-sm font-medium text-secondary">
                            Fotos de tu trabajo <span className="text-error-primary">*</span>
                        </p>
                        <div className="grid grid-cols-3 gap-3">
                            <ImageUploadSlot
                                label="Principal"
                                previewUrl={frontImage.previewUrl}
                                error={frontImage.error}
                                onClick={() => handleImageSlotClick("front")}
                                onRemove={() => handleRemoveImage("front")}
                                hasImage={!!frontImage.blob || !!frontImage.existingUrl}
                            />
                            <ImageUploadSlot
                                label="Segunda"
                                previewUrl={secondImage.previewUrl}
                                error={secondImage.error}
                                onClick={() => handleImageSlotClick("second")}
                                onRemove={() => handleRemoveImage("second")}
                                hasImage={!!secondImage.blob || !!secondImage.existingUrl}
                            />
                            <ImageUploadSlot
                                label="Tercera"
                                previewUrl={thirdImage.previewUrl}
                                error={thirdImage.error}
                                onClick={() => handleImageSlotClick("third")}
                                onRemove={() => handleRemoveImage("third")}
                                hasImage={!!thirdImage.blob || !!thirdImage.existingUrl}
                            />
                        </div>
                        <p className="text-sm text-tertiary">Muestra tu oficio con orgullo, las fotos hacen que te contraten más</p>
                    </div>

                    <Input
                        label="Precio"
                        placeholder="15"
                        type="number"
                        size="lg"
                        leadingAddon={
                            <CurrencySelector
                                value={currency}
                                onChange={(value) => {
                                    setCurrency(value);
                                    if (errors.currency) setErrors((prev) => ({ ...prev, currency: undefined }));
                                }}
                            />
                        }
                        value={price}
                        onChange={(value) => {
                            setPrice(value);
                            if (errors.price) setErrors((prev) => ({ ...prev, price: undefined }));
                        }}
                        isRequired
                        isInvalid={!!errors.price || !!errors.currency}
                        hint={errors.price || errors.currency || `En ${currencyInlineName(currency)}, por ${priceTypeUnit(priceType)}`}
                    />

                    <PriceTypeSelector
                        value={priceType}
                        onChange={(value) => {
                            setPriceType(value);
                            if (errors.priceType) setErrors((prev) => ({ ...prev, priceType: undefined }));
                        }}
                        error={errors.priceType}
                    />

                    {/* Active toggle */}
                    <div className="flex items-center justify-between rounded-lg border border-secondary px-4 py-3">
                        <div>
                            <p className="text-sm font-medium text-primary">Chamba activa</p>
                            <p className="text-xs text-tertiary">Los clientes pueden encontrarte</p>
                        </div>
                        <button
                            type="button"
                            role="switch"
                            aria-checked={isActive}
                            onClick={() => setIsActive(!isActive)}
                            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${isActive ? "bg-brand-600" : "bg-neutral-200"}`}
                        >
                            <span
                                className={`pointer-events-none inline-block size-5 transform rounded-full bg-white shadow-lg ring-0 transition-transform ${isActive ? "translate-x-5" : "translate-x-0"}`}
                            />
                        </button>
                    </div>

                    <input ref={fileInputRef} type="file" accept="image/*" className="sr-only" onChange={handleFileSelect} />

                    <div className="flex-1" />

                    <Button
                        type="submit"
                        color="primary"
                        size="xl"
                        className={`w-full ${!name.trim() || !description.trim() || !price.trim() ? "opacity-50" : ""}`}
                        isLoading={isSubmitting}
                        showTextWhileLoading
                    >
                        {isSubmitting ? "Guardando" : "Guardar cambios"}
                    </Button>
                </form>
            </motion.div>

            {/* Image Cropper Modal */}
            {showCropper && cropperImageSrc && (
                <ImageCropper
                    imageSrc={cropperImageSrc}
                    {...GIG_IMAGE_CROP}
                    onCropComplete={handleCropComplete}
                    onCancel={handleCropCancel}
                />
            )}
        </div>
    );
}
