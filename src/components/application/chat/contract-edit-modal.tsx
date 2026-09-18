import { useState } from "react";
import { Dialog, Modal, ModalOverlay } from "@/components/application/modals/modal";
import { Button } from "@/components/base/buttons/button";
import { Input } from "@/components/base/input/input";
import { PriceTypeSelector } from "@/components/application/price-type-selector/PriceTypeSelector";
import type { PriceType } from "@/types/common";
import type { Contract } from "@/types/contract";
import { ApiError } from "@/utils/api";
import { updateContract } from "@/utils/contract";
import { currencyLabel, currencySymbol } from "@/utils/currency";

export interface ContractEditModalProps {
    isOpen: boolean;
    onClose: () => void;
    onUpdated: (contract: Contract) => void;
    contract: Contract;
}

/** Edit a sent contract proposal's price/type (OCC via the contract version). */
export function ContractEditModal({ isOpen, onClose, onUpdated, contract }: ContractEditModalProps) {
    const [price, setPrice] = useState<string>(contract.price ?? "");
    const [priceType, setPriceType] = useState<PriceType>(contract.priceType);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [errors, setErrors] = useState<Record<string, string>>({});

    const validatePrice = (value: string): string | null => {
        const trimmed = value.trim();
        if (!trimmed) return "El precio es requerido";
        if (!/^\d+(\.\d+)?$/.test(trimmed)) return "Ingresa un precio válido";
        const numValue = Number(trimmed);
        if (numValue < 0.01) return "El precio mínimo es $0.01";
        if (numValue > 999999999.99) return "El precio máximo es $999,999,999.99";
        return null;
    };

    const handlePriceChange = (newValue: string) => {
        setPrice(newValue);
        if (errors.price) {
            setErrors((prev) => {
                const next = { ...prev };
                delete next.price;
                return next;
            });
        }
    };

    const handleConfirm = async () => {
        const priceError = validatePrice(price);
        if (priceError) {
            setErrors({ price: priceError });
            return;
        }

        setIsSubmitting(true);
        setErrors({});

        try {
            const updated = await updateContract(contract.id, contract.version, {
                price: price.trim(),
                priceType,
            });
            onUpdated(updated);
            onClose();
        } catch (err) {
            if (err instanceof ApiError && (err.status === 400 || err.status === 422)) {
                const fieldErrors: Record<string, string> = {};
                for (const [field, messages] of Object.entries(err.fieldErrors)) {
                    if (Array.isArray(messages) && messages.length > 0) {
                        fieldErrors[field] = messages[0];
                    }
                }
                setErrors(fieldErrors);
            } else if (err instanceof ApiError && (err.status === 409 || err.status === 412)) {
                setErrors({
                    _general: "La propuesta cambió. Cierra y vuelve a abrirla para revisar el estado actual.",
                });
            } else {
                setErrors({ _general: "Error al actualizar la propuesta. Intenta de nuevo." });
            }
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <ModalOverlay isOpen={isOpen} onOpenChange={(open) => !open && onClose()} isDismissable={!isSubmitting}>
            <Modal className="max-w-md">
                <Dialog>
                    <div className="flex w-full max-w-md flex-col rounded-xl bg-white p-6">
                        {/* Header */}
                        <h2 className="text-lg font-semibold text-primary">Editar propuesta</h2>
                        <p className="mt-1 text-sm text-tertiary">
                            Actualiza el precio o la modalidad antes de que el cliente la acepte.
                        </p>

                        {/* Form */}
                        <div className="mt-5 flex flex-col gap-4">
                            {/* Price */}
                            <Input
                                label="Precio"
                                placeholder="0.00"
                                value={price}
                                onChange={handlePriceChange}
                                isDisabled={isSubmitting}
                                isInvalid={!!errors.price}
                                hint={errors.price}
                                isRequired
                                type="text"
                                inputMode="decimal"
                            />

                            {/* Price type */}
                            <PriceTypeSelector
                                value={priceType}
                                onChange={setPriceType}
                                disabled={isSubmitting}
                                error={errors.priceType}
                            />

                            {/* Currency is inherited from the gig (immutable) */}
                            <p className="text-sm text-tertiary">
                                Moneda: {currencyLabel(contract.currency)} ({currencySymbol(contract.currency)})
                            </p>

                            {/* General error */}
                            {errors._general && <p className="text-sm text-error-primary">{errors._general}</p>}
                        </div>

                        {/* Actions */}
                        <div className="mt-6 flex flex-col gap-3">
                            <Button
                                type="button"
                                color="primary"
                                size="xl"
                                className="w-full"
                                isLoading={isSubmitting}
                                showTextWhileLoading
                                isDisabled={isSubmitting}
                                onClick={handleConfirm}
                            >
                                {isSubmitting ? "Guardando..." : "Guardar cambios"}
                            </Button>
                            <Button
                                type="button"
                                color="tertiary"
                                size="xl"
                                className="w-full"
                                isDisabled={isSubmitting}
                                onClick={onClose}
                            >
                                Cancelar
                            </Button>
                        </div>
                    </div>
                </Dialog>
            </Modal>
        </ModalOverlay>
    );
}

ContractEditModal.displayName = "ContractEditModal";
