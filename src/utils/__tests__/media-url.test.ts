import { beforeEach, describe, expect, it, vi, type Mock } from "vitest";

vi.mock("@/utils/auth", () => ({
    getAccessToken: vi.fn(() => "access-1"),
    getRefreshToken: vi.fn(() => "refresh-1"),
    refreshAccess: vi.fn(() => Promise.resolve()),
}));

import { getAccessToken, getRefreshToken, refreshAccess } from "@/utils/auth";
import { API_BASE } from "@/utils/config";
import { fetchMediaBlobUrl, isPrivateMedia, mediaUrl } from "@/utils/media";

const getAccessTokenMock = getAccessToken as unknown as Mock;
const getRefreshTokenMock = getRefreshToken as unknown as Mock;
const refreshAccessMock = refreshAccess as unknown as Mock;

const KEY = "3f2504e0-4f89-41d3-9a0c-0305e82c3301/profile/photo.jpg";

describe("media read helpers (ADR 0011)", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        getAccessTokenMock.mockReturnValue("access-1");
        getRefreshTokenMock.mockReturnValue("refresh-1");
        refreshAccessMock.mockResolvedValue(undefined);
        Object.defineProperty(URL, "createObjectURL", {
            value: vi.fn(() => "blob:resolved"),
            configurable: true,
            writable: true,
        });
    });

    it("builds the API media URL from a stored key", () => {
        expect(mediaUrl(KEY)).toBe(`${API_BASE}/media/${KEY}`);
        expect(mediaUrl(`/${KEY}`)).toBe(`${API_BASE}/media/${KEY}`);
    });

    it("passes through absolute, blob, and data URLs", () => {
        expect(mediaUrl("https://cdn.example.com/a.jpg")).toBe("https://cdn.example.com/a.jpg");
        expect(mediaUrl("blob:http://localhost/abc")).toBe("blob:http://localhost/abc");
        expect(mediaUrl("data:image/png;base64,AAAA")).toBe("data:image/png;base64,AAAA");
    });

    it("returns undefined for empty keys", () => {
        expect(mediaUrl(null)).toBeUndefined();
        expect(mediaUrl(undefined)).toBeUndefined();
        expect(mediaUrl("")).toBeUndefined();
    });

    it("flags only the message scope as private", () => {
        expect(isPrivateMedia(KEY)).toBe(false);
        expect(isPrivateMedia("3f2504e0-4f89-41d3-9a0c-0305e82c3301/message/chat.pdf")).toBe(true);
    });

    it("fetches private media with the access token and returns a blob URL", async () => {
        const fetchMock = vi.fn().mockResolvedValue({
            ok: true,
            status: 200,
            blob: async () => ({}),
        });
        vi.stubGlobal("fetch", fetchMock);

        const url = await fetchMediaBlobUrl("3f2504e0-4f89-41d3-9a0c-0305e82c3301/message/chat.pdf");

        expect(url).toBe("blob:resolved");
        expect(fetchMock).toHaveBeenCalledWith(
            `${API_BASE}/media/3f2504e0-4f89-41d3-9a0c-0305e82c3301/message/chat.pdf`,
            { headers: { Authorization: "Bearer access-1" } },
        );

        vi.unstubAllGlobals();
    });

    it("refreshes once on 401 then retries", async () => {
        const fetchMock = vi
            .fn()
            .mockResolvedValueOnce({ ok: false, status: 401 })
            .mockResolvedValueOnce({ ok: true, status: 200, blob: async () => ({}) });
        vi.stubGlobal("fetch", fetchMock);
        getAccessTokenMock.mockReturnValueOnce("expired").mockReturnValue("fresh");

        await fetchMediaBlobUrl("3f2504e0-4f89-41d3-9a0c-0305e82c3301/message/chat.pdf");

        expect(refreshAccessMock).toHaveBeenCalledTimes(1);
        expect(fetchMock).toHaveBeenLastCalledWith(
            expect.stringContaining("/media/3f2504e0-4f89-41d3-9a0c-0305e82c3301/message/chat.pdf"),
            { headers: { Authorization: "Bearer fresh" } },
        );

        vi.unstubAllGlobals();
    });
});
