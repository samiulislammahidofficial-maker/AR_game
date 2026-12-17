import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canJoinTeamSlot,
  canReviveTeammate,
  canStart2v2Match,
  check2v2WinningTeam,
  ENEMY_SHOT_PING_MS,
  findTeammate,
  generateMissing2v2Bots,
  getValidEnemyTargets,
  isEnemyPingVisible,
  KNOCKDOWN_BLEEDOUT_MS,
  pickAutoTeam,
  resolve2v2Damage,
} from './teamBattle';
import type { RemotePlayer } from '../types/game';
import { DEFAULT_SIM_COORDS, offsetCoordinates } from './geo';

function makePlayer(overrides: Partial<RemotePlayer> & { uid: string; team: RemotePlayer['team'] }): RemotePlayer {
  return {
    name: overrides.uid,
    isHost: false,
    isBot: false,
    ready: true,
    lat: DEFAULT_SIM_COORDS.lat,
    lng: DEFAULT_SIM_COORDS.lng,
    heading: 0,
    hp: 100,
    armor: 25,
    weapon: 'm416',
    isAlive: true,
    knockedDown: false,
    bleedOutEndsAt: 0,
    lastShotAt: 0,
    eliminations: 0,
    damageDealt: 0,
    ...overrides,
  };
}

test('2v2 team balancing, slot capacity, and bot filling', () => {
  const host = makePlayer({ uid: 'u1', team: 'alpha', isHost: true });
  assert.equal(pickAutoTeam([host]), 'bravo');
  assert.equal(canJoinTeamSlot([host], 'u2', 'alpha'), true);

  const twoAlpha = [host, makePlayer({ uid: 'u2', team: 'alpha' })];
  assert.equal(canJoinTeamSlot(twoAlpha, 'u3', 'alpha'), false);
  assert.equal(canJoinTeamSlot(twoAlpha, 'u3', 'bravo'), true);
  assert.equal(canStart2v2Match(twoAlpha, false), false);
  assert.equal(canStart2v2Match(twoAlpha, true), true);

  const bots = generateMissing2v2Bots([host], DEFAULT_SIM_COORDS);
  assert.equal(bots.length, 3);
  assert.equal(bots.filter((b) => b.team === 'alpha').length, 1);
  assert.equal(bots.filter((b) => b.team === 'bravo').length, 2);
});

test('friendly-fire protection excludes teammates in 2v2 mode', () => {
  const players = [
    makePlayer({ uid: 'a1', team: 'alpha' }),
    makePlayer({ uid: 'a2', team: 'alpha' }),
    makePlayer({ uid: 'b1', team: 'bravo' }),
    makePlayer({ uid: 'b2', team: 'bravo' }),
  ];

  const enemies = getValidEnemyTargets('a1', players, '2v2');
  assert.deepEqual(
    enemies.map((e) => e.uid),
    ['b1', 'b2'],
  );
  assert.equal(findTeammate(players, 'a1')?.uid, 'a2');
});

test('PUBG knockdown & team wipe mechanics work cleanly', () => {
  const a1 = makePlayer({ uid: 'a1', team: 'alpha', hp: 20, armor: 0 });
  const a2 = makePlayer({ uid: 'a2', team: 'alpha', hp: 100, armor: 0 });
  const b1 = makePlayer({ uid: 'b1', team: 'bravo', hp: 100, armor: 0 });
  const b2 = makePlayer({ uid: 'b2', team: 'bravo', hp: 100, armor: 0 });
  const roster = [a1, a2, b1, b2];

  // 1. a1 drops to 0 HP while a2 is standing -> KNOCKED DOWN (30s bleed-out), NOT eliminated
  const knock = resolve2v2Damage(a1, roster, 30, 10_000);
  assert.equal(knock.newlyKnockedDown, true);
  assert.equal(knock.nextKnockedDown, true);
  assert.equal(knock.nextIsAlive, true);
  assert.equal(knock.eliminated, false);
  assert.equal(knock.nextBleedOutEndsAt, 10_000 + KNOCKDOWN_BLEEDOUT_MS);
  assert.equal(check2v2WinningTeam([{ ...a1, hp: 0, knockedDown: true }, a2, b1, b2]), null);

  // 2. While a1 is knocked down, a2 also drops to 0 HP -> instant TEAM WIPE, Bravo wins!
  const rosterAfterKnock = [{ ...a1, hp: 0, knockedDown: true }, a2, b1, b2];
  const wipe = resolve2v2Damage(a2, rosterAfterKnock, 120, 12_000);
  assert.equal(wipe.eliminated, true);
  assert.equal(wipe.teamWiped, true);
  assert.equal(wipe.wipedTeammateUid, 'a1');

  const finalRoster = [
    { ...a1, hp: 0, knockedDown: false, isAlive: false },
    { ...a2, hp: 0, knockedDown: false, isAlive: false },
    b1,
    b2,
  ];
  assert.equal(check2v2WinningTeam(finalRoster), 'bravo');
});

test('revive range check (5m or simulator mode) and 3-second enemy shot ping visibility', () => {
  const nearCoords = offsetCoordinates(DEFAULT_SIM_COORDS, 3.5, 0);
  const farCoords = offsetCoordinates(DEFAULT_SIM_COORDS, 12, 0);

  const knockedMate = makePlayer({
    uid: 'a2',
    team: 'alpha',
    hp: 0,
    knockedDown: true,
    lat: nearCoords.lat,
    lng: nearCoords.lng,
  });

  assert.equal(canReviveTeammate(DEFAULT_SIM_COORDS, true, false, knockedMate, false).canRevive, true);

  const farMate = { ...knockedMate, lat: farCoords.lat, lng: farCoords.lng };
  assert.equal(canReviveTeammate(DEFAULT_SIM_COORDS, true, false, farMate, false).canRevive, false);
  assert.equal(canReviveTeammate(DEFAULT_SIM_COORDS, true, false, farMate, true).canRevive, true);

  // Enemy shot ping visible only within 3 seconds
  assert.equal(isEnemyPingVisible(50_000, 51_500), true);
  assert.equal(isEnemyPingVisible(50_000, 50_000 + ENEMY_SHOT_PING_MS), true);
  assert.equal(isEnemyPingVisible(50_000, 50_000 + ENEMY_SHOT_PING_MS + 1), false);
  assert.equal(isEnemyPingVisible(0, 50_000), false);
});
