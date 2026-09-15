import { describe, expect, it } from "vitest";
import { formatCoordinates, fromGeoJSON, kmToMeters, toLocationPayload } from "@/utils/coordinates";

describe("coordinates", () => {
    it("parses a GeoJSON Point [lon,lat]", () => {
        expect(fromGeoJSON({ type: "Point", coordinates: [-99.1332, 19.4326] })).toEqual({
            latitude: 19.4326,
            longitude: -99.1332,
        });
    });

    it("parses a WKT POINT with and without SRID", () => {
        expect(fromGeoJSON("POINT (-99.1332 19.4326)")).toEqual({
            latitude: 19.4326,
            longitude: -99.1332,
        });
        expect(fromGeoJSON("SRID=4326;POINT (-99.1332 19.4326)")).toEqual({
            latitude: 19.4326,
            longitude: -99.1332,
        });
    });

    it("parses a `/v1` [longitude, latitude] tuple", () => {
        expect(fromGeoJSON([-99.1332, 19.4326])).toEqual({
            latitude: 19.4326,
            longitude: -99.1332,
        });
        expect(fromGeoJSON([1] as unknown as [number, number])).toBeNull();
    });

    it("returns null for null/undefined/invalid input", () => {
        expect(fromGeoJSON(null)).toBeNull();
        expect(fromGeoJSON(undefined)).toBeNull();
        expect(fromGeoJSON("not-a-point")).toBeNull();
    });

    it("builds the update-location request body from coordinates", () => {
        expect(toLocationPayload({ latitude: 19.4326, longitude: -99.1332 })).toEqual({
            latitude: 19.4326,
            longitude: -99.1332,
        });
    });

    it("formats coordinates for display", () => {
        expect(formatCoordinates(19.4326, -99.1332)).toBe("19.4326, -99.1332");
    });

    it("maps kilometres to metres for radiusMeters", () => {
        expect(kmToMeters(5)).toBe(5000);
        expect(kmToMeters(10)).toBe(10000);
        expect(kmToMeters("25")).toBe(25000);
        expect(kmToMeters(2.5)).toBe(2500);
        expect(kmToMeters("nope")).toBe(0);
    });
});
