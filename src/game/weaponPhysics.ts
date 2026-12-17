export type ReloadStage = 'none' | 'tilt' | 'mag-out' | 'mag-in' | 'chamber';

export interface MotionInput {
  /** Normalized horizontal tilt/aim offset (-1 to 1) from phone gamma or desktop mouse X */
  tiltX: number;
  /** Normalized vertical tilt/aim offset (-1 to 1) from phone beta or desktop mouse Y */
  tiltY: number;
  /** Instantaneous angular turn rate X (rad/s or normalized impulse) */
  swayVelX: number;
  /** Instantaneous angular turn rate Y */
  swayVelY: number;
  /** Continuous movement intensity (0 = standing still, 0.5 = walking, 1 = running) */
  moveIntensity: number;
}

export interface WeaponPhysicsState {
  // Spring-damper sway offsets
  swayX: number;
  swayY: number;
  swayVelX: number;
  swayVelY: number;

  // Smoothed tilt/roll angles
  tiltRoll: number;
  tiltPitch: number;

  // Walk bob phase & smoothed intensity
  bobPhase: number;
  bobIntensity: number;
  idleTime: number;

  // ADS (Aim Down Sights) 0..1
  adsProgress: number;

  // Recoil spring state
  recoilZ: number;
  recoilZVel: number;
  recoilPitch: number;
  recoilPitchVel: number;
  recoilRoll: number;
  slideKick: number;
  muzzleFlashTimer: number;
  hudShakeTimer: number;
  hudShakeSeed: number;

  // Weapon swap transition (-1..1 dip curve)
  swapPhase: 'idle' | 'lowering' | 'raising';
  swapProgress: number;

  // 4-stage reload timer (0..1 over ~2.0s)
  reloading: boolean;
  reloadProgress: number;
  reloadDurationSec: number;
  lastReloadStage: ReloadStage;
}

export interface ReloadPose {
  stage: ReloadStage;
  gunPosX: number;
  gunPosY: number;
  gunPosZ: number;
  gunRotX: number;
  gunRotY: number;
  gunRotZ: number;
  magOffsetX: number;
  magOffsetY: number;
  magOffsetZ: number;
  magRotX: number;
  magVisible: boolean;
  boltPull: number;
  leftHandOffsetY: number;
  leftHandOffsetZ: number;
}

export interface WeaponPhysicsOutput {
  posX: number;
  posY: number;
  posZ: number;
  rotX: number;
  rotY: number;
  rotZ: number;
  slideOffset: number;
  magOffsetX: number;
  magOffsetY: number;
  magOffsetZ: number;
  magRotX: number;
  magVisible: boolean;
  leftHandOffsetY: number;
  leftHandOffsetZ: number;
  muzzleFlashAlpha: number;
  hudParallaxX: number;
  hudParallaxY: number;
  hudShakeX: number;
  hudShakeY: number;
  adsProgress: number;
  reloadStage: ReloadStage;
  /** Events emitted on the exact frame a stage boundary or swap nadir is crossed */
  events: {
    swapModelNow: boolean;
    playMagRelease: boolean;
    playMagInsert: boolean;
    playBoltRack: boolean;
    reloadFinished: boolean;
  };
}

export const RELOAD_DURATION_SEC = 2.0;

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / Math.max(1e-5, edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function damp(current: number, target: number, lambda: number, dt: number): number {
  return current + (target - current) * (1 - Math.exp(-lambda * dt));
}

export function createWeaponPhysicsState(): WeaponPhysicsState {
  return {
    swayX: 0,
    swayY: 0,
    swayVelX: 0,
    swayVelY: 0,
    tiltRoll: 0,
    tiltPitch: 0,
    bobPhase: 0,
    bobIntensity: 0,
    idleTime: 0,
    adsProgress: 0,
    recoilZ: 0,
    recoilZVel: 0,
    recoilPitch: 0,
    recoilPitchVel: 0,
    recoilRoll: 0,
    slideKick: 0,
    muzzleFlashTimer: 0,
    hudShakeTimer: 0,
    hudShakeSeed: 1,
    swapPhase: 'idle',
    swapProgress: 0,
    reloading: false,
    reloadProgress: 0,
    reloadDurationSec: RELOAD_DURATION_SEC,
    lastReloadStage: 'none',
  };
}

/** Apply an immediate recoil kick, slide/bolt blowback, muzzle flash, and 50ms HUD shake. */
export function triggerRecoilImpulse(
  state: WeaponPhysicsState,
  strength: number = 1,
  rng: () => number = Math.random,
): void {
  const s = clamp(strength, 0.5, 2.2);
  state.recoilZ = clamp(state.recoilZ + 0.055 * s, 0, 0.14);
  state.recoilZVel = 0.35 * s;
  state.recoilPitch = clamp(state.recoilPitch + 0.085 * s, 0, 0.24);
  state.recoilPitchVel = 0.65 * s;
  state.recoilRoll = (rng() - 0.5) * 0.065 * s;
  state.slideKick = 1.0;
  state.muzzleFlashTimer = 0.065;
  state.hudShakeTimer = 0.055; // ~50ms crisp micro-shake
  state.hudShakeSeed = rng() * 100 + 1;
}

/** Trigger the 4-stage ~2.0s visible on-screen reload animation. */
export function startReloadSequence(
  state: WeaponPhysicsState,
  durationSec: number = RELOAD_DURATION_SEC,
): void {
  state.reloading = true;
  state.reloadProgress = 0;
  state.reloadDurationSec = Math.max(0.8, durationSec);
  state.lastReloadStage = 'tilt';
}

/** Begin smooth weapon swap (lower current gun, switch model at nadir, raise new gun). */
export function startWeaponSwap(state: WeaponPhysicsState): void {
  state.reloading = false;
  state.reloadProgress = 0;
  state.lastReloadStage = 'none';
  state.swapPhase = 'lowering';
  state.swapProgress = 0;
}

/**
 * Evaluate the 4-stage reload choreography for normalized progress `p` in [0, 1]:
 *   Stage 1 (0.00 - 0.20): Tilt gun sideways toward camera so magwell is clearly visible.
 *   Stage 2 (0.20 - 0.44): Slide empty 3D magazine downward out of gun.
 *   Stage 3 (0.44 - 0.70): Insert fresh 3D magazine upward with tactile snap bump.
 *   Stage 4 (0.70 - 1.00): Pull & release charging handle / pistol slide, rotate back to ready.
 */
export function evaluateReloadAnimation(progress: number): ReloadPose {
  const p = clamp(progress, 0, 1);

  let stage: ReloadStage = 'none';
  if (p <= 0 || p >= 1) {
    return {
      stage: 'none',
      gunPosX: 0,
      gunPosY: 0,
      gunPosZ: 0,
      gunRotX: 0,
      gunRotY: 0,
      gunRotZ: 0,
      magOffsetX: 0,
      magOffsetY: 0,
      magOffsetZ: 0,
      magRotX: 0,
      magVisible: true,
      boltPull: 0,
      leftHandOffsetY: 0,
      leftHandOffsetZ: 0,
    };
  }

  if (p < 0.2) stage = 'tilt';
  else if (p < 0.44) stage = 'mag-out';
  else if (p < 0.7) stage = 'mag-in';
  else stage = 'chamber';

  // Overall tilt envelope: smoothly rises in stage 1, holds during mag swap, smoothly returns in stage 4
  const tiltIn = smoothstep(0.0, 0.2, p);
  const tiltOut = 1 - smoothstep(0.84, 1.0, p);
  const tiltEnvelope = tiltIn * tiltOut;

  let gunPosX = -0.055 * tiltEnvelope;
  let gunPosY = -0.015 * tiltEnvelope;
  let gunPosZ = 0.045 * tiltEnvelope;
  let gunRotX = 0.18 * tiltEnvelope;
  let gunRotY = 0.36 * tiltEnvelope;
  let gunRotZ = 0.52 * tiltEnvelope; // Angle sideways so magwell faces camera clearly

  let magOffsetX = 0;
  let magOffsetY = 0;
  let magOffsetZ = 0;
  let magRotX = 0;
  let magVisible = true;
  let boltPull = 0;
  let leftHandOffsetY = 0;
  let leftHandOffsetZ = 0;

  if (p >= 0.2 && p < 0.44) {
    // Stage 2: Mag slides downward out of magwell
    const t = smoothstep(0.2, 0.41, p);
    magOffsetY = -0.26 * t;
    magOffsetZ = 0.03 * t;
    magRotX = 0.22 * t;
    leftHandOffsetY = -0.22 * t;
    leftHandOffsetZ = 0.03 * t;
    if (p > 0.41) {
      magVisible = false;
    }
  } else if (p >= 0.44 && p < 0.7) {
    // Stage 3: Fresh magazine rises upward and snaps into place with an upward bump
    if (p < 0.48) {
      magVisible = false;
      leftHandOffsetY = -0.24;
    } else {
      const insertT = smoothstep(0.48, 0.65, p);
      magOffsetY = -0.26 * (1 - insertT);
      magOffsetZ = 0.025 * (1 - insertT);
      magRotX = 0.16 * (1 - insertT);
      leftHandOffsetY = -0.22 * (1 - insertT);

      // Tactile upward snap bump when magazine locks in (0.63 -> 0.70)
      if (p >= 0.63) {
        const bumpPhase = (p - 0.63) / 0.07;
        const bump = Math.sin(bumpPhase * Math.PI);
        gunPosY += 0.022 * bump;
        gunRotX += 0.055 * bump;
      }
    }
  } else if (p >= 0.7) {
    // Stage 4: Chamber & Ready — pull charging handle / slide back then snap forward
    const pullT = smoothstep(0.71, 0.81, p);
    const releaseT = smoothstep(0.81, 0.87, p);
    boltPull = clamp(pullT * (1 - releaseT), 0, 1);

    // Subtle mechanical tug backward on gun & left hand while racking
    gunPosZ += 0.028 * boltPull;
    gunRotZ -= 0.12 * boltPull;
    leftHandOffsetZ = 0.08 * boltPull;
    leftHandOffsetY = 0.03 * boltPull;
  }

  return {
    stage,
    gunPosX,
    gunPosY,
    gunPosZ,
    gunRotX,
    gunRotY,
    gunRotZ,
    magOffsetX,
    magOffsetY,
    magOffsetZ,
    magRotX,
    magVisible,
    boltPull,
    leftHandOffsetY,
    leftHandOffsetZ,
  };
}

/** Compute natural figure-8 walking/running bob plus subtle breathing sway when idle. */
export function computeWalkAndIdleBob(
  bobPhase: number,
  bobIntensity: number,
  idleTime: number,
  adsFactor: number,
): { x: number; y: number; roll: number } {
  const adsDamp = 1 - adsFactor * 0.78;
  const clampedMove = clamp(bobIntensity, 0, 1);

  // Subtle idle breathing when stationary
  const breatheX = Math.sin(idleTime * 1.15) * 0.0024 * adsDamp;
  const breatheY = Math.sin(idleTime * 2.3) * 0.0032 * adsDamp;

  // Classic FPS figure-8 bobbing (X at 1x frequency, Y at 2x frequency)
  const walkX = Math.cos(bobPhase) * 0.018 * clampedMove * adsDamp;
  const walkY = Math.sin(bobPhase * 2) * 0.015 * clampedMove * adsDamp;
  const walkRoll = Math.cos(bobPhase) * 0.026 * clampedMove * adsDamp;

  return {
    x: breatheX + walkX,
    y: breatheY + walkY,
    roll: walkRoll,
  };
}

/**
 * Advance all weapon physics (spring-damper sway, gyro/mouse tilt, figure-8 bob,
 * ADS transition, recoil kick/recovery, weapon swap, and 4-stage reload) by `rawDt`.
 */
export function stepWeaponPhysics(
  state: WeaponPhysicsState,
  input: MotionInput,
  scoped: boolean,
  rawDt: number,
): WeaponPhysicsOutput {
  const dt = clamp(rawDt, 0.001, 0.05);
  state.idleTime += dt;

  const events = {
    swapModelNow: false,
    playMagRelease: false,
    playMagInsert: false,
    playBoltRack: false,
    reloadFinished: false,
  };

  // 1. Smooth ADS (Aim Down Sights) — disable ADS cleanly while reloading or swapping
  const targetAds = scoped && !state.reloading && state.swapPhase === 'idle' ? 1 : 0;
  state.adsProgress = damp(state.adsProgress, targetAds, 14, dt);

  // 2. Second-order spring-damper inertia/sway (gun lags behind quick turns and settles smoothly)
  const springK = 140;
  const dampingC = 18;
  const swayScale = 1 - state.adsProgress * 0.72;
  const targetSwayX = clamp(-input.swayVelX * 0.022 * swayScale, -0.065, 0.065);
  const targetSwayY = clamp(-input.swayVelY * 0.018 * swayScale, -0.05, 0.05);

  const accX = (targetSwayX - state.swayX) * springK - state.swayVelX * dampingC;
  const accY = (targetSwayY - state.swayY) * springK - state.swayVelY * dampingC;
  state.swayVelX += accX * dt;
  state.swayVelY += accY * dt;
  state.swayX = clamp(state.swayX + state.swayVelX * dt, -0.08, 0.08);
  state.swayY = clamp(state.swayY + state.swayVelY * dt, -0.065, 0.065);

  // 3. Phone Tilt / Roll weighting (or desktop mouse parallax)
  const tiltScale = 1 - state.adsProgress * 0.65;
  const targetRoll = clamp(-input.tiltX * 0.16 * tiltScale, -0.22, 0.22);
  const targetPitch = clamp(input.tiltY * 0.11 * tiltScale, -0.15, 0.15);
  state.tiltRoll = damp(state.tiltRoll, targetRoll, 11, dt);
  state.tiltPitch = damp(state.tiltPitch, targetPitch, 11, dt);

  // 4. Walking / Running Figure-8 Bob
  const targetBob = clamp(input.moveIntensity, 0, 1);
  state.bobIntensity = damp(state.bobIntensity, targetBob, 7, dt);
  const bobSpeed = 5.5 + state.bobIntensity * 5.2;
  if (state.bobIntensity > 0.02) {
    state.bobPhase += dt * bobSpeed;
  }
  const bob = computeWalkAndIdleBob(state.bobPhase, state.bobIntensity, state.idleTime, state.adsProgress);

  // 5. Recoil Kick & Spring-Back Recovery
  const recoilK = 260;
  const recoilC = 24;
  const rZAcc = -state.recoilZ * recoilK - state.recoilZVel * recoilC;
  const rPAcc = -state.recoilPitch * recoilK - state.recoilPitchVel * recoilC;
  state.recoilZVel += rZAcc * dt;
  state.recoilPitchVel += rPAcc * dt;
  state.recoilZ = clamp(state.recoilZ + state.recoilZVel * dt, -0.015, 0.16);
  state.recoilPitch = clamp(state.recoilPitch + state.recoilPitchVel * dt, -0.02, 0.28);
  state.recoilRoll = damp(state.recoilRoll, 0, 18, dt);
  state.slideKick = damp(state.slideKick, 0, 26, dt);

  if (state.muzzleFlashTimer > 0) {
    state.muzzleFlashTimer = Math.max(0, state.muzzleFlashTimer - dt);
  }
  if (state.hudShakeTimer > 0) {
    state.hudShakeTimer = Math.max(0, state.hudShakeTimer - dt);
  }

  // 6. Weapon Swap Dip & Raise
  let swapDropY = 0;
  let swapRotX = 0;
  if (state.swapPhase === 'lowering') {
    state.swapProgress += dt / 0.16;
    if (state.swapProgress >= 1) {
      state.swapProgress = 1;
      state.swapPhase = 'raising';
      events.swapModelNow = true;
    }
    const eased = smoothstep(0, 1, state.swapProgress);
    swapDropY = -0.34 * eased;
    swapRotX = -0.58 * eased;
  } else if (state.swapPhase === 'raising') {
    state.swapProgress -= dt / 0.2;
    if (state.swapProgress <= 0) {
      state.swapProgress = 0;
      state.swapPhase = 'idle';
    }
    const eased = smoothstep(0, 1, state.swapProgress);
    swapDropY = -0.34 * eased;
    swapRotX = -0.58 * eased;
  }

  // 7. 4-Stage On-Screen Reload Animation
  let reloadPose = evaluateReloadAnimation(0);
  if (state.reloading) {
    const prevP = state.reloadProgress;
    state.reloadProgress = Math.min(1, state.reloadProgress + dt / state.reloadDurationSec);
    const nextP = state.reloadProgress;

    if (prevP < 0.2 && nextP >= 0.2) events.playMagRelease = true;
    if (prevP < 0.56 && nextP >= 0.56) events.playMagInsert = true;
    if (prevP < 0.72 && nextP >= 0.72) events.playBoltRack = true;

    reloadPose = evaluateReloadAnimation(nextP);
    state.lastReloadStage = reloadPose.stage;

    if (nextP >= 1) {
      state.reloading = false;
      state.reloadProgress = 0;
      state.lastReloadStage = 'none';
      events.reloadFinished = true;
    }
  }

  // 8. HUD Parallax (px) + 50ms Fire Micro-Shake (px)
  const hudParallaxX = clamp(-input.tiltX * 7.5 - state.swayX * 45, -10, 10);
  const hudParallaxY = clamp(-input.tiltY * 6.0 - state.swayY * 35, -8, 8);

  let hudShakeX = 0;
  let hudShakeY = 0;
  if (state.hudShakeTimer > 0) {
    const shakeAmp = (state.hudShakeTimer / 0.055) * 3.8;
    const t = state.hudShakeSeed + state.idleTime * 90;
    hudShakeX = Math.sin(t * 2.7) * shakeAmp;
    hudShakeY = Math.cos(t * 3.3) * shakeAmp;
  }

  return {
    posX: state.swayX + bob.x + reloadPose.gunPosX,
    posY: state.swayY + bob.y + swapDropY + reloadPose.gunPosY,
    posZ: state.recoilZ + reloadPose.gunPosZ,
    rotX: state.tiltPitch + state.recoilPitch + swapRotX + reloadPose.gunRotX,
    rotY: -state.swayX * 1.6 + reloadPose.gunRotY,
    rotZ: state.tiltRoll + bob.roll + state.recoilRoll + reloadPose.gunRotZ,
    slideOffset: Math.max(state.slideKick, reloadPose.boltPull),
    magOffsetX: reloadPose.magOffsetX,
    magOffsetY: reloadPose.magOffsetY,
    magOffsetZ: reloadPose.magOffsetZ,
    magRotX: reloadPose.magRotX,
    magVisible: reloadPose.magVisible,
    leftHandOffsetY: reloadPose.leftHandOffsetY,
    leftHandOffsetZ: reloadPose.leftHandOffsetZ,
    muzzleFlashAlpha: clamp(state.muzzleFlashTimer / 0.065, 0, 1),
    hudParallaxX,
    hudParallaxY,
    hudShakeX,
    hudShakeY,
    adsProgress: state.adsProgress,
    reloadStage: reloadPose.stage,
    events,
  };
}
