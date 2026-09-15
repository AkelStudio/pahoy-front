/**
 * Coordinate conversion utilities for handling GeoJSON and API format differences.
 * 
 * GeoJSON format uses [longitude, latitude] array order.
 * The Nominatim API expects lat and lon query parameters in that order.
 * The backend Location_API expects { latitude, longitude } as separate fields.
 */

/**
 * Extracts latitude and longitude from a `/v1` `[longitude, latitude]` tuple, a
 * GeoJSON Point object, or a WKT POINT string.
 *
 * Supported formats:
 * - `/v1` tuple: `[longitude, latitude]`
 * - GeoJSON: `{ type: "Point", coordinates: [longitude, latitude] }`
 * - WKT: `"SRID=4326;POINT (longitude latitude)"` or `"POINT (longitude latitude)"`
 * - null/undefined: returns null
 *
 * @param location - tuple, GeoJSON Point, WKT string, or null/undefined
 * @returns Object with latitude and longitude properties, or null if invalid
 */
export function fromGeoJSON(
  location:
    | string
    | [number, number]
    | { type: string; coordinates: [number, number] }
    | null
    | undefined
): { latitude: number; longitude: number } | null {
  if (location == null) {
    return null;
  }

  // Handle the `/v1` tuple form: [longitude, latitude]
  if (Array.isArray(location)) {
    const [longitude, latitude] = location;
    if (typeof longitude !== "number" || typeof latitude !== "number") {
      return null;
    }
    return { latitude, longitude };
  }

  // Handle WKT string format: "SRID=4326;POINT (lng lat)" or "POINT (lng lat)"
  if (typeof location === "string") {
    const match = location.match(/POINT\s*\(\s*([-\d.]+)\s+([-\d.]+)\s*\)/);
    if (!match) {
      return null;
    }
    const longitude = parseFloat(match[1]);
    const latitude = parseFloat(match[2]);
    if (isNaN(longitude) || isNaN(latitude)) {
      return null;
    }
    return { latitude, longitude };
  }

  // Handle GeoJSON object format
  if (
    typeof location === "object" &&
    Array.isArray(location.coordinates) &&
    location.coordinates.length >= 2
  ) {
    // coordinates[0] = longitude, coordinates[1] = latitude (GeoJSON format)
    return {
      latitude: location.coordinates[1],
      longitude: location.coordinates[0],
    };
  }

  return null;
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

/** Coordinates in the shape a location component works with. */
export interface Coordinates {
  latitude: number;
  longitude: number;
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
