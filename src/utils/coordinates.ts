/**
 * Coordinate conversion utilities.
 *
 * `/v1` returns locations as `[longitude, latitude]` tuples (PostGIS order);
 * the Nominatim API expects `lat`/`lon` query params, and location updaters send
 * `{ latitude, longitude }`.
 */

/** Coordinates in the shape a location component works with. */
export interface Coordinates {
  latitude: number;
  longitude: number;
}

/**
 * Converts a `/v1` `[longitude, latitude]` tuple to `{ latitude, longitude }`.
 *
 * Returns `null` for `null`/`undefined` or malformed tuples.
 */
export function fromLocation(
  location: [number, number] | null | undefined
): Coordinates | null {
  if (!Array.isArray(location) || location.length < 2) {
    return null;
  }
  const [longitude, latitude] = location;
  if (typeof longitude !== "number" || typeof latitude !== "number") {
    return null;
  }
  return { latitude, longitude };
}

/**
 * Formats coordinates as a human-readable fallback string.
 * Used when reverse geocoding fails and raw coordinates need to be displayed.
 * 
 * @param latitude - The latitude value
 * @param longitude - The longitude value
 * @returns Formatted string "lat, lng" with 4 decimal places
 */
export function formatCoordinates(latitude: number, longitude: number): string {
  return `${latitude.toFixed(4)}, ${longitude.toFixed(4)}`;
}

/** Converts a kilometre distance (UI) to metres (`radiusMeters` query param). */
export function kmToMeters(km: number | string): number {
  const value = typeof km === "number" ? km : Number(km);
  if (!Number.isFinite(value)) return 0;
  return Math.round(value * 1000);
}

/**
 * Converts coordinates to the `/v1/auth/update-location` request body.
 *
 * The backend takes `{ latitude, longitude }` fields (not a GeoJSON tuple);
 * GeoJSON `[longitude, latitude]` order only appears in read payloads.
 */
export function toLocationPayload(coords: Coordinates): { latitude: number; longitude: number } {
  return { latitude: coords.latitude, longitude: coords.longitude };
}
