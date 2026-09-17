import { describe, expect, it } from "vitest";

import {
    GIG_IMAGE_CROP,
    PROFILE_IMAGE_CROP,
    clampCropRect,
    fitCropRect,
    initialCropRect,
    toNaturalRect,
} from "@/utils/image";

describe("crop presets", () => {
    it("defines a wide gig preset and a square profile preset", () => {
        expect(GIG_IMAGE_CROP.aspect).toBeCloseTo(16 / 9);
        expect(GIG_IMAGE_CROP.outputWidth).toBe(1600);
        expect(GIG_IMAGE_CROP.outputHeight).toBe(900);

        expect(PROFILE_IMAGE_CROP.aspect).toBe(1);
        expect(PROFILE_IMAGE_CROP.outputWidth).toBe(400);
        expect(PROFILE_IMAGE_CROP.outputHeight).toBe(400);
    });
});

describe("fitCropRect", () => {
    it("fills a wide box and derives the height from the aspect", () => {
        const fit = fitCropRect(1000, 1000, 16 / 9);
        expect(fit.width).toBeCloseTo(1000);
        expect(fit.height).toBeCloseTo(562.5);
    });

    it("never exceeds a box whose width is the binding constraint", () => {
        const fit = fitCropRect(400, 1000, 16 / 9);
        expect(fit.width).toBeCloseTo(400);
        expect(fit.height).toBeCloseTo(225);
    });

    it("returns zero for invalid input", () => {
        expect(fitCropRect(0, 100, 1)).toEqual({ width: 0, height: 0 });
        expect(fitCropRect(100, 100, 0)).toEqual({ width: 0, height: 0 });
        expect(fitCropRect(Number.NaN, 100, 1)).toEqual({ width: 0, height: 0 });
    });
});

describe("initialCropRect", () => {
    it("centers a ratio-correct crop at 90% of the fit", () => {
        const rect = initialCropRect(1000, 1000, 1);
        expect(rect).toEqual({ x: 50, y: 50, width: 900, height: 900 });
    });

    it("keeps the aspect for a wide target", () => {
        const rect = initialCropRect(1000, 1000, 16 / 9);
        expect(rect.width / rect.height).toBeCloseTo(16 / 9);
        expect(rect.x + rect.width / 2).toBeCloseTo(500);
        expect(rect.y + rect.height / 2).toBeCloseTo(500);
    });
});

describe("clampCropRect", () => {
    it("keeps the crop from shrinking below the output (no upscaling)", () => {
        const rect = clampCropRect(
            { x: 0, y: 0, width: 100, height: 100 },
            1000,
            1000,
            1,
            { width: 400, height: 400 },
            1,
        );
        expect(rect.width).toBe(400);
        expect(rect.height).toBe(400);
    });

    it("collapses the minimum to the largest fit when the source is too small", () => {
        const rect = clampCropRect(
            { x: 0, y: 0, width: 10, height: 10 },
            100,
            100,
            1,
            { width: 400, height: 400 },
            0.1,
        );
        expect(rect.width).toBe(100);
        expect(rect.height).toBe(100);
    });

    it("always derives the height from the locked aspect", () => {
        const rect = clampCropRect(
            { x: 0, y: 0, width: 500, height: 100 },
            1000,
            1000,
            2,
            { width: 0, height: 0 },
            1,
        );
        expect(rect.width).toBe(500);
        expect(rect.height).toBe(250);
    });

    it("keeps the rectangle inside the display box", () => {
        const rect = clampCropRect(
            { x: -50, y: 900, width: 200, height: 200 },
            1000,
            1000,
            1,
            { width: 0, height: 0 },
            1,
        );
        expect(rect.x).toBe(0);
        expect(rect.y).toBe(800);
        expect(rect.width).toBe(200);
        expect(rect.height).toBe(200);
    });

    it("returns zero for an invalid box or scale", () => {
        expect(
            clampCropRect({ x: 0, y: 0, width: 10, height: 10 }, 0, 100, 1, { width: 0, height: 0 }, 1),
        ).toEqual({ x: 0, y: 0, width: 0, height: 0 });
        expect(
            clampCropRect({ x: 0, y: 0, width: 10, height: 10 }, 100, 100, 1, { width: 0, height: 0 }, 0),
        ).toEqual({ x: 0, y: 0, width: 0, height: 0 });
    });
});

describe("toNaturalRect", () => {
    it("converts display coordinates to natural pixels", () => {
        expect(toNaturalRect({ x: 100, y: 50, width: 200, height: 100 }, 0.5)).toEqual({
            x: 200,
            y: 100,
            width: 400,
            height: 200,
        });
    });

    it("returns zero for an invalid scale", () => {
        expect(toNaturalRect({ x: 1, y: 1, width: 1, height: 1 }, 0)).toEqual({
            x: 0,
            y: 0,
            width: 0,
            height: 0,
        });
    });
});
