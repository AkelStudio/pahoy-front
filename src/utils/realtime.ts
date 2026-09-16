import { io, type Socket } from "socket.io-client";

import type { ChatRoom, Message } from "@/types/chat";
import { getAccessToken, getRefreshToken, onSessionCleared, refreshAccess } from "@/utils/auth";
import { SOCKET_URL } from "@/utils/config";

/**
 * Socket.IO client for the realtime gateway (`:4001`).
 *
 * - `getSocket()` lazily creates a singleton authenticated with the current
 *   access token; expired/invalid tokens surface as `connect_error`, which
 *   triggers a single REST refresh and a reconnect.
 * - `clearSession()` (logout or failed refresh) disconnects the socket.
 * - Emit helpers wrap the ack callback in a promise and map the server's
 *   `error` codes onto {@link RealtimeError}.
 */

export type RealtimeErrorCode =
    | "bad_request"
    | "unauthorized"
    | "forbidden"
    | "not_found"
    | "conflict"
    | "validation_error"
    | "internal_error"
    | (string & {});

const REALTIME_ERROR_MESSAGES: Record<string, string> = {
    bad_request: "Solicitud inválida",
    unauthorized: "Tu sesión expiró. Vuelve a iniciar sesión.",
    forbidden: "No tienes permiso para esta acción",
    not_found: "No encontrado",
    conflict: "La conversación cambió. Actualiza e intenta de nuevo.",
    validation_error: "Revisa los datos e intenta de nuevo",
    internal_error: "Error de conexión en tiempo real",
};

export class RealtimeError extends Error {
    code: RealtimeErrorCode;

    constructor(code: RealtimeErrorCode) {
        super(REALTIME_ERROR_MESSAGES[code] ?? "Error de conexión en tiempo real");
        this.name = "RealtimeError";
        this.code = code;
    }
}

export interface TypingEvent {
    roomId: string;
    userId: string;
}

export interface PresenceEvent {
    roomId: string;
    users: string[];
}

export interface SocketMessageInput {
    messageId: string;
    roomId: string;
    content: string;
    contractId?: string;
    attachment?: string;
}

export interface SocketSendResult {
    replayed: boolean;
    message: Message;
}

type AckSuccess<T> = T & { ok: true };
type AckFailure = { ok: false; error?: RealtimeErrorCode };

let socket: Socket | null = null;
let sessionHookRegistered = false;
let authRefreshAttempts = 0;
let authRefreshing = false;

const MAX_AUTH_REFRESH_ATTEMPTS = 2;

async function handleConnectError(): Promise<void> {
    if (authRefreshing || !socket) return;
    // Without a refresh token (logged out / 2FA temp token) there is nothing to do.
    if (!getRefreshToken()) return;
    if (authRefreshAttempts >= MAX_AUTH_REFRESH_ATTEMPTS) return;

    const current = socket;
    authRefreshing = true;
    authRefreshAttempts += 1;
    try {
        await refreshAccess();
        const token = getAccessToken();
        // The session may have been cleared (and the socket dropped) mid-refresh.
        if (!token || socket !== current) return;
        current.auth = { token };
        current.connect();
    } catch {
        // `refreshAccess` cleared the session; the session hook disconnects.
    } finally {
        authRefreshing = false;
    }
}

function ensureSessionHook(): void {
    if (sessionHookRegistered) return;
    sessionHookRegistered = true;
    onSessionCleared(() => disconnectSocket());
}

/** Singleton Socket.IO client, authenticated with the current access token. */
export function getSocket(): Socket {
    if (socket) return socket;

    ensureSessionHook();

    const instance = io(SOCKET_URL, {
        auth: { token: getAccessToken() ?? "" },
        transports: ["websocket"],
    });

    instance.on("connect", () => {
        authRefreshAttempts = 0;
    });
    instance.on("connect_error", () => {
        void handleConnectError();
    });

    socket = instance;
    return instance;
}

/** Tear the socket down (logout, session ended). Safe to call repeatedly. */
export function disconnectSocket(): void {
    if (!socket) return;
    const instance = socket;
    socket = null;
    authRefreshAttempts = 0;
    authRefreshing = false;
    instance.removeAllListeners();
    instance.disconnect();
}

function emitAck<T extends object>(event: string, payload: unknown): Promise<AckSuccess<T>> {
    return new Promise((resolve, reject) => {
        getSocket().emit(event, payload, (ack: AckSuccess<T> | AckFailure) => {
            if (ack && ack.ok) {
                resolve(ack);
            } else {
                reject(new RealtimeError(ack?.error ?? "internal_error"));
            }
        });
    });
}

/** `room:join` — join a room and receive its events. */
export function joinRoom(roomId: string): Promise<AckSuccess<{ room: ChatRoom }>> {
    return emitAck<{ room: ChatRoom }>("room:join", { roomId });
}

/** `room:leave` — stop receiving a room's events. */
export function leaveRoom(roomId: string): Promise<AckSuccess<Record<string, never>>> {
    return emitAck<Record<string, never>>("room:leave", { roomId });
}

/** `message:send` — realtime send; ack carries the stored message. */
export function sendSocketMessage(input: SocketMessageInput): Promise<AckSuccess<SocketSendResult>> {
    return emitAck<SocketSendResult>("message:send", input);
}

export function startTyping(roomId: string): Promise<AckSuccess<Record<string, never>>> {
    return emitAck<Record<string, never>>("typing:start", { roomId });
}

export function stopTyping(roomId: string): Promise<AckSuccess<Record<string, never>>> {
    return emitAck<Record<string, never>>("typing:stop", { roomId });
}

function subscribe<T>(event: string, handler: (payload: T) => void): () => void {
    const instance = getSocket();
    instance.on(event, handler as (...args: unknown[]) => void);
    return () => instance.off(event, handler as (...args: unknown[]) => void);
}

/** `message:new` — a stored message was fanned out to the room. */
export function onMessageNew(handler: (message: Message) => void): () => void {
    return subscribe<Message>("message:new", handler);
}

export function onTypingStart(handler: (event: TypingEvent) => void): () => void {
    return subscribe<TypingEvent>("typing:start", handler);
}

export function onTypingStop(handler: (event: TypingEvent) => void): () => void {
    return subscribe<TypingEvent>("typing:stop", handler);
}

export function onPresence(handler: (event: PresenceEvent) => void): () => void {
    return subscribe<PresenceEvent>("presence:update", handler);
}
