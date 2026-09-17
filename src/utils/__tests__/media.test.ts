import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from "vitest";

vi.mock("@/utils/api", async (importOriginal) => {
    const actual = await importOriginal<typeof import("@/utils/api")>();
    return { ...actual, api: vi.fn() };
});

import { api } from "@/utils/api";
import { MAX_UPLOAD_BYTES, uploadFile } from "@/utils/media";

const apiMock = api as unknown as Mock;

describe("uploadFile", () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it("presigns, PUTs with the returned headers and no auth, then returns the key", async () => {
        apiMock.mockResolvedValue({
            url: "http://localhost:9000/pahoy/key.png?sig=1",
            key: "user/profile/key.png",
            headers: { "content-type": "image/png", "x-amz-content-sha256": "UNSIGNED-PAYLOAD" },
        });
        const put = vi.fn().mockResolvedValue({ ok: true, status: 200 });
        vi.stubGlobal("fetch", put);

        const file = new Blob(["bytes"], { type: "image/png" });
        const key = await uploadFile(file, "profile");

        expect(key).toBe("user/profile/key.png");
        expect(apiMock).toHaveBeenCalledWith("/media/presign", {
            method: "POST",
            body: { contentType: "image/png", scope: "profile", size: file.size },
        });
        expect(put).toHaveBeenCalledTimes(1);
        const [url, init] = put.mock.calls[0] as [string, RequestInit];
        expect(url).toBe("http://localhost:9000/pahoy/key.png?sig=1");
        expect(init.method).toBe("PUT");
        expect(init.body).toBe(file);
        const headers = init.headers as Record<string, string>;
        expect(headers["content-type"]).toBe("image/png");
        expect(headers.Authorization).toBeUndefined();
    });

    it("rejects a disallowed content type before presigning", async () => {
        const file = new Blob(["x"], { type: "application/zip" });

        await expect(uploadFile(file, "gig")).rejects.toThrow("Unsupported file type");
        expect(apiMock).not.toHaveBeenCalled();
    });

    it("rejects an oversized file before presigning", async () => {
        const file = { type: "image/png", size: MAX_UPLOAD_BYTES + 1 } as Blob;

        await expect(uploadFile(file, "message")).rejects.toThrow("too large");
        expect(apiMock).not.toHaveBeenCalled();
    });

    it("throws when the direct PUT fails", async () => {
        apiMock.mockResolvedValue({ url: "http://s3/put", key: "k", headers: {} });
        vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 500 }));

        await expect(uploadFile(new Blob(["x"], { type: "image/png" }), "profile")).rejects.toThrow(
            "Upload failed (500)",
        );
    });
});
