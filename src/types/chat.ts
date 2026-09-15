/** `ChatRoomResponse` — minimal; participants/last_message are gone. */
export interface ChatRoom {
    id: string;
    name: string;
    gigId: string | null;
    clientUserId: string;
    isActive: boolean;
    createdAt: string;
    updatedAt: string;
}

/** `MessageResponse`. The socket `message:send` event uses `contractId` (REST uses `contract`). */
export interface Message {
    id: string;
    roomId: string;
    contractId: string | null;
    senderId: string;
    senderUsername: string;
    content: string;
    attachment: string | null;
    createdAt: string;
}

/** `POST /v1/chat/rooms/:roomId/messages` body (+`Idempotency-Key`). */
export interface SendMessagePayload {
    content: string;
    /** Must belong to the room's gig (422 otherwise). */
    contract?: string;
    /** Storage key from `uploadFile(..., "message")`. */
    attachment?: string;
    /** Client-generated UUID for at-least-once sends. */
    messageId?: string;
}

export interface CreateRoomPayload {
    gig: string;
}
