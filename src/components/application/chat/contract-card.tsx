import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router";
import { FileCode01 } from "@untitledui/icons";
import { Badge } from "@/components/base/badges/badges";
import { Button } from "@/components/base/buttons/button";
import type { ContractStatus } from "@/types/common";
import type { Contract } from "@/types/contract";
import { api } from "@/utils/api";
import { formatMessageTimestamp } from "@/utils/chat";
import { contractStatusLabel, priceTypeUnit } from "@/utils/enums";
import { formatMoney } from "@/utils/money";

export interface ContractCardProps {
  contractId: string;
  isOwnMessage: boolean;
  isClient: boolean; // current user is clientId of the room
  timestamp: string;
  /** Service name, resolved from the room's gig (not on the plain contract). */
  gigName?: string;
}

// Map contract status to badge color
const getStatusColor = (
  status: ContractStatus,
): "brand" | "success" | "warning" | "error" | "gray" => {
  switch (status) {
    case "Active":
      return "brand";
    case "Confirmed":
      return "success";
    case "Proposal":
      return "warning";
    case "Concluded":
      return "gray";
    case "Dispute":
      return "error";
    case "Canceled":
      return "error";
    default:
      return "gray";
  }
};

export function ContractCard({
  contractId,
  isOwnMessage,
  isClient,
  timestamp,
  gigName,
}: ContractCardProps) {
  const [contract, setContract] = useState<Contract | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const formattedTime = formatMessageTimestamp(timestamp);
  const navigate = useNavigate();

  const fetchContract = useCallback(async () => {
    try {
      setIsLoading(true);
      setError(null);
      const data = await api<Contract>(
        `/contracts/retrieve/${contractId}`,
      );
      setContract(data);
    } catch {
      setError("Detalles del contrato no disponibles");
    } finally {
      setIsLoading(false);
    }
  }, [contractId]);

  useEffect(() => {
    // If this is talent's own message, don't fetch contract details
    if (isOwnMessage && !isClient) {
      setIsLoading(false);
      return;
    }

    // Fetch contract details only if client is viewing
    fetchContract();
  }, [contractId, isClient, isOwnMessage, fetchContract]);

  // Talent sent it: render "Contrato enviado" in brand-red, right-aligned
  if (isOwnMessage && !isClient) {
    return (
      <div className="flex justify-end gap-2">
        <div className="flex flex-col gap-1">
          <div className="flex justify-end">
            <span className="text-sm font-semibold text-brand-red">
              Contrato enviado
            </span>
          </div>
          <div className="flex justify-end">
            <span className="text-xs text-tertiary">{formattedTime}</span>
          </div>
        </div>
      </div>
    );
  }

  // Client viewing: show contract card with details, left-aligned
  return (
    <div className="flex justify-start gap-2">
      <div className="flex w-full max-w-sm flex-col gap-3 rounded-2xl border border-neutral-200 bg-white p-4 shadow-xs">
        {/* Header with icon and title */}
        <div className="flex items-start gap-3">
          <div className="flex size-10 items-center justify-center rounded-lg bg-brand-50">
            <FileCode01 className="size-5 text-brand-600" />
          </div>
          <div className="flex-1">
            <h3 className="text-sm font-semibold text-primary">Contrato</h3>
          </div>
        </div>

        {/* Loading state */}
        {isLoading && (
          <div className="py-2">
            <div className="h-4 w-3/4 animate-pulse rounded bg-neutral-200" />
            <div className="mt-2 h-3 w-1/2 animate-pulse rounded bg-neutral-200" />
          </div>
        )}

        {/* Error state */}
        {error && !isLoading && (
          <div className="flex flex-col gap-2">
            <div className="text-sm text-tertiary">{error}</div>
            <Button
              type="button"
              color="secondary"
              size="sm"
              className="w-full text-sm"
              onClick={fetchContract}
            >
              Reintentar
            </Button>
          </div>
        )}

        {/* Contract details */}
        {contract && !isLoading && !error && (
          <>
            {/* Service name - title */}
            {gigName && (
              <div>
                <p className="text-sm font-semibold text-primary">{gigName}</p>
              </div>
            )}

            {/* Price and type */}
            <div className="flex items-baseline gap-1">
              <span className="text-lg font-bold text-primary">
                {contract.price !== null
                  ? formatMoney(contract.price, contract.currency)
                  : "Precio no definido"}
              </span>
              {contract.price !== null && (
                <span className="text-xs text-tertiary">
                  por {priceTypeUnit(contract.priceType)}
                </span>
              )}
            </div>

            {/* Status badge */}
            <div className="flex gap-2">
              <Badge
                type="pill-color"
                color={getStatusColor(contract.status)}
                size="sm"
              >
                {contractStatusLabel(contract.status)}
              </Badge>
            </div>

            {/* Action buttons */}
            <div className="flex flex-col gap-2">
              <Button
                type="button"
                color="secondary"
                size="md"
                className="w-full text-sm"
                isDisabled={contract.status !== "Proposal"}
                onClick={() =>
                  navigate(`/contracts/${contractId}/confirm`)
                }
              >
                Ver contrato
              </Button>
            </div>
          </>
        )}

        {/* Timestamp below card */}
        <div className="pt-2">
          <span className="text-xs text-tertiary">{formattedTime}</span>
        </div>
      </div>
    </div>
  );
}

ContractCard.displayName = "ContractCard";
