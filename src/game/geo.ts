import type { Coordinates, LootItem, ProjectedLoot } from '../types/game';

const EARTH_RADIUS_METERS = 6371000;

export const PICKUP_RADIUS_METERS = 6;
export const AR_FOV_HALF_ANGLE_DEG = 30;
export const DEFAULT_SIM_COORDS: Coordinates = {
  lat: 37.7749,
  lng: -122.4194,
};

function toRadians(deg: number): number {
  return (deg * Math.PI) / 180;
}

function toDegrees(rad: number): number {
  return (rad * 180) / Math.PI;
}

/** Normalize any angle to [0, 360). */
export function normalizeAngleDegrees(deg: number): number {
  const mod = deg % 360;
  return mod < 0 ? mod + 360 : mod;
}

/** Shortest signed angular delta from `fromDeg` to `toDeg` in (-180, 180]. */
export function shortestAngleDelta(fromDeg: number, toDeg: number): number {
  const diff = normalizeAngleDegrees(toDeg) - normalizeAngleDegrees(fromDeg);
  if (diff > 180) return diff - 360;
  if (diff <= -180) return diff + 360;
  return diff;
}

/** Great-circle Haversine distance in meters between two GPS coordinates. */
export function haversineDistanceMeters(a: Coordinates, b: Coordinates): number {
  const dLat = toRadians(b.lat - a.lat);
  const dLng = toRadians(b.lng - a.lng);
  const lat1 = toRadians(a.lat);
  const lat2 = toRadians(b.lat);

  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);

  const h =
    sinDLat * sinDLat +
    Math.cos(lat1) * Math.cos(lat2) * sinDLng * sinDLng;

  const c = 2 * Math.atan2(Math.sqrt(h), Math.sqrt(Math.max(0, 1 - h)));
  return EARTH_RADIUS_METERS * c;
}

/** Initial forward compass bearing in degrees [0, 360) from `from` to `to`. */
export function calculateBearingDegrees(from: Coordinates, to: Coordinates): number {
  const lat1 = toRadians(from.lat);
  const lat2 = toRadians(to.lat);
  const dLng = toRadians(to.lng - from.lng);

  const y = Math.sin(dLng) * Math.cos(lat2);
  const x =
    Math.cos(lat1) * Math.sin(lat2) -
    Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);

  return normalizeAngleDegrees(toDegrees(Math.atan2(y, x)));
}

/** Move a GPS point by `distanceMeters` along `bearingDegrees`. */
export function offsetCoordinates(
  origin: Coordinates,
  distanceMeters: number,
  bearingDegrees: number,
): Coordinates {
  if (distanceMeters === 0) return { ...origin };

  const angularDist = distanceMeters / EARTH_RADIUS_METERS;
  const bearingRad = toRadians(bearingDegrees);
  const lat1 = toRadians(origin.lat);
  const lng1 = toRadians(origin.lng);

  const sinLat1 = Math.sin(lat1);
  const cosLat1 = Math.cos(lat1);
  const sinAng = Math.sin(angularDist);
  const cosAng = Math.cos(angularDist);

  const lat2 = Math.asin(sinLat1 * cosAng + cosLat1 * sinAng * Math.cos(bearingRad));
  const lng2 =
    lng1 +
    Math.atan2(
      Math.sin(bearingRad) * sinAng * cosLat1,
      cosAng - sinLat1 * Math.sin(lat2),
    );

  return {
    lat: toDegrees(lat2),
    lng: toDegrees(lng2),
  };
}

/** Cardinal label for compass display (N, NE, E, SE, S, SW, W, NW). */
export function getCardinalDirection(headingDeg: number): string {
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  const normalized = normalizeAngleDegrees(headingDeg);
  const index = Math.round(normalized / 45) % 8;
  return dirs[index];
}

/**
 * Project uncollected loot drops into the player's AR camera viewport.
 * Items within +/- fovHalfDeg of the player's compass heading are visible.
 * Scale grows as the player gets closer.
 */
export function projectLootItems(
  playerCoords: Coordinates,
  headingDeg: number,
  lootItems: LootItem[],
  fovHalfDeg: number = AR_FOV_HALF_ANGLE_DEG,
): ProjectedLoot[] {
  return lootItems
    .filter((item) => !item.collected)
    .map((item) => {
      const distanceMeters = haversineDistanceMeters(playerCoords, item.coords);
      const bearingDeg = calculateBearingDegrees(playerCoords, item.coords);
      const deltaAngleDeg = shortestAngleDelta(headingDeg, bearingDeg);
      const visibleInFov = Math.abs(deltaAngleDeg) <= fovHalfDeg;

      // Map [-fovHalfDeg, +fovHalfDeg] -> [12%, 88%] horizontally so markers don't clip screen edges
      const screenXPercent = 50 + (deltaAngleDeg / fovHalfDeg) * 38;

      // Slightly lower on viewport when very close (ground-level feel), near horizon when far
      const clampedDist = Math.min(50, Math.max(0, distanceMeters));
      const proximity = 1 - clampedDist / 50; // 0 when 50m away, 1 when 0m away
      const screenYPercent = 44 + proximity * 14;

      // Scale from 0.72x at 45m+ up to 1.28x at <= 3m
      const scale = Number((0.72 + proximity * 0.56).toFixed(3));

      return {
        item,
        distanceMeters,
        bearingDeg,
        deltaAngleDeg,
        screenXPercent,
        screenYPercent,
        scale,
        visibleInFov,
        canPickUp: distanceMeters <= PICKUP_RADIUS_METERS,
      };
    })
    .sort((a, b) => b.distanceMeters - a.distanceMeters); // Farther items rendered first, closer on top
}
