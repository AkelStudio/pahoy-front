import { useCallback, useEffect, useState } from "react";
import type { Page } from "@/types/common";
import type { ChatRoom } from "@/types/chat";
import { api, ApiError } from "@/utils/api";

export type { ChatRoom };

export interface UseChatRoomsReturn {
    rooms: ChatRoom[];
    isLoading: boolean;
    isLoadingMore: boolean;
    error: string | null;
    hasMore: boolean;
    loadMore: () => void;
    retry: () => void;
}

/**
 * Fetches paginated chat rooms from `GET /v1/chat/rooms?page=N`.
 *
 * `/v1` rooms are page-based (`meta.totalPages`) and minimal: no participants,
 * `participant_names`, or `last_message`. Counterparties are resolved by the
 * caller from `/v1/gigs/retrieve` (OQ-F1).
 */
export function useChatRooms(): UseChatRoomsReturn {
    const [rooms, setRooms] = useState<ChatRoom[]>([]);
    const [page, setPage] = useState(1);
    const [totalPages, setTotalPages] = useState(0);
    const [isLoading, setIsLoading] = useState(true);
    const [isLoadingMore, setIsLoadingMore] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const load = useCallback(async (pageNumber: number, append: boolean) => {
        if (append) {
            setIsLoadingMore(true);
        } else {
            setIsLoading(true);
        }
        setError(null);

        try {
            const response = await api<Page<ChatRoom>>(`/chat/rooms?page=${pageNumber}`);
            setRooms((prev) => (append ? [...prev, ...response.data] : response.data));
            setPage(response.meta.page);
            setTotalPages(response.meta.totalPages);
        } catch (err) {
            if (err instanceof ApiError && err.status === 401) {
                // Handled by the transport (session refresh / redirect).
                return;
            }
            setError(
                append
                    ? "Error al cargar más conversaciones"
                    : "Error al cargar las conversaciones",
            );
        } finally {
            if (append) {
                setIsLoadingMore(false);
            } else {
                setIsLoading(false);
            }
        }
    }, []);

    useEffect(() => {
        void load(1, false);
    }, [load]);

    const loadMore = useCallback(() => {
        if (isLoading || isLoadingMore || page >= totalPages) return;
        void load(page + 1, true);
    }, [isLoading, isLoadingMore, page, totalPages, load]);

    const retry = useCallback(() => {
        if (isLoading || isLoadingMore) return;
        void load(1, false);
    }, [isLoading, isLoadingMore, load]);

    return {
        rooms,
        isLoading,
        isLoadingMore,
        error,
        hasMore: page < totalPages,
        loadMore,
        retry,
    };
}
