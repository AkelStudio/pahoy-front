import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import { beforeEach, describe, expect, it, vi, type Mock } from "vitest";

vi.mock("@/utils/api", async (importOriginal) => {
    const actual = await importOriginal<typeof import("@/utils/api")>();
    return { ...actual, api: vi.fn() };
});

vi.mock("@/utils/gig", () => ({
    updateGig: vi.fn(),
    setGigVersion: vi.fn(),
}));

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

import { EditChambaScreen } from "@/pages/edit-chamba-screen";
import { api } from "@/utils/api";
import { __resetCurrencyCacheForTests, loadCurrencies } from "@/utils/currency";
import { updateGig } from "@/utils/gig";

const apiMock = api as unknown as Mock;
const updateGigMock = updateGig as unknown as Mock;

const CURRENCY_CATALOG = [
    { code: "USD", label: "Dólar", symbol: "$", inlineName: "dólares" },
    { code: "VES", label: "Bolívar", symbol: "Bs", inlineName: "bolívares" },
    { code: "PEN", label: "Sol", symbol: "S/", inlineName: "soles" },
];

const gig = {
    id: "g1",
    name: "Reparación de aires",
    description: "d",
    gigFrontImg: null,
    gigSecondImg: null,
    gigThirdImg: null,
    price: "100",
    priceType: "Fixed" as const,
    isActive: true,
    tags: null,
    createdAt: "2025-01-01T00:00:00Z",
    updatedAt: "2025-01-01T00:00:00Z",
    version: 3,
};

function renderScreen() {
    return render(
        <MemoryRouter initialEntries={["/edit/g1"]}>
            <Routes>
                <Route path="/edit/:id" element={<EditChambaScreen />} />
            </Routes>
        </MemoryRouter>,
    );
}

/** Pick a slot (sets the crop target) then feed the hidden file input. */
function selectPhoto(container: HTMLElement, file: File, slotLabel = "Principal") {
    fireEvent.click(screen.getByLabelText(`Subir imagen ${slotLabel}`));
    const input = container.querySelector('input[type="file"]') as HTMLInputElement;
    fireEvent.change(input, { target: { files: [file] } });
}

describe("EditChambaScreen photo upload", () => {
    beforeEach(async () => {
        vi.clearAllMocks();
        __resetCurrencyCacheForTests();
        apiMock.mockResolvedValue({ data: CURRENCY_CATALOG });
        await loadCurrencies(true);
        apiMock.mockResolvedValue(gig);
        (URL as unknown as { createObjectURL: () => string }).createObjectURL = vi.fn(
            () => "blob:mock",
        );
        (URL as unknown as { revokeObjectURL: () => void }).revokeObjectURL = vi.fn();
    });

    it("opens the square cropper for any image, without a dimension rejection", async () => {
        const { container } = renderScreen();
        await waitFor(() =>
            expect(container.querySelector('input[type="file"]')).not.toBeNull(),
        );

        selectPhoto(container, new File(["x"], "photo.jpg", { type: "image/jpeg" }));

        expect(screen.getByTestId("crop-target")).toHaveTextContent("1280x1280");
        expect(screen.queryByText(/2000x2000/)).not.toBeInTheDocument();
    });

    it("shows an inline error for a non-image and keeps the cropper closed", async () => {
        const { container } = renderScreen();
        await waitFor(() =>
            expect(container.querySelector('input[type="file"]')).not.toBeNull(),
        );

        selectPhoto(container, new File(["x"], "doc.pdf", { type: "application/pdf" }));

        expect(screen.getByText("El archivo debe ser una imagen")).toBeInTheDocument();
        expect(screen.queryByTestId("crop-target")).not.toBeInTheDocument();
    });

    it("preselects the loaded hourly price type and keeps it when saved unchanged", async () => {
        apiMock.mockResolvedValue({ ...gig, priceType: "Hourly" });
        const { container } = renderScreen();

        await waitFor(() =>
            expect(screen.getByRole("button", { name: "Por hora" })).toHaveAttribute(
                "aria-pressed",
                "true",
            ),
        );

        fireEvent.submit(container.querySelector("form") as HTMLFormElement);

        await waitFor(() => expect(updateGigMock).toHaveBeenCalledTimes(1));
        expect(updateGigMock.mock.calls[0][1]).toMatchObject({ priceType: "Hourly" });
    });

    it("sends the changed price type", async () => {
        const { container } = renderScreen();

        await waitFor(() =>
            expect(screen.getByRole("button", { name: "Por servicio" })).toHaveAttribute(
                "aria-pressed",
                "true",
            ),
        );

        fireEvent.click(screen.getByRole("button", { name: "Por hora" }));
        fireEvent.submit(container.querySelector("form") as HTMLFormElement);

        await waitFor(() => expect(updateGigMock).toHaveBeenCalledTimes(1));
        expect(updateGigMock.mock.calls[0][1]).toMatchObject({ priceType: "Hourly" });
    });

    it("loads the gig currency and keeps it when saved unchanged", async () => {
        apiMock.mockResolvedValue({ ...gig, currency: "VES" });
        const { container } = renderScreen();

        await waitFor(() =>
            expect(screen.getByRole("combobox", { name: "Moneda" })).toHaveValue("VES"),
        );

        fireEvent.submit(container.querySelector("form") as HTMLFormElement);

        await waitFor(() => expect(updateGigMock).toHaveBeenCalledTimes(1));
        expect(updateGigMock.mock.calls[0][1]).toMatchObject({ currency: "VES" });
    });

    it("sends a newly selected currency", async () => {
        const { container } = renderScreen();

        await waitFor(() =>
            expect(screen.getByRole("combobox", { name: "Moneda" })).toHaveValue("USD"),
        );

        fireEvent.change(screen.getByRole("combobox", { name: "Moneda" }), {
            target: { value: "PEN" },
        });
        fireEvent.submit(container.querySelector("form") as HTMLFormElement);

        await waitFor(() => expect(updateGigMock).toHaveBeenCalledTimes(1));
        expect(updateGigMock.mock.calls[0][1]).toMatchObject({ currency: "PEN" });
    });
});
