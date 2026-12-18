import test from 'node:test';
import assert from 'node:assert/strict';
import {
  COMBAT_LIVE_FLASH_MS,
  createMatchStartTimestamp,
  evaluatePrepPhase,
  PREP_PHASE_DURATION_MS,
} from './prepPhase';

test('prep phase starts at 20s with weapons locked, blue zone paused, and loot allowed', () => {
  const startNow = 1_700_000_000_000;
  const targetTs = createMatchStartTimestamp(startNow);
  assert.equal(targetTs, startNow + PREP_PHASE_DURATION_MS);

  const initial = evaluatePrepPhase(targetTs, startNow);
  assert.equal(initial.isPrepPhase, true);
  assert.equal(initial.isCombatLiveFlash, false);
  assert.equal(initial.remainingSeconds, 20);
  assert.equal(initial.progressRatio, 1);
  assert.equal(initial.beepSecond, null);
  assert.equal(initial.weaponsLocked, true);
  assert.equal(initial.blueZonePaused, true);
  assert.equal(initial.lootAllowed, true);

  const halfway = evaluatePrepPhase(targetTs, startNow + 10_000);
  assert.equal(halfway.isPrepPhase, true);
  assert.equal(halfway.remainingSeconds, 10);
  assert.ok(Math.abs(halfway.progressRatio - 0.5) < 0.001);
  assert.equal(halfway.beepSecond, null);
});

test('final 5 seconds emit countdown beep cues 5..1 and never at 6 or 0', () => {
  const startNow = 1_700_000_000_000;
  const targetTs = createMatchStartTimestamp(startNow, 20_000);

  assert.equal(evaluatePrepPhase(targetTs, startNow + 14_500).beepSecond, null); // 6s left
  assert.equal(evaluatePrepPhase(targetTs, startNow + 15_001).beepSecond, 5);
  assert.equal(evaluatePrepPhase(targetTs, startNow + 16_200).beepSecond, 4);
  assert.equal(evaluatePrepPhase(targetTs, startNow + 17_200).beepSecond, 3);
  assert.equal(evaluatePrepPhase(targetTs, startNow + 18_200).beepSecond, 2);
  assert.equal(evaluatePrepPhase(targetTs, startNow + 19_200).beepSecond, 1);
  assert.equal(evaluatePrepPhase(targetTs, targetTs).beepSecond, null);
});

test('timer reaching 0 unlocks weapons, resumes blue zone, and shows 1.5s Combat Live flash', () => {
  const startNow = 1_700_000_000_000;
  const targetTs = createMatchStartTimestamp(startNow, 20_000);

  const atZero = evaluatePrepPhase(targetTs, targetTs);
  assert.equal(atZero.isPrepPhase, false);
  assert.equal(atZero.isCombatLiveFlash, true);
  assert.equal(atZero.remainingSeconds, 0);
  assert.equal(atZero.progressRatio, 0);
  assert.equal(atZero.weaponsLocked, false);
  assert.equal(atZero.blueZonePaused, false);

  const midFlash = evaluatePrepPhase(targetTs, targetTs + 900);
  assert.equal(midFlash.isCombatLiveFlash, true);

  const afterFlash = evaluatePrepPhase(targetTs, targetTs + COMBAT_LIVE_FLASH_MS);
  assert.equal(afterFlash.isCombatLiveFlash, false);
  assert.equal(afterFlash.isPrepPhase, false);
  assert.equal(afterFlash.weaponsLocked, false);
});

test('null or zero matchStartTimestamp evaluates cleanly to live combat', () => {
  const live = evaluatePrepPhase(0, Date.now());
  assert.equal(live.isPrepPhase, false);
  assert.equal(live.isCombatLiveFlash, false);
  assert.equal(live.weaponsLocked, false);
  assert.equal(live.blueZonePaused, false);
});
