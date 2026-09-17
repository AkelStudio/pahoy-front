import { useEffect, useRef, useState } from "react";

import type { ContractStatus, Page } from "@/types/common";
import type { ContractListItem } from "@/types/contract";
import { api, ApiError } from "@/utils/api";

export interface UseContractsListReturn {
  contracts: ContractListItem[];
  isLoading: boolean;
  error: string | null;
  hasMore: boolean;
  loadMore: () => void;
  retry: () => void;
}

/**
 * Fetches contracts filtered by status from `/v1/contracts/list?status=`.
 *
 * One request per status on mount; the enriched items are merged, deduplicated
 * by id, and sorted by `updatedAt` descending. Page-number pagination uses
 * `meta.totalPages` per status, and `loadMore()` advances every status that
 * still has pages.
 */
export function useContractsList(
  statuses: ContractStatus[],
): UseContractsListReturn {
  const [contracts, setContracts] = useState<ContractListItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(false);

  const pagesRef = useRef<Record<string, number>>({});
  const totalPagesRef = useRef<Record<string, number>>({});
  const isLoadingMoreRef = useRef(false);

  const statusesKey = statuses.join(",");

  const resetPagination = () => {
    const pages: Record<string, number> = {};
    const totalPages: Record<string, number> = {};
    for (const status of statuses) {
      pages[status] = 1;
      totalPages[status] = 1;
    }
    pagesRef.current = pages;
    totalPagesRef.current = totalPages;
  };

  const recomputeHasMore = () => {
    setHasMore(
      statuses.some(
        (status) =>
          (pagesRef.current[status] ?? 1) < (totalPagesRef.current[status] ?? 1),
      ),
    );
  };

  const fetchInitial = async (signal: AbortSignal, isMounted: () => boolean) => {
    try {
      setError(null);
      setIsLoading(true);
      setContracts([]);

      const responses = await Promise.all(
        statuses.map((status) =>
          api<Page<ContractListItem>>(
            `/contracts/list?status=${encodeURIComponent(status)}`,
            { signal },
          ),
        ),
      );

      if (!isMounted() || signal.aborted) return;

      const merged = mergeContracts([], responses.flatMap((r) => r.data));
      responses.forEach((response, index) => {
        pagesRef.current[statuses[index]] = response.meta.page;
        totalPagesRef.current[statuses[index]] = response.meta.totalPages;
      });

      setContracts(merged);
      recomputeHasMore();
      setIsLoading(false);
    } catch (err) {
      if (!isMounted() || signal.aborted) return;
      setError(errorMessage(err));
      setIsLoading(false);
    }
  };

  useEffect(() => {
    let mounted = true;
    const controller = new AbortController();

    resetPagination();
    void fetchInitial(controller.signal, () => mounted);

    return () => {
      mounted = false;
      controller.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusesKey]);

  const loadMore = () => {
    const statusesWithMore = statuses.filter(
      (status) =>
        (pagesRef.current[status] ?? 1) < (totalPagesRef.current[status] ?? 1),
    );

    if (isLoadingMoreRef.current || statusesWithMore.length === 0) return;
    isLoadingMoreRef.current = true;

    void (async () => {
      try {
        const results = await Promise.all(
          statusesWithMore.map((status) => {
            const nextPage = (pagesRef.current[status] ?? 1) + 1;
            return api<Page<ContractListItem>>(
              `/contracts/list?status=${encodeURIComponent(status)}&page=${nextPage}`,
            ).then((response) => ({ status, response }));
          }),
        );

        let incoming: ContractListItem[] = [];
        for (const { status, response } of results) {
          pagesRef.current[status] = response.meta.page;
          totalPagesRef.current[status] = response.meta.totalPages;
          incoming = [...incoming, ...response.data];
        }

        setContracts((prev) => mergeContracts(prev, incoming));
        recomputeHasMore();
      } catch (err) {
        setError(errorMessage(err));
      } finally {
        isLoadingMoreRef.current = false;
      }
    })();
  };

  const retry = () => {
    if (isLoading) return;
    resetPagination();
    void fetchInitial(new AbortController().signal, () => true);
  };

  return {
    contracts,
    isLoading,
    error,
    hasMore,
    loadMore,
    retry,
  };
}

/** Merge, deduplicate, and sort enriched contracts by `updatedAt` descending. */
function mergeContracts(
  existing: ContractListItem[],
  incoming: ContractListItem[],
): ContractListItem[] {
  const map = new Map<string, ContractListItem>();
  for (const contract of existing) map.set(contract.id, contract);
  for (const contract of incoming) map.set(contract.id, contract);
  return Array.from(map.values()).sort(
    (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
  );
}

function errorMessage(err: unknown): string | null {
  if (err instanceof ApiError) {
    // 401 is handled by api() (refresh + redirect); don't surface it here.
    if (err.status === 401) return null;
    return "Error al cargar los contratos";
  }
  return "Error de conexión";
}
