import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeWalkAndIdleBob,
  createWeaponPhysicsState,
  evaluateReloadAnimation,
  RELOAD_DURATION_SEC,
  startReloadSequence,
  startWeaponSwap,
  stepWeaponPhysics,
  triggerRecoilImpulse,
} from './weaponPhysics';

test('4-stage reload choreography hits tilt, mag-out, mag-in, and chamber stages with synced audio triggers', () => {
  const tiltPose = evaluateReloadAnimation(0.12);
  assert.equal(tiltPose.stage, 'tilt');
  assert.ok(tiltPose.gunRotZ > 0.25, 'Gun should angle sideways during Stage 1 Tilt');

  const magOutPose = evaluateReloadAnimation(0.35);
  assert.equal(magOutPose.stage, 'mag-out');
  assert.ok(magOutPose.magOffsetY < -0.15, 'Empty magazine should slide downward during Stage 2');

  const magInPose = evaluateReloadAnimation(0.66);
  assert.equal(magInPose.stage, 'mag-in');
  assert.ok(magInPose.magVisible, 'Fresh magazine should be visible while inserting');
  assert.ok(magInPose.gunPosY > -0.02, 'Mag snap should produce upward seating bump');

  const chamberPose = evaluateReloadAnimation(0.79);
  assert.equal(chamberPose.stage, 'chamber');
  assert.ok(chamberPose.boltPull > 0.5, 'Charging handle / slide should pull back in Stage 4');

  // Step through a full 2.0s reload sequence and confirm all 3 mechanical audio cues + finish event fire once
  const state = createWeaponPhysicsState();
  startReloadSequence(state, RELOAD_DURATION_SEC);
  let magReleaseCount = 0;
  let magInsertCount = 0;
  let boltRackCount = 0;
  let finishedCount = 0;

  const neutral = { tiltX: 0, tiltY: 0, swayVelX: 0, swayVelY: 0, moveIntensity: 0 };
  for (let i = 0; i < 60; i++) {
    const out = stepWeaponPhysics(state, neutral, false, 0.04);
    if (out.events.playMagRelease) magReleaseCount++;
    if (out.events.playMagInsert) magInsertCount++;
    if (out.events.playBoltRack) boltRackCount++;
    if (out.events.reloadFinished) finishedCount++;
  }

  assert.equal(magReleaseCount, 1);
  assert.equal(magInsertCount, 1);
  assert.equal(boltRackCount, 1);
  assert.equal(finishedCount, 1);
  assert.equal(state.reloading, false);
});

test('recoil kicks backward on Z, pitches upward on X, flashes muzzle, shakes HUD, and recovers smoothly', () => {
  const state = createWeaponPhysicsState();
  const neutral = { tiltX: 0, tiltY: 0, swayVelX: 0, swayVelY: 0, moveIntensity: 0 };

  triggerRecoilImpulse(state, 1.0, () => 0.5);
  const immediate = stepWeaponPhysics(state, neutral, false, 0.016);
  assert.ok(immediate.posZ > 0.03, 'Gun should kick backward along +Z on fire');
  assert.ok(immediate.rotX > 0.05, 'Barrel should pitch upward on fire');
  assert.ok(immediate.muzzleFlashAlpha > 0.5, 'Muzzle flash should be bright immediately on fire');
  assert.ok(immediate.slideOffset > 0.5, 'Bolt/slide should snap back on fire');
  assert.ok(Math.abs(immediate.hudShakeX) + Math.abs(immediate.hudShakeY) > 0.2, 'HUD micro-shake should trigger');

  // Settle over 0.6s
  let settled = immediate;
  for (let i = 0; i < 30; i++) {
    settled = stepWeaponPhysics(state, neutral, false, 0.02);
  }
  assert.ok(Math.abs(settled.posZ) < 0.01, 'Recoil Z should spring back cleanly');
  assert.ok(Math.abs(settled.rotX) < 0.015, 'Recoil pitch should settle cleanly');
  assert.equal(settled.muzzleFlashAlpha, 0);
  assert.equal(settled.hudShakeX, 0);
});

test('phone tilt/sway spring physics, figure-8 bobbing, ADS smoothing, and weapon swap nadir work cleanly', () => {
  const state = createWeaponPhysicsState();
  const turnInput = { tiltX: 0.8, tiltY: -0.5, swayVelX: 2.0, swayVelY: 0.4, moveIntensity: 0.9 };
  const turned = stepWeaponPhysics(state, turnInput, false, 0.03);
  assert.ok(turned.rotZ < 0, 'Tilting phone right should roll weapon');
  assert.ok(Math.abs(turned.hudParallaxX) > 1, 'Tilt/sway should apply subtle HUD parallax');

  const bobMoving = computeWalkAndIdleBob(1.1, 1.0, 0.5, 0);
  const bobAds = computeWalkAndIdleBob(1.1, 1.0, 0.5, 1);
  assert.ok(Math.abs(bobMoving.x) > Math.abs(bobAds.x), 'ADS should stabilize weapon bob');

  // Weapon swap lowers out of view and triggers swapModelNow at nadir
  startWeaponSwap(state);
  let swapped = false;
  for (let i = 0; i < 20; i++) {
    const out = stepWeaponPhysics(state, { tiltX: 0, tiltY: 0, swayVelX: 0, swayVelY: 0, moveIntensity: 0 }, false, 0.025);
    if (out.events.swapModelNow) swapped = true;
  }
  assert.equal(swapped, true);
  assert.equal(state.swapPhase, 'idle');
});
