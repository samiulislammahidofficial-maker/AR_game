import type { Coordinates, RemotePlayer, TeamId } from '../types/game';
import { calculateArmorAbsorbedDamage } from './combat';
import { haversineDistanceMeters, offsetCoordinates } from './geo';

export const TEAM_MAX_PLAYERS = 2;
export const KNOCKDOWN_BLEEDOUT_MS = 30_000;
export const REVIVE_CHANNEL_MS = 3_000;
export const REVIVE_RANGE_METERS = 5;
export const REVIVED_HP = 50;
export const ENEMY_SHOT_PING_MS = 3_000;

export interface TeamCounts {
  alphaTotal: number;
  bravoTotal: number;
  alphaAlive: number;
  bravoAlive: number;
  alphaStanding: number;
  bravoStanding: number;
}

/** Pick the team with fewer players (up to 2 per team) for a newly joining player. */
export function pickAutoTeam(players: RemotePlayer[]): TeamId {
  const alphaCount = players.filter((p) => p.team === 'alpha').length;
  const bravoCount = players.filter((p) => p.team === 'bravo').length;
  if (alphaCount <= bravoCount && alphaCount < TEAM_MAX_PLAYERS) return 'alpha';
  if (bravoCount < TEAM_MAX_PLAYERS) return 'bravo';
  if (alphaCount < TEAM_MAX_PLAYERS) return 'alpha';
  return 'none';
}

/** Validate whether a player can switch to a target team slot (max 2 players per team). */
export function canJoinTeamSlot(
  players: RemotePlayer[],
  uid: string,
  targetTeam: 'alpha' | 'bravo',
): boolean {
  const occupied = players.filter((p) => p.team === targetTeam && p.uid !== uid).length;
  return occupied < TEAM_MAX_PLAYERS;
}

/** Count alive & standing players on Team Alpha and Team Bravo. */
export function getTeamCounts(players: RemotePlayer[]): TeamCounts {
  let alphaTotal = 0;
  let bravoTotal = 0;
  let alphaAlive = 0;
  let bravoAlive = 0;
  let alphaStanding = 0;
  let bravoStanding = 0;

  for (const p of players) {
    if (p.team === 'alpha') {
      alphaTotal++;
      if (p.isAlive) {
        alphaAlive++;
        if (!p.knockedDown && p.hp > 0) alphaStanding++;
      }
    } else if (p.team === 'bravo') {
      bravoTotal++;
      if (p.isAlive) {
        bravoAlive++;
        if (!p.knockedDown && p.hp > 0) bravoStanding++;
      }
    }
  }

  return {
    alphaTotal,
    bravoTotal,
    alphaAlive,
    bravoAlive,
    alphaStanding,
    bravoStanding,
  };
}

/** Check if a player's team has at least one OTHER standing (non-knocked, alive) teammate. */
export function hasStandingTeammate(players: RemotePlayer[], targetUid: string): boolean {
  const target = players.find((p) => p.uid === targetUid);
  if (!target || target.team === 'none') return false;
  return players.some(
    (p) =>
      p.uid !== targetUid &&
      p.team === target.team &&
      p.isAlive &&
      !p.knockedDown &&
      p.hp > 0,
  );
}

/** Return the player's partner on the same team (in 2v2). */
export function findTeammate(
  players: RemotePlayer[],
  selfUid: string | null,
): RemotePlayer | null {
  if (!selfUid) return null;
  const self = players.find((p) => p.uid === selfUid);
  if (!self || self.team === 'none') return null;
  return players.find((p) => p.uid !== selfUid && p.team === self.team) ?? null;
}

/**
 * Filter opponents for hit registration:
 * - In 2v2 mode, NEVER return a teammate (strict friendly-fire protection).
 * - Only returns alive players on the opposing team (can shoot standing or knocked enemies to finish them).
 */
export function getValidEnemyTargets(
  shooterUid: string,
  players: RemotePlayer[],
  mode: 'ffa' | '2v2',
): RemotePlayer[] {
  const shooter = players.find((p) => p.uid === shooterUid);
  const shooterTeam: TeamId = shooter?.team ?? 'none';

  return players.filter((p) => {
    if (p.uid === shooterUid) return false;
    if (!p.isAlive) return false;
    if (mode === '2v2' && shooterTeam !== 'none' && p.team === shooterTeam) {
      return false; // No friendly fire!
    }
    return true;
  });
}

/**
 * Check if the shooter is currently aiming directly at their own teammate (within ±15° & 50m).
 * Used to display a clear "FRIENDLY — HOLD FIRE" warning instead of registering damage.
 */
export function isAimingAtTeammate(
  shooterUid: string,
  shooterCoords: Coordinates,
  shooterHeadingDeg: number,
  players: RemotePlayer[],
  maxAngleDiffDeg: number = 15,
  maxDistanceMeters: number = 50,
): RemotePlayer | null {
  const mate = findTeammate(players, shooterUid);
  if (!mate || !mate.isAlive) return null;

  const dist = haversineDistanceMeters(shooterCoords, { lat: mate.lat, lng: mate.lng });
  if (dist > maxDistanceMeters) return null;
  if (dist < 0.5) return mate;

  const lat1 = (shooterCoords.lat * Math.PI) / 180;
  const lat2 = (mate.lat * Math.PI) / 180;
  const dLng = ((mate.lng - shooterCoords.lng) * Math.PI) / 180;
  const y = Math.sin(dLng) * Math.cos(lat2);
  const x =
    Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);
  const bearingDeg = (((Math.atan2(y, x) * 180) / Math.PI) + 360) % 360;
  const rawDiff = ((bearingDeg - ((shooterHeadingDeg % 360) + 360) % 360) + 360) % 360;
  const angleDiffDeg = rawDiff > 180 ? Math.abs(rawDiff - 360) : Math.abs(rawDiff);

  return angleDiffDeg <= maxAngleDiffDeg ? mate : null;
}

export interface TeamDamageOutcome {
  nextHp: number;
  nextArmor: number;
  hpDamage: number;
  armorAbsorbed: number;
  nextIsAlive: boolean;
  nextKnockedDown: boolean;
  nextBleedOutEndsAt: number;
  newlyKnockedDown: boolean;
  eliminated: boolean;
  teamWiped: boolean;
  wipedTeammateUid: string | null;
}

/**
 * Apply weapon damage in 2v2 PUBG style:
 * - If a standing target drops to 0 HP AND has a standing teammate -> enters KNOCKED DOWN (30s bleed-out) instead of instant elimination.
 * - If target is ALREADY knocked down and takes another hit, OR has no standing teammate -> eliminated!
 * - If this knockdown/elimination leaves NO standing teammates on that team, any already-knocked partner is also wiped out!
 */
export function resolve2v2Damage(
  target: RemotePlayer,
  allPlayers: RemotePlayer[],
  weaponDamage: number,
  nowMs: number = Date.now(),
): TeamDamageOutcome {
  // Finishing off an already-knocked player
  if (target.knockedDown) {
    return {
      nextHp: 0,
      nextArmor: target.armor,
      hpDamage: Math.max(1, Math.round(weaponDamage)),
      armorAbsorbed: 0,
      nextIsAlive: false,
      nextKnockedDown: false,
      nextBleedOutEndsAt: 0,
      newlyKnockedDown: false,
      eliminated: true,
      teamWiped: !hasStandingTeammate(allPlayers, target.uid),
      wipedTeammateUid: null,
    };
  }

  const dmg = calculateArmorAbsorbedDamage(target.hp, target.armor, weaponDamage);

  if (dmg.nextHp > 0) {
    return {
      nextHp: dmg.nextHp,
      nextArmor: dmg.nextArmor,
      hpDamage: dmg.hpDamage,
      armorAbsorbed: dmg.armorAbsorbed,
      nextIsAlive: true,
      nextKnockedDown: false,
      nextBleedOutEndsAt: 0,
      newlyKnockedDown: false,
      eliminated: false,
      teamWiped: false,
      wipedTeammateUid: null,
    };
  }

  // Target HP hit 0! Check if they have a standing teammate on their team.
  const partnerAliveAndStanding = hasStandingTeammate(allPlayers, target.uid);

  if (partnerAliveAndStanding) {
    return {
      nextHp: 0,
      nextArmor: dmg.nextArmor,
      hpDamage: dmg.hpDamage,
      armorAbsorbed: dmg.armorAbsorbed,
      nextIsAlive: true,
      nextKnockedDown: true,
      nextBleedOutEndsAt: nowMs + KNOCKDOWN_BLEEDOUT_MS,
      newlyKnockedDown: true,
      eliminated: false,
      teamWiped: false,
      wipedTeammateUid: null,
    };
  }

  // No standing teammate left -> instant team wipe! Check if partner was waiting knocked down so we wipe them too.
  const knockedPartner = allPlayers.find(
    (p) => p.uid !== target.uid && p.team === target.team && p.isAlive && p.knockedDown,
  );

  return {
    nextHp: 0,
    nextArmor: dmg.nextArmor,
    hpDamage: dmg.hpDamage,
    armorAbsorbed: dmg.armorAbsorbed,
    nextIsAlive: false,
    nextKnockedDown: false,
    nextBleedOutEndsAt: 0,
    newlyKnockedDown: false,
    eliminated: true,
    teamWiped: true,
    wipedTeammateUid: knockedPartner?.uid ?? null,
  };
}

/** Check whether a player can revive their knocked-down teammate right now. */
export function canReviveTeammate(
  reviverCoords: Coordinates,
  reviverIsAlive: boolean,
  reviverKnockedDown: boolean,
  teammate: RemotePlayer | null,
  simulatorMode: boolean,
): { canRevive: boolean; distanceMeters: number } {
  if (!reviverIsAlive || reviverKnockedDown || !teammate || !teammate.isAlive || !teammate.knockedDown) {
    return { canRevive: false, distanceMeters: Infinity };
  }
  const distanceMeters = haversineDistanceMeters(reviverCoords, {
    lat: teammate.lat,
    lng: teammate.lng,
  });
  return {
    canRevive: distanceMeters <= REVIVE_RANGE_METERS || simulatorMode,
    distanceMeters,
  };
}

/** Determine whether an enemy marker should be revealed on the mini-map (brief 3s ping after firing). */
export function isEnemyPingVisible(lastShotAt: number, nowMs: number): boolean {
  if (!lastShotAt || lastShotAt <= 0) return false;
  const elapsed = nowMs - lastShotAt;
  return elapsed >= 0 && elapsed <= ENEMY_SHOT_PING_MS;
}

/**
 * Evaluate 2v2 victory condition:
 * Returns `'alpha'` if Team Bravo has 0 standing/alive members left (and Alpha has >= 1),
 * `'bravo'` if Team Alpha has 0 standing/alive members left (and Bravo has >= 1), or `null` while both teams have active fighters.
 */
export function check2v2WinningTeam(players: RemotePlayer[]): 'alpha' | 'bravo' | null {
  const counts = getTeamCounts(players);
  if (counts.alphaTotal === 0 || counts.bravoTotal === 0) return null;

  // A team is wiped once it has 0 standing players (any remaining knocked-down player cannot self-revive)
  if (counts.bravoStanding === 0 && counts.alphaStanding > 0) return 'alpha';
  if (counts.alphaStanding === 0 && counts.bravoStanding > 0) return 'bravo';
  if (counts.bravoAlive === 0 && counts.alphaAlive > 0) return 'alpha';
  if (counts.alphaAlive === 0 && counts.bravoAlive > 0) return 'bravo';
  return null;
}

/** Check if the 2v2 Host is allowed to start (at least 2 total players across both teams, or fillWithBots enabled). */
export function canStart2v2Match(players: RemotePlayer[], fillWithBots: boolean): boolean {
  if (fillWithBots) return players.length >= 1;
  const counts = getTeamCounts(players);
  return players.length >= 2 && counts.alphaTotal >= 1 && counts.bravoTotal >= 1;
}

/**
 * Build bot player entries to fill any open slots in Team Alpha (up to 2) and Team Bravo (up to 2).
 * Places teammate nearby (~9m) and enemies across the arena (~18-28m ahead) so testing feels natural immediately.
 */
export function generateMissing2v2Bots(
  existingPlayers: RemotePlayer[],
  origin: Coordinates,
): RemotePlayer[] {
  const bots: RemotePlayer[] = [];
  const alphaExisting = existingPlayers.filter((p) => p.team === 'alpha');
  const bravoExisting = existingPlayers.filter((p) => p.team === 'bravo');

  const alphaNames = ['Alpha-Bot 1', 'Alpha-Bot 2'];
  const bravoNames = ['Bravo-Bot 1', 'Bravo-Bot 2'];

  let alphaIdx = alphaExisting.length;
  while (alphaIdx < TEAM_MAX_PLAYERS) {
    const num = alphaIdx + 1;
    const pos = offsetCoordinates(origin, 9 + alphaIdx * 3, 25 + alphaIdx * 30);
    bots.push({
      uid: `bot-alpha-${num}`,
      name: alphaNames[alphaIdx] ?? `Alpha-Bot ${num}`,
      isHost: false,
      isBot: true,
      team: 'alpha',
      ready: true,
      lat: pos.lat,
      lng: pos.lng,
      heading: 15,
      hp: 100,
      armor: 25,
      weapon: 'm416',
      isAlive: true,
      knockedDown: false,
      bleedOutEndsAt: 0,
      lastShotAt: 0,
      eliminations: 0,
      damageDealt: 0,
    });
    alphaIdx++;
  }

  let bravoIdx = bravoExisting.length;
  while (bravoIdx < TEAM_MAX_PLAYERS) {
    const num = bravoIdx + 1;
    // Place Bravo bots in front-ish bearings (352° and 35°) so player spots enemies quickly in simulator
    const bearing = bravoIdx === 0 ? 352 : 35;
    const dist = bravoIdx === 0 ? 20 : 27;
    const pos = offsetCoordinates(origin, dist, bearing);
    bots.push({
      uid: `bot-bravo-${num}`,
      name: bravoNames[bravoIdx] ?? `Bravo-Bot ${num}`,
      isHost: false,
      isBot: true,
      team: 'bravo',
      ready: true,
      lat: pos.lat,
      lng: pos.lng,
      heading: (bearing + 180) % 360,
      hp: 100,
      armor: 25,
      weapon: bravoIdx === 0 ? 'm416' : 'akm',
      isAlive: true,
      knockedDown: false,
      bleedOutEndsAt: 0,
      lastShotAt: 0,
      eliminations: 0,
      damageDealt: 0,
    });
    bravoIdx++;
  }

  return bots;
}
