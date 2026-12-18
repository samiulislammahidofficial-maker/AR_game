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
    oscGain.gain.setValueAtTime(p.gain * 0.85, now);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + p.noiseDur * 0.85);

    osc.connect(oscGain);
    oscGain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + p.noiseDur * 0.9);

    // Deep Punchy Firing Beat (60Hz-90Hz sub-kick bass-drop layered underneath gunshot crack)
    const bassBeat = ctx.createOscillator();
    bassBeat.type = 'sine';
    const beatTopHz = weaponId === 'awm' ? 88 : weaponId === 'akm' ? 86 : weaponId === 'm416' ? 84 : 90;
    const beatBottomHz = weaponId === 'awm' ? 54 : weaponId === 'akm' ? 58 : 62;
    const beatDur = weaponId === 'awm' ? 0.24 : 0.145;
    bassBeat.frequency.setValueAtTime(beatTopHz * pitchJitter, now);
    bassBeat.frequency.exponentialRampToValueAtTime(beatBottomHz, now + beatDur * 0.72);

    const bassFilter = ctx.createBiquadFilter();
    bassFilter.type = 'lowpass';
    bassFilter.frequency.setValueAtTime(140, now);

    const bassGain = ctx.createGain();
    bassGain.gain.setValueAtTime(0.001, now);
    bassGain.gain.linearRampToValueAtTime(Math.min(0.62, p.gain * 1.45), now + 0.006);
    bassGain.gain.exponentialRampToValueAtTime(0.001, now + beatDur);

    bassBeat.connect(bassFilter);
    bassFilter.connect(bassGain);
    bassGain.connect(ctx.destination);
    bassBeat.start(now);
    bassBeat.stop(now + beatDur + 0.015);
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

  public playMagRelease(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Metallic catch click + slide friction
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(210, now + 0.065);
    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.085);

    const slide = ctx.createBufferSource();
    slide.buffer = this.createNoiseBuffer(ctx, 0.12);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1400, now + 0.03);
    bp.Q.value = 1.6;
    const sGain = ctx.createGain();
    sGain.gain.setValueAtTime(0.09, now + 0.03);
    sGain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    slide.connect(bp);
    bp.connect(sGain);
    sGain.connect(ctx.destination);
    slide.start(now + 0.03);
    slide.stop(now + 0.15);
  }

  public playMagInsert(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Polymer thump + crisp lock-in snap
    const thump = ctx.createOscillator();
    const tGain = ctx.createGain();
    thump.type = 'triangle';
    thump.frequency.setValueAtTime(240, now);
    thump.frequency.exponentialRampToValueAtTime(95, now + 0.07);
    tGain.gain.setValueAtTime(0.22, now);
    tGain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    thump.connect(tGain);
    tGain.connect(ctx.destination);
    thump.start(now);
    thump.stop(now + 0.09);

    const click = ctx.createOscillator();
    const cGain = ctx.createGain();
    click.type = 'square';
    click.frequency.setValueAtTime(860, now + 0.045);
    click.frequency.exponentialRampToValueAtTime(420, now + 0.09);
    cGain.gain.setValueAtTime(0.14, now + 0.045);
    cGain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    click.connect(cGain);
    cGain.connect(ctx.destination);
    click.start(now + 0.045);
    click.stop(now + 0.11);
  }

  public playBoltRack(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Pull back metallic scrape -> crisp spring snap forward
    const stages = [
      { t: 0, f1: 780, f2: 1180, d: 0.075, g: 0.15 },
      { t: 0.11, f1: 1420, f2: 640, d: 0.09, g: 0.22 },
    ];
    for (const s of stages) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(s.f1, now + s.t);
      osc.frequency.exponentialRampToValueAtTime(s.f2, now + s.t + s.d);
      gain.gain.setValueAtTime(s.g, now + s.t);
      gain.gain.exponentialRampToValueAtTime(0.001, now + s.t + s.d + 0.01);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + s.t);
      osc.stop(now + s.t + s.d + 0.02);
    }
  }

  public playWeaponSwap(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const rustle = ctx.createBufferSource();
    rustle.buffer = this.createNoiseBuffer(ctx, 0.14);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(950, now);
    const rGain = ctx.createGain();
    rGain.gain.setValueAtTime(0.08, now);
    rGain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    rustle.connect(lp);
    lp.connect(rGain);
    rGain.connect(ctx.destination);
    rustle.start(now);
    rustle.stop(now + 0.15);
  }

  public playReload(): void {
    this.playMagRelease();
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

  public playSmokeGrenade(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Initial canister pin pop
    const pop = ctx.createOscillator();
    const popGain = ctx.createGain();
    pop.type = 'triangle';
    pop.frequency.setValueAtTime(520, now);
    pop.frequency.exponentialRampToValueAtTime(160, now + 0.06);
    popGain.gain.setValueAtTime(0.18, now);
    popGain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    pop.connect(popGain);
    popGain.connect(ctx.destination);
    pop.start(now);
    pop.stop(now + 0.08);

    // Pressurized gas hiss
    const hiss = ctx.createBufferSource();
    hiss.buffer = this.createNoiseBuffer(ctx, 1.15);
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1600, now + 0.04);
    filter.frequency.exponentialRampToValueAtTime(750, now + 1.15);
    filter.Q.value = 0.7;

    const hissGain = ctx.createGain();
    hissGain.gain.setValueAtTime(0.001, now);
    hissGain.gain.linearRampToValueAtTime(0.22, now + 0.14);
    hissGain.gain.exponentialRampToValueAtTime(0.001, now + 1.15);

    hiss.connect(filter);
    filter.connect(hissGain);
    hissGain.connect(ctx.destination);
    hiss.start(now + 0.03);
    hiss.stop(now + 1.18);
  }

  /** Subtle tactical radar beep for final 5 seconds (5, 4, 3, 2, 1) of Prep Phase. */
  public playPrepCountdownBeep(secondsLeft: number): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const clamped = Math.max(1, Math.min(5, Math.round(secondsLeft)));
    // Gently rise in pitch as timer approaches 1s
    const freq = 660 + (5 - clamped) * 65;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.14, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.16);
  }

  /** Sharp tactical horn / siren blast when Prep Phase hits 0 and combat unlocks. */
  public playCombatLiveHorn(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const freqs = [293.66, 440, 587.33]; // D4 + A4 + D5 tactical air-horn chord
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(920, now);
    filter.frequency.exponentialRampToValueAtTime(640, now + 0.65);
    filter.Q.value = 1.4;

    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0.001, now);
    masterGain.gain.linearRampToValueAtTime(0.24, now + 0.035);
    masterGain.gain.setValueAtTime(0.22, now + 0.42);
    masterGain.gain.exponentialRampToValueAtTime(0.001, now + 0.78);

    filter.connect(masterGain);
    masterGain.connect(ctx.destination);

    for (const f of freqs) {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f * 0.96, now);
      osc.frequency.linearRampToValueAtTime(f, now + 0.06);
      osc.connect(filter);
      osc.start(now);
      osc.stop(now + 0.8);
    }
  }
}

export const tacticalAudio = new TacticalAudioEngine();
