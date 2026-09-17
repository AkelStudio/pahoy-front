import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/components/application/image-cropper/image-cropper", () => ({
    ImageCropper: ({
        outputWidth,
        outputHeight,
        onCropComplete,
        onCancel,
    }: {
        outputWidth: number;
        outputHeight: number;
        onCropComplete: (blob: Blob) => void;
        onCancel: () => void;
    }) => (
        <div>
            <span data-testid="crop-target">{`${outputWidth}x${outputHeight}`}</span>
            <button
                type="button"
                onClick={() => onCropComplete(new Blob(["cropped"], { type: "image/jpeg" }))}
            >
                mock-complete
            </button>
            <button type="button" onClick={onCancel}>
                mock-cancel
            </button>
        </div>
    ),
}));

import { NuevaChambaScreen } from "@/pages/nueva-chamba-screen";

function renderScreen() {
    return render(
        <MemoryRouter>
            <NuevaChambaScreen />
        </MemoryRouter>,
    );
}

/** Pick a slot (sets the crop target) then feed the hidden file input. */
function selectPhoto(container: HTMLElement, file: File, slotLabel = "Principal") {
    fireEvent.click(screen.getByLabelText(`Subir imagen ${slotLabel}`));
    const input = container.querySelector('input[type="file"]') as HTMLInputElement;
    fireEvent.change(input, { target: { files: [file] } });
}

describe("NuevaChambaScreen photo upload", () => {
    beforeEach(() => {
        (URL as unknown as { createObjectURL: () => string }).createObjectURL = vi.fn(
            () => "blob:mock",
        );
        (URL as unknown as { revokeObjectURL: () => void }).revokeObjectURL = vi.fn();
    });

    it("opens the square cropper for any image, without a dimension rejection", () => {
        const { container } = renderScreen();

        selectPhoto(container, new File(["x"], "photo.jpg", { type: "image/jpeg" }));

        expect(screen.getByTestId("crop-target")).toHaveTextContent("1280x1280");
        expect(screen.queryByText(/2000x2000/)).not.toBeInTheDocument();
    });

    it("shows an inline error for a non-image and keeps the cropper closed", () => {
        const { container } = renderScreen();

        selectPhoto(container, new File(["x"], "doc.pdf", { type: "application/pdf" }));

        expect(screen.getByText("El archivo debe ser una imagen")).toBeInTheDocument();
        expect(screen.queryByTestId("crop-target")).not.toBeInTheDocument();
    });

    it("shows the cropped preview after confirming", async () => {
        const { container } = renderScreen();

        selectPhoto(container, new File(["x"], "photo.jpg", { type: "image/jpeg" }));
        fireEvent.click(screen.getByText("mock-complete"));

        await waitFor(() =>
            expect(screen.getByAltText("Imagen Principal")).toBeInTheDocument(),
        );
        expect(screen.queryByTestId("crop-target")).not.toBeInTheDocument();
    });

    it("closes the cropper on cancel without setting a preview", () => {
        const { container } = renderScreen();

        selectPhoto(container, new File(["x"], "photo.jpg", { type: "image/jpeg" }));
        fireEvent.click(screen.getByText("mock-cancel"));

        expect(screen.queryByTestId("crop-target")).not.toBeInTheDocument();
        expect(screen.queryByAltText("Imagen Principal")).not.toBeInTheDocument();
    });
});
