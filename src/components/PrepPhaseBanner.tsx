import React from 'react';
import { Lock, ShieldAlert, Zap } from 'lucide-react';

interface PrepPhaseBannerProps {
  isPrepPhase: boolean;
  isCombatLiveFlash: boolean;
  remainingSeconds: number;
  progressRatio: number;
  simulatorMode: boolean;
}

export const PrepPhaseBanner: React.FC<PrepPhaseBannerProps> = ({
  isPrepPhase,
  isCombatLiveFlash,
  remainingSeconds,
  progressRatio,
  simulatorMode,
}) => {
  if (!isPrepPhase && !isCombatLiveFlash) return null;

  const positionClass = simulatorMode
    ? 'top-[258px] left-2.5 w-[216px] sm:top-[76px] sm:left-1/2 sm:-translate-x-1/2 sm:w-[316px]'
    : 'top-[254px] left-1/2 -translate-x-1/2 w-[264px] sm:top-[76px] sm:w-[316px]';

  if (isCombatLiveFlash) {
    return (
      <div
        role="status"
        aria-live="assertive"
        data-testid="combat-live-flash"
        className={`pointer-events-none fixed ${positionClass} z-[28]`}
      >
        <div
          className="px-4 py-2.5 rounded-md bg-red-950/90 border-2 border-amber-400 text-center shadow-2xl"
          style={{
            boxShadow: '0 0 28px rgba(245, 158, 11, 0.45), inset 0 0 18px rgba(239, 68, 68, 0.35)',
          }}
        >
          <div className="flex items-center justify-center gap-2">
            <Zap className="w-4 h-4 text-amber-300 shrink-0" aria-hidden="true" />
            <span className="font-display text-base sm:text-lg font-black uppercase tracking-[0.14em] text-amber-300 hud-text-shadow">
              COMBAT LIVE — ENGAGE!
            </span>
          </div>
          <p className="mt-0.5 font-mono-num text-[10px] uppercase tracking-wider text-red-200/95">
            Weapons Hot · Blue Zone Active
          </p>
        </div>
      </div>
    );
  }

  const urgent = remainingSeconds <= 5;
  const pct = Math.max(0, Math.min(100, progressRatio * 100));

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="prep-phase-banner"
      data-seconds-left={remainingSeconds}
      className={`pointer-events-none fixed ${positionClass} z-[28]`}
    >
      <div
        className={`px-3.5 py-2 rounded-md bg-[#0D1117]/88 border backdrop-blur-xs transition-colors ${
          urgent ? 'border-amber-300/90' : 'border-amber-400/60'
        }`}
        style={{
          boxShadow: urgent
            ? '0 0 24px rgba(245, 158, 11, 0.42)'
            : '0 0 18px rgba(245, 158, 11, 0.24)',
        }}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <ShieldAlert
              className={`w-3.5 h-3.5 shrink-0 ${urgent ? 'text-amber-300 animate-pulse' : 'text-amber-400'}`}
              aria-hidden="true"
            />
            <span
              className="font-display text-sm sm:text-base font-black uppercase tracking-[0.16em] text-amber-400 leading-none"
              style={{ textShadow: '0 0 12px rgba(251, 191, 36, 0.55)' }}
            >
              TAKE COVER
            </span>
          </div>

          <div
            data-testid="prep-countdown-value"
            className={`font-mono-num text-2xl sm:text-3xl font-black leading-none tabular-nums shrink-0 ${
              urgent ? 'text-amber-300' : 'text-white'
            }`}
            style={{
              textShadow: urgent
                ? '0 0 14px rgba(251, 191, 36, 0.7)'
                : '0 0 8px rgba(0, 0, 0, 0.8)',
            }}
          >
            {remainingSeconds}s
          </div>
        </div>

        <p className="mt-1 flex items-center gap-1 text-[10px] sm:text-[11px] font-medium text-slate-200/90 leading-tight">
          <Lock className="w-3 h-3 text-amber-300/90 shrink-0" aria-hidden="true" />
          <span>Weapons locked — get into position</span>
        </p>

        {/* Shrinking Amber Progress Bar */}
        <div className="mt-2 w-full h-1.5 bg-slate-800/90 rounded-xs overflow-hidden">
          <div
            data-testid="prep-progress-bar"
            style={{ width: `${pct}%` }}
            className={`h-full transition-[width] duration-100 ease-linear ${
              urgent ? 'bg-amber-300' : 'bg-amber-400'
            }`}
          />
        </div>
      </div>
    </div>
  );
};
