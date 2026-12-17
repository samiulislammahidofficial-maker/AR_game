import { useCallback, useEffect, useRef, useState } from 'react';
import type { MotionInput } from '../game/weaponPhysics';

export type SensorPermissionState = 'prompt' | 'granted' | 'denied' | 'unsupported';

interface UseMotionPhysicsOptions {
  enabled: boolean;
  simulatorMode: boolean;
}

/**
 * Tracks real-time phone gyroscope tilt (`DeviceOrientationEvent`), accelerometer walking/running
 * intensity (`DeviceMotionEvent`), desktop mouse sway/tilt fallback, and Simulator Mode WASD walk pulses.
 * Stores live values in a mutable ref so the Three.js render loop reads them at 60Hz with zero React re-renders.
 */
export function useMotionPhysics({ enabled, simulatorMode }: UseMotionPhysicsOptions) {
  const [sensorPermissionState, setSensorPermissionState] =
    useState<SensorPermissionState>('prompt');

  const motionRef = useRef<MotionInput>({
    tiltX: 0,
    tiltY: 0,
    swayVelX: 0,
    swayVelY: 0,
    moveIntensity: 0,
  });

  const gyroActiveRef = useRef(false);
  const neutralBetaRef = useRef<number | null>(null);
  const neutralGammaRef = useRef<number | null>(null);
  const lastAlphaRef = useRef<number | null>(null);
  const lastBetaRef = useRef<number | null>(null);
  const lastOrientTimeRef = useRef<number>(0);

  const lastPointerRef = useRef<{ x: number; y: number; t: number } | null>(null);
  const walkPulseDecayRef = useRef<number>(0);
  const accelEnergyRef = useRef<number>(0);

  /** Called when player steps with WASD / D-pad in Simulator Mode to drive natural figure-8 weapon bobbing. */
  const triggerWalkPulse = useCallback((strength: number = 0.85) => {
    walkPulseDecayRef.current = Math.max(walkPulseDecayRef.current, Math.min(1, strength));
  }, []);

  /** Request iOS 13+ permission for BOTH DeviceOrientationEvent (gyro/compass) and DeviceMotionEvent (accelerometer). */
  const requestSensorPermissions = useCallback(async () => {
    const DevOrient = window.DeviceOrientationEvent as unknown as {
      requestPermission?: () => Promise<'granted' | 'denied'>;
    };
    const DevMotion = window.DeviceMotionEvent as unknown as {
      requestPermission?: () => Promise<'granted' | 'denied'>;
    };

    if (!DevOrient && !DevMotion) {
      setSensorPermissionState('unsupported');
      return;
    }

    let granted = true;
    try {
      if (typeof DevOrient?.requestPermission === 'function') {
        const res = await DevOrient.requestPermission();
        if (res !== 'granted') granted = false;
      }
      if (typeof DevMotion?.requestPermission === 'function') {
        const res = await DevMotion.requestPermission();
        if (res !== 'granted') granted = false;
      }
      setSensorPermissionState(granted ? 'granted' : 'denied');
    } catch {
      setSensorPermissionState('denied');
    }
  }, []);

  useEffect(() => {
    if (!enabled) {
      motionRef.current.tiltX = 0;
      motionRef.current.tiltY = 0;
      motionRef.current.swayVelX = 0;
      motionRef.current.swayVelY = 0;
      motionRef.current.moveIntensity = 0;
      return;
    }

    // 1. Phone Gyroscope Tilt / Roll & Angular Turn Velocity
    const handleOrientation = (e: DeviceOrientationEvent) => {
      if (typeof e.beta !== 'number' || typeof e.gamma !== 'number') return;
      gyroActiveRef.current = true;

      const now = performance.now();
      if (neutralBetaRef.current === null) neutralBetaRef.current = e.beta;
      if (neutralGammaRef.current === null) neutralGammaRef.current = e.gamma;

      // Gently re-center neutral grip posture so holding phone higher/lower feels natural
      neutralBetaRef.current += (e.beta - neutralBetaRef.current) * 0.015;
      neutralGammaRef.current += (e.gamma - neutralGammaRef.current) * 0.015;

      const relGamma = Math.max(-40, Math.min(40, e.gamma - neutralGammaRef.current));
      const relBeta = Math.max(-35, Math.min(35, e.beta - neutralBetaRef.current));

      motionRef.current.tiltX = relGamma / 35;
      motionRef.current.tiltY = relBeta / 35;

      if (
        lastAlphaRef.current !== null &&
        lastBetaRef.current !== null &&
        now - lastOrientTimeRef.current > 4
      ) {
        const dtSec = Math.max(0.016, (now - lastOrientTimeRef.current) / 1000);
        let dAlpha = (e.alpha ?? lastAlphaRef.current) - lastAlphaRef.current;
        if (dAlpha > 180) dAlpha -= 360;
        if (dAlpha < -180) dAlpha += 360;
        const dBeta = e.beta - lastBetaRef.current;

        motionRef.current.swayVelX = Math.max(-4, Math.min(4, (-dAlpha / dtSec) * 0.03));
        motionRef.current.swayVelY = Math.max(-4, Math.min(4, (dBeta / dtSec) * 0.03));
      }

      lastAlphaRef.current = e.alpha ?? 0;
      lastBetaRef.current = e.beta;
      lastOrientTimeRef.current = now;
    };

    // 2. Phone Accelerometer Walking / Running Bobbing
    const handleMotion = (e: DeviceMotionEvent) => {
      const acc = e.acceleration ?? e.accelerationIncludingGravity;
      if (!acc) return;
      const ax = acc.x ?? 0;
      const ay = acc.y ?? 0;
      const az = acc.z ?? 0;
      // Subtract baseline gravity (~9.81 m/s^2) when using accelerationIncludingGravity
      const mag = Math.sqrt(ax * ax + ay * ay + az * az);
      const linearMag = e.acceleration ? mag : Math.abs(mag - 9.81);
      const stepEnergy = Math.max(0, Math.min(1, (linearMag - 0.6) / 3.4));
      accelEnergyRef.current = accelEnergyRef.current * 0.72 + stepEnergy * 0.28;
    };

    // 3. Desktop / Simulator Mode Mouse Sway & Tilt Fallback
    const handlePointerMove = (e: PointerEvent) => {
      if (gyroActiveRef.current && !simulatorMode) return;
      const w = Math.max(1, window.innerWidth);
      const h = Math.max(1, window.innerHeight);
      const nx = (e.clientX / w - 0.5) * 2; // -1..1
      const ny = (e.clientY / h - 0.5) * 2; // -1..1

      motionRef.current.tiltX = Math.max(-1, Math.min(1, nx));
      motionRef.current.tiltY = Math.max(-1, Math.min(1, ny));

      const now = performance.now();
      if (lastPointerRef.current) {
        const dtSec = Math.max(0.012, (now - lastPointerRef.current.t) / 1000);
        const vx = ((e.clientX - lastPointerRef.current.x) / w) / dtSec;
        const vy = ((e.clientY - lastPointerRef.current.y) / h) / dtSec;
        motionRef.current.swayVelX = Math.max(-3.5, Math.min(3.5, vx * 1.4));
        motionRef.current.swayVelY = Math.max(-3.5, Math.min(3.5, vy * 1.4));
      }
      lastPointerRef.current = { x: e.clientX, y: e.clientY, t: now };
    };

    // Smooth decay timer for impulse sway velocity & WASD walk pulses (20Hz lightweight tick, zero React setState)
    const decayId = window.setInterval(() => {
      motionRef.current.swayVelX *= 0.82;
      motionRef.current.swayVelY *= 0.82;
      walkPulseDecayRef.current *= 0.84;
      if (walkPulseDecayRef.current < 0.02) walkPulseDecayRef.current = 0;
      accelEnergyRef.current *= 0.9;
      motionRef.current.moveIntensity = Math.min(
        1,
        Math.max(accelEnergyRef.current, walkPulseDecayRef.current),
      );
    }, 50);

    window.addEventListener('deviceorientation', handleOrientation, true);
    window.addEventListener('devicemotion', handleMotion, true);
    window.addEventListener('pointermove', handlePointerMove, { passive: true });

    return () => {
      window.clearInterval(decayId);
      window.removeEventListener('deviceorientation', handleOrientation, true);
      window.removeEventListener('devicemotion', handleMotion, true);
      window.removeEventListener('pointermove', handlePointerMove);
    };
  }, [enabled, simulatorMode]);

  return {
    motionRef,
    sensorPermissionState,
    requestSensorPermissions,
    triggerWalkPulse,
  };
}
