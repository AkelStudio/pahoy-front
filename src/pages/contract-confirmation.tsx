import { useState } from "react";
import { CheckCircle, ChevronLeft } from "@untitledui/icons";
import { motion } from "motion/react";
import { useNavigate, useParams } from "react-router";

import { LoadingIndicator } from "@/components/application/loading-indicator/loading-indicator";
import { Badge } from "@/components/base/badges/badges";
import { Button } from "@/components/base/buttons/button";
import { useContractDetail } from "@/hooks/use-contract-detail";
import { useIdempotencyKey } from "@/hooks/use-idempotency-key";
import type { ContractStatus } from "@/types/common";
import { ApiError } from "@/utils/api";
import { acceptContract } from "@/utils/contract";
import { contractStatusLabel, priceTypeLabel } from "@/utils/enums";
import { mediaUrl } from "@/utils/media";
import { formatMoney } from "@/utils/money";

const STATUS_COLOR_MAP: Record<
    ContractStatus,
    "brand" | "success" | "warning" | "error" | "gray"
> = {
    Proposal: "warning",
    Active: "brand",
    Confirmed: "success",
    Concluded: "gray",
    Canceled: "error",
    Dispute: "error",
};

export function ContractConfirmationPage() {
    const { contractId } = useParams<{ contractId: string }>();
    const navigate = useNavigate();
    const { contract, gig, isLoading, error, retry } = useContractDetail(
        contractId!,
    );

    const { key, reset } = useIdempotencyKey();
    const [isAccepting, setIsAccepting] = useState(false);
    const [acceptError, setAcceptError] = useState<string | null>(null);

    const handleAccept = async () => {
        if (!contract) return;
        setIsAccepting(true);
        setAcceptError(null);
        try {
            await acceptContract(contract.id, contract.version, key());
            reset();
            navigate(`/contracts/${contractId}`, { replace: true });
        } catch (err) {
            if (err instanceof ApiError) {
                if (err.status === 409 || err.status === 412) {
                    // Someone else claimed/changed the proposal: refetch and
                    // let the user review the new state before retrying.
                    setAcceptError(
                        "El contrato cambió mientras confirmabas. Actualizamos los detalles.",
                    );
                    retry();
                } else {
                    const detail =
                        err.fieldErrors._general?.[0] ||
                        err.fieldErrors.detail?.[0] ||
                        "Error al aceptar el contrato";
                    setAcceptError(detail);
                }
            } else {
                setAcceptError("Error de conexión");
            }
        } finally {
            setIsAccepting(false);
        }
    };

    // Loading state
    if (isLoading) {
        return (
            <div className="flex min-h-dvh items-center justify-center bg-white">
                <LoadingIndicator size="md" />
            </div>
        );
    }

    // Error state (404)
    if (error) {
        return (
            <div className="flex min-h-dvh flex-col bg-white">
                <div className="flex items-center justify-between px-4 pt-4 pb-2">
                    <button
                        onClick={() => navigate(-1)}
                        className="flex size-10 items-center justify-center rounded-lg text-neutral-500"
                    >
                        <ChevronLeft className="size-6" />
                    </button>
                    <h1 className="text-base font-semibold text-primary">Confirmar Contratación</h1>
                    <div className="size-10" />
                </div>
                <div className="flex flex-1 flex-col items-center justify-center px-4">
                    <p className="text-sm text-tertiary">{error}</p>
                    <button
                        onClick={() => navigate(-1)}
                        className="mt-4 text-sm font-semibold text-brand-600"
                    >
                        Volver
                    </button>
                </div>
            </div>
        );
    }

    const talentFirstName = gig?.talentInfo?.firstName || "este talento";
    const statusColor = contract
        ? STATUS_COLOR_MAP[contract.status] ?? "gray"
        : "gray";
    const isProposal = contract?.status === "Proposal";

    return (
        <div className="flex min-h-dvh flex-col bg-white">
            {/* Header */}
            <div className="flex items-center justify-between px-4 pt-4 pb-2">
                <button
                    onClick={() => navigate(-1)}
                    className="flex size-10 items-center justify-center rounded-lg text-neutral-500"
                >
                    <ChevronLeft className="size-6" />
                </button>
                <h1 className="text-base font-semibold text-primary">Confirmar Contratación</h1>
                <div className="size-10" />
            </div>

            {/* Content */}
            <motion.div
                className="flex flex-1 flex-col px-4 pt-4"
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.35, ease: "easeOut" }}
            >
                {/* Gig image */}
                {gig?.gigFrontImg && (
                    <img
                        src={mediaUrl(gig.gigFrontImg)}
                        alt={gig.name}
                        className="aspect-video w-full rounded-xl object-cover"
                    />
                )}

                {/* Gig name */}
                <h2 className="mt-4 text-lg font-semibold text-primary">{gig?.name}</h2>

                {/* Talent name */}
                <div className="mt-2 flex items-center gap-1.5">
                    <span className="text-sm text-tertiary">
                        {gig?.talentInfo?.firstName} {gig?.talentInfo?.lastName}
                    </span>
                </div>

                {/* Price + price type */}
                <div className="mt-4 flex items-center gap-2">
                    <span className="text-lg font-bold text-primary">
                        {formatMoney(contract?.price, contract?.currency)}
                    </span>
                    <span className="text-sm text-tertiary">
                        {priceTypeLabel(contract?.priceType)}
                    </span>
                </div>

                {/* Status badge */}
                <div className="mt-3">
                    <Badge size="sm" color={statusColor}>
                        {contractStatusLabel(contract?.status)}
                    </Badge>
                </div>
            </motion.div>

            {/* Spacer */}
            <div className="flex-1" />

            {/* Bottom CTA */}
            <div className="px-4 pb-6 pt-4">
                <Button
                    type="button"
                    color="primary"
                    size="xl"
                    className="w-full"
                    isLoading={isAccepting}
                    showTextWhileLoading
                    isDisabled={isAccepting || !isProposal}
                    iconLeading={CheckCircle}
                    onClick={handleAccept}
                >
                    {isAccepting ? "Confirmando..." : `Sí, contratar a ${talentFirstName}`}
                </Button>

                {/* Accept error */}
                {acceptError && (
                    <p className="mt-3 text-center text-sm text-error-primary">{acceptError}</p>
                )}
            </div>
        </div>
    );
}
