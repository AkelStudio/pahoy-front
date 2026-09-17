import { renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi, type Mock } from "vitest";

vi.mock("@/utils/media", async (importOriginal) => {
    const actual = await importOriginal<typeof import("@/utils/media")>();
    return {
        ...actual,
        fetchMediaBlobUrl: vi.fn(),
    };
});

import { useMediaUrl } from "@/hooks/use-media-url";
import { API_BASE } from "@/utils/config";
import { fetchMediaBlobUrl } from "@/utils/media";

const fetchMediaBlobUrlMock = fetchMediaBlobUrl as unknown as Mock;

const PUBLIC_KEY = "3f2504e0-4f89-41d3-9a0c-0305e82c3301/profile/photo.jpg";
const PRIVATE_KEY = "3f2504e0-4f89-41d3-9a0c-0305e82c3301/message/chat.pdf";

describe("useMediaUrl", () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it("resolves public profile/gig keys synchronously to the API route", () => {
        const { result } = renderHook(() => useMediaUrl(PUBLIC_KEY));

        expect(result.current).toBe(`${API_BASE}/media/${PUBLIC_KEY}`);
        expect(fetchMediaBlobUrlMock).not.toHaveBeenCalled();
    });

    it("passes through already-resolved URLs", () => {
        const { result } = renderHook(() => useMediaUrl("https://cdn.example.com/a.jpg"));

        expect(result.current).toBe("https://cdn.example.com/a.jpg");
    });

    it("fetches private message attachments and revokes the blob URL on unmount", async () => {
        const revoke = vi.fn();
        Object.defineProperty(URL, "revokeObjectURL", {
            value: revoke,
            configurable: true,
            writable: true,
        });
        fetchMediaBlobUrlMock.mockResolvedValue("blob:private");

        const { result, unmount } = renderHook(() => useMediaUrl(PRIVATE_KEY));

        await waitFor(() => expect(result.current).toBe("blob:private"));
        expect(fetchMediaBlobUrlMock).toHaveBeenCalledWith(PRIVATE_KEY);

        unmount();
        expect(revoke).toHaveBeenCalledWith("blob:private");
    });
});
