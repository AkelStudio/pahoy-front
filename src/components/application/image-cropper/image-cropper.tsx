import { useCallback, useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "motion/react";

import { Button } from "@/components/base/buttons/button";
import {
    CROP_OUTPUT_QUALITY,
    CROP_OUTPUT_TYPE,
    clampCropRect,
    initialCropRect,
    toNaturalRect,
    type CropRect,
    type Size,
} from "@/utils/image";

interface ImageCropperProps {
    /** Source image as an object URL or data URL. */
    imageSrc: string;
    /** Target aspect ratio (width / height). Defaults to `outputWidth / outputHeight`. */
    aspect?: number;
    /** Output width in pixels. */
    outputWidth?: number;
    /** Output height in pixels. */
    outputHeight?: number;
    /** @deprecated Square shorthand for `outputWidth`/`outputHeight` (removed after call-site migration). */
    outputSize?: number;
    /** Called with the cropped image blob. */
    onCropComplete: (blob: Blob) => void;
    /** Called when the user cancels. */
    onCancel: () => void;
}

function cropImage(
    img: HTMLImageElement,
    rect: CropRect,
    outputWidth: number,
    outputHeight: number,
): Promise<Blob> {
    const canvas = document.createElement("canvas");
    canvas.width = outputWidth;
    canvas.height = outputHeight;
    const ctx = canvas.getContext("2d")!;

    // Transparent PNG/WebP pixels would render black in a JPEG; composite white first.
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, outputWidth, outputHeight);
    ctx.drawImage(
        img,
        rect.x,
        rect.y,
        rect.width,
        rect.height,
        0,
        0,
        outputWidth,
        outputHeight,
    );

    return new Promise((resolve, reject) => {
        canvas.toBlob(
            (blob) => (blob ? resolve(blob) : reject(new Error("Crop failed"))),
            CROP_OUTPUT_TYPE,
            CROP_OUTPUT_QUALITY,
        );
    });
}

export function ImageCropper({
    imageSrc,
    aspect,
    outputWidth,
    outputHeight,
    outputSize,
    onCropComplete,
    onCancel,
}: ImageCropperProps) {
    const containerRef = useRef<HTMLDivElement>(null);
    const imgRef = useRef<HTMLImageElement>(null);

    const targetWidth = outputWidth ?? outputSize ?? 400;
    const targetHeight = outputHeight ?? outputSize ?? 400;
    const targetAspect = aspect && aspect > 0 ? aspect : targetWidth / targetHeight;

    const [imageLoaded, setImageLoaded] = useState(false);
    const [displaySize, setDisplaySize] = useState<Size>({ width: 0, height: 0 });
    const [scale, setScale] = useState(1);
    const [cropRect, setCropRect] = useState<CropRect>({ x: 0, y: 0, width: 0, height: 0 });
    const [isDragging, setIsDragging] = useState(false);
    const [isResizing, setIsResizing] = useState(false);
    const [dragStart, setDragStart] = useState({ x: 0, y: 0 });
    const [cropStart, setCropStart] = useState<CropRect>({ x: 0, y: 0, width: 0, height: 0 });
    const [isCropping, setIsCropping] = useState(false);

    const initCrop = useCallback(() => {
        const img = imgRef.current;
        const container = containerRef.current;
        if (!img || !container) return;

        const containerWidth = container.clientWidth;
        const containerHeight = container.clientHeight;
        const naturalWidth = img.naturalWidth;
        const naturalHeight = img.naturalHeight;
        if (!containerWidth || !containerHeight || !naturalWidth || !naturalHeight) return;

        const fitScale = Math.min(containerWidth / naturalWidth, containerHeight / naturalHeight);
        const width = naturalWidth * fitScale;
        const height = naturalHeight * fitScale;

        setDisplaySize({ width, height });
        setScale(fitScale);
        setCropRect(
            clampCropRect(
                initialCropRect(width, height, targetAspect),
                width,
                height,
                targetAspect,
                { width: targetWidth, height: targetHeight },
                fitScale,
            ),
        );
        setImageLoaded(true);
    }, [targetAspect, targetWidth, targetHeight]);

    useEffect(() => {
        const img = imgRef.current;
        if (img?.complete && img.naturalWidth > 0) initCrop();
    }, [initCrop]);

    const clamp = (rect: CropRect): CropRect =>
        clampCropRect(
            rect,
            displaySize.width,
            displaySize.height,
            targetAspect,
            { width: targetWidth, height: targetHeight },
            scale,
        );

    const getPointerPos = (e: React.PointerEvent | PointerEvent) => {
        const container = containerRef.current;
        if (!container) return { x: 0, y: 0 };
        const rect = container.getBoundingClientRect();
        const offsetX = (container.clientWidth - displaySize.width) / 2;
        const offsetY = (container.clientHeight - displaySize.height) / 2;
        return {
            x: e.clientX - rect.left - offsetX,
            y: e.clientY - rect.top - offsetY,
        };
    };

    const handlePointerDown = (e: React.PointerEvent) => {
        const pos = getPointerPos(e);
        const { x, y, width, height } = cropRect;

        const cornerSize = 24;
        const isNearCorner =
            pos.x >= x + width - cornerSize &&
            pos.x <= x + width + cornerSize &&
            pos.y >= y + height - cornerSize &&
            pos.y <= y + height + cornerSize;

        if (isNearCorner) {
            setIsResizing(true);
            setDragStart(pos);
            setCropStart({ ...cropRect });
            (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
            return;
        }

        if (pos.x >= x && pos.x <= x + width && pos.y >= y && pos.y <= y + height) {
            setIsDragging(true);
            setDragStart(pos);
            setCropStart({ ...cropRect });
            (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
        }
    };

    const handlePointerMove = (e: React.PointerEvent) => {
        if (!isDragging && !isResizing) return;

        const pos = getPointerPos(e);
        const dx = pos.x - dragStart.x;
        const dy = pos.y - dragStart.y;

        if (isDragging) {
            setCropRect(clamp({ ...cropStart, x: cropStart.x + dx, y: cropStart.y + dy }));
        } else {
            // Resize keeps the ratio: project the drag onto the width axis.
            const delta = Math.max(dx, dy * targetAspect);
            setCropRect(clamp({ ...cropStart, width: cropStart.width + delta }));
        }
    };

    const handlePointerUp = () => {
        setIsDragging(false);
        setIsResizing(false);
    };

    const handleConfirm = async () => {
        const img = imgRef.current;
        if (!img) return;

        setIsCropping(true);
        try {
            const blob = await cropImage(img, toNaturalRect(cropRect, scale), targetWidth, targetHeight);
            onCropComplete(blob);
        } catch {
            // If crop fails, still call cancel to close the modal.
            onCancel();
        } finally {
            setIsCropping(false);
        }
    };

    const containerWidth = containerRef.current?.clientWidth ?? 0;
    const containerHeight = containerRef.current?.clientHeight ?? 0;
    const cropX = (containerWidth - displaySize.width) / 2 + cropRect.x;
    const cropY = (containerHeight - displaySize.height) / 2 + cropRect.y;
    const cropRight = cropX + cropRect.width;
    const cropBottom = cropY + cropRect.height;

    return (
        <AnimatePresence>
            <motion.div
                className="fixed inset-0 z-50 flex items-center justify-center bg-black/60"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.2 }}
            >
                <motion.div
                    className="mx-4 w-full max-w-sm overflow-hidden rounded-2xl bg-white"
                    initial={{ opacity: 0, scale: 0.95 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.95 }}
                    transition={{ duration: 0.25, ease: "easeOut" }}
                >
                    {/* Image area with crop overlay */}
                    <div
                        ref={containerRef}
                        className="relative flex w-full items-center justify-center overflow-hidden bg-neutral-100"
                        style={{ aspectRatio: String(targetAspect), touchAction: "none" }}
                        onPointerDown={handlePointerDown}
                        onPointerMove={handlePointerMove}
                        onPointerUp={handlePointerUp}
                    >
                        <img
                            ref={imgRef}
                            src={imageSrc}
                            alt="Imagen a recortar"
                            onLoad={initCrop}
                            className="pointer-events-none max-h-full max-w-full object-contain"
                            style={{
                                width: displaySize.width || "auto",
                                height: displaySize.height || "auto",
                            }}
                        />

                        {/* Crop overlay */}
                        {imageLoaded && (
                            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                                {/* Dark overlay mask using 4 divs around the crop area */}
                                <div
                                    className="absolute inset-0"
                                    style={{
                                        background: "rgba(0, 0, 0, 0.5)",
                                        clipPath: `polygon(
                                            0% 0%, 100% 0%, 100% 100%, 0% 100%,
                                            0% 0%,
                                            ${cropX}px ${cropY}px,
                                            ${cropX}px ${cropBottom}px,
                                            ${cropRight}px ${cropBottom}px,
                                            ${cropRight}px ${cropY}px,
                                            ${cropX}px ${cropY}px
                                        )`,
                                    }}
                                />
                                {/* Crop selection border */}
                                <div
                                    className="absolute rounded border-2 border-white shadow-lg"
                                    style={{
                                        left: cropX,
                                        top: cropY,
                                        width: cropRect.width,
                                        height: cropRect.height,
                                    }}
                                >
                                    {/* Corner resize handle */}
                                    <div className="absolute -right-2 -bottom-2 size-4 rounded-full border-2 border-white bg-white shadow" />
                                </div>
                            </div>
                        )}
                    </div>

                    {/* Footer buttons */}
                    <div className="grid grid-cols-2 gap-3 border-t p-4">
                        <Button
                            type="button"
                            color="secondary"
                            size="xl"
                            onClick={onCancel}
                            isDisabled={isCropping}
                        >
                            Cancelar
                        </Button>
                        <Button
                            type="button"
                            color="primary"
                            size="xl"
                            onClick={handleConfirm}
                            isLoading={isCropping}
                            showTextWhileLoading
                        >
                            Recortar
                        </Button>
                    </div>
                </motion.div>
            </motion.div>
        </AnimatePresence>
    );
}
