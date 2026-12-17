import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateBearingDegrees,
  DEFAULT_SIM_COORDS,
  getCardinalDirection,
  haversineDistanceMeters,
  normalizeAngleDegrees,
  offsetCoordinates,
  PICKUP_RADIUS_METERS,
  projectLootItems,
  shortestAngleDelta,
} from './geo';
import type { LootItem } from '../types/game';

test('normalizeAngleDegrees and shortestAngleDelta handle 360 wrap-around', () => {
  assert.equal(normalizeAngleDegrees(-30), 330);
  assert.equal(normalizeAngleDegrees(390), 30);
  assert.equal(shortestAngleDelta(355, 5), 10);
  assert.equal(shortestAngleDelta(5, 355), -10);
  assert.equal(shortestAngleDelta(180, 0), 180);
});

test('offsetCoordinates and haversineDistanceMeters round-trip accurately', () => {
  const destNorth = offsetCoordinates(DEFAULT_SIM_COORDS, 40, 0);
  const dist = haversineDistanceMeters(DEFAULT_SIM_COORDS, destNorth);
  const bearing = calculateBearingDegrees(DEFAULT_SIM_COORDS, destNorth);
  assert.ok(Math.abs(dist - 40) < 0.25, `Expected ~40m, got ${dist}`);
  assert.ok(bearing < 1 || bearing > 359, `Expected ~0 deg, got ${bearing}`);
});

test('getCardinalDirection maps headings to 8 compass points', () => {
  assert.equal(getCardinalDirection(0), 'N');
  assert.equal(getCardinalDirection(45), 'NE');
  assert.equal(getCardinalDirection(90), 'E');
  assert.equal(getCardinalDirection(135), 'SE');
  assert.equal(getCardinalDirection(180), 'S');
  assert.equal(getCardinalDirection(225), 'SW');
  assert.equal(getCardinalDirection(270), 'W');
  assert.equal(getCardinalDirection(315), 'NW');
});

test('projectLootItems respects +/-30 deg FOV, proximity scaling, and 6m pickup threshold', () => {
  const closeItem: LootItem = {
    id: 'close-awm',
    name: 'AWM',
    category: 'weapon',
    rarity: 'legendary',
    weaponId: 'awm',
    coords: offsetCoordinates(DEFAULT_SIM_COORDS, 4, 10),
    collected: false,
  };
  const farItem: LootItem = {
    id: 'far-akm',
    name: 'AKM',
    category: 'weapon',
    rarity: 'rare',
    weaponId: 'akm',
    coords: offsetCoordinates(DEFAULT_SIM_COORDS, 35, 355),
    collected: false,
  };
  const behindItem: LootItem = {
    id: 'behind-vest',
    name: 'Level 2 Vest',
    category: 'armor',
    rarity: 'rare',
    armorAmount: 65,
    coords: offsetCoordinates(DEFAULT_SIM_COORDS, 12, 180),
    collected: false,
  };

  const projected = projectLootItems(DEFAULT_SIM_COORDS, 0, [closeItem, farItem, behindItem], 30);
  const byId = Object.fromEntries(projected.map((p) => [p.item.id, p]));

  assert.equal(byId['close-awm'].visibleInFov, true);
  assert.equal(byId['close-awm'].canPickUp, true);
  assert.ok(byId['close-awm'].distanceMeters <= PICKUP_RADIUS_METERS);

  assert.equal(byId['far-akm'].visibleInFov, true);
  assert.equal(byId['far-akm'].canPickUp, false);
  assert.ok(
    byId['close-awm'].scale > byId['far-akm'].scale,
    'Closer loot must scale larger than distant loot',
  );

  assert.equal(byId['behind-vest'].visibleInFov, false);
});
