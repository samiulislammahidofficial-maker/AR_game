import React from 'react';
import { Volume2 } from 'lucide-react';
import type { VoiceCalloutPayload, VoiceTriggerEvent } from '../game/voiceLines';

interface VoiceCalloutBadgeProps {
  callout: VoiceCalloutPayload | null;
}

const ACCENT_BY_CATEGORY: Record<VoiceTriggerEvent, string> = {
  hit: 'border-red-400/80 bg-red-950/85 text-amber-200',
  elimination: 'border-amber-400/90 bg-amber-950/90 text-amber-200',
  reload: 'border-sky-400/75 bg-slate-950/88 text-sky-200',
  medkit: 'border-emerald-400/80 bg-emerald-950/88 text-emerald-200',
  smoke: 'border-slate-300/75 bg-slate-900/90 text-slate-100',
  zone_low_hp: 'border-cyan-400/85 bg-sky-950/90 text-cyan-200',
  victory: 'border-amber-300 bg-amber-950/95 text-amber-200',
};

/**
 * Brief floating Bangla combat callout badge synchronized with the Deshi female voice line.
 * Positioned neatly above the bottom-center vitals bar so it never blocks the crosshair or controls.
 */
export const VoiceCalloutBadge: React.FC<VoiceCalloutBadgeProps> = ({ callout }) => {
  if (!callout) return null;

  const accent = ACCENT_BY_CATEGORY[callout.line.category];

  return (
    <div
      key={`voice-callout-${callout.seq}`}
      data-testid="voice-callout-badge"
      data-category={callout.line.category}
      aria-live="polite"
      className="pointer-events-none fixed left-1/2 bottom-[74px] sm:bottom-[82px] z-30 animate-voice-callout max-w-[82vw]"
    >
      <div
        className={`flex items-center gap-2 px-3.5 py-1.5 rounded-sm border shadow-lg ${accent}`}
        style={{
          boxShadow: '0 6px 24px rgba(0, 0, 0, 0.65)',
        }}
      >
        <Volume2 className="w-3.5 h-3.5 shrink-0 text-amber-400" aria-hidden="true" />
        <span className="font-bangla text-sm sm:text-base font-bold leading-snug tracking-normal hud-text-shadow whitespace-nowrap">
          &ldquo;{callout.line.text}&rdquo;
        </span>
      </div>
    </div>
  );
};
