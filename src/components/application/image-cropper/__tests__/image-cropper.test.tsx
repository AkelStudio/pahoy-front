import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { ImageCropper } from "@/components/application/image-cropper/image-cropper";

const fillRect = vi.fn();
const drawImage = vi.fn();
const ctx = { fillStyle: "", fillRect, drawImage } as unknown as CanvasRenderingContext2D;
let lastCanvas: HTMLCanvasElement | null = null;

beforeAll(() => {
    // jsdom has no canvas implementation; stub the pieces the cropper uses.
    HTMLCanvasElement.prototype.getContext = vi.fn(() => ctx) as never;
    HTMLCanvasElement.prototype.toBlob = function (
        this: HTMLCanvasElement,
        callback: BlobCallback,
    ) {
        lastCanvas = this;
        callback(new Blob(["cropped"], { type: "image/jpeg" }));
    } as never;

    Object.defineProperty(HTMLImageElement.prototype, "complete", {
        configurable: true,
        get: () => true,
    });
    Object.defineProperty(HTMLImageElement.prototype, "naturalWidth", {
        configurable: true,
        get: () => 2000,
    });
    Object.defineProperty(HTMLImageElement.prototype, "naturalHeight", {
        configurable: true,
        get: () => 1500,
    });
    Object.defineProperty(HTMLElement.prototype, "clientWidth", {
        configurable: true,
        get: () => 400,
    });
    Object.defineProperty(HTMLElement.prototype, "clientHeight", {
        configurable: true,
        get: () => 400,
    });
});

beforeEach(() => {
    vi.clearAllMocks();
    lastCanvas = null;
});

describe("ImageCropper", () => {
    it("exports a 1600x900 JPEG over a white background for a rectangular target", async () => {
        const onCropComplete = vi.fn();

        render(
            <ImageCropper
                imageSrc="blob:mock"
                outputWidth={1600}
                outputHeight={900}
                onCropComplete={onCropComplete}
                onCancel={vi.fn()}
            />,
        );

        fireEvent.click(screen.getByRole("button", { name: "Recortar" }));

        await waitFor(() => expect(onCropComplete).toHaveBeenCalledTimes(1));
        expect(lastCanvas?.width).toBe(1600);
        expect(lastCanvas?.height).toBe(900);
        expect(fillRect).toHaveBeenCalledWith(0, 0, 1600, 900);
        expect(drawImage).toHaveBeenCalledTimes(1);
        // The white fill must run before the image is drawn.
        expect(fillRect.mock.invocationCallOrder[0]).toBeLessThan(
            drawImage.mock.invocationCallOrder[0],
        );
        expect(onCropComplete.mock.calls[0][0]).toBeInstanceOf(Blob);
    });

    it("exports a 1280x1280 square for the gig preset", async () => {
        const onCropComplete = vi.fn();

        render(
            <ImageCropper
                imageSrc="blob:mock"
                outputWidth={1280}
                outputHeight={1280}
                onCropComplete={onCropComplete}
                onCancel={vi.fn()}
            />,
        );

        fireEvent.click(screen.getByRole("button", { name: "Recortar" }));

        await waitFor(() => expect(onCropComplete).toHaveBeenCalledTimes(1));
        expect(lastCanvas?.width).toBe(1280);
        expect(lastCanvas?.height).toBe(1280);
        expect(fillRect).toHaveBeenCalledWith(0, 0, 1280, 1280);
    });

    it("exports a 400x400 square for the profile preset", async () => {
        const onCropComplete = vi.fn();

        render(
            <ImageCropper
                imageSrc="blob:mock"
                outputWidth={400}
                outputHeight={400}
                onCropComplete={onCropComplete}
                onCancel={vi.fn()}
            />,
        );

        fireEvent.click(screen.getByRole("button", { name: "Recortar" }));

        await waitFor(() => expect(onCropComplete).toHaveBeenCalledTimes(1));
        expect(lastCanvas?.width).toBe(400);
        expect(lastCanvas?.height).toBe(400);
        expect(fillRect).toHaveBeenCalledWith(0, 0, 400, 400);
    });

    it("calls onCancel without exporting when cancelled", () => {
        const onCropComplete = vi.fn();
        const onCancel = vi.fn();

        render(
            <ImageCropper
                imageSrc="blob:mock"
                outputWidth={1600}
                outputHeight={900}
                onCropComplete={onCropComplete}
                onCancel={onCancel}
            />,
        );

        fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));

        expect(onCancel).toHaveBeenCalledTimes(1);
        expect(onCropComplete).not.toHaveBeenCalled();
    });
});
