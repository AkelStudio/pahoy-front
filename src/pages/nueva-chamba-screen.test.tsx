import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi, type Mock } from "vitest";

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

vi.mock("@/utils/api", async (importOriginal) => {
    const actual = await importOriginal<typeof import("@/utils/api")>();
    return { ...actual, api: vi.fn() };
});

vi.mock("@/utils/gig", async (importOriginal) => {
    const actual = await importOriginal<typeof import("@/utils/gig")>();
    return { ...actual, createGig: vi.fn() };
});

import { NuevaChambaScreen } from "@/pages/nueva-chamba-screen";
import { api } from "@/utils/api";
import { __resetCurrencyCacheForTests, loadCurrencies } from "@/utils/currency";
import { createGig } from "@/utils/gig";

const createGigMock = createGig as unknown as Mock;
const apiMock = api as unknown as Mock;

const CURRENCY_CATALOG = [
    { code: "USD", label: "Dólar", symbol: "$", inlineName: "dólares" },
    { code: "VES", label: "Bolívar", symbol: "Bs", inlineName: "bolívares" },
    { code: "PEN", label: "Sol", symbol: "S/", inlineName: "soles" },
];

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
    beforeEach(async () => {
        vi.clearAllMocks();
        __resetCurrencyCacheForTests();
        apiMock.mockResolvedValue({ data: CURRENCY_CATALOG });
        await loadCurrencies(true);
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

    it("defaults to Por servicio and shows the service hint", () => {
        renderScreen();

        expect(screen.getByRole("button", { name: "Por servicio" })).toHaveAttribute(
            "aria-pressed",
            "true",
        );
        expect(screen.getByText("En dólares, por servicio")).toBeInTheDocument();
    });

    it("submits the selected hourly price type", async () => {
        renderScreen();

        fireEvent.change(screen.getByLabelText(/¿Qué ofreces\?/), { target: { value: "Aire" } });
        fireEvent.change(screen.getByLabelText(/Cuéntalo con detalle/), {
            target: { value: "Detalle" },
        });
        fireEvent.change(screen.getByLabelText(/Precio/), { target: { value: "100" } });

        fireEvent.click(screen.getByRole("button", { name: "Por hora" }));
        expect(screen.getByText("En dólares, por hora")).toBeInTheDocument();

        const form = document.querySelector("form") as HTMLFormElement;
        fireEvent.submit(form);

        await waitFor(() => expect(createGigMock).toHaveBeenCalledTimes(1));
        expect(createGigMock.mock.calls[0][0]).toMatchObject({
            priceType: "Hourly",
            price: "100",
        });
    });

    it("defaults to USD and submits the selected currency", async () => {
        renderScreen();

        expect(screen.getByRole("combobox", { name: "Moneda" })).toHaveValue("USD");
        expect(screen.getByText("En dólares, por servicio")).toBeInTheDocument();

        fireEvent.change(screen.getByLabelText(/¿Qué ofreces\?/), { target: { value: "Aire" } });
        fireEvent.change(screen.getByLabelText(/Cuéntalo con detalle/), {
            target: { value: "Detalle" },
        });
        fireEvent.change(screen.getByLabelText(/Precio/), { target: { value: "100" } });

        fireEvent.change(screen.getByRole("combobox", { name: "Moneda" }), {
            target: { value: "VES" },
        });
        expect(screen.getByText("En bolívares, por servicio")).toBeInTheDocument();

        const form = document.querySelector("form") as HTMLFormElement;
        fireEvent.submit(form);

        await waitFor(() => expect(createGigMock).toHaveBeenCalledTimes(1));
        expect(createGigMock.mock.calls[0][0]).toMatchObject({ currency: "VES" });
    });
});
