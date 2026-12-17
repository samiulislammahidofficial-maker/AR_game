import type {
  BlueZoneState,
  Coordinates,
  DetectionBox,
  LootItem,
  PlayerState,
  SimulatedTarget,
  WeaponId,
  WeaponInstance,
  WeaponSpec,
} from '../types/game';
import { haversineDistanceMeters, offsetCoordinates } from './geo';

export const WEAPON_SPECS: Record<WeaponId, WeaponSpec> = {
  pistol: {
    id: 'pistol',
    name: 'P92 Pistol',
    role: 'Sidearm',
    damage: 20,
    magSize: 8,
    initialReserve: 36,
    fireRateMs: 220,
    reloadMs: 1100,
    rarity: 'common',
  },
  akm: {
    id: 'akm',
    name: 'AKM',
    role: 'Assault Rifle',
    damage: 35,
    magSize: 30,
    initialReserve: 90,
    fireRateMs: 130,
    reloadMs: 1600,
    rarity: 'rare',
  },
  m416: {
    id: 'm416',
    name: 'M416',
    role: 'Assault Rifle',
    damage: 30,
    magSize: 30,
    initialReserve: 90,
    fireRateMs: 110,
    reloadMs: 1450,
    rarity: 'epic',
  },
  awm: {
    id: 'awm',
    name: 'AWM',
    role: '.300 Magnum Sniper',
    damage: 80,
    magSize: 5,
    initialReserve: 15,
    fireRateMs: 850,
    reloadMs: 2100,
    rarity: 'legendary',
  },
};

export const INITIAL_BLUE_ZONE_RADIUS = 60;
export const BLUE_ZONE_SHRINK_STEP = 15;
export const BLUE_ZONE_SHRINK_INTERVAL_SEC = 45;
export const BLUE_ZONE_DAMAGE_PER_SEC = 3;
export const ENEMY_MAX_HP = 100;
export const INITIAL_ALIVE_COUNT = 12;

export function createInitialPlayerState(): PlayerState {
  const m416Spec = WEAPON_SPECS.m416;
  const pistolSpec = WEAPON_SPECS.pistol;
  return {
    hp: 100,
    maxHp: 100,
    armor: 25,
    maxArmor: 100,
    medkits: 1,
    smokeGrenades: 2,
    armorPlates: 2,
    weapons: [
      {
        id: 'm416',
        ammoInMag: m416Spec.magSize,
        reserveAmmo: m416Spec.initialReserve,
      },
      {
        id: 'pistol',
        ammoInMag: pistolSpec.magSize,
        reserveAmmo: pistolSpec.initialReserve,
      },
    ],
    activeWeaponIndex: 0,
    aliveCount: INITIAL_ALIVE_COUNT,
    currentTargetHp: ENEMY_MAX_HP,
    eliminations: 0,
    hits: 0,
    shotsFired: 0,
    damageDealt: 0,
    lootCollected: 0,
  };
}

export function createInitialBlueZone(
  playerStart: Coordinates,
  rng: () => number = Math.random,
): BlueZoneState {
  // Set safe zone center near the player's starting coordinates (3m to 10m offset)
  const offsetDist = 3 + rng() * 7;
  const offsetBearing = rng() * 360;
  return {
    center: offsetCoordinates(playerStart, offsetDist, offsetBearing),
    radiusMeters: INITIAL_BLUE_ZONE_RADIUS,
    initialRadiusMeters: INITIAL_BLUE_ZONE_RADIUS,
    shrinkStepMeters: BLUE_ZONE_SHRINK_STEP,
    shrinkIntervalSec: BLUE_ZONE_SHRINK_INTERVAL_SEC,
    secondsUntilNextShrink: BLUE_ZONE_SHRINK_INTERVAL_SEC,
    phase: 1,
  };
}

const LOOT_TEMPLATES: Array<Omit<LootItem, 'id' | 'coords' | 'collected'>> = [
  { name: 'AKM', category: 'weapon', rarity: 'rare', weaponId: 'akm' },
  { name: 'M416', category: 'weapon', rarity: 'epic', weaponId: 'm416' },
  { name: 'AWM', category: 'weapon', rarity: 'legendary', weaponId: 'awm' },
  { name: 'Level 2 Vest', category: 'armor', rarity: 'rare', armorAmount: 65 },
  { name: 'Medkit', category: 'medkit', rarity: 'rare' },
  { name: 'Ammo Crate', category: 'ammo', rarity: 'common', ammoAmount: 45 },
  { name: 'Medkit', category: 'medkit', rarity: 'rare' },
  { name: 'Level 2 Vest', category: 'armor', rarity: 'rare', armorAmount: 65 },
];

/**
 * Generate 8 loot drops within a 45-meter radius of the player's starting GPS coordinates.
 * Places the first item near the front bearing (~12m) so players can immediately spot AR loot.
 */
export function generateLootDrops(
  playerStart: Coordinates,
  count: number = 8,
  maxRadiusMeters: number = 45,
  rng: () => number = Math.random,
): LootItem[] {
  const items: LootItem[] = [];
  for (let i = 0; i < count; i++) {
    const template = LOOT_TEMPLATES[i % LOOT_TEMPLATES.length];
    // Spread items evenly around the compass with slight organic jitter
    const baseSector = (i / count) * 360;
    const bearing = i === 0 ? 10 : (baseSector + (rng() - 0.5) * 28 + 360) % 360;
    // Keep distances strictly within [8m, maxRadiusMeters] so none spawn under the player's feet at t=0
    const minDist = i === 0 ? 11 : 10;
    const maxDist = i === 0 ? Math.min(16, maxRadiusMeters) : maxRadiusMeters;
    const distance = minDist + rng() * Math.max(0, maxDist - minDist);

    items.push({
      id: `loot-${i + 1}`,
      ...template,
      coords: offsetCoordinates(playerStart, distance, bearing),
      collected: false,
    });
  }
  return items;
}

export function createSimulatedTargets(): SimulatedTarget[] {
  return [
    { id: 'sim-1', name: 'Hostile Alpha', bearingDeg: 350, distanceMeters: 22, hp: 100, maxHp: 100, driftDir: 1, eliminated: false },
    { id: 'sim-2', name: 'Hostile Bravo', bearingDeg: 118, distanceMeters: 30, hp: 100, maxHp: 100, driftDir: -1, eliminated: false },
    { id: 'sim-3', name: 'Hostile Charlie', bearingDeg: 235, distanceMeters: 18, hp: 100, maxHp: 100, driftDir: 1, eliminated: false },
  ];
}

/**
 * Checks whether any COCO-SSD "person" bounding box overlaps the center crosshair zone.
 * Accounts for digital zoom scale (e.g. 2x zoom focuses on the center 50% of the video frame).
 */
export function findCrosshairPersonHit(
  detections: DetectionBox[],
  frameWidth: number,
  frameHeight: number,
  zoomScale: number = 1,
  minScore: number = 0.4,
): DetectionBox | null {
  if (frameWidth <= 0 || frameHeight <= 0) return null;

  const centerX = frameWidth / 2;
  const centerY = frameHeight / 2;

  // Crosshair hit zone is a generous tactical reticle box around screen center.
  // When zoomed 2x, the same screen pixels cover half as many source frame pixels.
  const effectiveZoom = Math.max(1, zoomScale);
  const halfZoneW = (frameWidth * 0.08) / effectiveZoom;
  const halfZoneH = (frameHeight * 0.1) / effectiveZoom;

  const zoneLeft = centerX - halfZoneW;
  const zoneRight = centerX + halfZoneW;
  const zoneTop = centerY - halfZoneH;
  const zoneBottom = centerY + halfZoneH;

  let bestMatch: DetectionBox | null = null;
  let bestScore = -1;

  for (const det of detections) {
    if (det.class !== 'person' || det.score < minScore) continue;
    const [bx, by, bw, bh] = det.bbox;
    const boxLeft = bx;
    const boxRight = bx + bw;
    const boxTop = by;
    const boxBottom = by + bh;

    const overlaps =
      boxLeft <= zoneRight &&
      boxRight >= zoneLeft &&
      boxTop <= zoneBottom &&
      boxBottom >= zoneTop;

    if (overlaps && det.score > bestScore) {
      bestScore = det.score;
      bestMatch = det;
    }
  }

  return bestMatch;
}

export interface ShotResult {
  nextState: PlayerState;
  fired: boolean;
  hit: boolean;
  eliminated: boolean;
  damageApplied: number;
  weaponName: string;
  emptyMag: boolean;
}

/** Execute one weapon shot, applying weapon-specific damage on hit and tracking eliminations. */
export function applyWeaponShot(
  state: PlayerState,
  hitDetected: boolean,
): ShotResult {
  const activeWeapon = state.weapons[state.activeWeaponIndex];
  if (!activeWeapon) {
    return {
      nextState: state,
      fired: false,
      hit: false,
      eliminated: false,
      damageApplied: 0,
      weaponName: 'None',
      emptyMag: true,
    };
  }

  const spec = WEAPON_SPECS[activeWeapon.id];
  if (activeWeapon.ammoInMag <= 0) {
    return {
      nextState: state,
      fired: false,
      hit: false,
      eliminated: false,
      damageApplied: 0,
      weaponName: spec.name,
      emptyMag: true,
    };
  }

  const updatedWeapons = state.weapons.map((w, idx) =>
    idx === state.activeWeaponIndex ? { ...w, ammoInMag: w.ammoInMag - 1 } : w,
  );

  let nextTargetHp = state.currentTargetHp;
  let nextAlive = state.aliveCount;
  let nextEliminations = state.eliminations;
  let nextHits = state.hits;
  let nextDamageDealt = state.damageDealt;
  let eliminated = false;
  let damageApplied = 0;

  if (hitDetected) {
    damageApplied = spec.damage;
    nextHits += 1;
    nextDamageDealt += damageApplied;
    nextTargetHp -= damageApplied;

    if (nextTargetHp <= 0) {
      eliminated = true;
      nextEliminations += 1;
      nextAlive = Math.max(1, nextAlive - 1);
      nextTargetHp = ENEMY_MAX_HP;
    }
  }

  return {
    nextState: {
      ...state,
      weapons: updatedWeapons,
      shotsFired: state.shotsFired + 1,
      hits: nextHits,
      damageDealt: nextDamageDealt,
      eliminations: nextEliminations,
      aliveCount: nextAlive,
      currentTargetHp: nextTargetHp,
    },
    fired: true,
    hit: hitDetected,
    eliminated,
    damageApplied,
    weaponName: spec.name,
    emptyMag: false,
  };
}

/** Reload the active weapon from its reserve ammo pool. */
export function applyReload(state: PlayerState): {
  nextState: PlayerState;
  reloaded: boolean;
  bulletsLoaded: number;
} {
  const activeWeapon = state.weapons[state.activeWeaponIndex];
  if (!activeWeapon) return { nextState: state, reloaded: false, bulletsLoaded: 0 };

  const spec = WEAPON_SPECS[activeWeapon.id];
  const needed = spec.magSize - activeWeapon.ammoInMag;
  if (needed <= 0 || activeWeapon.reserveAmmo <= 0) {
    return { nextState: state, reloaded: false, bulletsLoaded: 0 };
  }

  const bulletsLoaded = Math.min(needed, activeWeapon.reserveAmmo);
  const updatedWeapons = state.weapons.map((w, idx) =>
    idx === state.activeWeaponIndex
      ? {
          ...w,
          ammoInMag: w.ammoInMag + bulletsLoaded,
          reserveAmmo: w.reserveAmmo - bulletsLoaded,
        }
      : w,
  );

  return {
    nextState: {
      ...state,
      weapons: updatedWeapons,
    },
    reloaded: true,
    bulletsLoaded,
  };
}

/** Equip or consume a collected loot item. */
export function applyLootPickup(
  state: PlayerState,
  item: LootItem,
): { nextState: PlayerState; message: string } {
  let nextWeapons: WeaponInstance[] = [...state.weapons];
  let nextActiveIdx = state.activeWeaponIndex;
  let nextArmor = state.armor;
  let nextMedkits = state.medkits;
  let message = `Picked up ${item.name}`;

  if (item.category === 'weapon' && item.weaponId) {
    const spec = WEAPON_SPECS[item.weaponId];
    const existingIdx = nextWeapons.findIndex((w) => w.id === item.weaponId);
    if (existingIdx >= 0) {
      nextWeapons[existingIdx] = {
        ...nextWeapons[existingIdx],
        reserveAmmo: nextWeapons[existingIdx].reserveAmmo + spec.magSize * 2,
      };
      nextActiveIdx = existingIdx;
      message = `Restocked ${spec.name} (+${spec.magSize * 2} ammo)`;
    } else {
      nextWeapons.push({
        id: item.weaponId,
        ammoInMag: spec.magSize,
        reserveAmmo: spec.initialReserve,
      });
      nextActiveIdx = nextWeapons.length - 1;
      message = `Equipped ${spec.name} (${spec.damage} DMG)`;
    }
  } else if (item.category === 'armor') {
    const gain = item.armorAmount ?? 60;
    nextArmor = Math.min(state.maxArmor, state.armor + gain);
    message = `Equipped ${item.name} (Armor ${nextArmor})`;
  } else if (item.category === 'medkit') {
    nextMedkits = state.medkits + 1;
    message = `Looted Medkit (${nextMedkits} in pack)`;
  } else if (item.category === 'ammo') {
    const bonus = item.ammoAmount ?? 40;
    nextWeapons = nextWeapons.map((w, idx) =>
      idx === state.activeWeaponIndex
        ? { ...w, reserveAmmo: w.reserveAmmo + bonus }
        : w,
    );
    message = `Ammo Crate (+${bonus} reserve)`;
  }

  return {
    nextState: {
      ...state,
      weapons: nextWeapons,
      activeWeaponIndex: nextActiveIdx,
      armor: nextArmor,
      medkits: nextMedkits,
      lootCollected: state.lootCollected + 1,
    },
    message,
  };
}

/** Use a Medkit to heal up to +50 HP. */
export function applyMedkitHeal(state: PlayerState): {
  nextState: PlayerState;
  healed: boolean;
  amount: number;
} {
  if (state.medkits <= 0 || state.hp >= state.maxHp) {
    return { nextState: state, healed: false, amount: 0 };
  }

  const nextHp = Math.min(state.maxHp, state.hp + 50);
  const amount = Math.round(nextHp - state.hp);
  return {
    nextState: {
      ...state,
      hp: nextHp,
      medkits: state.medkits - 1,
    },
    healed: true,
    amount,
  };
}

/** Throw a Smoke Grenade to deploy a tactical visual screen. */
export function applySmokeGrenade(state: PlayerState): {
  nextState: PlayerState;
  thrown: boolean;
  remaining: number;
} {
  if (state.smokeGrenades <= 0) {
    return { nextState: state, thrown: false, remaining: 0 };
  }
  const remaining = state.smokeGrenades - 1;
  return {
    nextState: {
      ...state,
      smokeGrenades: remaining,
    },
    thrown: true,
    remaining,
  };
}

/** Apply an Armor Plate from the backpack to restore +25 Shield/Armor. */
export function applyArmorPlate(state: PlayerState): {
  nextState: PlayerState;
  applied: boolean;
  amount: number;
} {
  if (state.armorPlates <= 0 || state.armor >= state.maxArmor) {
    return { nextState: state, applied: false, amount: 0 };
  }
  const nextArmor = Math.min(state.maxArmor, state.armor + 25);
  const amount = Math.round(nextArmor - state.armor);
  return {
    nextState: {
      ...state,
      armor: nextArmor,
      armorPlates: state.armorPlates - 1,
    },
    applied: true,
    amount,
  };
}

export interface BackpackSummary {
  ammo556: number;
  ammo9mm: number;
  ammo762: number;
  ammo300: number;
  medkits: number;
  smokeGrenades: number;
  armorPlates: number;
  usedWeight: number;
  maxWeight: number;
  capacityPercent: number;
}

/** Compute live backpack resource totals and capacity percentage (starts at 68% with default loadout). */
export function getBackpackSummary(state: PlayerState): BackpackSummary {
  let ammo556 = 0;
  let ammo9mm = 0;
  let ammo762 = 0;
  let ammo300 = 0;

  for (const weapon of state.weapons) {
    if (weapon.id === 'm416') ammo556 += weapon.reserveAmmo;
    else if (weapon.id === 'pistol') ammo9mm += weapon.reserveAmmo;
    else if (weapon.id === 'akm') ammo762 += weapon.reserveAmmo;
    else if (weapon.id === 'awm') ammo300 += weapon.reserveAmmo;
  }

  const usedWeight =
    ammo556 * 0.25 +
    ammo9mm * 0.15 +
    ammo762 * 0.3 +
    ammo300 * 0.5 +
    state.medkits * 14 +
    state.smokeGrenades * 8 +
    state.armorPlates * 5;

  const maxWeight = 100;
  const capacityPercent = Math.min(100, Math.max(0, Math.round((usedWeight / maxWeight) * 100)));

  return {
    ammo556,
    ammo9mm,
    ammo762,
    ammo300,
    medkits: state.medkits,
    smokeGrenades: state.smokeGrenades,
    armorPlates: state.armorPlates,
    usedWeight: Math.round(usedWeight * 10) / 10,
    maxWeight,
    capacityPercent,
  };
}

/**
 * Advance Blue Zone timer by `dtSec`.
 * Every 45 seconds, shrinks safe radius by 15 meters down to 0.
 */
export function advanceBlueZone(
  zone: BlueZoneState,
  dtSec: number,
): { nextZone: BlueZoneState; shrunk: boolean } {
  if (zone.radiusMeters <= 0) {
    return {
      nextZone: { ...zone, secondsUntilNextShrink: 0 },
      shrunk: false,
    };
  }

  let remaining = zone.secondsUntilNextShrink - dtSec;
  let radius = zone.radiusMeters;
  let phase = zone.phase;
  let shrunk = false;

  while (remaining <= 0 && radius > 0) {
    radius = Math.max(0, radius - zone.shrinkStepMeters);
    phase += 1;
    shrunk = true;
    remaining = radius > 0 ? remaining + zone.shrinkIntervalSec : 0;
  }

  return {
    nextZone: {
      ...zone,
      radiusMeters: radius,
      secondsUntilNextShrink: Math.max(0, remaining),
      phase,
    },
    shrunk,
  };
}

/**
 * Evaluate whether the player is outside the Blue Zone and compute HP drain (3 HP/sec).
 */
export function evaluateBlueZoneHazard(
  playerCoords: Coordinates,
  zone: BlueZoneState,
  currentHp: number,
  dtSec: number,
): {
  distanceFromCenter: number;
  isOutsideZone: boolean;
  nextHp: number;
  damageTaken: number;
} {
  const distanceFromCenter = haversineDistanceMeters(playerCoords, zone.center);
  const isOutsideZone = distanceFromCenter > zone.radiusMeters;

  if (!isOutsideZone || dtSec <= 0) {
    return {
      distanceFromCenter,
      isOutsideZone: false,
      nextHp: currentHp,
      damageTaken: 0,
    };
  }

  const damageTaken = BLUE_ZONE_DAMAGE_PER_SEC * dtSec;
  const nextHp = Math.max(0, currentHp - damageTaken);

  return {
    distanceFromCenter,
    isOutsideZone: true,
    nextHp,
    damageTaken,
  };
}

const ROOM_CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/** Generate a 4-character uppercase Room Code like X7K2. */
export function generateRoomCode(rng: () => number = Math.random): string {
  let code = '';
  for (let i = 0; i < 4; i++) {
    const idx = Math.floor(rng() * ROOM_CODE_CHARS.length);
    code += ROOM_CODE_CHARS[Math.min(ROOM_CODE_CHARS.length - 1, Math.max(0, idx))];
  }
  return code;
}

/** Sanitize and validate a 4-character Room Code matching firebase-blueprint.json pattern ^[A-Z0-9]{4}$. */
export function sanitizeRoomCode(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4);
}

/** Sanitize player callsign matching firebase-blueprint.json maxLength 24. */
export function sanitizePlayerName(raw: string): string {
  return raw.trim().replace(/\s+/g, ' ').slice(0, 24);
}

/**
 * Compute multiplayer damage with armor absorbing 40% of incoming damage first
 * (capped by remaining armor), and the rest deducted from HP.
 */
export function calculateArmorAbsorbedDamage(
  currentHp: number,
  currentArmor: number,
  weaponDamage: number,
): {
  nextHp: number;
  nextArmor: number;
  hpDamage: number;
  armorAbsorbed: number;
  eliminated: boolean;
} {
  const safeDamage = Math.max(0, weaponDamage);
  const safeArmor = Math.max(0, currentArmor);
  const safeHp = Math.max(0, currentHp);

  // Armor absorbs up to 40% of incoming weapon damage
  const desiredAbsorb = Math.round(safeDamage * 0.4);
  const armorAbsorbed = Math.min(safeArmor, desiredAbsorb);
  const hpDamage = Math.max(0, safeDamage - armorAbsorbed);

  const nextArmor = Math.max(0, Math.round(safeArmor - armorAbsorbed));
  const nextHp = Math.max(0, Math.round(safeHp - hpDamage));

  return {
    nextHp,
    nextArmor,
    hpDamage,
    armorAbsorbed,
    eliminated: safeHp > 0 && nextHp <= 0,
  };
}

export interface MultiplayerTargetMatch {
  player: {
    uid: string;
    name: string;
    lat: number;
    lng: number;
    hp: number;
    armor: number;
    isAlive: boolean;
  };
  distanceMeters: number;
  bearingDeg: number;
  angleDiffDeg: number;
}

/**
 * Find the closest alive opponent standing within ±15° of the shooter's current compass bearing
 * and within 50 meters (Haversine).
 */
export function findMultiplayerHitTarget<
  T extends {
    uid: string;
    name: string;
    lat: number;
    lng: number;
    hp: number;
    armor: number;
    isAlive: boolean;
  },
>(
  shooterUid: string,
  shooterCoords: Coordinates,
  shooterHeadingDeg: number,
  players: T[],
  maxAngleDiffDeg: number = 15,
  maxDistanceMeters: number = 50,
): (MultiplayerTargetMatch & { player: T }) | null {
  let best: (MultiplayerTargetMatch & { player: T }) | null = null;

  for (const candidate of players) {
    if (candidate.uid === shooterUid || !candidate.isAlive || candidate.hp <= 0) {
      continue;
    }

    const distanceMeters = haversineDistanceMeters(shooterCoords, {
      lat: candidate.lat,
      lng: candidate.lng,
    });
    if (distanceMeters > maxDistanceMeters) continue;

    // If opponent is literally on top of shooter (< 0.5m), treat as aligned
    let bearingDeg = shooterHeadingDeg;
    let angleDiffDeg = 0;
    if (distanceMeters >= 0.5) {
      const lat1 = (shooterCoords.lat * Math.PI) / 180;
      const lat2 = (candidate.lat * Math.PI) / 180;
      const dLng = ((candidate.lng - shooterCoords.lng) * Math.PI) / 180;
      const y = Math.sin(dLng) * Math.cos(lat2);
      const x =
        Math.cos(lat1) * Math.sin(lat2) -
        Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);
      bearingDeg = (((Math.atan2(y, x) * 180) / Math.PI) + 360) % 360;
      const rawDiff = ((bearingDeg - ((shooterHeadingDeg % 360) + 360) % 360) + 360) % 360;
      angleDiffDeg = rawDiff > 180 ? Math.abs(rawDiff - 360) : Math.abs(rawDiff);
    }

    if (angleDiffDeg > maxAngleDiffDeg) continue;

    if (
      !best ||
      angleDiffDeg < best.angleDiffDeg - 2 ||
      (Math.abs(angleDiffDeg - best.angleDiffDeg) <= 2 && distanceMeters < best.distanceMeters)
    ) {
      best = {
        player: candidate,
        distanceMeters,
        bearingDeg,
        angleDiffDeg,
      };
    }
  }

  return best;
}

