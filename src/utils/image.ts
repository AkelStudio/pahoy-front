/**
 * Image crop presets and pure geometry helpers.
 *
 * This module is intentionally free of DOM/canvas access so the crop math can be
 * unit tested directly. The `ImageCropper` component renders using these helpers.
 */

export interface CropPreset {
    /** Target width / height ratio. */
    aspect: number;
    /** Output width in pixels. */
    outputWidth: number;
    /** Output height in pixels. */
    outputHeight: number;
}

/** Gig photos: square upload, shown in a rectangular preview (center-cropped). */
export const GIG_IMAGE_CROP: CropPreset = {
    aspect: 1,
    outputWidth: 1280,
    outputHeight: 1280,
};

/** Profile/avatar photos: square, unchanged behavior. */
export const PROFILE_IMAGE_CROP: CropPreset = {
    aspect: 1,
    outputWidth: 400,
    outputHeight: 400,
};

/** Output MIME type for cropped images. */
export const CROP_OUTPUT_TYPE = "image/jpeg";

/** JPEG quality for cropped images. */
export const CROP_OUTPUT_QUALITY = 0.9;

/** Smallest crop (in display px) the user can drag down to. */
export const MIN_CROP_DISPLAY_PX = 40;

/** A rectangle in display or natural image coordinates. */
export interface CropRect {
    x: number;
    y: number;
    width: number;
    height: number;
}

export interface Size {
    width: number;
    height: number;
}

function isValidBox(width: number, height: number): boolean {
    return Number.isFinite(width) && Number.isFinite(height) && width > 0 && height > 0;
}

function isValidAspect(aspect: number): boolean {
    return Number.isFinite(aspect) && aspect > 0;
}

/** Largest aspect-correct rectangle that fits inside `width` × `height`. */
export function fitCropRect(width: number, height: number, aspect: number): Size {
    if (!isValidBox(width, height) || !isValidAspect(aspect)) {
        return { width: 0, height: 0 };
    }
    const fittedWidth = Math.min(width, height * aspect);
    return { width: fittedWidth, height: fittedWidth / aspect };
}

/** Initial centered crop: 90% of the fit rectangle, keeping the aspect ratio. */
export function initialCropRect(width: number, height: number, aspect: number): CropRect {
    const fit = fitCropRect(width, height, aspect);
    if (fit.width === 0 || fit.height === 0) {
        return { x: 0, y: 0, width: 0, height: 0 };
    }
    const cropWidth = fit.width * 0.9;
    const cropHeight = fit.height * 0.9;
    return {
        x: (width - cropWidth) / 2,
        y: (height - cropHeight) / 2,
        width: cropWidth,
        height: cropHeight,
    };
}

/**
 * Clamp a crop rectangle to `displayW` × `displayH`, keeping `aspect`, and
 * preventing upscaling when the source allows: the crop cannot shrink below the
 * output size in natural pixels (`minNatural`) converted by `scale`.
 *
 * If the source is smaller than the output, the minimum collapses to the largest
 * fit (best-effort upscale) instead of rejecting the image.
 */
export function clampCropRect(
    rect: CropRect,
    displayW: number,
    displayH: number,
    aspect: number,
    minNatural: Size,
    scale: number,
): CropRect {
    const fit = fitCropRect(displayW, displayH, aspect);
    if (fit.width === 0 || !(scale > 0)) {
        return { x: 0, y: 0, width: 0, height: 0 };
    }

    const maxWidth = fit.width;
    // Height is derived from width, so the binding minimum is the larger of the
    // two natural constraints projected onto the width axis.
    const qualityMin =
        Math.max(minNatural.width, minNatural.height * aspect) / scale;
    const minWidth = Math.min(maxWidth, Math.max(MIN_CROP_DISPLAY_PX, qualityMin));

    const width = Math.min(Math.max(rect.width, minWidth), maxWidth);
    const height = width / aspect;
    const x = Math.min(Math.max(rect.x, 0), Math.max(0, displayW - width));
    const y = Math.min(Math.max(rect.y, 0), Math.max(0, displayH - height));

    return { x, y, width, height };
}

/** Convert a display rectangle to natural image coordinates. */
export function toNaturalRect(rect: CropRect, scale: number): CropRect {
    if (!(scale > 0)) {
        return { x: 0, y: 0, width: 0, height: 0 };
    }
    return {
        x: rect.x / scale,
        y: rect.y / scale,
        width: rect.width / scale,
        height: rect.height / scale,
    };
}
