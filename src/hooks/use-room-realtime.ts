import { useCallback, useEffect, useRef, useState } from "react";

import {
    onPresence,
    onTypingStart,
    onTypingStop,
    startTyping,
    stopTyping,
} from "@/utils/realtime";

const TYPING_STOP_DELAY_MS = 2000;

export interface UseRoomRealtimeReturn {
    /** User ids currently typing in the room (the server excludes the sender). */
    typingUserIds: string[];
    /** User ids currently present in the room. */
    onlineUserIds: string[];
}

/**
 * Subscribes to `typing:*` and `presence:update` for a room.
 *
 * The socket must already be joined to the room (done by `useChatMessages`);
 * this hook only listens.
 */
export function useRoomRealtime(roomId: string): UseRoomRealtimeReturn {
    const [typingUserIds, setTypingUserIds] = useState<string[]>([]);
    const [onlineUserIds, setOnlineUserIds] = useState<string[]>([]);

    useEffect(() => {
        setTypingUserIds([]);
        setOnlineUserIds([]);

        const offStart = onTypingStart((event) => {
            if (event.roomId !== roomId) return;
            setTypingUserIds((prev) =>
                prev.includes(event.userId) ? prev : [...prev, event.userId],
            );
        });
        const offStop = onTypingStop((event) => {
            if (event.roomId !== roomId) return;
            setTypingUserIds((prev) => prev.filter((id) => id !== event.userId));
        });
        const offPresence = onPresence((event) => {
            if (event.roomId !== roomId) return;
            setOnlineUserIds(event.users);
        });

        return () => {
            offStart();
            offStop();
            offPresence();
        };
    }, [roomId]);

    return { typingUserIds, onlineUserIds };
}

/**
 * Debounced `typing:start` / `typing:stop` emitter for a room. Call the returned
 * function on every input change; `typing:stop` fires once the user pauses.
 */
export function useTyping(roomId: string): () => void {
    const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const activeRef = useRef(false);

    const stop = useCallback(() => {
        if (timeoutRef.current) {
            clearTimeout(timeoutRef.current);
            timeoutRef.current = null;
        }
        if (activeRef.current) {
            activeRef.current = false;
            void stopTyping(roomId).catch(() => {});
        }
    }, [roomId]);

    const notify = useCallback(() => {
        if (!activeRef.current) {
            activeRef.current = true;
            void startTyping(roomId).catch(() => {});
        }
        if (timeoutRef.current) clearTimeout(timeoutRef.current);
        timeoutRef.current = setTimeout(stop, TYPING_STOP_DELAY_MS);
    }, [roomId, stop]);

    useEffect(() => () => stop(), [stop]);

    return notify;
}
