export type WeaponId = 'pistol' | 'akm' | 'm416' | 'awm';

export type LootCategory = 'weapon' | 'armor' | 'medkit' | 'ammo';

export type LootRarity = 'common' | 'rare' | 'epic' | 'legendary';

export interface Coordinates {
  lat: number;
  lng: number;
}

export interface WeaponSpec {
  id: WeaponId;
  name: string;
  role: string;
  damage: number;
  magSize: number;
  initialReserve: number;
  fireRateMs: number;
  reloadMs: number;
  rarity: LootRarity;
}

export interface WeaponInstance {
  id: WeaponId;
  ammoInMag: number;
  reserveAmmo: number;
}

export interface LootItem {
  id: string;
  name: string;
  category: LootCategory;
  rarity: LootRarity;
  weaponId?: WeaponId;
  armorAmount?: number;
  ammoAmount?: number;
  coords: Coordinates;
  collected: boolean;
}

export interface ProjectedLoot {
  item: LootItem;
  distanceMeters: number;
  bearingDeg: number;
  deltaAngleDeg: number;
  /** Horizontal screen coordinate from 0 to 100 (%) */
  screenXPercent: number;
  /** Vertical screen offset in percent around horizon (50%) */
  screenYPercent: number;
  /** Scale factor growing larger as the player gets closer */
  scale: number;
  visibleInFov: boolean;
  canPickUp: boolean;
}

export interface BlueZoneState {
  center: Coordinates;
  radiusMeters: number;
  initialRadiusMeters: number;
  shrinkStepMeters: number;
  shrinkIntervalSec: number;
  secondsUntilNextShrink: number;
  phase: number;
}

export interface DetectionBox {
  bbox: [number, number, number, number]; // [x, y, width, height] in source frame coords
  class: string;
  score: number;
}

export interface SimulatedTarget {
  id: string;
  name: string;
  bearingDeg: number;
  distanceMeters: number;
  hp: number;
  maxHp: number;
  driftDir: number;
  eliminated: boolean;
}

export interface KillFeedEntry {
  id: string;
  text: string;
  kind: 'hit' | 'elimination' | 'loot' | 'zone' | 'system';
  timestamp: number;
}

export interface MatchStats {
  outcome: 'victory' | 'defeat';
  eliminations: number;
  hits: number;
  shotsFired: number;
  damageDealt: number;
  lootCollected: number;
  survivalSeconds: number;
  causeOfEnd: string;
}

export interface PersonalBest {
  bestEliminations: number;
  bestDamage: number;
  matchesPlayed: number;
  victories: number;
}

export interface PlayerState {
  hp: number;
  maxHp: number;
  armor: number;
  maxArmor: number;
  medkits: number;
  weapons: WeaponInstance[];
  activeWeaponIndex: number;
  aliveCount: number;
  currentTargetHp: number;
  eliminations: number;
  hits: number;
  shotsFired: number;
  damageDealt: number;
  lootCollected: number;
}

export type GamePhase = 'title' | 'lobby' | 'playing' | 'paused' | 'gameover';

export type RoomStatus = 'lobby' | 'playing' | 'finished';

export interface MultiplayerRoom {
  code: string;
  hostId: string;
  status: RoomStatus;
  zoneCenterLat: number;
  zoneCenterLng: number;
  zoneRadius: number;
  zonePhase: number;
  secondsUntilNextShrink: number;
  winnerId: string;
  winnerName: string;
  playerCount: number;
}

export interface RemotePlayer {
  uid: string;
  name: string;
  isHost: boolean;
  lat: number;
  lng: number;
  heading: number;
  hp: number;
  armor: number;
  weapon: WeaponId;
  isAlive: boolean;
  eliminations: number;
}

export type AiModelStatus = 'idle' | 'loading' | 'ready' | 'error';
export type CameraStatus = 'idle' | 'requesting' | 'active' | 'denied' | 'unavailable';
export type GpsStatus = 'idle' | 'watching' | 'simulated' | 'error';
