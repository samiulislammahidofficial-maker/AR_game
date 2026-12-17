import type { LootRarity, WeaponId } from '../types/game';

class TacticalAudioEngine {
  private ctx: AudioContext | null = null;
  private muted: boolean = false;

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  private createNoiseBuffer(ctx: AudioContext, durationSec: number): AudioBuffer {
    const sampleRate = ctx.sampleRate;
    const length = Math.max(1, Math.floor(sampleRate * durationSec));
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  public playGunshot(weaponId: WeaponId): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const pitchJitter = 0.94 + Math.random() * 0.12;

    const profiles: Record<
      WeaponId,
      { noiseDur: number; filterFreq: number; punchStart: number; punchEnd: number; gain: number }
    > = {
      pistol: { noiseDur: 0.11, filterFreq: 1600, punchStart: 220, punchEnd: 55, gain: 0.28 },
      m416: { noiseDur: 0.13, filterFreq: 1950, punchStart: 195, punchEnd: 48, gain: 0.34 },
      akm: { noiseDur: 0.17, filterFreq: 1150, punchStart: 165, punchEnd: 38, gain: 0.42 },
      awm: { noiseDur: 0.32, filterFreq: 880, punchStart: 140, punchEnd: 26, gain: 0.55 },
    };

    const p = profiles[weaponId];

    // Filtered noise crack
    const noiseSrc = ctx.createBufferSource();
    noiseSrc.buffer = this.createNoiseBuffer(ctx, p.noiseDur);

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(p.filterFreq * pitchJitter, now);
    filter.Q.value = 0.9;

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(p.gain, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, now + p.noiseDur);

    noiseSrc.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(ctx.destination);
    noiseSrc.start(now);
    noiseSrc.stop(now + p.noiseDur);

    // Sub punch transient
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(p.punchStart * pitchJitter, now);
    osc.frequency.exponentialRampToValueAtTime(p.punchEnd, now + p.noiseDur * 0.8);

    const oscGain = ctx.createGain();
    oscGain.gain.setValueAtTime(p.gain * 0.9, now);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + p.noiseDur * 0.85);

    osc.connect(oscGain);
    oscGain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + p.noiseDur * 0.9);
  }

  public playEmptyClick(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(920, now);
    osc.frequency.exponentialRampToValueAtTime(280, now + 0.03);
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.035);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.04);
  }

  public playReload(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // 3 metallic clacks: mag out -> mag in -> bolt rack
    const clicks = [
      { t: 0, f1: 420, f2: 240, d: 0.05 },
      { t: 0.24, f1: 580, f2: 360, d: 0.06 },
      { t: 0.52, f1: 1120, f2: 760, d: 0.08 },
    ];

    for (const c of clicks) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(c.f1, now + c.t);
      osc.frequency.exponentialRampToValueAtTime(c.f2, now + c.t + c.d);
      gain.gain.setValueAtTime(0.13, now + c.t);
      gain.gain.exponentialRampToValueAtTime(0.001, now + c.t + c.d);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + c.t);
      osc.stop(now + c.t + c.d + 0.01);
    }
  }

  public playHitMarker(isElimination: boolean = false): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(isElimination ? 1850 : 1480, now);
    osc.frequency.exponentialRampToValueAtTime(isElimination ? 2450 : 960, now + 0.065);
    gain.gain.setValueAtTime(0.24, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.08);

    if (isElimination) {
      const chime = ctx.createOscillator();
      const chimeGain = ctx.createGain();
      chime.type = 'sine';
      chime.frequency.setValueAtTime(880, now + 0.07);
      chime.frequency.setValueAtTime(1320, now + 0.14);
      chimeGain.gain.setValueAtTime(0.18, now + 0.07);
      chimeGain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      chime.connect(chimeGain);
      chimeGain.connect(ctx.destination);
      chime.start(now + 0.07);
      chime.stop(now + 0.3);
    }
  }

  public playLootPickup(rarity: LootRarity = 'rare'): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const baseFreqs: Record<LootRarity, number[]> = {
      common: [523.25, 659.25],
      rare: [587.33, 783.99, 987.77],
      epic: [659.25, 880, 1174.66],
      legendary: [523.25, 783.99, 1046.5, 1318.51],
    };

    const notes = baseFreqs[rarity];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const start = now + idx * 0.055;
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.16, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.14);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.15);
    });
  }

  public playHeal(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(380, now);
    osc.frequency.exponentialRampToValueAtTime(760, now + 0.26);
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.3);
  }

  public playZoneWarning(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.linearRampToValueAtTime(115, now + 0.18);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 340;

    gain.gain.setValueAtTime(0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.22);
  }

  public playCoverHit(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Crisp concrete/metal impact spark noise burst
    const noiseSrc = ctx.createBufferSource();
    noiseSrc.buffer = this.createNoiseBuffer(ctx, 0.08);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(2800, now);
    bp.Q.value = 2.2;

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.18, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);

    noiseSrc.connect(bp);
    bp.connect(noiseGain);
    noiseGain.connect(ctx.destination);
    noiseSrc.start(now);
    noiseSrc.stop(now + 0.08);

    // Subtle descending ricochet ping
    const ping = ctx.createOscillator();
    const pingGain = ctx.createGain();
    ping.type = 'sine';
    ping.frequency.setValueAtTime(2200 + Math.random() * 450, now);
    ping.frequency.exponentialRampToValueAtTime(780, now + 0.11);
    pingGain.gain.setValueAtTime(0.1, now);
    pingGain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);

    ping.connect(pingGain);
    pingGain.connect(ctx.destination);
    ping.start(now);
    ping.stop(now + 0.13);
  }
}

export const tacticalAudio = new TacticalAudioEngine();
