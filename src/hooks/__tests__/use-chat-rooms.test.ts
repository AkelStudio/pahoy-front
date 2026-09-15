import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useChatRooms } from "@/hooks/use-chat-rooms";
import type { Page } from "@/types/common";
import type { ChatRoom } from "@/types/chat";
import * as apiModule from "@/utils/api";

function room(id: string): ChatRoom {
  return {
    id,
    name: `Gig ${id}`,
    gigId: "gig-1",
    clientUserId: "client-1",
    isActive: true,
    createdAt: "2025-01-15T14:30:00Z",
    updatedAt: "2025-01-15T14:30:00Z",
  };
}

function page(data: ChatRoom[], overrides: Partial<Page<ChatRoom>["meta"]> = {}): Page<ChatRoom> {
  return {
    data,
    meta: { page: 1, pageSize: 20, total: data.length, totalPages: 1, ...overrides },
  };
}

describe("useChatRooms", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("fetches the first page from /chat/rooms?page=1 on mount", async () => {
    const apiSpy = vi.spyOn(apiModule, "api").mockResolvedValueOnce(page([room("r1")]));

    const { result } = renderHook(() => useChatRooms());

    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(apiSpy).toHaveBeenCalledWith("/chat/rooms?page=1");
    expect(result.current.rooms).toHaveLength(1);
    expect(result.current.rooms[0].id).toBe("r1");
    expect(result.current.hasMore).toBe(false);
  });

  it("sets hasMore when more pages exist", async () => {
    vi.spyOn(apiModule, "api").mockResolvedValueOnce(
      page([room("r1")], { page: 1, total: 2, totalPages: 2 }),
    );

    const { result } = renderHook(() => useChatRooms());

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.hasMore).toBe(true);
  });

  it("loadMore appends the next page", async () => {
    const apiSpy = vi
      .spyOn(apiModule, "api")
      .mockResolvedValueOnce(page([room("r1")], { page: 1, total: 2, totalPages: 2 }))
      .mockResolvedValueOnce(page([room("r2")], { page: 2, total: 2, totalPages: 2 }));

    const { result } = renderHook(() => useChatRooms());
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    await act(async () => {
      result.current.loadMore();
    });

    await waitFor(() => expect(result.current.isLoadingMore).toBe(false));
    expect(apiSpy).toHaveBeenNthCalledWith(2, "/chat/rooms?page=2");
    expect(result.current.rooms.map((r) => r.id)).toEqual(["r1", "r2"]);
    expect(result.current.hasMore).toBe(false);
  });

  it("handles an empty first page", async () => {
    vi.spyOn(apiModule, "api").mockResolvedValueOnce(page([]));

    const { result } = renderHook(() => useChatRooms());

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.rooms).toEqual([]);
    expect(result.current.error).toBeNull();
  });

  it("sets an error message for non-401 failures", async () => {
    vi.spyOn(apiModule, "api").mockRejectedValueOnce(
      new apiModule.ApiError({ status: 500, code: "INTERNAL_ERROR", message: "boom" }),
    );

    const { result } = renderHook(() => useChatRooms());

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.error).toBe("Error al cargar las conversaciones");
  });

  it("stays quiet on 401 (handled by the transport)", async () => {
    vi.spyOn(apiModule, "api").mockRejectedValueOnce(
      new apiModule.ApiError({ status: 401, code: "UNAUTHORIZED", message: "no" }),
    );

    const { result } = renderHook(() => useChatRooms());

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.error).toBeNull();
  });
});
