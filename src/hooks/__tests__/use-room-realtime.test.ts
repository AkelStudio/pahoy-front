import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from "vitest";

const hoisted = vi.hoisted(() => ({
    start: null as null | ((event: any) => void),
    stop: null as null | ((event: any) => void),
    presence: null as null | ((event: any) => void),
}));

vi.mock("@/utils/realtime", () => ({
    onTypingStart: vi.fn((cb: (event: any) => void) => {
        hoisted.start = cb;
        return () => {};
    }),
    onTypingStop: vi.fn((cb: (event: any) => void) => {
        hoisted.stop = cb;
        return () => {};
    }),
    onPresence: vi.fn((cb: (event: any) => void) => {
        hoisted.presence = cb;
        return () => {};
    }),
    startTyping: vi.fn(() => Promise.resolve({ ok: true })),
    stopTyping: vi.fn(() => Promise.resolve({ ok: true })),
}));

import { useRoomRealtime, useTyping } from "@/hooks/use-room-realtime";
import { startTyping, stopTyping } from "@/utils/realtime";

const startTypingMock = startTyping as unknown as Mock;
const stopTypingMock = stopTyping as unknown as Mock;

describe("useRoomRealtime", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        hoisted.start = null;
        hoisted.stop = null;
        hoisted.presence = null;
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it("tracks typing users for its room and ignores other rooms", () => {
        const { result } = renderHook(() => useRoomRealtime("room-1"));

        act(() => hoisted.start!({ roomId: "room-1", userId: "u2" }));
        act(() => hoisted.start!({ roomId: "room-1", userId: "u2" }));
        act(() => hoisted.start!({ roomId: "room-1", userId: "u3" }));
        act(() => hoisted.start!({ roomId: "other", userId: "u9" }));

        expect(result.current.typingUserIds).toEqual(["u2", "u3"]);

        act(() => hoisted.stop!({ roomId: "room-1", userId: "u2" }));
        expect(result.current.typingUserIds).toEqual(["u3"]);
    });

    it("tracks presence updates for its room", () => {
        const { result } = renderHook(() => useRoomRealtime("room-1"));

        act(() => hoisted.presence!({ roomId: "room-1", users: ["u1", "u2"] }));
        expect(result.current.onlineUserIds).toEqual(["u1", "u2"]);

        act(() => hoisted.presence!({ roomId: "other", users: ["u9"] }));
        expect(result.current.onlineUserIds).toEqual(["u1", "u2"]);
    });
});

describe("useTyping", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        vi.useFakeTimers();
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it("emits typing:start once, then typing:stop after the debounce", () => {
        const { result } = renderHook(() => useTyping("room-1"));

        act(() => result.current());
        act(() => result.current());

        expect(startTypingMock).toHaveBeenCalledTimes(1);
        expect(startTypingMock).toHaveBeenCalledWith("room-1");
        expect(stopTypingMock).not.toHaveBeenCalled();

        act(() => {
            vi.advanceTimersByTime(2000);
        });

        expect(stopTypingMock).toHaveBeenCalledTimes(1);
        expect(stopTypingMock).toHaveBeenCalledWith("room-1");
    });
});
