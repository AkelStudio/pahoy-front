import { beforeEach, describe, expect, it, vi, type Mock } from "vitest";

const hoisted = vi.hoisted(() => ({
    cleared: null as null | (() => void),
}));

vi.mock("@/utils/auth", () => ({
    getAccessToken: vi.fn(() => "access-token"),
    getRefreshToken: vi.fn(() => "refresh-token"),
    refreshAccess: vi.fn(() => Promise.resolve()),
    onSessionCleared: vi.fn((listener: () => void) => {
        hoisted.cleared = listener;
        return () => {};
    }),
}));

vi.mock("socket.io-client", () => ({
    io: vi.fn(),
}));

import { io } from "socket.io-client";

import { getAccessToken, getRefreshToken, refreshAccess } from "@/utils/auth";
import { SOCKET_URL } from "@/utils/config";
import {
    RealtimeError,
    disconnectSocket,
    getSocket,
    joinRoom,
    sendSocketMessage,
} from "@/utils/realtime";

const ioMock = io as unknown as Mock;
const getAccessTokenMock = getAccessToken as unknown as Mock;
const getRefreshTokenMock = getRefreshToken as unknown as Mock;
const refreshAccessMock = refreshAccess as unknown as Mock;

type Handler = (...args: any[]) => void;

function createFakeSocket() {
    const handlers = new Map<string, Handler[]>();
    const socket: any = {
        auth: {},
        on: vi.fn((event: string, handler: Handler) => {
            const list = handlers.get(event) ?? [];
            list.push(handler);
            handlers.set(event, list);
            return socket;
        }),
        off: vi.fn(),
        emit: vi.fn(),
        connect: vi.fn(),
        disconnect: vi.fn(),
        removeAllListeners: vi.fn(),
    };
    socket.trigger = (event: string, ...args: unknown[]) => {
        for (const handler of handlers.get(event) ?? []) handler(...args);
    };
    return socket;
}

describe("realtime client", () => {
    beforeEach(() => {
        disconnectSocket();
        vi.clearAllMocks();
        ioMock.mockReset();
        getAccessTokenMock.mockReturnValue("access-token");
        getRefreshTokenMock.mockReturnValue("refresh-token");
        refreshAccessMock.mockResolvedValue(undefined);
    });

    it("creates one authenticated websocket-only socket", () => {
        ioMock.mockReturnValue(createFakeSocket());

        const a = getSocket();
        const b = getSocket();

        expect(a).toBe(b);
        expect(ioMock).toHaveBeenCalledTimes(1);
        expect(ioMock).toHaveBeenCalledWith(SOCKET_URL, {
            auth: { token: "access-token" },
            transports: ["websocket"],
        });
    });

    it("refreshes over REST and reconnects on connect_error", async () => {
        const socket = createFakeSocket();
        ioMock.mockReturnValue(socket);
        getSocket();

        getAccessTokenMock.mockReturnValue("fresh-token");
        socket.trigger("connect_error", new Error("unauthorized"));

        await vi.waitFor(() => expect(refreshAccessMock).toHaveBeenCalledTimes(1));
        expect(socket.auth).toEqual({ token: "fresh-token" });
        expect(socket.connect).toHaveBeenCalledTimes(1);
    });

    it("does not refresh when there is no refresh token", () => {
        const socket = createFakeSocket();
        ioMock.mockReturnValue(socket);
        getSocket();

        getRefreshTokenMock.mockReturnValue(null);
        socket.trigger("connect_error", new Error("unauthorized"));

        expect(refreshAccessMock).not.toHaveBeenCalled();
        expect(socket.connect).not.toHaveBeenCalled();
    });

    it("disconnects when the session is cleared", () => {
        const socket = createFakeSocket();
        ioMock.mockReturnValue(socket);
        getSocket();
        expect(hoisted.cleared).toBeTypeOf("function");

        hoisted.cleared!();

        expect(socket.disconnect).toHaveBeenCalledTimes(1);
        // A subsequent getSocket() builds a fresh, unauthenticated-token client.
        ioMock.mockReturnValue(createFakeSocket());
        getSocket();
        expect(ioMock).toHaveBeenCalledTimes(2);
    });

    it("maps an ack error to RealtimeError", async () => {
        const socket = createFakeSocket();
        ioMock.mockReturnValue(socket);
        socket.emit.mockImplementation((_event: string, _payload: unknown, ack: Handler) =>
            ack({ ok: false, error: "forbidden" }),
        );

        await expect(
            sendSocketMessage({ messageId: "m1", roomId: "r1", content: "hi" }),
        ).rejects.toMatchObject({ name: "RealtimeError", code: "forbidden" });
        await expect(
            sendSocketMessage({ messageId: "m1", roomId: "r1", content: "hi" }),
        ).rejects.toBeInstanceOf(RealtimeError);
    });

    it("resolves emit helpers from a successful ack", async () => {
        const socket = createFakeSocket();
        ioMock.mockReturnValue(socket);
        socket.emit.mockImplementation((event: string, _payload: unknown, ack: Handler) => {
            if (event === "room:join") ack({ ok: true, room: { id: "room-1" } });
            else ack({ ok: true, replayed: false, message: { id: "msg-1" } });
        });

        await expect(joinRoom("room-1")).resolves.toMatchObject({
            ok: true,
            room: { id: "room-1" },
        });
        await expect(
            sendSocketMessage({ messageId: "m1", roomId: "room-1", content: "hi" }),
        ).resolves.toMatchObject({ ok: true, message: { id: "msg-1" } });
    });
});
