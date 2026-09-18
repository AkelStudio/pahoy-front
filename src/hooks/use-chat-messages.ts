import { useCallback, useEffect, useRef, useState } from "react";

import type { Message } from "@/types/chat";
import type { CursorPage } from "@/types/common";
import { api, ApiError } from "@/utils/api";
import { isValidMessageContent, sortMessages } from "@/utils/chat";
import { newIdempotencyKey, newMessageId } from "@/utils/ids";
import { uploadFile } from "@/utils/media";
import {
    getSocket,
    joinRoom,
    leaveRoom,
    onMessageNew,
    sendSocketMessage,
} from "@/utils/realtime";

const PAGE_SIZE = 20;

export interface UseChatMessagesOptions {
    /** Current user's id, used to align the optimistic message. */
    senderId?: string | null;
    /** Current user's display name for the optimistic message. */
    senderUsername?: string | null;
}

export interface UseChatMessagesReturn {
    messages: Message[];
    isLoading: boolean;
    isLoadingOlder: boolean;
    error: string | null;
    hasOlderMessages: boolean;
    loadOlderMessages: () => void;
    sendMessage: (content: string, attachment?: File) => Promise<boolean>;
    /** Insert/replace a message locally (e.g. a REST-created contract message). */
    appendMessage: (message: Message) => void;
    isSending: boolean;
    sendError: string | null;
}

/**
 * Fetches, dedupes, and streams messages for one chat room.
 *
 * - Initial page: `GET /v1/chat/rooms/:roomId/messages?pageSize=20` (newest-first);
 *   stored/rendered oldest-first.
 * - Older history: `?afterId=<meta.nextCursor>`; `nextCursor:null` = exhausted.
 * - Realtime: joins the room and appends `message:new` (dedupe by message id).
 * - Sending: optimistic insert, then `message:send` over the socket with a
 *   `messageId`; falls back to the REST endpoint (+`Idempotency-Key`). Attachments
 *   are uploaded first and sent as a storage `key`. No polling.
 */
export function useChatMessages(
    roomId: string,
    options: UseChatMessagesOptions = {},
): UseChatMessagesReturn {
    const messagesById = useRef<Map<string, Message>>(new Map());
    const nextCursorRef = useRef<string | null>(null);
    const isLoadingOlderRef = useRef(false);
    const loadOlderAbortRef = useRef<AbortController | null>(null);

    const senderRef = useRef({
        id: options.senderId ?? "",
        username: options.senderUsername || "Tú",
    });
    senderRef.current = {
        id: options.senderId ?? "",
        username: options.senderUsername || "Tú",
    };

    const [messages, setMessages] = useState<Message[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [isLoadingOlder, setIsLoadingOlder] = useState(false);
    const [hasOlderMessages, setHasOlderMessages] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [isSending, setIsSending] = useState(false);
    const [sendError, setSendError] = useState<string | null>(null);

    const updateUI = useCallback(() => {
        setMessages(sortMessages(Array.from(messagesById.current.values())));
    }, []);

    const upsert = useCallback((message: Message) => {
        messagesById.current.set(message.id, message);
    }, []);

    const removeById = useCallback((id: string) => {
        messagesById.current.delete(id);
    }, []);

    /** Upsert a message returned by an action outside the socket stream. */
    const appendMessage = useCallback(
        (message: Message) => {
            upsert(message);
            updateUI();
        },
        [upsert, updateUI],
    );

    // Initial load + realtime subscription.
    useEffect(() => {
        let isMounted = true;
        const controller = new AbortController();
        messagesById.current = new Map();
        nextCursorRef.current = null;

        const fetchInitial = async () => {
            try {
                setIsLoading(true);
                setError(null);

                const response = await api<CursorPage<Message>>(
                    `/chat/rooms/${roomId}/messages?pageSize=${PAGE_SIZE}`,
                    { signal: controller.signal },
                );

                if (!isMounted || controller.signal.aborted) return;

                // API returns newest-first; store and render oldest-first.
                [...response.data].reverse().forEach(upsert);
                nextCursorRef.current = response.meta.nextCursor;
                setHasOlderMessages(response.meta.nextCursor !== null);
                updateUI();
                setIsLoading(false);
            } catch (err) {
                if (!isMounted || controller.signal.aborted) return;
                if (err instanceof ApiError && err.status === 401) return;
                if (err instanceof ApiError && err.status === 404) {
                    setError("La conversación no está disponible");
                } else {
                    setError(
                        err instanceof ApiError
                            ? "Error al cargar los mensajes"
                            : "Error de conexión",
                    );
                }
                setIsLoading(false);
            }
        };

        fetchInitial();

        void joinRoom(roomId).catch(() => {});
        const unsubscribe = onMessageNew((message) => {
            if (message.roomId !== roomId) return;
            upsert(message);
            updateUI();
        });

        return () => {
            isMounted = false;
            controller.abort();
            unsubscribe();
            void leaveRoom(roomId).catch(() => {});
        };
    }, [roomId, upsert, updateUI]);

    // Older history via the `afterId` cursor.
    const loadOlderMessages = useCallback(() => {
        const cursor = nextCursorRef.current;
        if (!cursor || isLoadingOlderRef.current) return;

        isLoadingOlderRef.current = true;
        setIsLoadingOlder(true);
        loadOlderAbortRef.current?.abort();
        const controller = new AbortController();
        loadOlderAbortRef.current = controller;

        void (async () => {
            try {
                const response = await api<CursorPage<Message>>(
                    `/chat/rooms/${roomId}/messages?afterId=${encodeURIComponent(cursor)}&pageSize=${PAGE_SIZE}`,
                    { signal: controller.signal },
                );
                if (controller.signal.aborted) return;

                [...response.data].reverse().forEach(upsert);
                nextCursorRef.current = response.meta.nextCursor;
                setHasOlderMessages(response.meta.nextCursor !== null);
                updateUI();
            } catch (err) {
                if (controller.signal.aborted) return;
                if (err instanceof ApiError && err.status === 401) return;
                setError("Error al cargar más mensajes");
            } finally {
                if (!controller.signal.aborted) {
                    isLoadingOlderRef.current = false;
                    setIsLoadingOlder(false);
                }
            }
        })();
    }, [roomId, upsert, updateUI]);

    const sendMessage = useCallback(
        async (content: string, attachment?: File): Promise<boolean> => {
            const trimmed = content.trim();
            if (!isValidMessageContent(trimmed)) {
                setSendError("El mensaje debe tener al menos 1 carácter");
                return false;
            }

            setIsSending(true);
            setSendError(null);

            const messageId = newMessageId();
            upsert({
                id: messageId,
                roomId,
                contractId: null,
                senderId: senderRef.current.id,
                senderUsername: senderRef.current.username,
                content: trimmed,
                attachment: null,
                createdAt: new Date().toISOString(),
            });
            updateUI();

            const restSend = (attachmentKey?: string) =>
                api<Message>(`/chat/rooms/${roomId}/messages`, {
                    method: "POST",
                    idempotencyKey: newIdempotencyKey(),
                    body: { content: trimmed, attachment: attachmentKey, messageId },
                });

            try {
                let attachmentKey: string | undefined;
                if (attachment) {
                    attachmentKey = await uploadFile(attachment, "message");
                }

                let stored: Message;
                if (getSocket().connected) {
                    try {
                        stored = (
                            await sendSocketMessage({
                                messageId,
                                roomId,
                                content: trimmed,
                                attachment: attachmentKey,
                            })
                        ).message;
                    } catch {
                        stored = await restSend(attachmentKey);
                    }
                } else {
                    stored = await restSend(attachmentKey);
                }

                // Replace the optimistic placeholder with the stored message.
                removeById(messageId);
                upsert(stored);
                updateUI();
                setIsSending(false);
                return true;
            } catch {
                removeById(messageId);
                updateUI();
                setSendError("Error al enviar el mensaje. Intenta de nuevo.");
                setIsSending(false);
                return false;
            }
        },
        [roomId, removeById, upsert, updateUI],
    );

    useEffect(() => () => {
        loadOlderAbortRef.current?.abort();
    }, []);

    return {
        messages,
        isLoading,
        isLoadingOlder,
        error,
        hasOlderMessages,
        loadOlderMessages,
        sendMessage,
        appendMessage,
        isSending,
        sendError,
    };
}
