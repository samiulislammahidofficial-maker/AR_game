import test from 'node:test';
import assert from 'node:assert/strict';
import {
  advanceBlueZone,
  applyArmorPlate,
  applyLootPickup,
  applyMedkitHeal,
  applyReload,
  applySmokeGrenade,
  applyWeaponShot,
  calculateArmorAbsorbedDamage,
  createInitialBlueZone,
  createInitialPlayerState,
  evaluateBlueZoneHazard,
  findCrosshairPersonHit,
  findMultiplayerHitTarget,
  generateLootDrops,
  generateRoomCode,
  getBackpackSummary,
  WEAPON_SPECS,
} from './combat';
import { DEFAULT_SIM_COORDS, haversineDistanceMeters, offsetCoordinates } from './geo';

test('generateLootDrops spawns 8 items strictly within 45 meters', () => {
  const drops = generateLootDrops(DEFAULT_SIM_COORDS, 8, 45, () => 0.5);
  assert.equal(drops.length, 8);
  for (const drop of drops) {
    const dist = haversineDistanceMeters(DEFAULT_SIM_COORDS, drop.coords);
    assert.ok(dist <= 45.1, `Loot ${drop.name} spawned outside 45m (${dist}m)`);
    assert.equal(drop.collected, false);
  }
});

test('weapon specs and starting loadout apply exact requested damage, ammo, and reload mechanics', () => {
  assert.equal(WEAPON_SPECS.pistol.damage, 20);
  assert.equal(WEAPON_SPECS.akm.damage, 35);
  assert.equal(WEAPON_SPECS.m416.damage, 30);
  assert.equal(WEAPON_SPECS.awm.damage, 80);

  const state = createInitialPlayerState();
  assert.equal(state.weapons.length, 2);
  assert.equal(state.weapons[0].id, 'm416');
  assert.equal(state.weapons[0].ammoInMag, 30);
  assert.equal(state.weapons[0].reserveAmmo, 90);
  assert.equal(state.weapons[1].id, 'pistol');
  assert.equal(state.weapons[1].ammoInMag, 8);
  assert.equal(state.weapons[1].reserveAmmo, 36);

  const shot = applyWeaponShot(state, true);
  assert.equal(shot.fired, true);
  assert.equal(shot.hit, true);
  assert.equal(shot.damageApplied, 30);
  assert.equal(shot.nextState.weapons[0].ammoInMag, 29);

  const reloaded = applyReload(shot.nextState);
  assert.equal(reloaded.reloaded, true);
  assert.equal(reloaded.bulletsLoaded, 1);
  assert.equal(reloaded.nextState.weapons[0].ammoInMag, 30);
  assert.equal(reloaded.nextState.weapons[0].reserveAmmo, 89);
});

test('backpack starts at 68% capacity and smoke grenades and armor plates update state', () => {
  const state = createInitialPlayerState();
  const initialPack = getBackpackSummary(state);
  assert.equal(initialPack.ammo556, 90);
  assert.equal(initialPack.ammo9mm, 36);
  assert.equal(initialPack.medkits, 1);
  assert.equal(initialPack.smokeGrenades, 2);
  assert.equal(initialPack.armorPlates, 2);
  assert.equal(initialPack.capacityPercent, 68);

  const smoked = applySmokeGrenade(state);
  assert.equal(smoked.thrown, true);
  assert.equal(smoked.remaining, 1);
  assert.equal(getBackpackSummary(smoked.nextState).capacityPercent, 60);

  const plated = applyArmorPlate(smoked.nextState);
  assert.equal(plated.applied, true);
  assert.equal(plated.amount, 25);
  assert.equal(plated.nextState.armor, 50);
  assert.equal(plated.nextState.armorPlates, 1);
});

test('findCrosshairPersonHit detects person inside center zone and respects 2x zoom', () => {
  const hitBox = { bbox: [280, 190, 90, 160] as [number, number, number, number], class: 'person', score: 0.88 };
  const sideBox = { bbox: [20, 180, 80, 140] as [number, number, number, number], class: 'person', score: 0.92 };
  const nonPerson = { bbox: [280, 190, 90, 160] as [number, number, number, number], class: 'chair', score: 0.95 };

  assert.ok(findCrosshairPersonHit([nonPerson, sideBox, hitBox], 640, 480, 1));
  assert.equal(findCrosshairPersonHit([nonPerson, sideBox], 640, 480, 1), null);
  // Box at edge of 1x zone misses under narrower 2x zoom zone
  const edgeBox = { bbox: [365, 220, 40, 60] as [number, number, number, number], class: 'person', score: 0.85 };
  assert.ok(findCrosshairPersonHit([edgeBox], 640, 480, 1));
  assert.equal(findCrosshairPersonHit([edgeBox], 640, 480, 2), null);
});

test('Blue Zone shrinks 15m every 45s from 60m and drains 3 HP/sec outside safe radius', () => {
  const zone = createInitialBlueZone(DEFAULT_SIM_COORDS, () => 0.25);
  assert.equal(zone.radiusMeters, 60);

  const after45 = advanceBlueZone(zone, 45);
  assert.equal(after45.shrunk, true);
  assert.equal(after45.nextZone.radiusMeters, 45);
  assert.equal(after45.nextZone.phase, 2);

  const farOutside = offsetCoordinates(zone.center, 80, 90);
  const hazard = evaluateBlueZoneHazard(farOutside, after45.nextZone, 100, 2);
  assert.equal(hazard.isOutsideZone, true);
  assert.equal(hazard.damageTaken, 6);
  assert.equal(hazard.nextHp, 94);
});

test('loot pickup equips weapons, armor, medkits, and heal restores HP', () => {
  let state = createInitialPlayerState();
  state.hp = 40;
  const awmLoot = {
    id: 'l1',
    name: 'AWM',
    category: 'weapon' as const,
    rarity: 'legendary' as const,
    weaponId: 'awm' as const,
    coords: DEFAULT_SIM_COORDS,
    collected: false,
  };
  const picked = applyLootPickup(state, awmLoot);
  assert.equal(picked.nextState.weapons[picked.nextState.activeWeaponIndex].id, 'awm');
  assert.equal(picked.nextState.lootCollected, 1);

  const healed = applyMedkitHeal(picked.nextState);
  assert.equal(healed.healed, true);
  assert.equal(healed.nextState.hp, 90);
  assert.equal(healed.nextState.medkits, 0);
});

test('multiplayer room code, armor damage absorption, and +/-15 deg 50m hit registration', () => {
  const code = generateRoomCode(() => 0.1);
  assert.match(code, /^[A-Z0-9]{4}$/);

  // AWM 80 dmg against 100 HP / 50 Armor -> Armor absorbs 40% (32), HP takes 48
  const dmg = calculateArmorAbsorbedDamage(100, 50, 80);
  assert.equal(dmg.armorAbsorbed, 32);
  assert.equal(dmg.hpDamage, 48);
  assert.equal(dmg.nextArmor, 18);
  assert.equal(dmg.nextHp, 52);
  assert.equal(dmg.eliminated, false);

  // Fatal shot
  const lethal = calculateArmorAbsorbedDamage(20, 0, 35);
  assert.equal(lethal.nextHp, 0);
  assert.equal(lethal.eliminated, true);

  // Opponent matching within +/-15 deg & <= 50m
  const targetInFront = offsetCoordinates(DEFAULT_SIM_COORDS, 28, 12);
  const targetTooFar = offsetCoordinates(DEFAULT_SIM_COORDS, 65, 0);
  const targetOffAngle = offsetCoordinates(DEFAULT_SIM_COORDS, 20, 35);

  const matched = findMultiplayerHitTarget('me', DEFAULT_SIM_COORDS, 0, [
    { uid: 'me', name: 'Me', lat: DEFAULT_SIM_COORDS.lat, lng: DEFAULT_SIM_COORDS.lng, hp: 100, armor: 25, isAlive: true },
    { uid: 'far', name: 'Far', lat: targetTooFar.lat, lng: targetTooFar.lng, hp: 100, armor: 25, isAlive: true },
    { uid: 'off', name: 'Off', lat: targetOffAngle.lat, lng: targetOffAngle.lng, hp: 100, armor: 25, isAlive: true },
    { uid: 'hit', name: 'Target', lat: targetInFront.lat, lng: targetInFront.lng, hp: 100, armor: 25, isAlive: true },
  ]);

  assert.ok(matched, 'Should match opponent within 15 deg and 50m');
  assert.equal(matched?.player.uid, 'hit');
});
