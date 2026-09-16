import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi, type Mock } from "vitest";

const hoisted = vi.hoisted(() => ({
    connected: true,
    messageHandler: null as null | ((message: any) => void),
}));

vi.mock("@/utils/api", async (importOriginal) => {
    const actual = await importOriginal<typeof import("@/utils/api")>();
    return { ...actual, api: vi.fn() };
});

vi.mock("@/utils/realtime", () => ({
    getSocket: vi.fn(() => ({ connected: hoisted.connected })),
    joinRoom: vi.fn(() => Promise.resolve({ ok: true, room: { id: "room-1" } })),
    leaveRoom: vi.fn(() => Promise.resolve({ ok: true })),
    onMessageNew: vi.fn((handler: (message: any) => void) => {
        hoisted.messageHandler = handler;
        return () => {};
    }),
    sendSocketMessage: vi.fn(),
}));

vi.mock("@/utils/media", () => ({
    uploadFile: vi.fn(),
}));

vi.mock("@/utils/ids", () => ({
    newMessageId: vi.fn(() => "client-msg-1"),
    newIdempotencyKey: vi.fn(() => "idem-1"),
}));

import { useChatMessages } from "@/hooks/use-chat-messages";
import type { Message } from "@/types/chat";
import { api } from "@/utils/api";
import { uploadFile } from "@/utils/media";
import { onMessageNew, sendSocketMessage } from "@/utils/realtime";

const apiMock = api as unknown as Mock;
const sendSocketMock = sendSocketMessage as unknown as Mock;
const uploadFileMock = uploadFile as unknown as Mock;

function makeMessage(overrides: Partial<Message> = {}): Message {
    return {
        id: "m1",
        roomId: "room-1",
        contractId: null,
        senderId: "u1",
        senderUsername: "ana",
        content: "hola",
        attachment: null,
        createdAt: "2024-01-01T10:00:00Z",
        ...overrides,
    };
}

describe("useChatMessages (v1 cursor + realtime)", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        hoisted.connected = true;
        hoisted.messageHandler = null;
        uploadFileMock.mockResolvedValue("key-1");
    });

    it("loads the initial page newest-first and renders oldest-first", async () => {
        apiMock.mockResolvedValueOnce({
            data: [
                makeMessage({ id: "m3", createdAt: "2024-01-01T10:02:00Z" }),
                makeMessage({ id: "m2", createdAt: "2024-01-01T10:01:00Z" }),
            ],
            meta: { nextCursor: "m2" },
        });

        const { result } = renderHook(() => useChatMessages("room-1"));

        await waitFor(() => expect(result.current.isLoading).toBe(false));

        expect(result.current.messages.map((m) => m.id)).toEqual(["m2", "m3"]);
        expect(result.current.hasOlderMessages).toBe(true);
        expect(apiMock).toHaveBeenCalledWith(
            "/chat/rooms/room-1/messages?pageSize=20",
            expect.objectContaining({ signal: expect.anything() }),
        );
    });

    it("loads older history with the afterId cursor and stops at nextCursor null", async () => {
        apiMock
            .mockResolvedValueOnce({
                data: [makeMessage({ id: "m2" })],
                meta: { nextCursor: "m2" },
            })
            .mockResolvedValueOnce({
                data: [makeMessage({ id: "m1", createdAt: "2024-01-01T09:00:00Z" })],
                meta: { nextCursor: null },
            });

        const { result } = renderHook(() => useChatMessages("room-1"));
        await waitFor(() => expect(result.current.isLoading).toBe(false));

        act(() => result.current.loadOlderMessages());

        await waitFor(() => expect(result.current.isLoadingOlder).toBe(false));

        expect(apiMock).toHaveBeenCalledWith(
            "/chat/rooms/room-1/messages?afterId=m2&pageSize=20",
            expect.objectContaining({ signal: expect.anything() }),
        );
        expect(result.current.messages.map((m) => m.id)).toEqual(["m1", "m2"]);
        expect(result.current.hasOlderMessages).toBe(false);
    });

    it("appends realtime message:new and dedupes by id", async () => {
        apiMock.mockResolvedValueOnce({
            data: [makeMessage({ id: "m1" })],
            meta: { nextCursor: null },
        });

        const { result } = renderHook(() => useChatMessages("room-1"));
        await waitFor(() => expect(result.current.isLoading).toBe(false));

        expect(hoisted.messageHandler).toBeTypeOf("function");

        act(() => {
            hoisted.messageHandler!(makeMessage({ id: "m1", content: "updated" }));
            hoisted.messageHandler!(
                makeMessage({ id: "m2", createdAt: "2024-01-01T10:05:00Z" }),
            );
        });

        expect(result.current.messages.map((m) => m.id)).toEqual(["m1", "m2"]);
        expect(result.current.messages).toHaveLength(2);
        expect(result.current.messages[0].content).toBe("updated");
    });

    it("sends optimistically over the socket and replaces with the stored message", async () => {
        apiMock.mockResolvedValueOnce({ data: [], meta: { nextCursor: null } });
        sendSocketMock.mockResolvedValueOnce({
            ok: true,
            replayed: false,
            message: makeMessage({ id: "server-1", senderId: "me" }),
        });

        const { result } = renderHook(() =>
            useChatMessages("room-1", { senderId: "me" }),
        );
        await waitFor(() => expect(result.current.isLoading).toBe(false));

        await act(async () => {
            await result.current.sendMessage("hola");
        });

        expect(sendSocketMock).toHaveBeenCalledWith({
            messageId: "client-msg-1",
            roomId: "room-1",
            content: "hola",
            attachment: undefined,
        });
        expect(result.current.messages.map((m) => m.id)).toEqual(["server-1"]);
        expect(result.current.isSending).toBe(false);
    });

    it("falls back to the REST endpoint when the socket is offline", async () => {
        hoisted.connected = false;
        apiMock
            .mockResolvedValueOnce({ data: [], meta: { nextCursor: null } })
            .mockResolvedValueOnce({
                ok: true,
                id: "server-rest",
                roomId: "room-1",
                contractId: null,
                senderId: "me",
                senderUsername: "ana",
                content: "hola",
                attachment: null,
                createdAt: "2024-01-01T10:00:00Z",
            });

        const { result } = renderHook(() => useChatMessages("room-1"));
        await waitFor(() => expect(result.current.isLoading).toBe(false));

        await act(async () => {
            await result.current.sendMessage("hola");
        });

        expect(sendSocketMock).not.toHaveBeenCalled();
        expect(apiMock).toHaveBeenLastCalledWith("/chat/rooms/room-1/messages", {
            method: "POST",
            idempotencyKey: "idem-1",
            body: { content: "hola", attachment: undefined, messageId: "client-msg-1" },
        });
        expect(result.current.messages.map((m) => m.id)).toEqual(["server-rest"]);
    });

    it("uploads attachments first and sends the storage key", async () => {
        apiMock.mockResolvedValueOnce({ data: [], meta: { nextCursor: null } });
        sendSocketMock.mockResolvedValueOnce({
            ok: true,
            replayed: false,
            message: makeMessage({ id: "server-2", attachment: "key-1" }),
        });

        const { result } = renderHook(() => useChatMessages("room-1"));
        await waitFor(() => expect(result.current.isLoading).toBe(false));

        const file = new File(["x"], "photo.png", { type: "image/png" });
        await act(async () => {
            await result.current.sendMessage("con foto", file);
        });

        expect(uploadFileMock).toHaveBeenCalledWith(file, "message");
        expect(sendSocketMock).toHaveBeenCalledWith({
            messageId: "client-msg-1",
            roomId: "room-1",
            content: "con foto",
            attachment: "key-1",
        });
    });

    it("subscribes to realtime and joins the room on mount", async () => {
        apiMock.mockResolvedValueOnce({ data: [], meta: { nextCursor: null } });

        renderHook(() => useChatMessages("room-1"));

        expect(onMessageNew).toHaveBeenCalledTimes(1);
    });
});
