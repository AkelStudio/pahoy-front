import { renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from "vitest";

const hoisted = vi.hoisted(() => ({ api: vi.fn() }));

vi.mock("@/utils/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/utils/api")>();
  return { ...actual, api: hoisted.api };
});

import { ApiError } from "@/utils/api";

const apiMock = hoisted.api as unknown as Mock;

const USER_ID = "550e8400-e29b-41d4-a716-446655440000";
const PROFILE_ID = "660e8400-e29b-41d4-a716-446655440001";

/** Fresh module each test: the hook caches the user at module scope. */
async function loadHook() {
  vi.resetModules();
  return import("@/hooks/use-current-user");
}

function mockSuccess(user: Record<string, unknown> = {}, profile: Record<string, unknown> = {}) {
  apiMock.mockImplementation((path: string) => {
    if (path === "/auth/user") {
      return Promise.resolve({ id: USER_ID, version: 3, ...user });
    }
    if (path === "/profile/retrieve") {
      return Promise.resolve({ id: PROFILE_ID, ...profile });
    }
    return Promise.reject(new Error(`unexpected path ${path}`));
  });
}

describe("useCurrentUser", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("fetches /auth/user + /profile/retrieve and exposes id/profileId/version", async () => {
    mockSuccess();
    const { useCurrentUser } = await loadHook();

    const { result } = renderHook(() => useCurrentUser());

    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(result.current.user).toEqual({
      id: USER_ID,
      profileId: PROFILE_ID,
      version: 3,
    });
    expect(result.current.error).toBe(false);
    expect(apiMock).toHaveBeenCalledWith("/auth/user");
    expect(apiMock).toHaveBeenCalledWith("/profile/retrieve");
  });

  it("returns a UUID string id", async () => {
    mockSuccess();
    const { useCurrentUser } = await loadHook();

    const { result } = renderHook(() => useCurrentUser());

    await waitFor(() =>
      expect(result.current.user?.id).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
      ),
    );
  });

  it("is loading until the fetch resolves", async () => {
    let resolve: (value: unknown) => void = () => {};
    const pending = new Promise((r) => {
      resolve = r;
    });
    apiMock.mockImplementation((path: string) =>
      path === "/auth/user"
        ? pending
        : Promise.resolve({ id: PROFILE_ID }),
    );
    const { useCurrentUser } = await loadHook();

    const { result } = renderHook(() => useCurrentUser());
    expect(result.current.isLoading).toBe(true);

    resolve({ id: USER_ID, version: 1 });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.error).toBe(false);
  });

  it("handles API errors gracefully", async () => {
    apiMock.mockRejectedValue(new ApiError({ status: 500, message: "Internal Server Error" }));
    const { useCurrentUser } = await loadHook();

    const { result } = renderHook(() => useCurrentUser());
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(result.current.error).toBe(true);
    expect(result.current.user).toBeNull();
  });

  it("handles network errors", async () => {
    apiMock.mockRejectedValue(new Error("Network failure"));
    const { useCurrentUser } = await loadHook();

    const { result } = renderHook(() => useCurrentUser());
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(result.current.error).toBe(true);
  });

  it("returns user, isLoading and error properties", async () => {
    mockSuccess();
    const { useCurrentUser } = await loadHook();

    const { result } = renderHook(() => useCurrentUser());
    await waitFor(() => expect(result.current.user).toBeDefined());

    expect(result.current).toHaveProperty("user");
    expect(result.current).toHaveProperty("isLoading");
    expect(result.current).toHaveProperty("error");
    expect(typeof result.current.isLoading).toBe("boolean");
    expect(typeof result.current.error).toBe("boolean");
  });

  it("cleans up without throwing on unmount", async () => {
    mockSuccess();
    const { useCurrentUser } = await loadHook();

    const { unmount } = renderHook(() => useCurrentUser());
    expect(() => unmount()).not.toThrow();
  });
});
