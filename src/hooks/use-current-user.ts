import { useEffect, useState } from "react";
import type { Profile } from "@/types/profile";
import type { User } from "@/types/user";
import { api } from "@/utils/api";

interface CurrentUser {
  id: string; // User UUID
  profileId: string; // Profile UUID (used as talent FK in gigs)
  version: number | null; // User OCC version
}

interface UseCurrentUserReturn {
  user: CurrentUser | null;
  isLoading: boolean;
  error: boolean;
}

// Module-level store
let cachedUser: CurrentUser | null = null;
let fetchPromise: Promise<CurrentUser | null> | null = null;
const subscribers = new Set<(user: CurrentUser | null) => void>();

function notifyAll(user: CurrentUser | null) {
  subscribers.forEach((cb) => cb(user));
}

async function doFetch(): Promise<CurrentUser | null> {
  try {
    const [userResponse, profileResponse] = await Promise.all([
      api<User>("/auth/user"),
      api<Profile>("/profile/retrieve"),
    ]);
    cachedUser = {
      id: userResponse.id,
      profileId: profileResponse.id,
      version: userResponse.version,
    };
  } catch {
    cachedUser = null;
  }
  fetchPromise = null;
  notifyAll(cachedUser);
  return cachedUser;
}

/**
 * Fetches the current authenticated user from `GET /v1/auth/user` and their
 * profile from `GET /v1/profile/retrieve`. Caches at module level; all mounted
 * instances are notified on fetch completion.
 */
export function useCurrentUser(): UseCurrentUserReturn {
  const [user, setUser] = useState<CurrentUser | null>(cachedUser);
  const [isLoading, setIsLoading] = useState(!cachedUser);
  const [error, setError] = useState(false);

  useEffect(() => {
    // Subscribe to future updates
    const handler = (newUser: CurrentUser | null) => {
      setUser(newUser);
      setIsLoading(false);
      setError(newUser === null);
    };
    subscribers.add(handler);

    // If already cached, use immediately
    if (cachedUser) {
      setUser(cachedUser);
      setIsLoading(false);
      return () => {
        subscribers.delete(handler);
      };
    }

    // If fetch is in progress, just wait for notification
    if (fetchPromise) {
      return () => {
        subscribers.delete(handler);
      };
    }

    // Start fresh fetch
    fetchPromise = doFetch();

    return () => {
      subscribers.delete(handler);
    };
  }, []);

  return { user, isLoading, error };
}
