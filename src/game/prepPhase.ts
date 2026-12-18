export const PREP_PHASE_DURATION_MS = 20_000;
export const COMBAT_LIVE_FLASH_MS = 1_500;
export const PREP_BEEP_THRESHOLD_SEC = 5;

export interface PrepPhaseSnapshot {
  /** True while match is in the 20-second preparation / take-cover countdown. */
  isPrepPhase: boolean;
  /** True during the 1.5-second "COMBAT LIVE — ENGAGE!" flash right after countdown hits 0. */
  isCombatLiveFlash: boolean;
  /** Remaining milliseconds in prep phase (0 when live). */
  remainingMs: number;
  /** Whole seconds to display (20 down to 1 while active, 0 when live). */
  remainingSeconds: number;
  /** Shrinking progress ratio from 1.0 (start) down to 0.0 (live). */
  progressRatio: number;
  /** Final 5-second audio cue number (5, 4, 3, 2, 1) or null outside that window. */
  beepSecond: number | null;
  /** Weapons & damage registration are locked during prep phase. */
  weaponsLocked: boolean;
  /** Blue Zone shrink timer & hazard damage are paused during prep phase. */
  blueZonePaused: boolean;
  /** AR loot discovery and movement remain enabled during prep phase. */
  lootAllowed: boolean;
}

/** Compute the synced epoch timestamp (ms) when combat goes live. */
export function createMatchStartTimestamp(
  nowMs: number,
  durationMs: number = PREP_PHASE_DURATION_MS,
): number {
  const safeDuration = Math.max(0, Math.round(durationMs));
  return Math.round(nowMs) + safeDuration;
}

/**
 * Pure evaluator for the 20-second Preparation Phase and 1.5s Combat Live flash.
 * Safe across all players when driven by a synced `matchStartTimestamp`.
 */
export function evaluatePrepPhase(
  matchStartTimestamp: number | null | undefined,
  nowMs: number,
  totalDurationMs: number = PREP_PHASE_DURATION_MS,
): PrepPhaseSnapshot {
  if (!matchStartTimestamp || !Number.isFinite(matchStartTimestamp) || matchStartTimestamp <= 0) {
    return {
      isPrepPhase: false,
      isCombatLiveFlash: false,
      remainingMs: 0,
      remainingSeconds: 0,
      progressRatio: 0,
      beepSecond: null,
      weaponsLocked: false,
      blueZonePaused: false,
      lootAllowed: true,
    };
  }

  const remainingMs = Math.max(0, matchStartTimestamp - nowMs);
  const safeTotal = Math.max(1, totalDurationMs);

  if (remainingMs > 0) {
    const remainingSeconds = Math.ceil(remainingMs / 1000);
    const progressRatio = Math.max(0, Math.min(1, remainingMs / safeTotal));
    const beepSecond =
      remainingSeconds >= 1 && remainingSeconds <= PREP_BEEP_THRESHOLD_SEC
        ? remainingSeconds
        : null;

    return {
      isPrepPhase: true,
      isCombatLiveFlash: false,
      remainingMs,
      remainingSeconds,
      progressRatio,
      beepSecond,
      weaponsLocked: true,
      blueZonePaused: true,
      lootAllowed: true,
    };
  }

  const elapsedLiveMs = nowMs - matchStartTimestamp;
  const isCombatLiveFlash = elapsedLiveMs >= 0 && elapsedLiveMs < COMBAT_LIVE_FLASH_MS;

  return {
    isPrepPhase: false,
    isCombatLiveFlash,
    remainingMs: 0,
    remainingSeconds: 0,
    progressRatio: 0,
    beepSecond: null,
    weaponsLocked: false,
    blueZonePaused: false,
    lootAllowed: true,
  };
}
