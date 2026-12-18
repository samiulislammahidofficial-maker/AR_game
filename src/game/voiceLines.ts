/**
 * Bangladeshi-Style Female Combat Voice Engine ("MAAR SHALARE" / মার শালারে).
 *
 * - Attempts custom recorded `.mp3` clips from `/audio/*.mp3` first (via quiet HEAD content-type probe
 *   so missing optional files never produce 404 console spam) and automatically falls back to
 *   `window.speechSynthesis` using a Bengali female voice (`bn-BD` / `bn-IN`, pitch 1.3, rate 1.15).
 * - Enforces a strict 2.5-second cooldown between voice lines so rapid-fire shots never overlap.
 * - Emits floating Bangla callout badge events for on-screen display.
 */

export type VoiceTriggerEvent =
  | 'hit'
  | 'elimination'
  | 'reload'
  | 'medkit'
  | 'smoke'
  | 'zone_low_hp'
  | 'victory';

export interface VoiceLineEntry {
  id: string;
  text: string;
  audioUrl: string;
  category: VoiceTriggerEvent;
}

export interface VoiceCalloutPayload {
  seq: number;
  line: VoiceLineEntry;
  timestamp: number;
}

export interface VoiceLike {
  name: string;
  lang: string;
}

export const VOICE_COOLDOWN_MS = 2500;
export const VOICE_PITCH = 1.3;
export const VOICE_RATE = 1.15;
export const DESHI_VOICE_STORAGE_KEY = 'maar_shalare_deshi_voice_v1';

export const VOICE_LINE_BANK: Record<VoiceTriggerEvent, ReadonlyArray<VoiceLineEntry>> = {
  hit: [
    {
      id: 'maar-shalare',
      text: 'মার শালারে!',
      audioUrl: '/audio/maar-shalare.mp3',
      category: 'hit',
    },
    {
      id: 'aro-jore-maar',
      text: 'আরো জোরে মার শালারে!',
      audioUrl: '/audio/aro-jore-maar.mp3',
      category: 'hit',
    },
    {
      id: 'palabi-koi',
      text: 'ধরে ফেলছি, পালাবি কই!',
      audioUrl: '/audio/palabi-koi.mp3',
      category: 'hit',
    },
  ],
  elimination: [
    {
      id: 'babago-more-gelam',
      text: 'বাবাগো মরে গেলাম!',
      audioUrl: '/audio/babago-more-gelam.mp3',
      category: 'elimination',
    },
    {
      id: 'ammu-go-bachao',
      text: 'আম্মু গো, বাঁচাও!',
      audioUrl: '/audio/ammu-go-bachao.mp3',
      category: 'elimination',
    },
    {
      id: 'khela-khotom',
      text: 'শেষ, খেলা খতম!',
      audioUrl: '/audio/khela-khotom.mp3',
      category: 'elimination',
    },
  ],
  reload: [
    {
      id: 'guli-bhortesi',
      text: 'একটু দাঁড়া, গুলি ভরতেছি!',
      audioUrl: '/audio/guli-bhortesi.mp3',
      category: 'reload',
    },
    {
      id: 'guli-shesh',
      text: 'আরে গুলি শেষ, মারিস না!',
      audioUrl: '/audio/guli-shesh.mp3',
      category: 'reload',
    },
  ],
  medkit: [
    {
      id: 'bandage-lagai',
      text: 'একটু ব্যান্ডেজ লাগাই, আসতেছি!',
      audioUrl: '/audio/bandage-lagai.mp3',
      category: 'medkit',
    },
  ],
  smoke: [
    {
      id: 'dhoa-dilam',
      text: 'ধোঁয়া দিলাম, এখন খুঁজে বের কর!',
      audioUrl: '/audio/dhoa-dilam.mp3',
      category: 'smoke',
    },
  ],
  zone_low_hp: [
    {
      id: 'zone-astese',
      text: 'পালা পালা, জোন আসতেছে!',
      audioUrl: '/audio/zone-astese.mp3',
      category: 'zone_low_hp',
    },
  ],
  victory: [
    {
      id: 'biryani-khawa',
      text: 'জিতে গেছি! বিরিয়ানি খাওয়া!',
      audioUrl: '/audio/biryani-khawa.mp3',
      category: 'victory',
    },
  ],
};

const FEMALE_NAME_PATTERNS = [
  /nabanita/i,
  /tanishaa/i,
  /tanisha/i,
  /google\s*বাংলা/i,
  /google\s*bengali/i,
  /female/i,
  /woman/i,
  /girl/i,
  /kalpana/i,
  /shreya/i,
  /ananya/i,
  /samantha/i,
  /aria/i,
  /zira/i,
];

const MALE_NAME_PATTERNS = [
  /pradeep/i,
  /bashkar/i,
  /bhaskar/i,
  /\bmale\b/i,
  /\bman\b/i,
  /\bdavid\b/i,
  /\bmark\b/i,
  /\bdaniel\b/i,
];

/**
 * Strictly select the highest-priority Bengali (`bn-BD` / `bn-IN`) female voice available.
 * Never selects known male Bengali voices (e.g., Pradeep, Bashkar) when a female option exists.
 */
export function selectBanglaFemaleVoice<T extends VoiceLike>(voices: ReadonlyArray<T>): T | null {
  if (!voices || voices.length === 0) return null;

  const isBengali = (v: VoiceLike) => /^bn([-_](bd|in))?$/i.test(v.lang.trim()) || /bangla|bengali|বাংলা/i.test(v.name);
  const isBangladeshi = (v: VoiceLike) => /^bn[-_]bd$/i.test(v.lang.trim());
  const isFemaleName = (v: VoiceLike) =>
    FEMALE_NAME_PATTERNS.some((re) => re.test(v.name)) && !MALE_NAME_PATTERNS.some((re) => re.test(v.name));
  const isNotMaleName = (v: VoiceLike) => !MALE_NAME_PATTERNS.some((re) => re.test(v.name));

  const bengaliVoices = voices.filter(isBengali);

  // 1. Exact bn-BD female voice (e.g. Microsoft Nabanita Online bn-BD)
  const bdFemale = bengaliVoices.find((v) => isBangladeshi(v) && isFemaleName(v));
  if (bdFemale) return bdFemale;

  // 2. Any Bengali female voice (e.g. Tanishaa bn-IN, Google বাংলা)
  const anyBnFemale = bengaliVoices.find(isFemaleName);
  if (anyBnFemale) return anyBnFemale;

  // 3. Any bn-BD non-male voice
  const bdNonMale = bengaliVoices.find((v) => isBangladeshi(v) && isNotMaleName(v));
  if (bdNonMale) return bdNonMale;

  // 4. Any Bengali non-male voice
  const bnNonMale = bengaliVoices.find(isNotMaleName);
  if (bnNonMale) return bnNonMale;

  // 5. Fallback to a general female voice on the OS if no Bengali pack is installed
  const anyFemale = voices.find(isFemaleName);
  if (anyFemale) return anyFemale;

  return null;
}

export interface PickVoiceLineOptions {
  consecutiveHits?: number;
  damage?: number;
  lastLineId?: string | null;
  rng?: () => number;
}

/**
 * Pick a voice line for a gameplay trigger.
 * On confirmed hits: prioritizes "আরো জোরে মার শালারে!" on consecutive hits (>= 2) or heavy damage (>= 35).
 */
export function pickVoiceLine(
  event: VoiceTriggerEvent,
  options: PickVoiceLineOptions = {},
): VoiceLineEntry {
  const bank = VOICE_LINE_BANK[event];
  const rng = options.rng ?? Math.random;

  if (event === 'hit') {
    const isHeavyOrStreak = (options.consecutiveHits ?? 1) >= 2 || (options.damage ?? 0) >= 35;
    if (isHeavyOrStreak) {
      const heavyLine = bank.find((l) => l.id === 'aro-jore-maar');
      if (heavyLine) return heavyLine;
    }
  }

  if (bank.length === 1) return bank[0];

  const filtered =
    options.lastLineId && bank.length > 1
      ? bank.filter((l) => l.id !== options.lastLineId)
      : bank;
  const pool = filtered.length > 0 ? filtered : bank;
  const idx = Math.min(pool.length - 1, Math.floor(rng() * pool.length));
  return pool[idx];
}

export function canTriggerVoiceLine(
  nowMs: number,
  lastTriggeredMs: number,
  cooldownMs: number = VOICE_COOLDOWN_MS,
  bypassCooldown: boolean = false,
): boolean {
  if (bypassCooldown) return true;
  if (lastTriggeredMs <= 0) return true;
  return nowMs - lastTriggeredMs >= cooldownMs;
}

export function loadDeshiVoiceEnabled(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const raw = window.localStorage.getItem(DESHI_VOICE_STORAGE_KEY);
    if (raw === null) return true;
    return raw !== 'false';
  } catch {
    return true;
  }
}

export function saveDeshiVoiceEnabled(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(DESHI_VOICE_STORAGE_KEY, enabled ? 'true' : 'false');
  } catch {
    // Ignore storage quota errors
  }
}

type CalloutListener = (payload: VoiceCalloutPayload) => void;

class DeshiVoiceEngine {
  private enabled: boolean = loadDeshiVoiceEnabled();
  private lastSpokenAtMs: number = 0;
  private lastLineId: string | null = null;
  private seq: number = 0;
  private listeners = new Set<CalloutListener>();
  private audioAvailabilityCache = new Map<string, boolean>();
  private activeAudioEl: HTMLAudioElement | null = null;

  public isEnabled(): boolean {
    return this.enabled;
  }

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    saveDeshiVoiceEnabled(enabled);
    if (!enabled) {
      this.stopActivePlayback();
    }
  }

  public subscribe(listener: CalloutListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  public stopActivePlayback(): void {
    if (this.activeAudioEl) {
      try {
        this.activeAudioEl.pause();
        this.activeAudioEl.currentTime = 0;
      } catch {
        // Ignore media teardown issues
      }
      this.activeAudioEl = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore restricted speechSynthesis contexts
      }
    }
  }

  /**
   * Trigger a Bangladeshi female combat voice line with automatic 2.5s cooldown enforcement.
   * Returns the selected VoiceLineEntry if triggered, or null if disabled / cooling down.
   */
  public trigger(
    event: VoiceTriggerEvent,
    options?: {
      consecutiveHits?: number;
      damage?: number;
      bypassCooldown?: boolean;
    },
  ): VoiceLineEntry | null {
    if (!this.enabled) return null;

    const now = Date.now();
    const bypass = Boolean(options?.bypassCooldown || event === 'victory');
    if (!canTriggerVoiceLine(now, this.lastSpokenAtMs, VOICE_COOLDOWN_MS, bypass)) {
      return null;
    }

    const line = pickVoiceLine(event, {
      consecutiveHits: options?.consecutiveHits,
      damage: options?.damage,
      lastLineId: this.lastLineId,
    });

    this.lastSpokenAtMs = now;
    this.lastLineId = line.id;
    this.seq += 1;

    const payload: VoiceCalloutPayload = {
      seq: this.seq,
      line,
      timestamp: now,
    };

    for (const listener of this.listeners) {
      listener(payload);
    }

    void this.playLineAudioOrSpeech(line);
    return line;
  }

  private async hasCustomMp3(url: string): Promise<boolean> {
    if (this.audioAvailabilityCache.has(url)) {
      return this.audioAvailabilityCache.get(url) ?? false;
    }
    if (typeof fetch !== 'function') {
      this.audioAvailabilityCache.set(url, false);
      return false;
    }
    try {
      const res = await fetch(url, { method: 'HEAD' });
      const contentType = (res.headers.get('content-type') || '').toLowerCase();
      const ok =
        res.ok &&
        !contentType.includes('text/html') &&
        !contentType.includes('text/plain') &&
        (contentType.includes('audio') || contentType.includes('mpeg') || contentType.includes('octet-stream'));
      this.audioAvailabilityCache.set(url, ok);
      return ok;
    } catch {
      this.audioAvailabilityCache.set(url, false);
      return false;
    }
  }

  private async playLineAudioOrSpeech(line: VoiceLineEntry): Promise<void> {
    if (typeof window === 'undefined' || !this.enabled) return;

    const mp3Ready = await this.hasCustomMp3(line.audioUrl);
    if (!this.enabled) return;

    if (mp3Ready) {
      try {
        this.stopActivePlayback();
        const audio = new Audio(line.audioUrl);
        audio.volume = 0.92;
        this.activeAudioEl = audio;
        await audio.play();
        return;
      } catch {
        // Fall through cleanly to Web Speech API synthesis
      }
    }

    this.speakWithFemaleVoice(line.text);
  }

  private speakWithFemaleVoice(text: string): void {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      const synth = window.speechSynthesis;
      synth.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = 'bn-BD';
      utterance.pitch = VOICE_PITCH;
      utterance.rate = VOICE_RATE;
      utterance.volume = 1;

      const voices = synth.getVoices();
      const chosen = selectBanglaFemaleVoice(voices);
      if (chosen) {
        utterance.voice = chosen;
        if (/^bn/i.test(chosen.lang)) {
          utterance.lang = chosen.lang;
        }
      }
      synth.speak(utterance);
    } catch {
      // Speech synthesis may be unavailable in headless environments
    }
  }
}

export const deshiVoice = new DeshiVoiceEngine();
